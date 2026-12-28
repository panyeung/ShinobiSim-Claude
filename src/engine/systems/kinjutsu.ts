/** 禁术：封印书库、禁单、学习、反噬、燃己两术（第一期），害人两术与被发现（第二期），亡者两术（第三期），延寿三术（人数与寿命第四期）。见 docs/KINJUTSU.md。系数都在 KIN 里；随机只用 kinjutsu 这一条流。 */
import { ADULT, effective, idle, masteryBP, present, relationOf, scarred, type Sim } from '../sim';
import { AREAS, COMBAT_SKILLS, KIN_IDS, type KinBoon, type KinShade, type KinCase, type KinId, type KinState, type Nation, type Person } from '../types';
import { clamp } from '../util';
import { addInjury } from './health';
import { expectedSpan, LIFE, nurture, restore, shorten, steal as addYears } from './lifespan';
import { chakraMax, geneCap } from './chakra';
import { resolveDeaths } from './death';
import { childrenOf, partnerOf } from './family';
import { sameSquad } from './squad';
import { atLarge, declare, ROGUE, rogueOf } from './rogue';
import { warOf } from './civics';

export const KIN = {
  /** 进书库、读卷和学招要的忍者等级；求某影准入另要上忍和信任。 */
  rank: 2,
  approveRank: 3,
  approveTrust: 2000,
  /** 准入几个月内有效；潜入只管当月。 */
  permitMonths: 3,
  /** 读禁卷入门要的学问经验与压力。 */
  scholarship: 100,
  strain: 400,
  /** 潜入书库：基础成算，敏捷与专注每多两点加半点；被抓后多久不能再试。 */
  stealBP: 2500,
  caughtRenown: 60,
  caughtTrust: 2000,
  caughtWait: 12,
  /** 拜师：对方的熟练度、对你的信任和束脩。 */
  masterSkill: 50,
  masterTrust: 3000,
  fee: 20,
  /** 修炼。 */
  practiceEnergy: 300,
  practiceGain: 8,
  useGain: 5,
  /** 反噬成算（万分比）随熟练度下降，最低这么多。 */
  backlashLeast: 300,
  /** 绝症从发作到寿尽的月数。 */
  fatalLeast: 6,
  fatalSpread: 31,
  /** 燃命术：打得重多少、挨得轻多少（百分比），折寿（月）和战后耗掉的气血。 */
  burnDealt: 30,
  burnTaken: 15,
  burnMonths: 12,
  burnVitality: 150,
  /** 同归印带走对手的成算。 */
  takeBP: 4000,
  takeStep: 40,
  /** 旁人：每月有人偷学禁术的可能；会害人术的心狠之人每月动手的可能。 */
  npcLearnBP: 150,
  npcHarmBP: 200,
  /** 害人术只有心肠这么硬的旁人肯学肯用。 */
  cruel: 3000,
  harmEnergy: 300,
  /** 夺元术：查克拉量长进（俘虏另按忍者等级加）与添的寿命（月）。 */
  drainVolume: 100,
  drainVolumeRank: 50,
  drainMonths: 6,
  drainMonthsRank: 6,
  /** 血祭阵：要几个人，蓄的一击几个月内有效，打在每个对手身上多重。 */
  ritualVictims: 3,
  ritualMonths: 12,
  blast: 400,
  blastStep: 3,
  /** 镇子至少有这么多人才掳得走。 */
  townLeast: 100,
  /** 当场被人撞见的可能，按牺牲的是谁；同队心软的人告发；之后每月尸身被查出；追查几个月。 */
  witnessBP: { captive: 1500, civilian: 2500, own: 3500 },
  informBP: 3000,
  informEmpathy: 5000,
  examineBP: 500,
  caseMonths: 6,
  /** 燃命术被同国人看见、只被外人看见时传出去的可能。 */
  seenBP: 5000,
  rumorBP: 1500,
  /** 尸傀术：尸身放久了就用不了（月）；损耗从一百起，每场和每月各掉多少。 */
  corpseMonths: 6,
  puppetFightWear: 20,
  puppetMonthWear: 4,
  /** 尸傀借给主人的加成：死者本领（万分）除以这两个数，封顶。 */
  puppetDealtStep: 400,
  puppetDealtMost: 25,
  puppetTakenStep: 600,
  puppetTakenMost: 15,
  /** 唤魂出战一次：加成是尸傀的两倍，几个月内有效。 */
  shadeTimes: 2,
  shadeMonths: 12,
  /** 问话：卸下的压力和长进的学问。 */
  talkRelief: 400,
  talkScholarship: 30,
  /** 好感到这个数的人也算亡者的亲友。 */
  friend: 3000,
  /** 枯荣术：添的月数、养伤的月数、功力减几分之一；被人看出来的可能。 */
  witherMonths: 24,
  witherRest: 6,
  witherLoss: 20,
  witherSeenBP: 500,
  /** 移寿术：镇民给的月数；有名有姓的按剩下寿命的几分之一，夹在上下限里。 */
  transferTown: 36,
  transferPart: 6,
  transferLeast: 24,
  transferMost: 120,
  /** 旁人剩下的寿命少于这么多个月，才会想着续命。 */
  dying: 60,
  exposedRenown: 120,
  exposedLegitimacy: 500,
} as const;

export interface KinDef { id: KinId; name: string; grade: 'A' | 'S'; desc: string; price: string; backlashBP: number; /** 反噬轻、中的分界（万分比），其余是绝症。 */ tiers: [number, number] }

