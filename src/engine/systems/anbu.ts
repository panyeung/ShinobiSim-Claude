/** 暗部第一期。见 docs/ANBU.md。系数都在这里；随机只用 anbu 这一条流（交手本身仍在 combat 里）。 */
import { move } from './treasury';
import { ADULT, effective, idle, masteryBP, present, type Sim } from '../sim';
import { COMBAT_SKILLS, type AnbuKind, type AnbuMember, type AnbuMission, type AnbuState, type Nation, type Person } from '../types';
import { clamp } from '../util';
import { fighterProblem, resolveCombat, runCombat } from './combat';
import { childrenOf, partnerOf } from './family';
import { addInjury } from './health';
import { resolveDeaths } from './death';
import { atLarge } from './rogue';
import { warOf } from './civics';

export const ANBU = {
  /** 每国最多几人；旁人只补到这么多，留出空位。 */
  cap: 6,
  npcFill: 4,
  npcJoinBP: 2000,
  /** 忍者等级与年龄的门槛；旁人另看忠心。 */
  rank: 2,
  age: 216,
  loyalty: 6000,
  /** 考核落选后多久能再报名。 */
  retry: 12,
  /** 邀请：上忍且某影信任够高，有缺额时每月的可能。 */
  inviteTrust: 2000,
  inviteBP: 500,
  /** 密令：没有在手的密令时每月下达的可能与期限。 */
  orderBP: 3333,
  orderMonths: 3,
  refusalTrust: 500,
  refusals: 3,
  refusalWindow: 12,
  board: 2,
  energy: 200,
  pay: { kill: 20, hunt: 10, spy: 10, guard: 4 },
  successTrust: 300,
  /** 暴露值：到 suspect 有人起疑，到 100 公开。每月回落。 */
  suspect: 60,
  decay: 2,
  exposure: { kill: 20, killFail: 35, hunt: 5, huntFail: 10, spy: 10, spyFail: 25 },
  /** 旁人队员每月出任务的可能。 */
  npcMissionBP: 800,
} as const;

export const ANBU_KIND: Record<AnbuKind, string> = { kill: '暗杀', hunt: '追捕叛忍', guard: '护卫某影', spy: '刺探' };

const state = (sim: Sim): AnbuState => (sim.w.anbu ??= { members: [], exposed: [], captains: {} });
export const memberOf = (sim: Sim, id: number): AnbuMember | undefined => sim.w.anbu?.members.find((item) => item.person === id);
export const unitOf = (sim: Sim, nation: string): AnbuMember[] => sim.w.anbu?.members.filter((item) => item.nation === nation) ?? [];
const craft = (person: Person): number => masteryBP(Math.max(...COMBAT_SKILLS.map((skill) => person.skills[skill])));
const byCraft = (a: Person, b: Person): number => craft(b) - craft(a) || a.id - b.id;
const nationOf = (sim: Sim, id: string | null): Nation | undefined => sim.w.nations.find((item) => item.id === id);
export const ruledBy = (sim: Sim, id: number): Nation | undefined => sim.w.nations.find((item) => item.ruler === id);
const show = (sim: Sim, ...people: Person[]): 2 | 3 => (people.some((person) => sim.isPlayer(person)) ? 3 : 2);
/** 受控角色看得到这一支暗部的内情：自己在队里，或自己是这一国的某影。 */
export const insider = (sim: Sim, nation: string): boolean => {
  const me = sim.w.player.id;
  return me !== null && (memberOf(sim, me)?.nation === nation || nationOf(sim, nation)?.ruler === me);
};

export function captainOf(sim: Sim, nation: string): Person | undefined {
  const unit = unitOf(sim, nation).map((item) => sim.person(item.person));
  const named = sim.w.anbu?.captains[nation];
  return unit.find((item) => item.id === named) ?? [...unit].sort(byCraft)[0];
}

/** 不论怎么进队都要满足的条件。 */
function unfit(sim: Sim, person: Person): string | null {
  if (person.nation === null) return 'NO_NATION';
  if (memberOf(sim, person.id) !== undefined) return 'ANBU_ALREADY';
  if (sim.w.anbu?.exposed.includes(person.id)) return 'ANBU_EXPOSED_PAST';
  if (atLarge(sim, person.id)) return 'ALREADY_ROGUE';
  if (ruledBy(sim, person.id) !== undefined) return 'RULER_CANNOT';
  if (person.ninja < ANBU.rank) return 'NINJA_RANK_TOO_LOW';
  if (sim.age(person) < ANBU.age) return 'TOO_YOUNG';
  return unitOf(sim, person.nation).length >= ANBU.cap ? 'ANBU_FULL' : null;
}

