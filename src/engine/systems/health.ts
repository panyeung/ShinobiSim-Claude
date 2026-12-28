import { priced } from './prices';
import { rankBonus } from './rankings';
import { abandonActivity } from './combat';
import { recoverChakra } from './chakra';
import { wardOf } from './gives';
import type { ClinicPrice, Condition, ConditionKind, Injury, Person } from '../types';
import { partnerOf } from './family';
import { adjust, held, stockOf } from './supply';
import type { GoodId, Settlement } from '../types';
import { expectedSpan, LIFE, restore, shorten } from './lifespan';
import { startTravel } from './activity';
import { worksAt } from './hospital';
import { eminent, fameTier, MEDICAL, npcStudy, recordCase, reputation, tierFor } from './medicine';
import { effective, energyCap, inRealm, present, rankOf, relationOf, scarred, vitalityCap, type Sim } from '../sim';
import { clamp } from '../util';

export const conditionOf = (person: Person, kind: ConditionKind): Condition | undefined => person.conditions.find((item) => item.kind === kind);

export function addInjury(sim: Sim, person: Person, injury: Injury): void {
  const existing = person.injuries.find((item) => item.area === injury.area);
  const before = existing?.level ?? 0;
  if (existing === undefined) person.injuries.push(injury);
  else {
    if (existing.level >= 2 && injury.level >= 2 && existing.tended === undefined) existing.worn = true;
    existing.level = Math.max(existing.level, injury.level);
    existing.months = Math.max(existing.months, injury.months);
  }
  shorten(sim, person, 'wounds', LIFE.wound[Math.max(before, injury.level)] - LIFE.wound[before]);
}

/** 擒下一个人：对方扣着的人随之脱身。 */
export function takeCaptive(sim: Sim, captor: Person, target: Person): void {
  for (const held of sim.living) if (held.captive?.by === target.id) releaseCaptive(sim, held, 'captor_captured');
  abandonActivity(sim, target);
  target.captive = { by: captor.id, since: sim.w.month };
  sim.emit('captured', [target.id, captor.id], {}, 3);
}

export function releaseCaptive(sim: Sim, captive: Person, reason: string): void {
  if (captive.captive === null) return;
  const by = captive.captive.by;
  captive.captive = null;
  captive.freed = sim.w.month;
  // 越狱或赎出去的叛忍重新在逃。
  const entry = sim.w.rogues?.find((item) => item.person === captive.id);
  if (entry !== undefined && ['escaped', 'ransomed', 'redeemed'].includes(reason)) delete entry.jailed;
  sim.emit('captive_released', [captive.id, by], { reason }, 2);
}

/** 玩家看着的俘虏更难跑，否则还没来得及处置就走了。 */
export function escapeChance(captive: Person, captor: Person, watched = false): number {
  const chance = clamp(5000 + Math.floor((effective(captive, 'agi') - effective(captor, 'agi')) / 2) - 1000, 500, 9000);
  return watched ? Math.floor(chance / 2) : chance;
}

export function tryEscape(sim: Sim, captive: Person): boolean {
  const captor = sim.person(captive.captive!.by);
  captive.escapeTried = sim.w.month;
  const chance = escapeChance(captive, captor, sim.isPlayer(captor));
  const success = sim.chance('escape', chance);
  if (success) {
    captive.captive = null;
    captive.freed = sim.w.month;
  }
  sim.emit(success ? 'escape_succeeded' : 'escape_failed', [captive.id, captor.id], { chance }, 2);
  return success;
}

/** 手头的事每月带来的压力；休养另外减压。 */
const TOIL = { train: 25, teach: 15, learn: 15, travel: 20, patrol: 40, task: 50, rest: 0, drill: 25, gather: 40, forge: 25, rehearse: 25, exam: 20, sage: 25, study: 15, project: 20 } as const;
const toil = (person: Person): number => (person.activity === null ? 0 : TOIL[person.activity.kind] + (person.activity.kind === 'train' && person.activity.intense ? 50 : 0));