export const KIN_ARTS: Record<KinId, KinDef> = {
  burn: { id: 'burn', name: '燃命术', grade: 'A', desc: '把往后的年月当柴烧，一场之内力气和眼力都高出一截。', price: '每用一场折寿七到十二个月，打完气血大耗。', backlashBP: 2000, tiers: [6500, 9000] },
  mutual: { id: 'mutual', name: '同归印', grade: 'S', desc: '倒下的一刻引爆身上的查克拉，拉着对手一起走。', price: '发动即死。带得走对手与否看熟练度。修炼时也会反噬。', backlashBP: 2500, tiers: [4500, 8000] },
  drain: { id: 'drain', name: '夺元术', grade: 'A', desc: '夺走一个活人的查克拉和寿数，化为己用。', price: '要一条人命：俘虏、镇民或自己人。自己添寿命、长查克拉。被发现就是叛忍。', backlashBP: 2000, tiers: [6500, 9000] },
  ritual: { id: 'ritual', name: '血祭阵', grade: 'S', desc: '以数人性命蓄起一击，下一场野外真打开场时打向所有对手。', price: '要三条人命。蓄起的一击一年内有效，用一次就没有了。被发现就是叛忍。', backlashBP: 2500, tiers: [4500, 8000] },
  puppet: { id: 'puppet', name: '尸傀术', grade: 'A', desc: '让死去不久的人重新站起来听命，保留生前一部分本事。', price: '要一具半年内的遗体。尸傀越用越朽，约打五场就散。亲友知道了结仇，被发现就是叛忍。', backlashBP: 2000, tiers: [6500, 9000] },
  wither: { id: 'wither', name: '枯荣术', grade: 'A', desc: '把一身功力催干，换回几年寿命。不伤旁人。', price: '每次添寿两年；要养半年伤，忍术经验和查克拉量各减二十分之一。被认出来一样是叛忍。', backlashBP: 2000, tiers: [6500, 9000] },
  transfer: { id: 'transfer', name: '移寿术', grade: 'S', desc: '把一个活人剩下的年月挪到自己身上。', price: '要一条人命。对方剩下的年月越多，挪来的越多。被发现就是叛忍。', backlashBP: 2500, tiers: [4500, 8000] },
  substitute: { id: 'substitute', name: '替命术', grade: 'S', desc: '把缠身的绝症过给另一个人，让对方替自己去死。', price: '要一条人命，只在身患反噬绝症或不治之症时能用。被发现就是叛忍。', backlashBP: 2500, tiers: [4500, 8000] },
  summon: { id: 'summon', name: '唤魂术', grade: 'S', desc: '凭遗物把死者短暂唤回，问话、传一招或代打一场。', price: '要死者的遗物和一条人命。死者不会复活。亲友知道了结仇，被发现就是叛忍。', backlashBP: 2500, tiers: [4500, 8000] },
};
/** 要拿别人性命当代价的两门。 */
export const harms = (id: KinId): boolean => id === 'drain' || id === 'ritual' || id === 'transfer' || id === 'substitute';
/** 真打时开关控制的两门燃己术。 */
export const battle = (id: KinId): boolean => id === 'burn' || id === 'mutual';
/** 动死者的两门。 */
export const dead = (id: KinId): boolean => id === 'puppet' || id === 'summon';

export const kinOf = (person: Person): KinState => (person.kin ??= { arts: {} });
export const knowsKin = (person: Person, id: KinId): boolean => person.kin?.arts[id] !== undefined;
export const proficiency = (person: Person, id: KinId): number => person.kin?.arts[id] ?? 0;
export const backlashChance = (person: Person, id: KinId): number =>
  Math.max(KIN.backlashLeast, KIN_ARTS[id].backlashBP - Math.floor((KIN_ARTS[id].backlashBP * proficiency(person, id)) / 125));
export const burnCost = (person: Person): number => KIN.burnMonths - Math.floor(proficiency(person, 'burn') / 20);
export const takeChance = (person: Person): number => KIN.takeBP + KIN.takeStep * proficiency(person, 'mutual');

/** 读懂了禁卷才看得懂禁术卷轴：在书库读过，或本来就读过世上那一卷。 */
export const primed = (sim: Sim, person: Person): boolean =>
  person.kin?.primed === true || sim.w.knowledge.some((item) => item.id === 'k12' && item.status === 'known' && item.carriers.includes(person.id));

const nationOf = (sim: Sim, id: string | null): Nation | undefined => sim.w.nations.find((item) => item.id === id);
export const lifted = (nation: Nation | undefined, id: KinId): boolean => nation?.allowed?.includes(id) === true;
const isKage = (sim: Sim, person: Person): boolean => person.nation !== null && nationOf(sim, person.nation)?.ruler === person.id;
export const permitted = (sim: Sim, person: Person): boolean => isKage(sim, person) || (person.kin?.permit !== undefined && person.kin.permit >= sim.w.month);

/** 书库在本国国都。 */
function atLibrary(sim: Sim, person: Person): string | null {
  const nation = nationOf(sim, person.nation);
  if (nation === undefined) return 'NO_NATION';
  if (atLarge(sim, person.id)) return 'ALREADY_ROGUE';
  if (person.ninja < KIN.rank) return 'NINJA_RANK_TOO_LOW';
  if (!present(person) || person.loc !== sim.c.get('settlements', nation.capital).province) return 'KIN_NOT_CAPITAL';
  return null;
}

// ---------- 进书库 ----------

export function requestProblem(sim: Sim, person: Person): string | null {
  const problem = atLibrary(sim, person);
  if (problem !== null) return problem;
  if (permitted(sim, person)) return 'KIN_PERMITTED';
  const ruler = nationOf(sim, person.nation)!.ruler;
  if (ruler === null) return 'KAGE_VACANT';
  if (person.ninja < KIN.approveRank) return 'NINJA_RANK_TOO_LOW';
  return sim.relation(ruler, person.id).trust < KIN.approveTrust ? 'KIN_DISTRUSTED' : null;
}

export function request(sim: Sim, person: Person): void {
  kinOf(person).permit = sim.w.month + KIN.permitMonths;
  sim.emit('kin_permit', [person.id], { months: KIN.permitMonths }, 2);
}

