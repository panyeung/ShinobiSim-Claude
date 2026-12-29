import { fiveMap } from '../realm';
import { COMBAT_SKILLS, type Beast, type Person, type World } from '../types';
import { effective, idle, masteryBP, present, type Sim } from '../sim';
import { clamp } from '../util';
import { addInjury } from './health';
import { resolveDeaths } from './death';
import { atLarge } from './rogue';
import { childrenOf, partnerOf } from './family';

/**
 * 尾兽与人柱力，见 docs/TAILED.md。尾兽与异兽是两回事：九头，一尾到九尾，尾数越多越强。
 * 打赢野外尾兽后用锁灵印封进人身；从人柱力身上抽出，原宿主死亡。
 */
export const SEAL_ART = 't-beast-seal';

export const BEASTS = [
  { id: 1, name: '盐蜥', look: '白鳞上结着盐霜，伏在地上像一道盐碱滩。' },
  { id: 2, name: '灯鹭', look: '单脚立在水里，喙间含着一团不灭的青火。' },
  { id: 3, name: '苔象', look: '背上长着整片苔林，走过的地方冒出泉眼。' },
  { id: 4, name: '铁鬃豕', look: '鬃毛根根如铁钉，冲撞时山坡都塌一块。' },
  { id: 5, name: '雾蛟', look: '身子藏在雾里，只有五条长尾露在外面扫来扫去。' },
  { id: 6, name: '钟蟾', look: '皮色如旧铜钟，一鼓腹，远近的窗纸一齐震破。' },
  { id: 7, name: '赤羽鸦', look: '展翅遮住半面天，落下的红羽能点着屋顶。' },
  { id: 8, name: '雷角羚', look: '两角之间常年跳着电光，奔跑时只留下一道焦痕。' },
  { id: 9, name: '玄鳞虎', look: '通体黑鳞，九尾各自摆动，低吼时鸟兽都伏在地上。' },
] as const;

export const TAILED = {
  /** 开局两国各封几头。 */
  sealedPerNation: 2, sealedNations: 2,
  /** 驯服度上限与人柱力每月自然增长。 */
  tameMax: 1000, tameOwn: 3, tameNpc: 5,
  tameEnergy: 200,
  /** 宿主身故（非抽取）后，尾兽过多久回到野外。 */
  loose: { min: 6, span: 12 },
  /** 野外尾兽多久换一处地方。 */
  roam: 24,
  /** 暴走。压力过高或带重伤时，按驯服度每月有机会发作（万分比，驯服为零时）。 */
  rampageBP: 400, rampageStress: 700, rampageCombatBP: 3000, rampageRest: 12, rampageVictims: 3,
  /** 某影派人收服野外尾兽：每月机会（万分比），办过一次隔多久再办。 */
  seekBP: 400, seekRest: 36, party: 4,
  /** 某影问到受控角色时的答复期限。 */
  offerMonths: 3,
  /** 主动请缨保留多久。 */
  wishMonths: 36,
  /** 人柱力被俘多久以后，看守一方才会动手抽取（万分比每月）。 */
  extractAfter: 6, extractBP: 1000,
  huntEnergy: 300, huntParty: 4,
  /** 生来就是人柱力的机会（百分之）。 */
  bornPercent: 3,
  hostAge: 192,
} as const;

export const beastName = (id: number): string => `${'一二三四五六七八九'[id - 1]}尾${BEASTS[id - 1].name}`;

export const hasSeal = (sim: Sim): boolean => sim.c.techniques.some((item) => item.id === SEAL_ART);
export const knowsSeal = (person: Person): boolean => person.techniques.includes(SEAL_ART);

const list = (sim: Sim): Beast[] => sim.w.beasts ?? [];
export const hostedBy = (sim: Sim, id: number): Beast | undefined => list(sim).find((item) => item.host === id);
export const wildAt = (sim: Sim, province: string): Beast[] => list(sim).filter((item) => item.host === null && item.province === province);
export const holdings = (sim: Sim, nation: string): Beast[] => list(sim).filter((item) => item.host !== null && sim.person(item.host).nation === nation);

