/** 「根」：暗部第二期。见 docs/ROOT.md。系数都在这里；随机只用 root 这一条流（交手本身仍在 combat 里）。 */
import { ADULT, idle, masteryBP, present, type Sim } from '../sim';
import { COMBAT_SKILLS, type Nation, type Person, type Root, type RootAim, type World } from '../types';
import { clamp } from '../util';
import { memberOf, strike, unitOf } from './anbu';
import { BOUT } from './bout';
import { fighterProblem, resolveCombat } from './combat';
import { kageStanding, kageTitle, seatKage } from './kage';
import { atLarge, declare } from './rogue';

export const ROOT = {
  cap: 8,
  /** 建根的门槛：上忍。 */
  rank: 3,
  /** 旁人每月建根、招人、办事、发难的可能。 */
  foundBP: 200,
  recruitBP: 1500,
  opBP: 800,
  coupBP: 1000,
  /** 旁人的根上门招受控角色的可能。 */
  offerBP: 1000,
  /** 一国的根散了之后，多久内不会再起。 */
  cooldown: 24,
  /** 发难至少要几个人能到场，旁人还要实力超出几成（百分数）。 */
  coupMembers: 3,
  coupEdge: 110,
  legitimacy: 1500,
  /** 暴露值：到 100 被查实，每月回落。 */
  decay: 2,
  exposure: { recruit: 3, refused: 8, hit: 20, miss: 35, inform: 50, probe: 25 },
  /** 某影的暗部查根：旁人每月动手的可能，和查出东西的把握。 */
  probeBP: 800,
  probeOdds: 5000,
} as const;

export const ROOT_AIM: Record<RootAim, string> = { seize: '图谋影位', guard: '暗中护村' };

const list = (sim: Sim): Root[] => (sim.w.roots ??= []);
export const rootIn = (sim: Sim, nation: string | null): Root | undefined => sim.w.roots?.find((item) => item.nation === nation);
export const rootOf = (sim: Sim, id: number): Root | undefined => sim.w.roots?.find((item) => item.members.includes(id));
const nationOf = (sim: Sim, id: string): Nation => sim.w.nations.find((item) => item.id === id)!;
const craft = (person: Person): number => masteryBP(Math.max(...COMBAT_SKILLS.map((skill) => person.skills[skill])));
const byCraft = (a: Person, b: Person): number => craft(b) - craft(a) || a.id - b.id;
const show = (sim: Sim, ...people: Person[]): 2 | 3 => (people.some((person) => sim.isPlayer(person)) ? 3 : 2);
/** 受控角色知不知道这个根的内情。 */
const insider = (sim: Sim, root: Root): boolean => sim.w.player.id !== null && root.members.includes(sim.w.player.id);
/** 掌门人的性情定所图：野心压过忠心的图谋影位。 */
const aimOf = (person: Person): RootAim => (person.temper.ambition > person.temper.loyalty ? 'seize' : 'guard');
const free = (sim: Sim, person: Person): boolean => person.died === null && person.captive === null && present(person) && sim.age(person) >= ADULT;

/** 进根的共同条件。 */
function unfit(sim: Sim, person: Person, nation: string): string | null {
  if (person.nation !== nation) return 'PARTNER_UNAVAILABLE';
  if (rootOf(sim, person.id) !== undefined) return 'ROOT_ALREADY';
  if (atLarge(sim, person.id)) return 'ALREADY_ROGUE';
  if (sim.w.nations.some((item) => item.ruler === person.id)) return 'RULER_CANNOT';
  if (person.ninja < 2) return 'NINJA_RANK_TOO_LOW';
  return sim.age(person) < ADULT ? 'TOO_YOUNG' : null;
}

/** 失意的强者：某影信不过，或本够格当影却没选上，或刚争输过。 */
function slighted(sim: Sim, person: Person, nation: Nation): boolean {
  if (nation.ruler === null || nation.ruler === person.id) return false;
  return sim.relation(nation.ruler, person.id).trust < 0 || sim.w.bidCooldown[person.id] !== undefined || kageStanding(sim, nation, person).eligible;
}