export function stealProblem(sim: Sim, person: Person): string | null {
  const problem = atLibrary(sim, person);
  if (problem !== null) return problem;
  if (permitted(sim, person)) return 'KIN_PERMITTED';
  if (!idle(person)) return 'CHARACTER_BUSY';
  if (person.energy < KIN.practiceEnergy) return 'INSUFFICIENT_ENERGY';
  return person.kin?.caught !== undefined && sim.w.month < person.kin.caught + KIN.caughtWait ? 'KIN_WATCHED' : null;
}

export const stealChance = (person: Person): number => clamp(KIN.stealBP + Math.floor((effective(person, 'agi') + effective(person, 'foc') - 10000) / 4), 1000, 6000);

export function steal(sim: Sim, person: Person): void {
  person.energy -= KIN.practiceEnergy;
  const state = kinOf(person);
  const success = sim.chance('kinjutsu', stealChance(person));
  if (success) state.permit = sim.w.month;
  else {
    state.caught = sim.w.month;
    addInjury(sim, person, { area: sim.pick('kinjutsu', AREAS), level: 2, months: 4 });
    sim.fame(person, -KIN.caughtRenown);
    const ruler = nationOf(sim, person.nation)!.ruler;
    if (ruler !== null) sim.relate(ruler, person.id, { trust: -KIN.caughtTrust });
  }
  sim.emit('kin_break_in', [person.id], { success }, 3);
}

// ---------- 学 ----------

export function readProblem(sim: Sim, person: Person): string | null {
  const problem = atLibrary(sim, person);
  if (problem !== null) return problem;
  if (primed(sim, person)) return 'SCROLL_READ';
  if (!permitted(sim, person) && !KIN_IDS.some((id) => lifted(nationOf(sim, person.nation), id))) return 'KIN_NO_PERMIT';
  if (!idle(person)) return 'CHARACTER_BUSY';
  return person.skills.scholarship < KIN.scholarship ? 'SKILL_TOO_LOW' : null;
}

export function read(sim: Sim, person: Person): void {
  kinOf(person).primed = true;
  sim.strain(person, KIN.strain);
  sim.emit('kin_primer', [person.id], {}, 2);
}

export function studyProblem(sim: Sim, person: Person, id: KinId): string | null {
  if (!KIN_IDS.includes(id)) return 'INVALID_VALUE';
  if (knowsKin(person, id)) return 'KIN_KNOWN';
  const problem = atLibrary(sim, person);
  if (problem !== null) return problem;
  if (!permitted(sim, person) && !lifted(nationOf(sim, person.nation), id)) return 'KIN_NO_PERMIT';
  if (!primed(sim, person)) return 'SCROLL_UNREAD';
  return idle(person) ? null : 'CHARACTER_BUSY';
}

export function learn(sim: Sim, person: Person, id: KinId, from: Person | null): void {
  kinOf(person).arts[id] = 0;
  sim.strain(person, KIN.strain);
  sim.emit('kin_learned', from === null ? [person.id] : [person.id, from.id], { art: id }, sim.isPlayer(person) ? 2 : 1);
}
export const study = (sim: Sim, person: Person, id: KinId): void => learn(sim, person, id, null);

export function masterProblem(sim: Sim, person: Person, master: Person | undefined, id: KinId): string | null {
  if (!KIN_IDS.includes(id)) return 'INVALID_VALUE';
  if (knowsKin(person, id)) return 'KIN_KNOWN';
  if (person.ninja < KIN.rank) return 'NINJA_RANK_TOO_LOW';
  if (master === undefined || master.id === person.id || master.died !== null || master.captive !== null || master.loc !== person.loc || !present(master) || proficiency(master, id) < KIN.masterSkill) return 'PARTNER_UNAVAILABLE';
  if (!idle(person)) return 'CHARACTER_BUSY';
  if (sim.relation(master.id, person.id).trust < KIN.masterTrust) return 'KIN_MASTER_DISTRUSTS';
  return person.coins < KIN.fee ? 'INSUFFICIENT_COINS' : null;
}

export function learnFrom(sim: Sim, person: Person, master: Person, id: KinId): void {
  person.coins -= KIN.fee;
  master.coins += KIN.fee;
  learn(sim, person, id, master);
}

export function practiceProblem(sim: Sim, person: Person, id: KinId): string | null {
  if (!knowsKin(person, id)) return 'KIN_UNKNOWN';
  if (person.kin!.sealed === true) return 'KIN_SEALED';
  if (!present(person) || !idle(person)) return 'CHARACTER_BUSY';
  if (proficiency(person, id) >= 100) return 'KIN_MASTERED';
  if (sim.acted(`kinjutsu/${person.id}`)) return 'ALREADY_ACTED';
  return person.energy < KIN.practiceEnergy ? 'INSUFFICIENT_ENERGY' : null;
}

export function practice(sim: Sim, person: Person, id: KinId): void {
  sim.markActed(`kinjutsu/${person.id}`);
  person.energy -= KIN.practiceEnergy;
  improve(person, id, KIN.practiceGain);
  sim.emit('kin_practiced', [person.id], { art: id }, 1);
  backlash(sim, person, id);
}

const improve = (person: Person, id: KinId, amount: number): void => {
  person.kin!.arts[id] = Math.min(100, proficiency(person, id) + amount);
};

export function setArmed(person: Person, id: KinId, on: boolean): void {
  const state = kinOf(person);
  const rest = (state.armed ?? []).filter((item) => item !== id);
  if (on) rest.push(id);
  if (rest.length > 0) state.armed = rest;
  else delete state.armed;
}

// ---------- 用与反噬 ----------

