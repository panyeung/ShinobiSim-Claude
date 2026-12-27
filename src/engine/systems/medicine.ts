/**
 * 医生生涯：专科医术、病例与医名。见 docs/MEDICINE.md。
 */
import { rankOf, present, type Sim } from '../sim';
import { MED_FIELDS, type Doctor, type MedField, type Person } from '../types';
import { clamp } from '../util';

export interface MedArt { id: string; field: MedField; tier: 1 | 2 | 3; name: string; desc: string }

const art = (field: MedField, tier: 1 | 2 | 3, name: string, desc: string): MedArt => ({ id: `${field}${tier}`, field, tier, name, desc });

export const MED_ARTS: readonly MedArt[] = [
  art('surgery', 1, '缝合术', '医伤更稳。'),
  art('surgery', 2, '续筋术', '不必二级医师和四千控制也能治旧伤。'),
  art('surgery', 3, '接骨续脉', '伤势一次治好全部月数。'),
  art('antidote', 1, '验毒术', '解毒更稳。'),
  art('antidote', 2, '抽毒术', '解毒不再要求查克拉控制。'),
  art('antidote', 3, '百解方', '解毒几乎不失手。'),
  art('meridian', 1, '通络术', '调理经络更稳。'),
  art('meridian', 2, '归元术', '不必三级医师也能治经络损伤。'),
  art('meridian', 3, '重塑经络', '经络损伤一次治好。'),
  art('epidemic', 1, '辨症术', '治热病更稳。'),
  art('epidemic', 2, '避瘟方', '治热病时自己五年不染。'),
  art('epidemic', 3, '解瘟大方', '治好一人，同地另两名热病病人一并治好。'),
];

export const artOf = (id: string): MedArt | undefined => MED_ARTS.find((item) => item.id === id);

export const MEDICAL = {
  /** 看过这么多例本科病人才悟出第二、第三层。 */
  cases: [0, 0, 5, 12],
  /** 每层医术给本科治疗加的成算。 */
  bonusBP: 500,
  /** 学入门医术要的医术经验。 */
  study: 100,
  bookMonths: 3,
  bookFee: 6,
  masterMonths: 2,
  /** 跟师父学的，起手算看过几例。 */
  masterCases: 2,
  /** 电脑医师每月自己学会一门入门医术的机会（万分比）。 */
  npcStudyBP: 50,
  /** 医名分档：无名、小有医名、名医、神医。 */
  fame: [0, 30, 100, 250],
  /** 按病势轻重长的医名；大人物翻倍。 */
  gain: [0, 1, 3, 6],
  /** 重症或大人物治坏了掉的医名，与家里人少掉的信任。 */
  loss: 10,
  grudge: 400,
  /** 名声到这里就算大人物。 */
  eminentRenown: 200,
  /** 名医每月有大人物专程上门的机会（万分比）。 */
  visitBP: 800,
} as const;

export const FAME_TITLE = ['无名', '小有医名', '名医', '神医'] as const;

export const artsOf = (person: Person): readonly string[] => person.doctor?.arts ?? [];
export const casesOf = (person: Person, field: MedField): number => person.doctor?.cases[field] ?? 0;
export const tierOf = (person: Person, field: MedField): number => MED_ARTS.reduce((best, item) => (item.field === field && artsOf(person).includes(item.id) ? Math.max(best, item.tier) : best), 0);
export const medicalFame = (person: Person): number => person.doctor?.fame ?? 0;
export const fameTier = (person: Person): number => MEDICAL.fame.filter((need) => medicalFame(person) >= need).length - 1;

export function fieldOf(target: string): MedField | null {
  if (target.startsWith('injury:') || target.startsWith('scar:')) return 'surgery';
  return target === 'rejection' ? 'surgery' : target === 'poison' || target === 'bane' ? 'antidote' : target === 'channel' ? 'meridian' : target === 'fever' ? 'epidemic' : null;
}

export const tierFor = (healer: Person, target: string): number => {
  const field = fieldOf(target);
  return field === null ? 0 : tierOf(healer, field);
};

const doctorOf = (person: Person): Doctor => (person.doctor ??= { arts: [], cases: {}, fame: 0 });

export function grantArt(sim: Sim, person: Person, id: string, from: number | null): void {
  const doctor = doctorOf(person);
  if (doctor.arts.includes(id)) return;
  doctor.arts.push(id);
  sim.emit('art_learned', from === null ? [person.id] : [person.id, from], { art: id }, sim.isPlayer(person) || (from !== null && sim.isPlayer(sim.person(from))) ? 2 : 1);
}