export function foundProblem(sim: Sim, person: Person): string | null {
  if (person.nation === null) return 'NO_NATION';
  const problem = unfit(sim, person, person.nation);
  if (problem !== null) return problem;
  if (person.ninja < ROOT.rank) return 'NINJA_RANK_TOO_LOW';
  const nation = nationOf(sim, person.nation);
  if (nation.ruler === null) return 'KAGE_VACANT';
  if (rootIn(sim, nation.id) !== undefined) return 'ROOT_EXISTS';
  return slighted(sim, person, nation) ? null : 'ROOT_NOT_SLIGHTED';
}

export function found(sim: Sim, person: Person, aim: RootAim): void {
  const root: Root = { nation: person.nation!, leader: person.id, aim, members: [person.id], since: sim.w.month, exposure: 0 };
  list(sim).push(root);
  if (sim.isPlayer(person)) delete sim.w.rootOffer;
  if (insider(sim, root)) sim.emit('root_founded', [person.id], { aim }, 3);
}

function join(sim: Sim, root: Root, person: Person): void {
  root.members.push(person.id);
  sim.relate(person.id, root.leader, { trust: 500 });
  sim.relate(root.leader, person.id, { trust: 500 });
  if (insider(sim, root)) sim.emit('root_joined', [person.id, root.leader], {}, show(sim, person));
}

function dissolve(sim: Sim, root: Root): void {
  if (insider(sim, root)) sim.emit('root_disbanded', [root.leader], {}, 3);
  sim.w.roots = list(sim).filter((item) => item !== root);
  (sim.w.rootCooldown ??= {})[root.nation] = sim.w.month + ROOT.cooldown;
}

/** 查实：全员上叛忍榜，根散掉。 */
function purge(sim: Sim, root: Root): void {
  const members = root.members.map((id) => sim.person(id)).filter((person) => person.died === null && person.nation === root.nation);
  const nation = nationOf(sim, root.nation);
  sim.emit('root_exposed', members.map((item) => item.id), { nation: nation.name }, show(sim, ...members));
  sim.w.roots = list(sim).filter((item) => item !== root);
  (sim.w.rootCooldown ??= {})[root.nation] = sim.w.month + ROOT.cooldown;
  for (const person of members) {
    if (atLarge(sim, person.id)) continue;
    declare(sim, person, 'plot');
  }
}

function raise(sim: Sim, root: Root, amount: number): void {
  root.exposure = Math.min(100, root.exposure + amount);
  if (root.exposure >= 100 && list(sim).includes(root)) purge(sim, root);
}

/** 人生事件改根的暴露值；到一百照常查实。 */
export function shiftExposure(sim: Sim, root: Root, amount: number): void {
  if (amount === 0) return;
  if (amount < 0) {
    root.exposure = Math.max(0, root.exposure + amount);
    return;
  }
  raise(sim, root, amount);
}

/** 招人的把握：和首领亲近、信不过某影、野心大的人更肯来。 */
export function recruitOdds(sim: Sim, root: Root, person: Person): number {
  const ruler = nationOf(sim, root.nation).ruler;
  const toKage = ruler === null ? 0 : sim.relation(person.id, ruler).trust;
  return clamp(3000 + Math.floor((sim.relation(person.id, root.leader).trust - toKage) / 2) + Math.floor((person.temper.ambition - 5000) / 2), 500, 9000);
}

export function recruitProblem(sim: Sim, actor: Person, other: Person): string | null {
  const root = rootOf(sim, actor.id);
  if (root === undefined || root.leader !== actor.id) return 'ROOT_NOT_LEADER';
  const problem = unfit(sim, other, root.nation);
  if (problem !== null) return problem;
  if (root.members.length >= ROOT.cap) return 'ROOT_FULL';
  if (actor.loc !== other.loc || !free(sim, other)) return 'PARTNER_UNAVAILABLE';
  return sim.acted(`root/${actor.id}`) ? 'ALREADY_ACTED' : null;
}