/** 阶段一：压力消长、恢复与伤势愈合。压力每月自行消去十分之一，因此长久的处境决定它停在哪里。 */
export function recoverMonth(sim: Sim): void {
  for (const person of sim.living) {
    if (sim.w.month % 12 === 0) for (const axis of Object.keys(person.temperDrift) as (keyof Person['temperDrift'])[]) person.temperDrift[axis] = 0;
    sim.strain(person, toil(person) - Math.ceil(person.stress / 10));
    if (person.captive !== null) sim.strain(person, 150);
    if (sim.atWar(person)) sim.strain(person, 50);
    person.vitality = Math.min(vitalityCap(person), person.vitality + 50);
    person.energy = Math.min(energyCap(person), person.energy + 100);
    recoverChakra(person);
    mend(sim, person, 1);
  }
}

/** 好全时落下旧伤的几率（万分比），按伤的轻重：没人治过的、医师治过的；带伤又伤的再加。休养时减半。 */
export const SCARRING = { untreated: [0, 0, 800, 3000], tended: [0, 0, 200, 800], worn: 3000 };

/** 伤势好几个月；好全的记一笔，重的可能落下旧伤。 */
export function mend(sim: Sim, person: Person, months: number): void {
  if (person.injuries.length === 0) return;
  for (const injury of person.injuries) injury.months -= months;
  const done = person.injuries.filter((injury) => injury.months <= 0);
  if (done.length === 0) return;
  person.injuries = person.injuries.filter((injury) => injury.months > 0);
  sim.emit('injury_healed', [person.id], { areas: done.map((injury) => injury.area) });
  for (const injury of done) {
    const bp = (injury.tended ? SCARRING.tended : SCARRING.untreated)[injury.level] + (injury.worn ? SCARRING.worn : 0);
    if (bp === 0 || scarred(person, injury.area)) continue;
    if (!sim.chance('scar', person.activity?.kind === 'rest' ? Math.floor(bp / 2) : bp)) continue;
    person.scars = [...(person.scars ?? []), injury.area];
    person.vitality = Math.min(person.vitality, vitalityCap(person));
    sim.emit('scarred', [person.id], { area: injury.area }, sim.isPlayer(person) ? 3 : 1);
    shorten(sim, person, 'wounds', LIFE.scar);
  }
}

function fall(sim: Sim, person: Person, kind: ConditionKind, severity: number, until: number): void {
  person.conditions.push({ kind, severity, since: sim.w.month, until, calm: 0 });
  sim.emit('illness', [person.id], { kind, severity }, sim.isPlayer(person) ? 3 : 1);
  if (kind === 'fever' && severity >= 3) shorten(sim, person, 'illness', LIFE.fever);
  if (kind === 'poison') shorten(sim, person, 'poison', LIFE.poison[severity]);
}

export function harmChannel(sim: Sim, person: Person): void {
  const existing = conditionOf(person, 'channel');
  if (existing === undefined) fall(sim, person, 'channel', 1, 0);
  else existing.severity = Math.min(3, existing.severity + 1);
  person.energy = Math.min(person.energy, energyCap(person));
}

/** 毒：会医术的人打架时下毒，电脑角色心硬的才用，受控角色自己定。只耗生命到某个底线，不进死因；不医治拖几个月也会好。 */
export const POISON = { medicine: 400, empathy: 4500, chanceBP: 3500, drain: 30, floor: 300, months: [0, 4, 6, 8] };
export const usesPoison = (person: Person, controlled = false): boolean =>
  person.skills.medicine >= POISON.medicine && (controlled ? person.venom === true : person.temper.empathy < POISON.empathy);

export function poison(sim: Sim, person: Person, severity: number): void {
  if (conditionOf(person, 'poison') === undefined) fall(sim, person, 'poison', severity, sim.w.month + POISON.months[severity]);
}