/** 真打时会不会动用：受控角色看自己的开关；旁人只有不怕死的和时日无多的才用。 */
export function wields(sim: Sim, person: Person, id: KinId): boolean {
  if (!knowsKin(person, id) || person.kin!.sealed === true) return false;
  if (sim.isPlayer(person)) return person.kin!.armed?.includes(id) === true;
  return expectedSpan(sim.w, person) - sim.age(person) < 36 || person.temper.caution < (id === 'burn' ? 3500 : 2000);
}

/** 反噬分三档：伤几个月、落下残疾或功力倒退、绝症。 */
export function backlash(sim: Sim, person: Person, id: KinId): void {
  if (person.died !== null || !sim.chance('kinjutsu', backlashChance(person, id))) return;
  const roll = sim.int('kinjutsu', 10000);
  const [light, medium] = KIN_ARTS[id].tiers;
  const fatal = roll >= medium && !person.conditions.some((item) => item.kind === 'backlash');
  const tier = roll < light ? 1 : fatal ? 3 : 2;
  if (tier === 1) addInjury(sim, person, { area: sim.pick('kinjutsu', AREAS), level: 2, months: 4 });
  else if (tier === 2) {
    const open = AREAS.filter((area) => !scarred(person, area));
    if (open.length > 0) {
      (person.scars ??= []).push(sim.pick('kinjutsu', open));
      shorten(sim, person, 'forbidden', 12);
    } else person.skills.ninjutsu -= Math.floor(person.skills.ninjutsu / 10);
  } else {
    person.conditions.push({ kind: 'backlash', severity: 3, since: sim.w.month, until: sim.w.month + KIN.fatalLeast + sim.int('kinjutsu', KIN.fatalSpread), calm: 0 });
  }
  sim.emit('kin_backlash', [person.id], { art: id, tier }, sim.isPlayer(person) ? 3 : 1);
}

/** 燃命术打完结账：折寿、耗气血、长熟练度，再看反噬。 */
export function burnedOut(sim: Sim, person: Person): void {
  if (person.died !== null) return;
  shorten(sim, person, 'forbidden', burnCost(person));
  sim.hurt(person, KIN.burnVitality);
  improve(person, 'burn', KIN.useGain);
  backlash(sim, person, 'burn');
}

// ---------- 某影与每月 ----------

export function banProblem(sim: Sim, actor: Person, id: KinId, allow: boolean): string | null {
  if (!KIN_IDS.includes(id)) return 'INVALID_VALUE';
  if (!isKage(sim, actor)) return 'KIN_NOT_KAGE';
  return lifted(nationOf(sim, actor.nation), id) === allow ? 'NOTHING_TO_CHANGE' : null;
}

export function setBan(sim: Sim, nation: Nation, id: KinId, allow: boolean): void {
  const rest = (nation.allowed ?? []).filter((item) => item !== id);
  if (allow) rest.push(id);
  if (rest.length > 0) nation.allowed = rest;
  else delete nation.allowed;
  sim.emit('kin_ban', [], { nation: nation.name, art: id, allow }, 2);
}

// ---------- 害人术 ----------

const own = (sim: Sim, actor: Person, other: Person): boolean => sameSquad(sim, actor.id, other.id) || (actor.clan !== null && actor.clan === other.clan);
const usable = (sim: Sim, actor: Person, other: Person): boolean =>
  other.id !== actor.id && other.died === null && !sim.isPlayer(other) && other.loc === actor.loc && sim.age(other) >= ADULT;
/** 同地能拿来当代价的人：自己擒下的俘虏，和自己人（同队或同族）。只算成年人。 */
export const captivesFor = (sim: Sim, actor: Person): Person[] => sim.living.filter((other) => usable(sim, actor, other) && other.captive?.by === actor.id);
export const ownFor = (sim: Sim, actor: Person): Person[] => sim.living.filter((other) => usable(sim, actor, other) && other.captive === null && present(other) && own(sim, actor, other));
const town = (sim: Sim, actor: Person) => {
  const settlement = sim.mainSettlement(actor.loc);
  return settlement !== undefined && settlement.population >= KIN.townLeast ? settlement : undefined;
};

function harmProblem(sim: Sim, actor: Person, id: KinId): string | null {
  if (!knowsKin(actor, id)) return 'KIN_UNKNOWN';
  if (actor.kin!.sealed === true) return 'KIN_SEALED';
  if (sim.age(actor) < ADULT) return 'TOO_YOUNG';
  if (!present(actor) || !idle(actor)) return 'CHARACTER_BUSY';
  if (sim.acted(`kinjutsu/${actor.id}`)) return 'ALREADY_ACTED';
  return actor.energy < KIN.harmEnergy ? 'INSUFFICIENT_ENERGY' : null;
}

/** victim 为 null 是掳一个镇民。 */
export function drainProblem(sim: Sim, actor: Person, victim: number | null): string | null {
  const problem = harmProblem(sim, actor, 'drain');
  if (problem !== null) return problem;
  if (victim === null) return town(sim, actor) === undefined ? 'KIN_NO_VICTIM' : null;
  return [...captivesFor(sim, actor), ...ownFor(sim, actor)].some((item) => item.id === victim) ? null : 'KIN_NO_VICTIM';
}

/** 血祭阵这次拿谁：先俘虏（或先自己人），不够的掳镇民。 */
function circle(sim: Sim, actor: Person, ownFirst: boolean): Person[] {
  return (ownFirst ? ownFor(sim, actor) : captivesFor(sim, actor)).slice(0, KIN.ritualVictims);
}

export function ritualProblem(sim: Sim, actor: Person, ownFirst: boolean): string | null {
  const problem = harmProblem(sim, actor, 'ritual');
  if (problem !== null) return problem;
  if (actor.kin?.charge !== undefined && actor.kin.charge >= sim.w.month) return 'KIN_CHARGED';
  const people = circle(sim, actor, ownFirst);
  if (ownFirst && people.length === 0) return 'KIN_NO_VICTIM';
  return people.length < KIN.ritualVictims && town(sim, actor) === undefined ? 'KIN_NO_VICTIM' : null;
}