function enlist(sim: Sim, person: Person): void {
  state(sim).members.push({ person: person.id, nation: person.nation!, since: sim.w.month, exposure: 0, refusals: [] });
  if (sim.isPlayer(person)) delete state(sim).offer;
  if (insider(sim, person.nation!)) sim.emit('anbu_joined', [person.id], { nation: nationOf(sim, person.nation)!.name }, show(sim, person));
}

/** 离队。密令和密令簿跟着作废。 */
function discharge(sim: Sim, member: AnbuMember, why: 'quit' | 'dismissed' | 'expelled' | 'gone'): void {
  const anbu = state(sim);
  const person = sim.person(member.person);
  const known = insider(sim, member.nation);
  anbu.members = anbu.members.filter((item) => item !== member);
  if (anbu.captains[member.nation] === member.person) delete anbu.captains[member.nation];
  if (anbu.order?.person === member.person) delete anbu.order;
  if (anbu.board?.person === member.person) delete anbu.board;
  if (person.died === null && known) sim.emit('anbu_left', [person.id], { why }, show(sim, person));
}

export function applyProblem(sim: Sim, person: Person): string | null {
  const problem = unfit(sim, person);
  if (problem !== null) return problem;
  const ruler = nationOf(sim, person.nation)?.ruler;
  if (ruler == null) return 'KAGE_VACANT';
  if (sim.relation(ruler, person.id).trust < 0) return 'ANBU_DISTRUSTED';
  const retry = sim.w.anbu?.retry;
  if (retry?.person === person.id && sim.w.month < retry.month) return 'ANBU_RETRY';
  return !idle(person) ? 'CHARACTER_BUSY' : fighterProblem(sim, person, 'sparring');
}

/** 考核：和队长过手，撑到最后没倒就收。队里没人时直接收。 */
export function apply(sim: Sim, person: Person, power: (person: Person) => number): void {
  const examiner = captainOf(sim, person.nation!);
  let passed = true;
  if (examiner !== undefined && fighterProblem(sim, examiner, 'sparring') === null) {
    const trial = runCombat(sim, { mode: 'sparring', objective: 'defeat', sides: [[person.id], [examiner.id]], orders: sim.isPlayer(person) ? { [person.id]: sim.w.player.orders } : {} }, power);
    passed = !trial.down.includes(person.id);
  }
  sim.emit('anbu_trial', [person.id], { passed }, show(sim, person));
  if (passed) enlist(sim, person);
  else state(sim).retry = { person: person.id, month: sim.w.month + ANBU.retry };
}

export function offerOf(sim: Sim, person: Person): NonNullable<AnbuState['offer']> | undefined {
  const offer = sim.w.anbu?.offer;
  return offer !== undefined && offer.person === person.id && offer.nation === person.nation && unfit(sim, person) === null ? offer : undefined;
}

export function answerInvite(sim: Sim, person: Person, accept: boolean): void {
  delete state(sim).offer;
  if (accept) enlist(sim, person);
}

// ---------- 任务 ----------

const reachable = (sim: Sim, person: Person): boolean => person.died === null && person.captive === null && present(person) && sim.age(person) >= ADULT;

/** 这个目标对这一支暗部是否还算数。kage 为真时是某影亲自下令，别国任何忍者或主事都能点。 */
export function targetFits(sim: Sim, nation: string, kind: AnbuKind, target: Person): boolean {
  if (!reachable(sim, target)) return false;
  if (kind === 'guard') return nationOf(sim, nation)?.ruler === target.id;
  if (kind === 'hunt') return atLarge(sim, target.id) && sim.w.rogues.some((item) => item.person === target.id && item.from === nation);
  if (target.nation === null || target.nation === nation || sim.isPlayer(target)) return false;
  return target.ninja >= ANBU.rank || sim.w.offices.some((office) => office.holder === target.id) || ruledBy(sim, target.id) !== undefined;
}