/** 打赢后救治对手：伤减一级（轻伤照旧），对方记一份人情。 */
export function spare(sim: Sim, healer: Person, patient: Person): void {
  if (healer.energy < AID_ENERGY) return;
  healer.energy -= AID_ENERGY;
  const worst = [...patient.injuries].sort((a, b) => b.level - a.level)[0];
  if (worst !== undefined) {
    if (worst.level > 1) worst.level -= 1;
    worst.months = Math.min(worst.months, [0, 2, 4, 8][worst.level]);
    worst.tended = true;
  }
  grateful(sim, healer, patient);
}

function grateful(sim: Sim, healer: Person, patient: Person): void {
  sim.addXp(healer, 'medicine', 20);
  if (healer.id !== patient.id) sim.relate(patient.id, healer.id, { trust: 300, obligation: 300 });
  sim.emit('first_aid', [healer.id, patient.id], {}, sim.isPlayer(healer) || sim.isPlayer(patient) ? 2 : 1);
}

/** 场上的急救：伤减一级。 */
export function firstAid(sim: Sim, healer: Person, patient: Person): void {
  const worst = [...patient.injuries].sort((a, b) => b.level - a.level)[0];
  if (worst === undefined || worst.level < 2 || healer.energy < AID_ENERGY) return;
  healer.energy -= AID_ENERGY;
  worst.level -= 1;
  worst.months = Math.min(worst.months, [0, 2, 4, 8][worst.level]);
  worst.tended = true;
  grateful(sim, healer, patient);
}
const AID_ENERGY = 150;

/** 能根治绝症的人：三级医师，或医名到了神医。 */
export const topDoctor = (healer: Person): boolean => rankOf(healer, 'healer') >= 3 || (rankOf(healer, 'healer') > 0 && fameTier(healer) >= 3);

/** 阶段二：病程、传播与新病例。 */
export function diseaseMonth(sim: Sim): void {
  const { w, c } = sim;
  for (const person of sim.living) {
    const fever = conditionOf(person, 'fever');
    if (fever !== undefined && w.month >= fever.until) {
      person.conditions.splice(person.conditions.indexOf(fever), 1);
      person.immuneUntil = w.month + 60;
      sim.emit('illness_ended', [person.id], { kind: 'fever' });
    } else if (fever !== undefined) {
      sim.hurt(person, 40 * fever.severity);
      if (fever.severity >= 2) sim.strain(person, 50);
    }
    if (conditionOf(person, 'bane') !== undefined) sim.hurt(person, 60);
    const venom = conditionOf(person, 'poison');
    if (venom !== undefined && w.month >= venom.until) {
      person.conditions.splice(person.conditions.indexOf(venom), 1);
      sim.emit('illness_ended', [person.id], { kind: 'poison' }, sim.isPlayer(person) ? 2 : 1);
    } else if (venom !== undefined) {
      person.vitality = Math.max(Math.min(person.vitality, POISON.floor), person.vitality - POISON.drain * venom.severity);
    }
    const frailty = conditionOf(person, 'frailty');
    if (frailty !== undefined && w.month >= frailty.until && frailty.severity < 3) {
      frailty.severity += 1;
      frailty.until = w.month + 24;
    }
    if (frailty === undefined && expectedSpan(sim.w, person) - sim.age(person) <= 120 && sim.chance('disease', c.rules.frailtyBP)) fall(sim, person, 'frailty', 1, w.month + 24);
    const trauma = conditionOf(person, 'trauma');
    if (trauma !== undefined) {
      trauma.calm = person.stress < 300 ? trauma.calm + 1 : 0;
      if (trauma.calm >= 6) {
        person.conditions.splice(person.conditions.indexOf(trauma), 1);
        sim.emit('illness_ended', [person.id], { kind: 'trauma' }, sim.isPlayer(person) ? 2 : 1);
      }
    }
    person.stressHigh = person.stress >= 900 ? person.stressHigh + 1 : 0;
    if (person.stressHigh >= 3 && conditionOf(person, 'trauma') === undefined) fall(sim, person, 'trauma', 1, 0);
    person.vitality = Math.min(person.vitality, vitalityCap(person));
    person.energy = Math.min(person.energy, energyCap(person));
  }
  for (const province of c.provinces) {
    const here = sim.living.filter((person) => person.loc === province.id);
    const sick = here.filter((person) => conditionOf(person, 'fever') !== undefined).length;
    const open = here.filter((person) => conditionOf(person, 'fever') === undefined && person.immuneUntil <= w.month);
    const ward = wardOf(sim, province.id);
    const warded = (bp: number): number => Math.floor((bp * (100 - ward)) / 100);
    const infect = (person: Person): void => {
      const roll = sim.int('disease', 10000);
      fall(sim, person, 'fever', roll < 6000 ? 1 : roll < 9000 ? 2 : 3, w.month + 3);
    };
    if (sick === 0) {
      const local = sim.local(province.id);
      const base = local.length === 0 ? Math.floor(c.rules.feverBP / 2) : local.every((item) => item.stock.food === 0) ? c.rules.feverBP * 3 : c.rules.feverBP;
      if (sim.chance('disease', warded(base)) && open.length > 0) {
        const person = sim.pick('disease', open);
        infect(person);
        sim.emit('outbreak', [person.id], { province: province.id }, 2);
      }
    } else {
      for (const person of open) if (sim.chance('disease', warded(c.rules.spreadBP * Math.min(4, sick)))) infect(person);
    }
  }
}