/** 收走性命：有名有姓的记身故，镇民记进伤亡。 */
function take(sim: Sim, actor: Person, people: readonly Person[], civilians: number): 'captive' | 'civilian' | 'own' {
  const kind = people.some((item) => item.captive === null) ? 'own' : civilians > 0 ? 'civilian' : 'captive';
  if (civilians > 0) {
    town(sim, actor)!.population -= civilians;
    sim.w.casualties += civilians;
  }
  resolveDeaths(sim, people.map((person) => ({ person, cause: 'combat' as const })));
  return kind;
}

export function drain(sim: Sim, actor: Person, victim: number | null): void {
  const person = victim === null ? undefined : sim.person(victim);
  const ownVictim = person !== undefined && person.captive === null;
  const rank = person?.ninja ?? 0;
  sim.markActed(`kinjutsu/${actor.id}`);
  actor.energy -= KIN.harmEnergy;
  const kind = take(sim, actor, person === undefined ? [] : [person], person === undefined ? 1 : 0);
  actor.volume = Math.max(actor.volume, Math.min(geneCap(actor, 'volume'), actor.volume + KIN.drainVolume + KIN.drainVolumeRank * rank));
  actor.chakra = chakraMax(actor);
  // 添的寿命先记作调养，调养满了就补回禁术折掉的。
  const months = KIN.drainMonths + KIN.drainMonthsRank * rank;
  const room = Math.max(0, LIFE.careMost - (actor.span.care ?? 0));
  nurture(sim, actor, Math.min(months, room), true);
  if (months > room) restore(sim, actor, 'forbidden', months - room);
  improve(actor, 'drain', KIN.useGain);
  sim.emit('kin_drain', person === undefined ? [actor.id] : [actor.id, person.id], { months }, sim.isPlayer(actor) ? 3 : 2);
  suspect(sim, actor, 'drain', kind, person === undefined ? [] : [person.id], ownVictim);
  backlash(sim, actor, 'drain');
}

export function ritual(sim: Sim, actor: Person, ownFirst: boolean): void {
  const people = circle(sim, actor, ownFirst);
  const ownVictim = people.some((item) => item.captive === null);
  const victims = people.map((item) => item.id);
  sim.markActed(`kinjutsu/${actor.id}`);
  actor.energy -= KIN.harmEnergy;
  const kind = take(sim, actor, people, KIN.ritualVictims - people.length);
  kinOf(actor).charge = sim.w.month + KIN.ritualMonths;
  improve(actor, 'ritual', KIN.useGain);
  sim.emit('kin_ritual', [actor.id], {}, sim.isPlayer(actor) ? 3 : 2);
  suspect(sim, actor, 'ritual', kind, victims, ownVictim);
  backlash(sim, actor, 'ritual');
}

/** 蓄着的血祭一击：有就用掉，返回打在每个对手身上的伤。 */
export function releaseCharge(sim: Sim, person: Person): number {
  const until = person.kin?.charge;
  if (until === undefined) return 0;
  delete person.kin!.charge;
  if (until < sim.w.month) return 0;
  sim.emit('kin_blast', [person.id], {}, sim.isPlayer(person) ? 3 : 2);
  return KIN.blast + KIN.blastStep * proficiency(person, 'ritual');
}

// ---------- 延寿术 ----------

const fatal = (person: Person): boolean => person.conditions.some((item) => item.kind === 'backlash' || item.kind === 'incurable');
const spanFull = (person: Person): boolean => (person.span.stolen ?? 0) >= LIFE.stolenMost;
const victimOk = (sim: Sim, actor: Person, victim: number | null): string | null => {
  if (victim === null) return town(sim, actor) === undefined ? 'KIN_NO_VICTIM' : null;
  return [...captivesFor(sim, actor), ...ownFor(sim, actor)].some((item) => item.id === victim) ? null : 'KIN_NO_VICTIM';
};

export function witherProblem(sim: Sim, actor: Person): string | null {
  return harmProblem(sim, actor, 'wither') ?? (spanFull(actor) ? 'KIN_SPAN_FULL' : null);
}

export function wither(sim: Sim, actor: Person): void {
  sim.markActed(`kinjutsu/${actor.id}`);
  actor.energy -= KIN.harmEnergy;
  actor.skills.ninjutsu -= Math.floor(actor.skills.ninjutsu / KIN.witherLoss);
  actor.volume -= Math.floor(actor.volume / KIN.witherLoss);
  actor.chakra = Math.min(actor.chakra, chakraMax(actor));
  addInjury(sim, actor, { area: sim.pick('kinjutsu', AREAS), level: 2, months: KIN.witherRest });
  const months = addYears(sim, actor, KIN.witherMonths);
  improve(actor, 'wither', KIN.useGain);
  sim.emit('kin_wither', [actor.id], { months }, sim.isPlayer(actor) ? 3 : 2);
  // 没有死人，只有当场被同地的人看出来这一条路。
  if (sim.living.some((other) => other.id !== actor.id && other.loc === actor.loc && other.captive === null) && sim.chance('kinjutsu', KIN.witherSeenBP)) expose(sim, { person: actor.id, art: 'wither', month: sim.w.month, victims: [] });
  backlash(sim, actor, 'wither');
}

export function transferProblem(sim: Sim, actor: Person, victim: number | null): string | null {
  return harmProblem(sim, actor, 'transfer') ?? (spanFull(actor) ? 'KIN_SPAN_FULL' : victimOk(sim, actor, victim));
}