/** 某种任务眼下值得点名的目标。 */
export function targets(sim: Sim, nation: string, kind: AnbuKind): Person[] {
  if (kind === 'guard') {
    const ruler = nationOf(sim, nation)?.ruler;
    return ruler != null && targetFits(sim, nation, kind, sim.person(ruler)) ? [sim.person(ruler)] : [];
  }
  if (kind === 'hunt') return sim.w.rogues.map((item) => sim.person(item.person)).filter((person) => targetFits(sim, nation, kind, person));
  const holders = new Set([...sim.w.offices.map((item) => item.holder), ...sim.w.nations.map((item) => item.ruler)]);
  const war = warOf(sim, nation);
  const enemy = war === undefined ? null : war.aggressor === nation ? war.defender : war.aggressor;
  return sim.living.filter((person) => (holders.has(person.id) || (person.nation === enemy && person.ninja >= ANBU.rank)) && targetFits(sim, nation, kind, person))
    // 交战国的排在前面。
    .sort((a, b) => Number(b.nation === enemy) - Number(a.nation === enemy) || byCraft(a, b));
}

/** 一桩可以派给这名队员的任务；没有合适的目标返回 null。 */
function draft(sim: Sim, member: AnbuMember, taken: readonly AnbuMission[]): AnbuMission | null {
  const options: AnbuMission[] = [];
  for (const kind of ['hunt', 'kill', 'spy', 'guard'] as const) {
    const found = targets(sim, member.nation, kind).filter((person) => person.id !== member.person && !taken.some((item) => item.kind === kind && item.target === person.id)).slice(0, 4);
    if (found.length > 0) options.push({ kind, target: sim.pick('anbu', found).id });
  }
  return options.length === 0 ? null : sim.pick('anbu', options);
}

const injure = (sim: Sim, person: Person, level: 1 | 2): void => addInjury(sim, person, { area: sim.pick('anbu', ['head', 'torso', 'arm', 'leg'] as const), level, months: 2 * level });

/** 暗杀：被察觉就成一对一的恶斗，没察觉则一击定生死。 */
export function strike(sim: Sim, killer: Person, victim: Person, power: (person: Person) => number, stream = 'anbu'): boolean {
  const noticed = sim.chance(stream, clamp(2500 + Math.floor((effective(victim, 'foc') - effective(killer, 'foc')) / 2), 800, 6000));
  if (noticed) {
    resolveCombat(sim, { mode: 'hostile', objective: 'defeat', sides: [[killer.id], [victim.id]], orders: sim.isPlayer(killer) ? { [killer.id]: sim.w.player.orders } : {} }, power);
    return victim.died !== null || victim.captive?.by === killer.id;
  }
  if (!sim.chance(stream, clamp(5000 + Math.floor((craft(killer) - craft(victim)) / 2), 2000, 7500))) {
    addInjury(sim, victim, { area: sim.pick(stream, ['head', 'torso', 'arm', 'leg'] as const), level: 2, months: 4 });
    return false;
  }
  resolveDeaths(sim, [{ person: victim, cause: 'combat' }]);
  return true;
}

export const spyOdds = (agent: Person, target: Person): number => clamp(6000 + Math.floor((craft(agent) - 5000) / 2) + Math.floor((effective(agent, 'foc') - effective(target, 'foc')) / 2), 2000, 9000);

/** 执行一桩任务。旁人出任务不看地点；受控角色的地点要求在命令检查里。 */
function carryOut(sim: Sim, member: AnbuMember, mission: AnbuMission, power: (person: Person) => number): void {
  const agent = sim.person(member.person);
  const target = sim.person(mission.target);
  const nation = nationOf(sim, member.nation)!;
  const foreign = target.nation;
  const known = insider(sim, member.nation);
  sim.markActed(`anbu/${agent.id}`);
  let success = true;
  let risk = 0;
  if (mission.kind === 'kill') {
    success = strike(sim, agent, target, power);
    risk = success ? ANBU.exposure.kill : ANBU.exposure.killFail;
    if (success) (member.victims ??= []).push(target.id);
    if (!known && success) sim.emit('anbu_strike', [target.id], {}, show(sim, target));
  } else if (mission.kind === 'hunt') {
    resolveCombat(sim, { mode: 'hostile', objective: 'capture', sides: [[agent.id], [target.id]], orders: sim.isPlayer(agent) ? { [agent.id]: sim.w.player.orders } : {} }, power);
    success = target.died !== null || target.captive !== null;
    risk = success ? ANBU.exposure.hunt : ANBU.exposure.huntFail;
  } else if (mission.kind === 'spy') {
    success = sim.chance('anbu', spyOdds(agent, target));
    risk = success ? ANBU.exposure.spy : ANBU.exposure.spyFail;
    if (!success) {
      sim.hurt(agent, 150);
      injure(sim, agent, 1);
    }
  }
  if (agent.died !== null) return;
  let paid = 0;
  if (success) {
    paid = move(nation.purse, agent, ANBU.pay[mission.kind]);
    if (nation.ruler !== null) sim.relate(nation.ruler, agent.id, { trust: ANBU.successTrust });
  }
  if (known) sim.emit('anbu_mission', [agent.id, target.id], { kind: mission.kind, success, paid }, show(sim, agent));
  // 护卫不涨暴露。
  if (risk > 0 && state(sim).members.includes(member)) expose(sim, member, risk, foreign);
}