export function escapeMonth(sim: Sim): void {
  for (const person of sim.living) if (person.captive !== null && !sim.isPlayer(person) && person.escapeTried !== sim.w.month && sim.w.rogues?.find((item) => item.person === person.id)?.jailed === undefined
    && !sim.w.spying?.cases.some((item) => item.person === person.id)) tryEscape(sim, person);
}

/** 反噬绝症：寿尽后每月的死亡几率；医师续命一次添几个月、最多几次；顶级医师治成时根治的几率。 */
export const BACKLASH = { deathBP: 5000, extend: 12, extensions: 3, cureBP: 4000 };

export function mortalityRisk(sim: Sim, person: Person): { age: number; illness: number } {
  const rules = sim.c.rules;
  // 离寿终越近越险，过了寿终拖不了多久。
  const left = expectedSpan(sim.w, person) - sim.age(person);
  const byAge = left > 60 ? 0 : left > 12 ? rules.mortality60 : left > 0 ? rules.mortality70 : rules.mortality80;
  let illness = 0;
  const bane = conditionOf(person, 'bane');
  if ((conditionOf(person, 'fever')?.severity ?? 0) >= 3 && (sim.age(person) >= 720 || person.vitality <= 200)) illness = 300;
  if ((conditionOf(person, 'frailty')?.severity ?? 0) >= 3) illness = Math.max(illness, 100);
  // 禁术反噬留下的绝症和不治之症：到了日子拖不过几个月。
  const curse = conditionOf(person, 'backlash') ?? conditionOf(person, 'incurable');
  const other = conditionOf(person, 'incurable');
  if ((curse !== undefined && sim.w.month >= curse.until) || (other !== undefined && sim.w.month >= other.until)) illness = Math.max(illness, BACKLASH.deathBP);
  // 奇毒到期没解。
  if (bane !== undefined && sim.w.month >= bane.until) illness = 10000;
  return { age: byAge, illness };
}

export type TreatTarget = ConditionKind | `injury:${Injury['area']}` | `scar:${Injury['area']}`;