/** 从这个人身上能挪来几个月。 */
export const transferable = (sim: Sim, victim: Person | undefined): number => victim === undefined ? KIN.transferTown
  : clamp(Math.floor((expectedSpan(sim.w, victim) - sim.age(victim)) / KIN.transferPart), KIN.transferLeast, KIN.transferMost);

export function transfer(sim: Sim, actor: Person, victim: number | null): void {
  const person = victim === null ? undefined : sim.person(victim);
  const ownVictim = person !== undefined && person.captive === null;
  const offered = transferable(sim, person);
  sim.markActed(`kinjutsu/${actor.id}`);
  actor.energy -= KIN.harmEnergy;
  const kind = take(sim, actor, person === undefined ? [] : [person], person === undefined ? 1 : 0);
  const months = addYears(sim, actor, offered);
  improve(actor, 'transfer', KIN.useGain);
  sim.emit('kin_transfer', person === undefined ? [actor.id] : [actor.id, person.id], { months }, sim.isPlayer(actor) ? 3 : 2);
  suspect(sim, actor, 'transfer', kind, person === undefined ? [] : [person.id], ownVictim);
  backlash(sim, actor, 'transfer');
}

export function substituteProblem(sim: Sim, actor: Person, victim: number | null): string | null {
  return harmProblem(sim, actor, 'substitute') ?? (fatal(actor) ? victimOk(sim, actor, victim) : 'KIN_NO_FATAL');
}

export function substitute(sim: Sim, actor: Person, victim: number | null): void {
  const person = victim === null ? undefined : sim.person(victim);
  const ownVictim = person !== undefined && person.captive === null;
  sim.markActed(`kinjutsu/${actor.id}`);
  actor.energy -= KIN.harmEnergy;
  const kind = take(sim, actor, person === undefined ? [] : [person], person === undefined ? 1 : 0);
  actor.conditions = actor.conditions.filter((item) => item.kind !== 'backlash' && item.kind !== 'incurable');
  improve(actor, 'substitute', KIN.useGain);
  sim.emit('kin_substitute', person === undefined ? [actor.id] : [actor.id, person.id], {}, sim.isPlayer(actor) ? 3 : 2);
  suspect(sim, actor, 'substitute', kind, person === undefined ? [] : [person.id], ownVictim);
  backlash(sim, actor, 'substitute');
}

// ---------- 被发现 ----------

/** 做下一桩害人术：当场被撞见或被同队人告发就认出来，否则留着等尸身被查。解禁的术不算罪，但死者亲友照样记恨。 */
function suspect(sim: Sim, actor: Person, art: KinId, kind: keyof typeof KIN.witnessBP, victims: number[], ownVictim: boolean): void {
  const open: KinCase = { person: actor.id, art, month: sim.w.month, victims, ...(ownVictim ? { own: true as const } : {}) };
  if (lifted(nationOf(sim, actor.nation), art)) return grudges(sim, actor, open);
  const informer = sim.living.some((other) => other.id !== actor.id && other.loc === actor.loc && other.captive === null && other.temper.empathy >= KIN.informEmpathy && sameSquad(sim, actor.id, other.id));
  if (sim.chance('kinjutsu', KIN.witnessBP[kind]) || (informer && sim.chance('kinjutsu', KIN.informBP))) return expose(sim, open);
  (sim.w.kinCases ??= []).push(open);
  if (sim.w.kinCases.length > 64) sim.w.kinCases.shift();
}

function grudges(sim: Sim, culprit: Person, item: KinCase): void {
  const mourners = new Set<number>();
  for (const id of item.victims) {
    const victim = sim.person(id);
    const partner = partnerOf(sim, id);
    for (const kin of [...victim.parents, ...childrenOf(sim, id).map((child) => child.id), ...(partner === null ? [] : [partner])]) mourners.add(kin);
    // 亡者的好友也算。
    if (victim.died !== null) for (const other of sim.living) if (relationOf(sim.w, other.id, id).affection >= KIN.friend) mourners.add(other.id);
  }
  for (const id of mourners) if (id !== culprit.id && sim.person(id).died === null) sim.relate(id, culprit.id, { rivalry: 5000, trust: -3000, affection: -2000 });
  // 害了自己人，同伴和族人也结仇。
  if (item.own !== true) return;
  for (const other of sim.living) if (other.id !== culprit.id && !mourners.has(other.id) && own(sim, culprit, other)) sim.relate(other.id, culprit.id, { rivalry: 2000, trust: -2000 });
}

/** 认出是谁干的：丢名声、结仇，本国忍者上叛忍榜；某影不上榜，威望受损。 */
export function expose(sim: Sim, item: KinCase): void {
  const culprit = sim.person(item.person);
  const nation = nationOf(sim, culprit.nation);
  if (culprit.died !== null || lifted(nation, item.art)) return;
  sim.fame(culprit, -KIN.exposedRenown);
  grudges(sim, culprit, item);
  sim.emit('kin_exposed', [culprit.id], { art: item.art }, sim.isPlayer(culprit) ? 3 : 2);
  if (nation === undefined || rogueOf(sim, culprit.id) !== undefined) return;
  if (nation.ruler === culprit.id) nation.legitimacy = Math.max(0, nation.legitimacy - KIN.exposedLegitimacy);
  else if (culprit.ninja >= 1 && sim.age(culprit) >= ROGUE.age && culprit.activity?.kind !== 'exam') declare(sim, culprit, 'forbidden');
}

/** 实战里当众用了禁术：同国人在场多半传回去，只有外人看见传得少。 */
export function seen(sim: Sim, actor: Person, others: readonly Person[], art: KinId = 'burn', victims: number[] = []): void {
  if (actor.died !== null || actor.nation === null || lifted(nationOf(sim, actor.nation), art)) return;
  const alive = others.filter((item) => item.id !== actor.id && item.died === null);
  if (alive.length === 0) return;
  if (sim.chance('kinjutsu', alive.some((item) => item.nation === actor.nation) ? KIN.seenBP : KIN.rumorBP)) expose(sim, { person: actor.id, art, month: sim.w.month, victims });
}