/** 驯服度折成发挥几成力：生手五成，驯透十成（千分比）。 */
export const bond = (beast: Beast): number => 500 + Math.floor(beast.tame / 2);
/** 真打时人柱力的加成（百分比）：打出的伤害多几成、挨的伤害少几成。 */
export const hostEdge = (beast: Beast): { dealt: number; taken: number } => ({
  dealt: Math.floor(((20 + 4 * beast.id) * bond(beast)) / 1000),
  taken: Math.floor(((15 + 2 * beast.id) * bond(beast)) / 1000),
});
export const hostPower = (beast: Beast): number => Math.floor(((200 + 60 * beast.id) * bond(beast)) / 1000);

const show = (sim: Sim, ...people: Person[]): 1 | 2 | 3 => (people.some((person) => sim.isPlayer(person)) ? 3 : 2);
const nationName = (sim: Sim, id: string | null): string => sim.w.nations.find((item) => item.id === id)?.name ?? '无所属';

export function mayHost(sim: Sim, person: Person): boolean {
  return person.died === null && person.captive === null && sim.age(person) >= TAILED.hostAge && hostedBy(sim, person.id) === undefined;
}

const best = (person: Person): number => Math.max(...COMBAT_SKILLS.map((skill) => person.skills[skill]));
const byMight = (a: Person, b: Person): number => best(b) - best(a) || a.id - b.id;

export function seal(sim: Sim, beast: Beast, host: Person, how: 'hunt' | 'extract' | 'birth' | 'kage'): void {
  beast.host = host.id;
  beast.province = null;
  beast.since = sim.w.month;
  beast.tame = how === 'birth' ? 200 : 0;
  delete beast.back;
  const sealing = sim.w.sealing;
  if (sealing?.offer?.beast === beast.id) delete sealing.offer;
  if (sealing?.wish?.person === host.id) delete sealing.wish;
  sim.emit('beast_sealed', [host.id], { beast: beastName(beast.id), how, nation: nationName(sim, host.nation) }, how === 'birth' || sim.isPlayer(host) ? 3 : 2);
}

/** 宿主不是因为被抽取而死：尾兽消散，过一阵回到野外。 */
export function onHostDeath(sim: Sim, person: Person): void {
  const beast = hostedBy(sim, person.id);
  if (beast === undefined) return;
  beast.host = null;
  beast.tame = 0;
  beast.back = sim.w.month + TAILED.loose.min + sim.int('tailed', TAILED.loose.span);
  sim.emit('beast_loose', [person.id], { beast: beastName(beast.id) }, 3);
}

const places = (sim: Sim): string[] => sim.w.provinces.filter((id) => !id.startsWith('e'));

/**
 * 世界开局：两国版图前两国各挑两名忍者封入尾兽、其余五头在野外，五大国版图每个大国一头、其余四头在野外；各国各有一两名会锁灵印的人。
 * 旧存档升级时也走这里，受控角色和退隐过的人不会突然变成人柱力，也不会凭空学会锁灵印。
 * 不读内容表，只看世界本身，随机数由调用处给。
 */