function expose(sim: Sim, member: AnbuMember, amount: number, foreign: string | null): void {
  const before = member.exposure;
  member.exposure = Math.min(100, before + amount);
  const agent = sim.person(member.person);
  if (member.exposure < 100) {
    if (before < ANBU.suspect && member.exposure >= ANBU.suspect && insider(sim, member.nation)) sim.emit('anbu_suspected', [agent.id], {}, show(sim, agent));
    return;
  }
  const anbu = state(sim);
  const home = nationOf(sim, member.nation)!;
  anbu.exposed.push(agent.id);
  sim.emit('anbu_exposed', [agent.id], { nation: home.name }, show(sim, agent));
  for (const id of member.victims ?? []) {
    const victim = sim.person(id);
    const kin = [...childrenOf(sim, id).map((item) => item.id), ...victim.parents, ...[partnerOf(sim, id)].filter((item): item is number => item !== null)];
    for (const other of new Set(kin)) if (sim.person(other).died === null) sim.relate(other, agent.id, { rivalry: 4000, trust: -3000 });
  }
  // 暗杀别国要人的事败露，两国某影结怨。
  const abroad = nationOf(sim, member.victims?.length ? sim.person(member.victims[member.victims.length - 1]).nation : foreign);
  if ((member.victims?.length ?? 0) > 0 && abroad?.ruler != null && abroad.id !== home.id && home.ruler !== null) sim.relate(abroad.ruler, home.ruler, { rivalry: 2000, trust: -2000 });
  discharge(sim, member, 'gone');
}

/** 人生事件改暗部队员的暴露值；到一百照常公开并离队。 */
export function shiftExposure(sim: Sim, member: AnbuMember, amount: number): void {
  if (amount === 0) return;
  if (amount < 0) {
    member.exposure = Math.max(0, member.exposure + amount);
    return;
  }
  expose(sim, member, amount, null);
}

export const missionAt = (sim: Sim, person: Person, slot: number): AnbuMission | undefined => {
  const anbu = sim.w.anbu;
  if (slot < 0) return anbu?.order?.person === person.id ? anbu.order : undefined;
  return anbu?.board?.person === person.id ? anbu.board.missions[slot] : undefined;
};

export function executeProblem(sim: Sim, actor: Person, slot: number): string | null {
  const member = memberOf(sim, actor.id);
  if (member === undefined) return 'ANBU_NOT_MEMBER';
  const mission = missionAt(sim, actor, slot);
  if (mission === undefined) return 'ANBU_NO_MISSION';
  const target = sim.person(mission.target);
  if (!targetFits(sim, member.nation, mission.kind, target)) return 'ANBU_TARGET_GONE';
  if (target.loc !== actor.loc) return 'NOT_HERE';
  if (!idle(actor)) return 'CHARACTER_BUSY';
  if (actor.energy < ANBU.energy) return 'INSUFFICIENT_ENERGY';
  if (sim.acted(`anbu/${actor.id}`)) return 'ALREADY_ACTED';
  return mission.kind === 'kill' || mission.kind === 'hunt' ? fighterProblem(sim, actor, 'hostile') ?? fighterProblem(sim, target, 'hostile') : null;
}

export function execute(sim: Sim, actor: Person, slot: number, power: (person: Person) => number): void {
  const member = memberOf(sim, actor.id)!;
  const mission = { ...missionAt(sim, actor, slot)! };
  const anbu = state(sim);
  if (slot < 0) delete anbu.order;
  else anbu.board!.missions.splice(slot, 1);
  actor.energy -= ANBU.energy;
  carryOut(sim, member, mission, power);
}