/** 旧案：尸身被查出就认出人来，过了时候作罢。 */
function cases(sim: Sim): void {
  if (sim.w.kinCases === undefined) return;
  const kept: KinCase[] = [];
  for (const item of sim.w.kinCases) {
    if (sim.person(item.person).died !== null || sim.w.month - item.month > KIN.caseMonths) continue;
    if (sim.chance('kinjutsu', KIN.examineBP)) expose(sim, item);
    else kept.push(item);
  }
  if (kept.length > 0) sim.w.kinCases = kept;
  else delete sim.w.kinCases;
}

// ---------- 亡者术 ----------

const grownAtDeath = (person: Person): boolean => person.died !== null && person.died - person.born >= ADULT;
/** 还能做成尸傀的遗体：同地、死了不久、成年、没被做过。 */
export const corpsesFor = (sim: Sim, actor: Person): Person[] => sim.w.people.filter((other) =>
  grownAtDeath(other) && sim.w.month - other.died! <= KIN.corpseMonths && other.loc === actor.loc && other.kin?.corpse !== true && !sim.w.player.former.includes(other.id));

/** 手里有没有这位死者的遗物：经过两人之手的文物，或本来就是亲人、同族、师父留下的东西。 */
function relic(sim: Sim, actor: Person, other: Person): boolean {
  const family = actor.parents.includes(other.id) || other.parents.includes(actor.id) || partnerOf(sim, actor.id) === other.id;
  if (family || (actor.clan !== null && actor.clan === other.clan) || sim.w.mentors.includes(`${other.id}>${actor.id}`)) return true;
  const of = (ref: { kind: string; id?: unknown }, id: number): boolean => ref.kind === 'person' && ref.id === id;
  return sim.w.artifacts.some((item) => item.status === 'intact' && of(item.holder, actor.id) && item.provenance.some((step) => of(step.from, other.id) || of(step.to, other.id)));
}
/** 唤得回的死者。 */
export const shadesFor = (sim: Sim, actor: Person): Person[] => sim.w.people.filter((other) => other.id !== actor.id && grownAtDeath(other) && relic(sim, actor, other));

/** 死者的本事折成借给活人的加成。 */
function might(body: Person, times = 1): { dealt: number; taken: number } {
  const craft = masteryBP(Math.max(...COMBAT_SKILLS.map((skill) => body.skills[skill])));
  return {
    dealt: times * Math.min(KIN.puppetDealtMost, Math.floor(craft / KIN.puppetDealtStep)),
    taken: times * Math.min(KIN.puppetTakenMost, Math.floor(craft / KIN.puppetTakenStep)),
  };
}

export function raiseProblem(sim: Sim, actor: Person, body: number): string | null {
  const problem = harmProblem(sim, actor, 'puppet');
  if (problem !== null) return problem;
  if (actor.kin!.puppet !== undefined) return 'KIN_HAS_PUPPET';
  return corpsesFor(sim, actor).some((item) => item.id === body) ? null : 'KIN_NO_CORPSE';
}

export function raise(sim: Sim, actor: Person, body: number): void {
  const corpse = sim.person(body);
  sim.markActed(`kinjutsu/${actor.id}`);
  actor.energy -= KIN.harmEnergy;
  kinOf(corpse).corpse = true;
  kinOf(actor).puppet = { body, wear: 100, ...might(corpse) };
  setArmed(actor, 'puppet', true);
  improve(actor, 'puppet', KIN.useGain);
  sim.emit('kin_raise', [actor.id, body], {}, sim.isPlayer(actor) ? 3 : 2);
  suspect(sim, actor, 'puppet', 'civilian', [body], false);
  backlash(sim, actor, 'puppet');
}

/** 问话、传招、出战。传招要死者会一招对方还不会、又学得了的。 */
export const teachable = (sim: Sim, actor: Person, body: Person): string | undefined => sim.c.techniques
  .filter((item) => body.techniques.includes(item.id) && !actor.techniques.includes(item.id) && item.blood === undefined && (item.clan === null || item.clan === actor.clan))
  .sort((a, b) => b.minXp - a.minXp || (a.id < b.id ? -1 : 1))[0]?.id;

export function summonProblem(sim: Sim, actor: Person, body: number, boon: KinBoon, victim: number | null): string | null {
  const problem = harmProblem(sim, actor, 'summon');
  if (problem !== null) return problem;
  const other = shadesFor(sim, actor).find((item) => item.id === body);
  if (other === undefined) return 'KIN_NO_RELIC';
  if (boon === 'teach' && teachable(sim, actor, other) === undefined) return 'KIN_NOTHING_TO_TEACH';
  if (boon === 'fight' && actor.kin!.shade !== undefined && actor.kin!.shade.until >= sim.w.month) return 'KIN_CHARGED';
  if (victim === null) return town(sim, actor) === undefined ? 'KIN_NO_VICTIM' : null;
  return [...captivesFor(sim, actor), ...ownFor(sim, actor)].some((item) => item.id === victim) ? null : 'KIN_NO_VICTIM';
}