export function treatmentOptions(person: Person): { target: TreatTarget; severity: number }[] {
  return [
    ...person.conditions.map((item) => ({ target: item.kind, severity: item.severity })),
    ...person.injuries.map((item) => ({ target: `injury:${item.area}` as const, severity: item.level })),
    ...(person.scars ?? []).map((area) => ({ target: `scar:${area}` as const, severity: 1 })),
  ].sort((a, b) => b.severity - a.severity || (a.target < b.target ? -1 : 1));
}

const holdsSustaining = (sim: Sim, id: number): boolean =>
  sim.w.artifacts.some((item) => item.status === 'intact' && item.holder.kind === 'person' && item.holder.id === id && item.forged === undefined && sim.c.get('artifacts', item.id).capability === 'sustaining');

/** 解毒要的查克拉控制。 */
export const ANTIDOTE_CONTROL = 2500;
/** 热病时治好一个病人长的名声。 */
export const FEVER_RENOWN = 3;

/** 治旧伤要的医师级别与查克拉控制。 */
export const SCAR_CARE = { rank: 2, control: 4000 };

/** calledOn：病人上门求治，医师手头有事也抽得出空。 */
export function treatmentProblem(sim: Sim, healer: Person, patient: Person, target: string, calledOn = false): string | null {
  if (rankOf(healer, 'healer') === 0) return 'HEALER_REQUIRED';
  if (!present(healer) || (!calledOn && healer.activity !== null)) return 'CHARACTER_BUSY';
  if (patient.died !== null || inRealm(patient) || patient.loc !== healer.loc) return 'PATIENT_UNAVAILABLE';
  if (!treatmentOptions(patient).some((item) => item.target === target)) return 'TREATMENT_NOT_NEEDED';
  if (patient.treated === sim.w.month) return 'TREATMENT_ALREADY_DONE';
  if (healer.energy < 200) return 'INSUFFICIENT_ENERGY';
  if (!sim.local(healer.loc).some((item) => item.stock.materials >= 1)) return 'INSUFFICIENT_STOCK';
  const tier = tierFor(healer, target);
  if (target === 'channel' && tier < 2 && rankOf(healer, 'healer') < 3 && !holdsSustaining(sim, healer.id)) return 'TREATMENT_REQUIREMENTS';
  if ((target === 'backlash' || target === 'incurable' || target === 'rejection') && rankOf(healer, 'healer') < 2 && !topDoctor(healer)) return 'TREATMENT_REQUIREMENTS';
  if (target.startsWith('scar:') && tier < 2 && (rankOf(healer, 'healer') < SCAR_CARE.rank || healer.control < SCAR_CARE.control)) return 'SCAR_REQUIREMENTS';
  if (target === 'poison' && tier < 2 && healer.control < ANTIDOTE_CONTROL) return 'POISON_REQUIREMENTS';
  if (target === 'bane' && tier < 2) return 'BANE_REQUIREMENTS';
  const herb = herbNeeded(patient, target);
  if (herb !== null && herbSource(sim, healer, herb) === undefined) return 'HERB_MISSING';
  return null;
}

export function treatmentChance(healer: Person, patient: Person, target: string): number {
  const severity = target.startsWith('scar:') ? 2 : treatmentOptions(patient).find((item) => item.target === target)?.severity ?? 1;
  // 查克拉控制高的下手更稳。
  const steady = clamp(Math.trunc((healer.control - 3700) / 4), -500, 1000);
  if (target === 'poison' && tierFor(healer, target) >= 3) return 9500;
  return clamp(MEDICAL.bonusBP * tierFor(healer, target) + 4000 + 1500 * rankOf(healer, 'healer') + Math.min(1500, Math.floor(healer.skills.medicine / 2)) - 1000 * severity + steady, 1000, 9500);
}