/** 学一门入门医术：照医书（master 为 null）或跟会的人学。第二、三层只能从病例里悟。 */
export function medArtProblem(sim: Sim, learner: Person, id: string, master: Person | null): string | null {
  const item = artOf(id);
  if (item === undefined || item.tier !== 1) return 'INVALID_VALUE';
  if (artsOf(learner).includes(id)) return 'ART_KNOWN';
  if (rankOf(learner, 'healer') === 0) return 'HEALER_REQUIRED';
  if (learner.skills.medicine < MEDICAL.study) return 'SKILL_TOO_LOW';
  if (master !== null) return artsOf(master).includes(id) ? null : 'ART_NOT_KNOWN';
  if (learner.coins < MEDICAL.bookFee) return 'INSUFFICIENT_COINS';
  const academy = sim.w.institutions.some((inst) => inst.blueprint === 'academy' && inst.status === 'active' && sim.settlement(inst.settlement).province === learner.loc);
  return academy ? null : 'BOOK_UNAVAILABLE';
}

/** 学成。跟师父学的带着师父讲过的几个病例。 */
export function finishStudy(sim: Sim, learner: Person, id: string, master: Person | null): void {
  const item = artOf(id);
  if (item === undefined) return;
  grantArt(sim, learner, id, master?.id ?? null);
  if (master !== null) {
    const doctor = doctorOf(learner);
    doctor.cases[item.field] = casesOf(learner, item.field) + MEDICAL.masterCases;
  }
}

/** 嫡传弟子从师父那里得一门对方还没学过的入门医术。 */
export function inheritArt(sim: Sim, mentor: Person, pupil: Person): boolean {
  const next = MED_ARTS.find((item) => item.tier === 1 && artsOf(mentor).includes(item.id) && !artsOf(pupil).includes(item.id));
  if (next === undefined || rankOf(pupil, 'healer') === 0) return false;
  finishStudy(sim, pupil, next.id, mentor);
  return true;
}

/** 看过一例本科病人；够数就悟出下一层。 */
export function recordCase(sim: Sim, healer: Person, target: string): void {
  const field = fieldOf(target);
  if (field === null) return;
  const doctor = doctorOf(healer);
  doctor.cases[field] = casesOf(healer, field) + 1;
  const tier = tierOf(healer, field);
  if (tier === 0 || tier >= 3 || doctor.cases[field]! < MEDICAL.cases[tier + 1]) return;
  grantArt(sim, healer, `${field}${tier + 1}`, null);
}

/** 大人物：某影、族长、掌一方事务的人，或名声很大。 */
export const eminent = (sim: Sim, person: Person): boolean => person.renown >= MEDICAL.eminentRenown
  || sim.w.nations.some((nation) => nation.ruler === person.id)
  || sim.w.clans.some((clan) => clan.leader === person.id)
  || (present(person) && sim.canCommand(person, person.loc));

/** 治完一例以后医名的涨落。只有重症和大人物治坏了才掉。 */
export function reputation(sim: Sim, healer: Person, patient: Person, severity: number, success: boolean): void {
  if (healer.id === patient.id) return;
  const great = eminent(sim, patient);
  const doctor = doctorOf(healer);
  if (success) {
    const before = fameTier(healer);
    doctor.fame = clamp(doctor.fame + MEDICAL.gain[severity] * (great ? 2 : 1), 0, 1000);
    if (fameTier(healer) > before) sim.emit('medical_fame', [healer.id], { tier: fameTier(healer) }, sim.isPlayer(healer) ? 3 : 1);
    return;
  }
  if (severity < 3 && !great) return;
  doctor.fame = clamp(doctor.fame - MEDICAL.loss, 0, 1000);
  const kin = sim.living.filter((other) => other.id !== healer.id && (other.parents.includes(patient.id) || patient.parents.includes(other.id)));
  for (const other of kin) sim.relate(other.id, healer.id, { trust: -MEDICAL.grudge });
  sim.emit('botched', [healer.id, patient.id], {}, sim.isPlayer(healer) || sim.isPlayer(patient) ? 3 : 1);
}

/** 电脑医师慢慢学会入门医术。 */
export function npcStudy(sim: Sim, healer: Person): void {
  if (healer.skills.medicine < MEDICAL.study || !sim.chance('medical', MEDICAL.npcStudyBP)) return;
  const open = MED_FIELDS.filter((field) => tierOf(healer, field) === 0);
  if (open.length > 0) grantArt(sim, healer, `${sim.pick('medical', open)}1`, null);
}