export function recruit(sim: Sim, actor: Person, other: Person): void {
  const root = rootOf(sim, actor.id)!;
  sim.markActed(`root/${actor.id}`);
  if (sim.chance('root', recruitOdds(sim, root, other))) {
    join(sim, root, other);
    raise(sim, root, ROOT.exposure.recruit);
  } else {
    sim.emit('root_refused', [other.id, actor.id], {}, show(sim, actor));
    raise(sim, root, ROOT.exposure.refused);
  }
}

export const offerFor = (sim: Sim, person: Person): NonNullable<World['rootOffer']> | undefined => {
  const offer = sim.w.rootOffer;
  return offer !== undefined && offer.person === person.id && offer.nation === person.nation && rootIn(sim, offer.nation) !== undefined && rootOf(sim, person.id) === undefined ? offer : undefined;
};

export type RootAnswer = 'join' | 'refuse' | 'inform';

export function answer(sim: Sim, person: Person, reply: RootAnswer): void {
  const root = rootIn(sim, sim.w.rootOffer!.nation)!;
  delete sim.w.rootOffer;
  if (reply === 'join') join(sim, root, person);
  else if (reply === 'inform') inform(sim, person, root);
}

/** 向某影告发。内应告发仍留在根里，清剿时一并认出不算在内。 */
function inform(sim: Sim, person: Person, root: Root): void {
  const ruler = nationOf(sim, root.nation).ruler;
  root.members = root.members.filter((id) => id !== person.id);
  if (ruler !== null) sim.relate(ruler, person.id, { trust: 1500 });
  sim.relate(root.leader, person.id, { rivalry: 4000, trust: -4000 });
  sim.emit('root_informed', [person.id], { nation: nationOf(sim, root.nation).name }, show(sim, person));
  raise(sim, root, ROOT.exposure.inform);
}

export function informProblem(sim: Sim, person: Person): string | null {
  const root = rootOf(sim, person.id);
  if (root === undefined) return 'ROOT_NOT_MEMBER';
  if (root.leader === person.id) return 'ROOT_LEADER_CANNOT';
  return nationOf(sim, root.nation).ruler === null ? 'KAGE_VACANT' : null;
}
export const informOn = (sim: Sim, person: Person): void => inform(sim, person, rootOf(sim, person.id)!);

export const quitProblem = (sim: Sim, person: Person): string | null => (rootOf(sim, person.id) === undefined ? 'ROOT_NOT_MEMBER' : null);
/** 首领退出就散伙。 */
export function quit(sim: Sim, person: Person): void {
  const root = rootOf(sim, person.id)!;
  if (root.leader === person.id) return dissolve(sim, root);
  root.members = root.members.filter((id) => id !== person.id);
  sim.relate(root.leader, person.id, { trust: -1000 });
  sim.emit('root_left', [person.id], {}, show(sim, person));
}

// ---------- 动手 ----------

/** 暗杀的目标：图谋影位的根对付某影和他的支持者，护村的根对付别国要人。 */
export function targets(sim: Sim, root: Root): Person[] {
  const nation = nationOf(sim, root.nation);
  const holders = new Set([...sim.w.offices.map((item) => item.holder), ...sim.w.nations.map((item) => item.ruler)]);
  const able = (person: Person): boolean => free(sim, person) && !sim.isPlayer(person) && !root.members.includes(person.id);
  if (root.aim === 'guard') return sim.living.filter((person) => able(person) && person.nation !== null && person.nation !== root.nation && holders.has(person.id)).sort(byCraft);
  return sim.living.filter((person) => able(person) && person.nation === root.nation && (person.id === nation.ruler || kageStanding(sim, nation, person).eligible))
    .sort((a, b) => Number(b.id === nation.ruler) - Number(a.id === nation.ruler) || byCraft(a, b));
}