/** 拒绝一次密令：某影记一笔，一年内三次逐出。 */
function refused(sim: Sim, member: AnbuMember): void {
  const anbu = state(sim);
  delete anbu.order;
  const ruler = nationOf(sim, member.nation)?.ruler;
  if (ruler != null) sim.relate(ruler, member.person, { trust: -ANBU.refusalTrust });
  member.refusals = [...member.refusals.filter((month) => sim.w.month - month < ANBU.refusalWindow), sim.w.month];
  const person = sim.person(member.person);
  sim.emit('anbu_refused', [person.id], { count: member.refusals.length }, show(sim, person));
  if (member.refusals.length >= ANBU.refusals) discharge(sim, member, 'expelled');
}

export const refuseProblem = (sim: Sim, actor: Person): string | null => (memberOf(sim, actor.id) === undefined ? 'ANBU_NOT_MEMBER' : sim.w.anbu?.order?.person !== actor.id ? 'ANBU_NO_MISSION' : null);
export const refuse = (sim: Sim, actor: Person): void => refused(sim, memberOf(sim, actor.id)!);

export const quitProblem = (sim: Sim, actor: Person): string | null => (memberOf(sim, actor.id) === undefined ? 'ANBU_NOT_MEMBER' : null);
export function quit(sim: Sim, actor: Person): void {
  const member = memberOf(sim, actor.id)!;
  const ruler = nationOf(sim, member.nation)?.ruler;
  if (ruler != null) sim.relate(ruler, actor.id, { trust: -ANBU.refusalTrust });
  discharge(sim, member, 'quit');
}

// ---------- 某影 ----------

export function recruitProblem(sim: Sim, actor: Person, other: Person): string | null {
  const nation = ruledBy(sim, actor.id);
  if (nation === undefined) return 'ANBU_NOT_KAGE';
  if (other.nation !== nation.id || other.died !== null || other.captive !== null || sim.isPlayer(other)) return 'PARTNER_UNAVAILABLE';
  return unfit(sim, other);
}
export const recruit = (sim: Sim, _actor: Person, other: Person): void => enlist(sim, other);

export function ownMemberProblem(sim: Sim, actor: Person, id: number): string | null {
  const nation = ruledBy(sim, actor.id);
  if (nation === undefined) return 'ANBU_NOT_KAGE';
  return memberOf(sim, id)?.nation === nation.id ? null : 'ANBU_NOT_MEMBER';
}
export const dismiss = (sim: Sim, id: number): void => discharge(sim, memberOf(sim, id)!, 'dismissed');
export function appoint(sim: Sim, actor: Person, id: number): void {
  state(sim).captains[ruledBy(sim, actor.id)!.id] = id;
}
export function setDirect(sim: Sim, on: boolean): void {
  if (on) state(sim).direct = true;
  else delete state(sim).direct;
}

export function sendProblem(sim: Sim, actor: Person, id: number, kind: AnbuKind, targetId: number): string | null {
  const problem = ownMemberProblem(sim, actor, id);
  if (problem !== null) return problem;
  const agent = sim.person(id);
  const target = sim.w.people[targetId];
  const nation = ruledBy(sim, actor.id)!;
  if (target === undefined || targetId === id || !targetFits(sim, nation.id, kind, target)) return 'ANBU_TARGET_GONE';
  if (!reachable(sim, agent)) return 'PARTNER_UNAVAILABLE';
  if (sim.acted(`anbu/${id}`)) return 'ALREADY_ACTED';
  return kind === 'kill' || kind === 'hunt' ? fighterProblem(sim, agent, 'hostile') ?? fighterProblem(sim, target, 'hostile') : null;
}
export const send = (sim: Sim, id: number, kind: AnbuKind, target: number, power: (person: Person) => number): void => carryOut(sim, memberOf(sim, id)!, { kind, target }, power);

// ---------- 每月 ----------

/** 身死、换了归属、叛逃、当上某影或国家没了的人离队。换归属的当场调用，不等到下个月。 */
export function dropStrays(sim: Sim): void {
  for (const member of [...(sim.w.anbu?.members ?? [])]) {
    const person = sim.person(member.person);
    if (person.died !== null || person.nation !== member.nation || nationOf(sim, member.nation) === undefined || atLarge(sim, person.id) || ruledBy(sim, person.id) !== undefined) discharge(sim, member, 'gone');
  }
}