/** 这一治对得上哪种药材；旧伤、心病和衰老用不上。 */
export function herbFor(target: string): GoodId | null {
  if (target === 'poison' || target === 'bane') return 'herbAntidote';
  if (target === 'fever') return 'herbFever';
  return target.startsWith('injury:') || target === 'channel' || target === 'rejection' ? 'herbWound' : null;
}
/** 重症、疫病和解毒缺了药就治不了；小伤小病照治。 */
export function herbNeeded(patient: Person, target: string): GoodId | null {
  const herb = herbFor(target);
  if (herb === null) return null;
  const severity = treatmentOptions(patient).find((item) => item.target === target)?.severity ?? 0;
  return target === 'fever' || target === 'poison' || target === 'bane' || severity >= 3 ? herb : null;
}
/** 药出自医师自己身上，没有就从当地市面拿。 */
const herbSource = (sim: Sim, healer: Person, herb: GoodId): Person | Settlement | undefined =>
  held(healer, herb) > 0 ? healer : sim.local(healer.loc).find((town) => stockOf(town, herb) > 0);

/** 诊金：伤病按轻重每级两枚钱，旧伤六枚；高价翻倍。 */
export const FEE = { level: 2, scar: 6, dear: 2 };

export function priceOf(sim: Sim, healer: Person): ClinicPrice {
  if (sim.isPlayer(healer)) return healer.clinic ?? 'fair';
  return healer.temper.empathy >= 6500 ? 'free' : healer.temper.ambition >= 6500 ? 'dear' : 'fair';
}

const family = (sim: Sim, a: Person, b: Person): boolean => a.parents.includes(b.id) || b.parents.includes(a.id) || partnerOf(sim, a.id) === b.id;

/** 医师开给这位病人的诊金。家人不收钱，同族不开高价。 */
export function listFee(sim: Sim, healer: Person, patient: Person, target: string): number {
  if (healer.id === patient.id || family(sim, healer, patient)) return 0;
  const price = priceOf(sim, healer);
  if (price === 'free') return 0;
  const base = priced(sim, sim.mainSettlement(healer.loc), 'medicine', target.startsWith('scar:') ? FEE.scar : FEE.level * (treatmentOptions(patient).find((item) => item.target === target)?.severity ?? 1));
  const asked = price === 'dear' && !(healer.clan !== null && healer.clan === patient.clan) ? base * FEE.dear : base;
  // 医名高的诊金重，但付不起这份抬价的仍按原价。
  const famed = Math.floor((asked * (2 + fameTier(healer))) / 2);
  // 医术榜上的再加价，规矩一样：付不起抬价的按原价。
  const ranked = famed + rankBonus(sim, healer, ['medicine'], famed);
  // 当地缺这味药，小伤小病也贵一层。
  const herb = herbFor(target);
  const short = herb !== null && herbSource(sim, healer, herb) === undefined ? ranked + FEE.level : ranked;
  return patient.coins >= short ? short : patient.coins >= ranked ? ranked : patient.coins >= famed ? famed : asked;
}

/** 实收多少；付不起时，危重的照救，仁厚的义诊，别的医师不接（null）。 */
export function charge(sim: Sim, healer: Person, patient: Person, target: string): number | null {
  const fee = listFee(sim, healer, patient, target);
  if (patient.coins >= fee) return fee;
  const critical = (treatmentOptions(patient).find((item) => item.target === target)?.severity ?? 0) >= 3;
  return critical || healer.temper.empathy >= 5000 ? 0 : null;
}

/** 电脑医师不肯治仇人和交战国的人，仁厚的例外。 */
export const refuses = (sim: Sim, healer: Person, patient: Person): boolean => {
  const feeling = relationOf(sim.w, healer.id, patient.id);
  const foe = sim.w.wars.some((war) => [war.aggressor, war.defender].every((side) => side === healer.nation || side === patient.nation) && healer.nation !== patient.nation);
  return healer.temper.empathy < 6500 && (foe || feeling.trust <= -1000 || feeling.rivalry >= 4000);
};