/** 影位空出来就按现有规矩推举；首领评分够高自然当选。 */
function afterKill(sim: Sim, root: Root, victim: Person): void {
  const nation = nationOf(sim, root.nation);
  if (nation.ruler !== victim.id) return;
  seatKage(sim, nation);
  if (nation.ruler === root.leader) crowned(sim, root);
}

function crowned(sim: Sim, root: Root): void {
  for (const id of root.members) if (id !== root.leader && sim.person(id).died === null) sim.relate(root.leader, id, { trust: 1500 });
  dissolve(sim, root);
}

function kill(sim: Sim, root: Root, agent: Person, victim: Person, power: (person: Person) => number): void {
  const done = strike(sim, agent, victim, power, 'root');
  if (done) sim.emit('anbu_strike', [victim.id], {}, show(sim, victim));
  if (!list(sim).includes(root)) return;
  raise(sim, root, done ? ROOT.exposure.hit : ROOT.exposure.miss);
  if (done && list(sim).includes(root) && sim.person(root.leader).died === null) afterKill(sim, root, victim);
}

export function assassinateProblem(sim: Sim, actor: Person, targetId: number): string | null {
  const root = rootOf(sim, actor.id);
  if (root === undefined || root.leader !== actor.id) return 'ROOT_NOT_LEADER';
  const target = sim.w.people[targetId];
  if (target === undefined || !targets(sim, root).includes(target)) return 'ANBU_TARGET_GONE';
  if (target.loc !== actor.loc) return 'NOT_HERE';
  if (!idle(actor)) return 'CHARACTER_BUSY';
  if (sim.acted(`root/${actor.id}`)) return 'ALREADY_ACTED';
  return fighterProblem(sim, actor, 'hostile') ?? fighterProblem(sim, target, 'hostile');
}

export function assassinate(sim: Sim, actor: Person, targetId: number, power: (person: Person) => number): void {
  sim.markActed(`root/${actor.id}`);
  kill(sim, rootOf(sim, actor.id)!, actor, sim.person(targetId), power);
}

/** 发难时两边能到场的人。首领必须能动手。 */
export function sides(sim: Sim, root: Root): { ours: Person[]; theirs: Person[] } {
  const nation = nationOf(sim, root.nation);
  const able = (person: Person): boolean => free(sim, person) && fighterProblem(sim, person, 'hostile') === null;
  const ours = root.members.map((id) => sim.person(id)).filter(able);
  const guards = unitOf(sim, root.nation).map((item) => sim.person(item.person)).filter((person) => !root.members.includes(person.id) && able(person));
  const kage = nation.ruler === null ? [] : [sim.person(nation.ruler)].filter(able);
  return { ours, theirs: [...kage, ...guards] };
}

export function coupProblem(sim: Sim, actor: Person): string | null {
  const root = rootOf(sim, actor.id);
  if (root === undefined || root.leader !== actor.id) return 'ROOT_NOT_LEADER';
  if (root.aim !== 'seize') return 'ROOT_GUARD_ONLY';
  const nation = nationOf(sim, root.nation);
  if (nation.ruler === null) return 'KAGE_VACANT';
  if (actor.loc !== sim.settlement(nation.capital).province) return 'NOT_HERE';
  if (!idle(actor)) return 'CHARACTER_BUSY';
  const { ours } = sides(sim, root);
  if (!ours.includes(actor)) return fighterProblem(sim, actor, 'hostile') ?? 'CHARACTER_BUSY';
  if (ours.length < ROOT.coupMembers) return 'ROOT_TOO_FEW';
  return actor.energy < BOUT.energy ? 'INSUFFICIENT_ENERGY' : null;
}