function prune(sim: Sim): void {
  const anbu = state(sim);
  dropStrays(sim);
  for (const member of anbu.members) member.exposure = Math.max(0, member.exposure - ANBU.decay);
  for (const nation of Object.keys(anbu.captains)) if (nationOf(sim, nation) === undefined) delete anbu.captains[nation];
  const me = sim.w.player.id;
  if (anbu.order !== undefined && anbu.order.person !== me) delete anbu.order;
  if (anbu.board !== undefined && anbu.board.person !== me) delete anbu.board;
  if (anbu.offer !== undefined && (anbu.offer.person !== me || sim.w.month > anbu.offer.expires)) delete anbu.offer;
  if (anbu.retry !== undefined && (anbu.retry.person !== me || sim.w.month >= anbu.retry.month)) delete anbu.retry;
}

/** 旁人补缺，队员照队长的安排做事。受控角色当某影并亲自下令时，这一国不自动做。 */
function units(sim: Sim, power: (person: Person) => number): void {
  for (const nation of sim.w.nations) {
    if (nation.ruler === null) continue;
    if (sim.w.anbu?.direct === true && nation.ruler === sim.w.player.id) continue;
    if (unitOf(sim, nation.id).length < ANBU.npcFill && sim.chance('anbu', ANBU.npcJoinBP)) {
      const [best] = sim.living.filter((person) => person.nation === nation.id && !sim.isPlayer(person) && person.captive === null && sim.age(person) < 600 && person.temper.loyalty >= ANBU.loyalty
        && unfit(sim, person) === null && !sim.w.offices.some((office) => office.holder === person.id)).sort(byCraft);
      if (best !== undefined) enlist(sim, best);
    }
    for (const member of unitOf(sim, nation.id)) {
      const agent = sim.person(member.person);
      // 暴露得厉害时歇着。
      if (sim.isPlayer(agent) || !reachable(sim, agent) || agent.activity !== null || member.exposure >= ANBU.suspect || !sim.chance('anbu', ANBU.npcMissionBP)) continue;
      const mission = draft(sim, member, []);
      if (mission === null) continue;
      const target = sim.person(mission.target);
      // 旁人只在打仗时动手暗杀；要交手的任务和决斗、追捕共用每月一场。
      if (mission.kind === 'kill' && warOf(sim, nation.id) === undefined) continue;
      if ((mission.kind === 'kill' || mission.kind === 'hunt') && (sim.w.lastEncounter === sim.w.month || fighterProblem(sim, agent, 'hostile') !== null || fighterProblem(sim, target, 'hostile') !== null)) continue;
      carryOut(sim, member, mission, power);
    }
  }
}

function playerMonth(sim: Sim): void {
  if (sim.w.player.id === null) return;
  const anbu = state(sim);
  const me = sim.person(sim.w.player.id);
  if (me.died !== null) return;
  const member = memberOf(sim, me.id);
  if (member === undefined) {
    const ruler = nationOf(sim, me.nation)?.ruler;
    if (anbu.offer === undefined && ruler != null && me.ninja >= 3 && me.captive === null && unfit(sim, me) === null && sim.relation(ruler, me.id).trust >= ANBU.inviteTrust && sim.chance('anbu', ANBU.inviteBP)) {
      anbu.offer = { person: me.id, nation: me.nation!, expires: sim.w.month + 1 };
      sim.emit('anbu_invited', [me.id], { nation: nationOf(sim, me.nation)!.name }, 3);
    }
    return;
  }
  if (anbu.order !== undefined && sim.w.month >= anbu.order.expires) {
    // 目标没了不算推辞。
    if (targetFits(sim, member.nation, anbu.order.kind, sim.person(anbu.order.target))) refused(sim, member);
    else delete anbu.order;
    if (memberOf(sim, me.id) === undefined) return;
  }
  const missions: AnbuMission[] = [];
  for (let i = 0; i < ANBU.board; i += 1) {
    const mission = draft(sim, member, missions);
    if (mission !== null) missions.push(mission);
  }
  anbu.board = { person: me.id, missions };
  if (anbu.order === undefined && me.captive === null && sim.chance('anbu', ANBU.orderBP)) {
    const mission = draft(sim, member, missions);
    if (mission === null) return;
    anbu.order = { ...mission, person: me.id, expires: sim.w.month + ANBU.orderMonths };
    sim.emit('anbu_order', [me.id, mission.target], { kind: mission.kind, months: ANBU.orderMonths }, 3);
  }
}

/** 史前也照常运转，开局时各国的暗部已经在；受控角色的邀请和密令从开局以后才有。 */
export function anbuMonth(sim: Sim, power: (person: Person) => number, prehistory = false): void {
  prune(sim);
  units(sim, power);
  if (!prehistory) playerMonth(sim);
}