export function summon(sim: Sim, actor: Person, body: number, boon: KinBoon, victim: number | null): void {
  const person = victim === null ? undefined : sim.person(victim);
  const ownVictim = person !== undefined && person.captive === null;
  const other = sim.person(body);
  const art = boon === 'teach' ? teachable(sim, actor, other) : undefined;
  sim.markActed(`kinjutsu/${actor.id}`);
  actor.energy -= KIN.harmEnergy;
  const kind = take(sim, actor, person === undefined ? [] : [person], person === undefined ? 1 : 0);
  if (boon === 'talk') {
    sim.strain(actor, -KIN.talkRelief);
    sim.addXp(actor, 'scholarship', KIN.talkScholarship);
  } else if (art !== undefined) actor.techniques.push(art);
  else kinOf(actor).shade = { body, until: sim.w.month + KIN.shadeMonths, ...might(other, KIN.shadeTimes) };
  improve(actor, 'summon', KIN.useGain);
  sim.emit('kin_summon', [actor.id, body], { boon, ...(art === undefined ? {} : { technique: art }) }, sim.isPlayer(actor) ? 3 : 2);
  suspect(sim, actor, 'summon', kind, person === undefined ? [body] : [body, person.id], ownVictim);
  backlash(sim, actor, 'summon');
}

// ---------- 亡者上阵 ----------

/** 这一场里跟着上阵的亡者给多少加成；没有返回 null。受控角色可以收起尸傀。 */
export function deadEdge(sim: Sim, person: Person): { dealt: number; taken: number } | null {
  const puppet = person.kin?.puppet !== undefined && (!sim.isPlayer(person) || person.kin.armed?.includes('puppet') === true) ? person.kin.puppet : undefined;
  const shade = person.kin?.shade !== undefined && person.kin.shade.until >= sim.w.month ? person.kin.shade : undefined;
  if (puppet === undefined && shade === undefined) return null;
  return { dealt: (puppet?.dealt ?? 0) + (shade?.dealt ?? 0), taken: (puppet?.taken ?? 0) + (shade?.taken ?? 0) };
}

function crumble(sim: Sim, person: Person, amount: number): void {
  const puppet = person.kin?.puppet;
  if (puppet === undefined) return;
  puppet.wear -= amount;
  if (puppet.wear > 0) return;
  delete person.kin!.puppet;
  setArmed(person, 'puppet', false);
  sim.emit('kin_puppet_gone', [person.id, puppet.body], {}, sim.isPlayer(person) ? 2 : 1);
}

/** 打完一场：尸傀磨损，唤来的魂散去，旁观的人可能传出去。 */
export function deadSpent(sim: Sim, person: Person, others: readonly Person[]): void {
  const shade: KinShade | undefined = person.kin?.shade;
  if (shade !== undefined) delete person.kin!.shade;
  const puppet = person.kin?.puppet;
  const walked = puppet !== undefined && (!sim.isPlayer(person) || person.kin!.armed?.includes('puppet') === true);
  if (walked) crumble(sim, person, KIN.puppetFightWear);
  if (walked) seen(sim, person, others, 'puppet', [puppet.body]);
  else if (shade !== undefined) seen(sim, person, others, 'summon', [shade.body]);
}

/** 旁人里心狠的和快到头的，偶尔动手：有俘虏先用俘虏，没有就掳镇民。 */
function npcHarm(sim: Sim): void {
  const able = sim.living.filter((person) => !sim.isPlayer(person) && person.captive === null && KIN_IDS.some((id) => !battle(id) && knowsKin(person, id))
    && (person.temper.empathy < KIN.cruel || expectedSpan(sim.w, person) - sim.age(person) < 36));
  for (const person of able) {
    if (person.died !== null || !sim.chance('kinjutsu', KIN.npcHarmBP)) continue;
    const corpse = corpsesFor(sim, person)[0];
    const captive = captivesFor(sim, person)[0]?.id ?? null;
    const short = expectedSpan(sim.w, person) - sim.age(person) < KIN.dying;
    if (substituteProblem(sim, person, captive) === null) substitute(sim, person, captive);
    else if (short && transferProblem(sim, person, captive) === null) transfer(sim, person, captive);
    else if (short && witherProblem(sim, person) === null) wither(sim, person);
    else if (corpse !== undefined && raiseProblem(sim, person, corpse.id) === null) raise(sim, person, corpse.id);
    else if (ritualProblem(sim, person, false) === null) ritual(sim, person, false);
    else {
      const victim = captivesFor(sim, person)[0]?.id ?? null;
      const shade = knowsKin(person, 'summon') ? shadesFor(sim, person)[0] : undefined;
      if (shade !== undefined && summonProblem(sim, person, shade.id, 'fight', victim) === null) summon(sim, person, shade.id, 'fight', victim);
      else if (drainProblem(sim, person, victim) === null) drain(sim, person, victim);
    }
  }
}

/** 旁人的某影：胆大的打仗时解禁燃命术，仗打完再封上。偶尔有人偷偷学一门。开局以后才算。 */
export function kinjutsuMonth(sim: Sim): void {
  for (const nation of sim.w.nations) {
    const ruler = nation.ruler === null ? undefined : sim.person(nation.ruler);
    if (ruler === undefined || sim.isPlayer(ruler)) continue;
    const want = warOf(sim, nation.id) !== undefined && ruler.temper.caution < 4000;
    if (want !== lifted(nation, 'burn')) setBan(sim, nation, 'burn', want);
  }
  cases(sim);
  for (const person of sim.living) crumble(sim, person, KIN.puppetMonthWear);
  npcHarm(sim);
  if (!sim.chance('kinjutsu', KIN.npcLearnBP)) return;
  const able = sim.living.filter((person) => !sim.isPlayer(person) && person.nation !== null && person.ninja >= KIN.rank && person.captive === null
    && !KIN_IDS.every((id) => knowsKin(person, id))
    && (person.temper.ambition >= 7000 || person.temper.caution < 3000 || expectedSpan(sim.w, person) - sim.age(person) < 36));
  if (able.length === 0) return;
  const person = sim.pick('kinjutsu', able);
  const open = KIN_IDS.filter((item) => !knowsKin(person, item) && (!(harms(item) || dead(item)) || person.temper.empathy < KIN.cruel));
  if (open.length > 0) kinOf(person).arts[sim.pick('kinjutsu', open)] = 30;
}