/** 硬政变：打赢且首领还站着就夺位，否则全员上榜。 */
export function coup(sim: Sim, actor: Person, power: (person: Person) => number): void {
  // 体力只管受控角色：旁人的根每月自行起事，体力不够也扣会扣成负数。
  if (sim.isPlayer(actor)) actor.energy -= BOUT.energy;
  const root = rootOf(sim, actor.id)!;
  const nation = nationOf(sim, root.nation);
  const old = nation.ruler!;
  const { ours, theirs } = sides(sim, root);
  const won = theirs.length === 0
    || resolveCombat(sim, { mode: 'hostile', objective: 'defeat', sides: [ours.map((item) => item.id), theirs.map((item) => item.id)], orders: ours.some((item) => sim.isPlayer(item)) ? { [sim.w.player.id!]: sim.w.player.orders } : {} }, power) === 'win';
  const leader = sim.person(root.leader);
  const success = won && leader.died === null && leader.captive === null;
  sim.emit('root_coup', [root.leader, old], { nation: nation.name, title: kageTitle(sim, nation), success }, 3);
  if (!success) return purge(sim, root);
  nation.ruler = root.leader;
  nation.legitimacy = Math.max(0, nation.legitimacy - ROOT.legitimacy);
  crowned(sim, root);
}

// ---------- 某影查根 ----------

export function probeProblem(sim: Sim, actor: Person, agent: number): string | null {
  const nation = sim.w.nations.find((item) => item.ruler === actor.id);
  if (nation === undefined) return 'ANBU_NOT_KAGE';
  if (memberOf(sim, agent)?.nation !== nation.id) return 'ANBU_NOT_MEMBER';
  if (!free(sim, sim.person(agent))) return 'PARTNER_UNAVAILABLE';
  return sim.acted(`anbu/${agent}`) ? 'ALREADY_ACTED' : null;
}

/** 查到没查到只有本国有根时才有分别；内应在暗部里会帮着遮掩。 */
export function probe(sim: Sim, actor: Person, agent: number): void {
  sim.markActed(`anbu/${agent}`);
  const nation = sim.w.nations.find((item) => item.ruler === actor.id)!;
  const root = rootIn(sim, nation.id);
  const found = root !== undefined && !root.members.includes(agent) && sim.chance('root', ROOT.probeOdds);
  sim.emit('root_probe', [agent], { found, exposure: found ? Math.min(100, root.exposure + ROOT.exposure.probe) : 0 }, show(sim, actor));
  if (found) raise(sim, root, ROOT.exposure.probe);
}

// ---------- 每月 ----------

/** 离开本国或上了叛忍榜的人出根；首领不在了、当上某影或国家没了就散伙。换归属的当场调用。 */
export function dropStrays(sim: Sim): void {
  for (const root of [...(sim.w.roots ?? [])]) {
    const nation = sim.w.nations.find((item) => item.id === root.nation);
    root.members = root.members.filter((id) => {
      const person = sim.person(id);
      return person.died === null && person.nation === root.nation && !atLarge(sim, id) && nation?.ruler !== id;
    });
    // 首领当上了某影，也算了结。
    if (nation === undefined || !root.members.includes(root.leader)) dissolve(sim, root);
  }
}

function prune(sim: Sim): void {
  dropStrays(sim);
  for (const root of list(sim)) root.exposure = Math.max(0, root.exposure - ROOT.decay);
  for (const [nation, until] of Object.entries(sim.w.rootCooldown ?? {})) if (sim.w.month >= until) delete sim.w.rootCooldown![nation];
  const offer = sim.w.rootOffer;
  if (offer !== undefined && (offer.person !== sim.w.player.id || sim.w.month > offer.expires || rootIn(sim, offer.nation) === undefined)) delete sim.w.rootOffer;
}

