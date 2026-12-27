/** 禁术第一期：封印书库、禁单、学习、反噬和燃己两术。见 docs/KINJUTSU.md。系数都在 KIN 里；随机只用 kinjutsu 这一条流。 */
import { effective, idle, present, scarred, type Sim } from '../sim';
import { AREAS, KIN_IDS, type KinId, type KinState, type Nation, type Person } from '../types';
import { clamp } from '../util';
import { addInjury } from './health';
import { expectedSpan, shorten } from './lifespan';
import { atLarge } from './rogue';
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
  /** 旁人：每月有人偷学禁术的可能。 */
  npcLearnBP: 150,
} as const;

export interface KinDef { id: KinId; name: string; grade: 'A' | 'S'; desc: string; price: string; backlashBP: number; /** 反噬轻、中的分界（万分比），其余是绝症。 */ tiers: [number, number] }

export const KIN_ARTS: Record<KinId, KinDef> = {
  burn: { id: 'burn', name: '燃命术', grade: 'A', desc: '把往后的年月当柴烧，一场之内力气和眼力都高出一截。', price: '每用一场折寿七到十二个月，打完气血大耗。', backlashBP: 2000, tiers: [6500, 9000] },
  mutual: { id: 'mutual', name: '同归印', grade: 'S', desc: '倒下的一刻引爆身上的查克拉，拉着对手一起走。', price: '发动即死。带得走对手与否看熟练度。修炼时也会反噬。', backlashBP: 2500, tiers: [4500, 8000] },
};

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
  if (!knowsKin(person, id)) return false;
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

/** 旁人的某影：胆大的打仗时解禁燃命术，仗打完再封上。偶尔有人偷偷学一门。开局以后才算。 */
export function kinjutsuMonth(sim: Sim): void {
  for (const nation of sim.w.nations) {
    const ruler = nation.ruler === null ? undefined : sim.person(nation.ruler);
    if (ruler === undefined || sim.isPlayer(ruler)) continue;
    const want = warOf(sim, nation.id) !== undefined && ruler.temper.caution < 4000;
    if (want !== lifted(nation, 'burn')) setBan(sim, nation, 'burn', want);
  }
  if (!sim.chance('kinjutsu', KIN.npcLearnBP)) return;
  const able = sim.living.filter((person) => !sim.isPlayer(person) && person.nation !== null && person.ninja >= KIN.rank && person.captive === null
    && !KIN_IDS.every((id) => knowsKin(person, id))
    && (person.temper.ambition >= 7000 || person.temper.caution < 3000 || expectedSpan(sim.w, person) - sim.age(person) < 36));
  if (able.length === 0) return;
  const person = sim.pick('kinjutsu', able);
  const id = sim.pick('kinjutsu', KIN_IDS.filter((item) => !knowsKin(person, item)));
  kinOf(person).arts[id] = 30;
}