/** 上门求治成不成。 */
export function careProblem(sim: Sim, patient: Person, healer: Person, target: string): string | null {
  if (healer.id === patient.id) return 'INVALID_VALUE';
  const problem = treatmentProblem(sim, healer, patient, target, true);
  if (problem !== null) return problem;
  if (refuses(sim, healer, patient)) return 'HEALER_REFUSES';
  return charge(sim, healer, patient, target) === null ? 'INSUFFICIENT_COINS' : null;
}

export function treat(sim: Sim, healer: Person, patient: Person, target: TreatTarget): boolean {
  const chance = treatmentChance(healer, patient, target);
  // 受控角色出手救人时，对方付不起就不收。
  const fee = charge(sim, healer, patient, target) ?? 0;
  const severity = target.startsWith('scar:') ? 2 : treatmentOptions(patient).find((item) => item.target === target)?.severity ?? 1;
  const tier = tierFor(healer, target);
  const herb = herbNeeded(patient, target);
  const source = herb === null ? undefined : herbSource(sim, healer, herb);
  if (source !== undefined) adjust(source, herb!, -1);
  patient.coins -= fee;
  healer.coins += fee;
  // 在私人医馆坐诊，诊金一半归馆主。
  const owner = worksAt(sim, healer.id)?.owner;
  if (owner !== undefined && owner !== healer.id) {
    const share = Math.floor(fee / 2);
    healer.coins -= share;
    sim.person(owner).coins += share;
  }
  const supplies = sim.local(healer.loc).filter((item) => item.stock.materials >= 1).sort((a, b) => (a.id < b.id ? -1 : 1))[0];
  supplies.stock.materials -= 1;
  healer.energy -= 200;
  patient.treated = sim.w.month;
  const success = sim.chance('treatment', chance);
  if (!success) sim.hurt(patient, 20);
  else if (target.startsWith('injury:')) {
    const injury = patient.injuries.find((item) => `injury:${item.area}` === target)!;
    if (injury.tended === undefined) restore(sim, patient, 'wounds', Math.floor(LIFE.wound[injury.level] / 2));
    injury.tended = true;
    mend(sim, patient, tier >= 3 ? injury.months : rankOf(healer, 'healer'));
  } else if (target.startsWith('scar:')) {
    patient.scars = patient.scars!.filter((area) => `scar:${area}` !== target);
    restore(sim, patient, 'wounds', LIFE.scar / 2);
  } else {
    const condition = conditionOf(patient, target as ConditionKind)!;
    if (condition.kind === 'backlash' || condition.kind === 'incurable') {
      // 顶级医师和神医有机会根治，别的只能续命。
      if (topDoctor(healer) && sim.chance('treatment', BACKLASH.cureBP)) patient.conditions.splice(patient.conditions.indexOf(condition), 1);
      else if (condition.calm < BACKLASH.extensions) {
        condition.calm += 1;
        condition.until = Math.max(condition.until, sim.w.month) + BACKLASH.extend;
      }
    }
    else if (condition.kind === 'frailty') condition.until = Math.max(condition.until, sim.w.month) + 12;
    else if (condition.kind === 'channel' && condition.severity > 1 && tier < 3) condition.severity -= 1;
    else {
      patient.conditions.splice(patient.conditions.indexOf(condition), 1);
      if (condition.kind === 'poison') restore(sim, patient, 'poison', Math.floor(LIFE.poison[condition.severity] / 2));
      if (condition.kind === 'fever' && condition.severity >= 3) restore(sim, patient, 'illness', LIFE.fever / 2);
      if (condition.kind === 'fever') {
        patient.immuneUntil = sim.w.month + 60;
        if (healer.id !== patient.id) sim.fame(healer, FEVER_RENOWN);
        if (tier >= 2) healer.immuneUntil = Math.max(healer.immuneUntil, sim.w.month + 60);
        if (tier >= 3) curedToo(sim, healer, patient);
      }
    }
  }
  sim.addXp(healer, 'medicine', 20);
  if (healer.id !== patient.id) sim.relate(patient.id, healer.id, { trust: 100, obligation: 50 * (1 + fameTier(healer)) });
  if (success) recordCase(sim, healer, target);
  reputation(sim, healer, patient, severity, success);
  sim.emit('treatment', [healer.id, patient.id], { target, success, chance, fee }, sim.isPlayer(patient) || sim.isPlayer(healer) ? 2 : 1);
  return success;
}