export function initBeasts(world: World, roll: (bound: number) => number): void {
  const spared = new Set([...(world.player.id === null ? [] : [world.player.id]), ...world.player.former, ...world.rogues.map((item) => item.person)]);
  const age = (person: Person): number => world.month - person.born;
  const fit = (nation: string): Person[] => world.people.filter((person) => person.died === null && person.nation === nation && person.ninja >= 1 && !spared.has(person.id));
  const beasts: Beast[] = BEASTS.map(({ id }) => ({ id, host: null, province: null, tame: 0, since: world.month }));
  const nations = [...world.nations].sort((a, b) => (a.id < b.id ? -1 : 1));
  const sealers = new Set<number>();
  for (const nation of nations) {
    for (const person of fit(nation.id).filter((item) => age(item) >= 288).sort(byMight).slice(0, 2)) {
      sealers.add(person.id);
      if (!knowsSeal(person)) person.techniques.push(SEAL_ART);
    }
  }
  // 尾兽打散了分，两国不至于一边全拿弱的。
  const order = [...beasts];
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = roll(i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  // 五大国版图上镇子最多的五国各封一头；原来的两国版图各封两头。
  const five = fiveMap(world);
  const holders = five ? [...nations].sort((a, b) => b.members.length - a.members.length).slice(0, 5) : nations.slice(0, TAILED.sealedNations);
  for (const nation of holders) {
    const chosen = fit(nation.id).filter((person) => person.captive === null && !sealers.has(person.id) && age(person) >= TAILED.hostAge && age(person) < 480 && nation.ruler !== person.id)
      .sort(byMight).slice(0, five ? 1 : TAILED.sealedPerNation);
    for (const person of chosen) Object.assign(order.shift()!, { host: person.id, tame: 300 });
  }
  const open = world.provinces.filter((id) => !id.startsWith('e'));
  for (const beast of order) beast.province = open[roll(open.length)];
  world.beasts = beasts;
}

/** 受控角色这个新生儿可能生来就是人柱力。 */
export function bornHost(sim: Sim, child: Person): void {
  const wild = list(sim).filter((item) => item.host === null && item.province !== null);
  if (wild.length === 0 || sim.int('tailed', 100) >= TAILED.bornPercent) return;
  seal(sim, wild[sim.int('tailed', wild.length)], child, 'birth');
}

// ---------- 打野外尾兽 ----------

/** 一个人在尾兽面前的分量。 */
export const huntScore = (person: Person, extra: number): number =>
  extra + Math.floor((effective(person, 'str') + effective(person, 'agi') + effective(person, 'foc')) / 6) + masteryBP(best(person));
export const beastMight = (beast: Beast): number => 16000 + 1800 * beast.id;
/** 打赢的把握（万分比）。 */
export const huntOdds = (beast: Beast, party: readonly Person[], power: (person: Person) => number): number =>
  clamp(5000 + Math.floor((party.reduce((total, person) => total + huntScore(person, power(person)), 0) - beastMight(beast)) / 3), 200, 9000);

/** 打一场。输了全队重伤，各人有丧命的可能；赢了也难免带伤。返回是否打赢。 */
export function fightBeast(sim: Sim, beast: Beast, party: readonly Person[], power: (person: Person) => number): boolean {
  const won = sim.chance('tailed', huntOdds(beast, party, power));
  const dead: Person[] = [];
  for (const person of party) {
    if (won) {
      if (sim.chance('tailed', 4000)) addInjury(sim, person, { area: sim.pick('tailed', ['head', 'torso', 'arm', 'leg'] as const), level: 1, months: 2 });
      continue;
    }
    sim.hurt(person, 350 + sim.int('tailed', 250));
    addInjury(sim, person, { area: sim.pick('tailed', ['head', 'torso', 'arm', 'leg'] as const), level: 2, months: 4 });
    sim.strain(person, 200);
    if (sim.chance('tailed', 500 + 100 * beast.id)) dead.push(person);
  }
  sim.emit('beast_fought', party.map((person) => person.id), { beast: beastName(beast.id), won }, show(sim, ...party));
  if (!won) move(sim, beast);
  resolveDeaths(sim, dead.map((person) => ({ person, cause: 'combat' as const })));
  return won;
}

function move(sim: Sim, beast: Beast): void {
  const open = places(sim).filter((id) => id !== beast.province);
  if (open.length === 0) return;
  beast.province = open[sim.int('tailed', open.length)];
  beast.since = sim.w.month;
}

/** 打赢以后没有人可封：它负伤逃到别处。 */
export const drive = (sim: Sim, beast: Beast): void => move(sim, beast);

export function huntProblem(sim: Sim, actor: Person, beast: Beast | undefined, party: readonly Person[], host: Person | undefined): string | null {
  if (beast === undefined || beast.host !== null || beast.province !== actor.loc) return 'BEAST_GONE';
  if (sim.age(actor) < TAILED.hostAge) return 'TOO_YOUNG';
  if (!idle(actor)) return 'CHARACTER_BUSY';
  if (actor.vitality < 500) return 'TOO_WEAK';
  if (actor.energy < TAILED.huntEnergy) return 'INSUFFICIENT_ENERGY';
  if (sim.acted(`hunt:${actor.id}`)) return 'ALREADY_ACTED';
  if (!party.some(knowsSeal)) return 'NO_SEALER';
  if (host === undefined || !mayHost(sim, host) || host.loc !== actor.loc) return 'HOST_UNFIT';
  if (host.id !== actor.id && !party.some((person) => person.id === host.id) && !sim.trusted(host.id, actor) && (host.clan === null || host.clan !== actor.clan)) return 'HOST_UNWILLING';
  return null;
}

export function hunt(sim: Sim, actor: Person, beast: Beast, party: readonly Person[], host: Person, power: (person: Person) => number): void {
  actor.energy -= TAILED.huntEnergy;
  sim.markActed(`hunt:${actor.id}`);
  if (!fightBeast(sim, beast, party, power)) return;
  sim.fame(actor, 100);
  if (mayHost(sim, host)) seal(sim, beast, host, 'hunt');
  else drive(sim, beast);
}

// ---------- 从人柱力身上抽取 ----------

/**
 * 抽出尾兽封给新宿主，原宿主多半死亡；受控角色会活下来，只是失去尾兽。
 * 至亲记下动手的人，名声也坏了。
 */
export function extract(sim: Sim, old: Person, host: Person, by: Person): void {
  const beast = hostedBy(sim, old.id)!;
  const partner = partnerOf(sim, old.id);
  for (const id of [...old.parents, ...childrenOf(sim, old.id).map((child) => child.id), ...(partner === null ? [] : [partner])]) {
    if (id !== by.id && sim.person(id).died === null) sim.relate(id, by.id, { rivalry: 5000, trust: -3000, affection: -2000 });
  }
  sim.fame(by, -100);
  beast.host = null;
  const survived = sim.isPlayer(old);
  sim.emit('beast_taken', [old.id, host.id], { beast: beastName(beast.id), survived }, 3);
  seal(sim, beast, host, 'extract');
  if (!survived) resolveDeaths(sim, [{ person: old, cause: 'combat' }]);
}

export function extractProblem(sim: Sim, actor: Person, old: Person | undefined, sealer: Person | undefined, host: Person | undefined): string | null {
  if (old === undefined || old.died !== null || hostedBy(sim, old.id) === undefined) return 'NOT_HOST';
  if (old.captive?.by !== actor.id || old.loc !== actor.loc) return 'NOT_CAPTIVE';
  if (sim.age(old) < TAILED.hostAge) return 'TOO_YOUNG';
  if (sealer === undefined) return 'NO_SEALER';
  if (host === undefined || host.id === old.id || !mayHost(sim, host) || host.loc !== actor.loc) return 'HOST_UNFIT';
  if (host.id !== actor.id && !sim.trusted(host.id, actor) && (host.clan === null || host.clan !== actor.clan)) return 'HOST_UNWILLING';
  return actor.energy < TAILED.huntEnergy ? 'INSUFFICIENT_ENERGY' : null;
}

/** 在场、愿意帮忙、会锁灵印的人；自己会就用自己。 */
export const sealerFor = (sim: Sim, actor: Person): Person | undefined =>
  knowsSeal(actor) ? actor : sim.living.find((person) => knowsSeal(person) && person.id !== actor.id && present(person) && person.loc === actor.loc
    && (sim.trusted(person.id, actor) || (person.clan !== null && person.clan === actor.clan)));

// ---------- 驯服与暴走 ----------

export function tameProblem(sim: Sim, actor: Person): string | null {
  const beast = hostedBy(sim, actor.id);
  if (beast === undefined) return 'NOT_HOST';
  if (beast.tame >= TAILED.tameMax) return 'TAME_FULL';
  if (actor.activity !== null) return 'CHARACTER_BUSY';
  if (actor.energy < TAILED.tameEnergy) return 'INSUFFICIENT_ENERGY';
  return sim.acted(`tame:${actor.id}`) ? 'ALREADY_ACTED' : null;
}

export const tameGain = (person: Person): number => 25 + Math.floor(effective(person, 'foc') / 250);

export function tame(sim: Sim, actor: Person): void {
  const beast = hostedBy(sim, actor.id)!;
  actor.energy -= TAILED.tameEnergy;
  sim.markActed(`tame:${actor.id}`);
  beast.tame = Math.min(TAILED.tameMax, beast.tame + tameGain(actor));
  sim.emit('beast_tamed', [actor.id], { beast: beastName(beast.id), tame: beast.tame }, 1);
}

/** 暴走：伤到身边的人，名声下降，旁人忌惮。 */
export function rampage(sim: Sim, beast: Beast, host: Person): void {
  const near = sim.living.filter((person) => person.id !== host.id && person.died === null && person.loc === host.loc && present(person));
  const hurt: Person[] = [];
  while (hurt.length < TAILED.rampageVictims && near.length > 0) hurt.push(...near.splice(sim.int('tailed', near.length), 1));
  beast.rampaged = sim.w.month;
  beast.tame = Math.max(0, beast.tame - 30);
  for (const person of hurt) {
    sim.hurt(person, 150 + 20 * beast.id);
    addInjury(sim, person, { area: sim.pick('tailed', ['head', 'torso', 'arm', 'leg'] as const), level: 1, months: 2 });
    sim.relate(person.id, host.id, { fear: 1500, trust: -500 });
  }
  sim.strain(host, 100);
  sim.fame(host, -60);
  sim.emit('beast_rampage', [host.id, ...hurt.map((person) => person.id)], { beast: beastName(beast.id), hurt: hurt.length }, show(sim, host, ...hurt));
}

const rested = (sim: Sim, beast: Beast): boolean => beast.rampaged === undefined || sim.w.month - beast.rampaged >= TAILED.rampageRest;
/** 驯得越深，暴走越少，驯透了不再发作。 */
export const rampageChance = (beast: Beast, base: number): number => Math.floor((base * (TAILED.tameMax - beast.tame)) / TAILED.tameMax);

/** 真打完还站不稳的人柱力可能暴走。 */
export function afterFight(sim: Sim, person: Person): void {
  const beast = hostedBy(sim, person.id);
  if (beast === undefined || person.vitality >= 300 || sim.age(person) < TAILED.hostAge || !rested(sim, beast)) return;
  if (sim.chance('tailed', rampageChance(beast, TAILED.rampageCombatBP))) rampage(sim, beast, person);
}

// ---------- 某影的安排 ----------

export function volunteerProblem(sim: Sim, person: Person): string | null {
  if (!hasSeal(sim)) return 'INVALID_VALUE';
  if (hostedBy(sim, person.id) !== undefined) return 'ALREADY_HOST';
  if (sim.age(person) < TAILED.hostAge) return 'TOO_YOUNG';
  if (person.ninja < 1) return 'NOT_NINJA';
  const nation = sim.w.nations.find((item) => item.id === person.nation);
  if (nation === undefined || nation.ruler === null || nation.ruler === person.id) return 'KAGE_VACANT';
  return sim.w.sealing?.wish?.person === person.id ? 'ALREADY_ACTED' : null;
}

export function volunteer(sim: Sim, person: Person): void {
  (sim.w.sealing ??= { after: {} }).wish = { person: person.id, until: sim.w.month + TAILED.wishMonths };
  sim.emit('beast_volunteer', [person.id], { nation: nationName(sim, person.nation) }, 2);
}

export function answerOffer(sim: Sim, accept: boolean): void {
  const offer = sim.w.sealing!.offer!;
  delete sim.w.sealing!.offer;
  const beast = list(sim).find((item) => item.id === offer.beast)!;
  const player = sim.person(offer.person);
  if (accept) seal(sim, beast, player, 'kage');
  else {
    sim.emit('beast_refused', [player.id], { beast: beastName(beast.id) }, 2);
    sealByNation(sim, beast, offer.nation, player.id);
  }
}

/** 某国眼下能受封的人里最有本事的一个。 */
export const sealHost = (sim: Sim, nation: string, skip: number | null): Person | undefined =>
  sim.living.filter((person) => person.nation === nation && person.id !== skip && !sim.isPlayer(person) && person.ninja >= 1 && !atLarge(sim, person.id)
    && sim.age(person) < 480 && mayHost(sim, person) && person.id !== sim.w.nations.find((item) => item.id === nation)?.ruler).sort(byMight)[0];

/** 收服的尾兽封给本国的忍者；没有人合适就放回野外。 */
export function sealByNation(sim: Sim, beast: Beast, nation: string, skip: number | null): void {
  const host = sealHost(sim, nation, skip);
  if (host !== undefined) seal(sim, beast, host, 'kage');
  else {
    delete beast.back;
    beast.province = places(sim)[sim.int('tailed', places(sim).length)];
  }
}

/** 某影派人收服一头野外尾兽。受控角色请过缨、或者本领够被看上，先来问一声。 */
function expeditions(sim: Sim, power: (person: Person) => number): void {
  const sealing = (sim.w.sealing ??= { after: {} });
  for (const nation of sim.w.nations) {
    if (nation.ruler === null || holdings(sim, nation.id).length >= TAILED.sealedPerNation || sim.w.month < (sealing.after[nation.id] ?? 0)) continue;
    const wild = list(sim).filter((item) => item.host === null && item.province !== null);
    if (wild.length === 0 || sealing.offer?.nation === nation.id) continue;
    const wished = sealing.wish !== undefined && sim.person(sealing.wish.person).nation === nation.id;
    if (!sim.chance('tailed', wished ? TAILED.seekBP * 3 : TAILED.seekBP)) continue;
    const sealer = sim.living.find((person) => person.nation === nation.id && !sim.isPlayer(person) && present(person) && knowsSeal(person) && !atLarge(sim, person.id));
    const party = sim.living.filter((person) => person.nation === nation.id && !sim.isPlayer(person) && present(person) && person.activity === null && person.ninja >= 2
      && person.vitality >= 700 && hostedBy(sim, person.id) === undefined && !atLarge(sim, person.id) && person.id !== nation.ruler && person !== sealer)
      .sort(byMight).slice(0, TAILED.party - 1);
    if (sealer === undefined || party.length < 2) continue;
    sealing.after[nation.id] = sim.w.month + TAILED.seekRest;
    const beast = wild.sort((a, b) => a.id - b.id)[0];
    if (!fightBeast(sim, beast, [...party, sealer], power)) continue;
    const player = sim.w.player.id === null ? undefined : sim.person(sim.w.player.id);
    const chosen = player !== undefined && player.nation === nation.id && player.ninja >= 1 && mayHost(sim, player) && !atLarge(sim, player.id)
      && sealing.offer === undefined && (sealing.wish?.person === player.id || (player.ninja >= 2 && sim.chance('tailed', 3000)));
    if (chosen) {
      // 先押着，等受控角色答复。
      beast.province = null;
      beast.back = sim.w.month + TAILED.offerMonths + 1;
      sealing.offer = { beast: beast.id, person: player.id, nation: nation.id, expires: sim.w.month + TAILED.offerMonths };
      sim.emit('beast_offer', [player.id, ...(nation.ruler === null ? [] : [nation.ruler])], { beast: beastName(beast.id), nation: nation.name }, 3);
    } else sealByNation(sim, beast, nation.id, null);
  }
}

/** 别国看守手里的人柱力，日子久了会被抽取。受控角色先收到警告，有时间逃。 */
function captiveHosts(sim: Sim): void {
  for (const beast of [...list(sim)]) {
    if (beast.host === null) continue;
    const old = sim.person(beast.host);
    if (old.captive === null || sim.age(old) < TAILED.hostAge) continue;
    const captor = sim.person(old.captive.by);
    const nation = sim.w.nations.find((item) => item.id === captor.nation);
    if (sim.isPlayer(captor) || nation === undefined || nation.id === old.nation) continue;
    const held = sim.w.month - old.captive.since;
    if (sim.isPlayer(old) && held === 1) sim.emit('beast_threat', [old.id, captor.id], { beast: beastName(beast.id), months: TAILED.extractAfter }, 3);
    if (held < TAILED.extractAfter || holdings(sim, nation.id).length >= TAILED.sealedPerNation || !sim.chance('tailed', TAILED.extractBP)) continue;
    const sealer = sim.living.find((person) => person.nation === nation.id && present(person) && knowsSeal(person) && !sim.isPlayer(person));
    const host = sim.living.filter((person) => person.nation === nation.id && !sim.isPlayer(person) && person.ninja >= 1 && sim.age(person) < 480 && mayHost(sim, person) && person.id !== nation.ruler && person !== sealer).sort(byMight)[0];
    if (sealer === undefined || host === undefined) continue;
    extract(sim, old, host, captor);
  }
}

/** 锁灵印在世上断绝时，国中最有本事的人钻研旧卷，重新悟出来。 */
function keepArt(sim: Sim): void {
  if (sim.living.some(knowsSeal) || !sim.chance('tailed', 300)) return;
  const person = sim.living.filter((item) => !sim.isPlayer(item) && item.nation !== null && item.ninja >= 2 && sim.age(item) >= 288).sort(byMight)[0];
  if (person === undefined) return;
  person.techniques.push(SEAL_ART);
  sim.emit('technique_learned', [person.id], { technique: SEAL_ART, from: null }, 2);
}

export function tailedMonth(sim: Sim, power: (person: Person) => number): void {
  if (sim.w.beasts === undefined) return;
  const sealing = (sim.w.sealing ??= { after: {} });
  if (sealing.wish !== undefined && (sim.w.month > sealing.wish.until || sim.person(sealing.wish.person).died !== null)) delete sealing.wish;
  const offer = sealing.offer;
  if (offer !== undefined) {
    const player = sim.person(offer.person);
    if (sim.w.month > offer.expires || !sim.isPlayer(player) || !mayHost(sim, player) || player.nation !== offer.nation) {
      delete sealing.offer;
      sealByNation(sim, list(sim).find((item) => item.id === offer.beast)!, offer.nation, offer.person);
    }
  }
  for (const beast of sim.w.beasts) {
    if (beast.host === null) {
      if (beast.province === null) {
        if (sim.w.sealing?.offer?.beast !== beast.id && sim.w.month >= (beast.back ?? 0)) {
          const open = places(sim);
          beast.province = open[sim.int('tailed', open.length)];
          beast.since = sim.w.month;
          delete beast.back;
          sim.emit('beast_wild', [], { beast: beastName(beast.id), province: beast.province }, 2);
        }
      } else if (sim.w.month - beast.since >= TAILED.roam) move(sim, beast);
      continue;
    }
    const host = sim.person(beast.host);
    beast.tame = Math.min(TAILED.tameMax, beast.tame + (sim.isPlayer(host) ? TAILED.tameOwn : TAILED.tameNpc));
    const strained = host.stress >= TAILED.rampageStress || host.injuries.some((item) => item.level >= 2);
    if (strained && host.captive === null && present(host) && sim.age(host) >= TAILED.hostAge && rested(sim, beast) && sim.chance('tailed', rampageChance(beast, TAILED.rampageBP))) rampage(sim, beast, host);
  }
  captiveHosts(sim);
  keepArt(sim);
  expeditions(sim, power);
}