/** 旁人起根：上忍里失意又有想法的人。 */
function foundings(sim: Sim): void {
  for (const nation of sim.w.nations) {
    if (nation.ruler === null || rootIn(sim, nation.id) !== undefined || (sim.w.rootCooldown?.[nation.id] ?? 0) > sim.w.month) continue;
    if (!sim.chance('root', ROOT.foundBP)) continue;
    const [leader] = sim.living.filter((person) => !sim.isPlayer(person) && person.ninja >= ROOT.rank && free(sim, person) && unfit(sim, person, nation.id) === null
      // 旁人里没被某影当成自己人的，就算不受信任。
      && (sim.relation(nation.ruler!, person.id).trust <= 0 || slighted(sim, person, nation))).sort(byCraft);
    if (leader !== undefined) found(sim, leader, aimOf(leader));
  }
}

function lives(sim: Sim, power: (person: Person) => number): void {
  for (const root of [...list(sim)]) {
    const leader = sim.person(root.leader);
    if (sim.isPlayer(leader) || !free(sim, leader)) continue;
    if (root.members.length < ROOT.cap && sim.chance('root', ROOT.recruitBP)) {
      const pool = sim.living.filter((person) => !sim.isPlayer(person) && free(sim, person) && unfit(sim, person, root.nation) === null).sort(byCraft).slice(0, 12);
      if (pool.length > 0) {
        const other = sim.pick('root', pool);
        if (sim.chance('root', recruitOdds(sim, root, other))) {
          join(sim, root, other);
          raise(sim, root, ROOT.exposure.recruit);
        }
      }
    }
    if (!list(sim).includes(root)) continue;
    if (root.aim === 'seize' && sim.w.lastEncounter !== sim.w.month) {
      const { ours, theirs } = sides(sim, root);
      const total = (people: Person[]): number => people.reduce((sum, item) => sum + craft(item), 0);
      // 受控角色是某影或同党时也照样发难；是某影时被打上门，算在这一场里。
      if (ours.includes(leader) && ours.length >= ROOT.coupMembers && total(ours) * 100 >= total(theirs) * ROOT.coupEdge && sim.chance('root', ROOT.coupBP)) {
        coup(sim, leader, power);
        continue;
      }
    }
    if (root.exposure < 60 && sim.w.lastEncounter !== sim.w.month && sim.chance('root', ROOT.opBP) && fighterProblem(sim, leader, 'hostile') === null) {
      const [target] = targets(sim, root).filter((person) => fighterProblem(sim, person, 'hostile') === null);
      // 图谋影位而实力不够时走这一路：除掉某影或对手，再靠推举。
      if (target !== undefined) kill(sim, root, leader, target, power);
    }
  }
}

function probes(sim: Sim): void {
  for (const nation of sim.w.nations) {
    const root = rootIn(sim, nation.id);
    if (root === undefined || nation.ruler === null) continue;
    // 受控角色当某影并亲自下令时不自动查。
    if (sim.w.anbu?.direct === true && nation.ruler === sim.w.player.id) continue;
    const hands = unitOf(sim, nation.id).filter((item) => !root.members.includes(item.person) && item.person !== sim.w.player.id);
    if (hands.length > 0 && sim.chance('root', ROOT.probeBP) && sim.chance('root', ROOT.probeOdds)) raise(sim, root, ROOT.exposure.probe);
  }
}

function approach(sim: Sim): void {
  if (sim.w.player.id === null || sim.w.rootOffer !== undefined) return;
  const me = sim.person(sim.w.player.id);
  const root = rootIn(sim, me.nation);
  if (root === undefined || rootOf(sim, me.id) !== undefined || !free(sim, me) || unfit(sim, me, root.nation) !== null || root.members.length >= ROOT.cap) return;
  if (!sim.chance('root', ROOT.offerBP)) return;
  sim.w.rootOffer = { person: me.id, nation: root.nation, expires: sim.w.month + 1 };
  sim.emit('root_offer', [me.id, root.leader], {}, 3);
}

/** 和暗部一样，史前也运转；找上受控角色的事开局以后才有。 */
export function rootMonth(sim: Sim, power: (person: Person) => number, prehistory = false): void {
  prune(sim);
  foundings(sim);
  lives(sim, power);
  probes(sim);
  if (!prehistory) approach(sim);
}