/** 解瘟大方：同地另两名热病病人一并治好。 */
function curedToo(sim: Sim, healer: Person, first: Person): void {
  for (const other of sim.living.filter((item) => item.id !== first.id && item.loc === healer.loc && conditionOf(item, 'fever') !== undefined).slice(0, 2)) {
    other.conditions.splice(other.conditions.indexOf(conditionOf(other, 'fever')!), 1);
    other.immuneUntil = sim.w.month + 60;
    sim.emit('illness_ended', [other.id], { kind: 'fever' }, sim.isPlayer(other) ? 2 : 1);
  }
}

/** 名医的病人里会有大人物专程赶来。 */
function summon(sim: Sim, healer: Person): void {
  if (fameTier(healer) < 2 || !present(healer) || !sim.chance('medical', MEDICAL.visitBP)) return;
  const patient = sim.living.find((person) => !sim.isPlayer(person) && person.id !== healer.id && person.loc !== healer.loc && present(person) && person.activity === null
    && treatmentOptions(person).some((item) => item.severity >= 2) && eminent(sim, person) && !refuses(sim, healer, person));
  if (patient === undefined) return;
  startTravel(sim, patient, healer.loc);
  sim.emit('patient_coming', [patient.id, healer.id], {}, sim.isPlayer(healer) ? 3 : 1);
}

/** 受控角色开诊时每月最多接几个病人。 */
export const CLINIC_PATIENTS = 2;

/** 挑一个最急、医师也肯治的病人。 */
function attend(sim: Sim, healer: Person, calledOn: boolean): boolean {
  const patients = sim.living.filter((person) => person.loc === healer.loc && person.id !== (calledOn ? healer.id : -1) && person.treated !== sim.w.month && treatmentOptions(person).length > 0)
    .filter((person) => person.id === healer.id || !refuses(sim, healer, person))
    .map((person) => ({
      person,
      option: treatmentOptions(person).find((item) => {
        if (treatmentProblem(sim, healer, person, item.target, calledOn) !== null) return false;
        const fee = charge(sim, healer, person, item.target);
        // 受控角色的钱由自己做主：要收钱的不替他花。
        return fee !== null && (!sim.isPlayer(person) || fee === 0);
      }),
    }))
    .filter((item) => item.option !== undefined)
    .sort((a, b) => b.option!.severity - a.option!.severity || a.person.vitality - b.person.vitality || a.person.id - b.person.id);
  if (patients.length === 0) return false;
  treat(sim, healer, patients[0].person, patients[0].option!.target);
  return true;
}

export function healersMonth(sim: Sim): void {
  let done = 0;
  for (const healer of sim.living) {
    if (rankOf(healer, 'healer') > 0 && (!sim.isPlayer(healer) || (healer.clinic ?? 'closed') !== 'closed')) {
      if (!sim.isPlayer(healer)) npcStudy(sim, healer);
      summon(sim, healer);
    }
    if (sim.isPlayer(healer)) {
      if ((healer.clinic ?? 'closed') === 'closed' || (healer.activity !== null && healer.activity.kind !== 'rest')) continue;
      for (let seen = 0; seen < CLINIC_PATIENTS && attend(sim, healer, true); seen += 1);
    } else if (done < 16 && rankOf(healer, 'healer') > 0 && attend(sim, healer, false)) done += 1;
    // 在院里坐诊的每月多看一个。
    if (!sim.isPlayer(healer) && worksAt(sim, healer.id) !== undefined) attend(sim, healer, false);
  }
}
