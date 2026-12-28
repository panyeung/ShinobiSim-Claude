/**
 * 伤病大事：血继移植、不治之症与寻访名医。见 docs/MEDICINE.md。
 * 随机只用 graft 与 ailment 两条流。
 */
import type { Eye, Person } from '../types';
import { present, rankOf, type Sim } from '../sim';
import { clamp } from '../util';
import { startTravel } from './activity';
import { BLOOD, awaken } from './blood';
import { runCombat } from './combat';
import { addInjury, conditionOf, refuses, topDoctor } from './health';
import { shorten } from './lifespan';
import { tierOf } from './medicine';
import { adjust, held, stockOf } from './supply';

export const GRAFT = {
  /** 遗体放几个月还能取眼。 */
  corpseMonths: 6,
  fee: 30,
  herbs: 2,
  energy: 400,
  /** 成算（万分比）：起点、每层外科、同族相合、上下限。 */
  base: 2000, perTier: 500, kin: 1500, least: 1000, most: 6000,
  /** 成了以后的排异期（月）和每月掉的生命。 */
  rejection: 12, drain: 40,
  /** 失败折寿（月）。 */
  shorten: 24,
  /** 带着移植来的眼，每月被猎眼人找上的机会（万分比）。 */
  huntBP: 150,
  /** 旁人动这个念头的机会（万分比）。 */
  npcBP: 100,
} as const;

/** 不治之症：每月起病的机会（十万分之），四十岁以上高一些；发病后还有几个月。 */
export const INCURABLE = { young: 6, old: 24, oldAge: 480, least: 24, spread: 37, seekBP: 3000 };

/** 主刀要外科第三层，或三级医师加外科第二层。 */
export const canGraft = (surgeon: Person): boolean => tierOf(surgeon, 'surgery') >= 3 || (rankOf(surgeon, 'healer') >= 3 && tierOf(surgeon, 'surgery') >= 2);

const hasBlood = (person: Person): boolean => person.fused !== null && person.blood !== null;
const hasEye = (person: Person): boolean => person.eye !== undefined && person.eye.stage > 0;
const usable = (person: Person): boolean => (hasBlood(person) || hasEye(person)) && person.harvested !== true;
/** 这具眼给得了血继：病人自己没有。 */
const givesBlood = (patient: Person, donor: Person): boolean => hasBlood(donor) && patient.blood === null;
/** 给得了瞳术：病人没开着别的眼。同一种眼是换一双好的。 */
const givesEye = (patient: Person, donor: Person): boolean => hasEye(donor) && (patient.eye === undefined || patient.eye.stage === 0 || patient.eye.kind === donor.eye!.kind);

/** 取得到眼的人：同地半年内的遗体，或自己扣着的俘虏。 */
export const donorsFor = (sim: Sim, patient: Person): Person[] => sim.w.people.filter((other) => other.id !== patient.id && usable(other) && other.loc === patient.loc
  && (other.died !== null ? sim.w.month - other.died <= GRAFT.corpseMonths && other.kin?.corpse !== true : other.captive?.by === patient.id));

export function graftChance(surgeon: Person, patient: Person, donor: Person): number {
  return clamp(GRAFT.base + GRAFT.perTier * tierOf(surgeon, 'surgery') + Math.floor(surgeon.skills.medicine / 4) + (patient.clan !== null && patient.clan === donor.clan ? GRAFT.kin : 0), GRAFT.least, GRAFT.most);
}

const herbsAt = (sim: Sim, surgeon: Person) => held(surgeon, 'herbWound') >= GRAFT.herbs ? surgeon : sim.local(surgeon.loc).find((town) => stockOf(town, 'herbWound') >= GRAFT.herbs);

export function graftProblem(sim: Sim, patient: Person, surgeon: Person, donor: Person): string | null {
  if (surgeon.id === patient.id) return 'INVALID_VALUE';
  if (sim.minor(patient)) return 'TOO_YOUNG';
  if (patient.graft !== undefined) return 'GRAFT_ALREADY';
  if (!donorsFor(sim, patient).includes(donor)) return 'GRAFT_NO_DONOR';
  if (!givesBlood(patient, donor) && !givesEye(patient, donor)) return 'GRAFT_HAS_BLOOD';
  if (!present(surgeon) || surgeon.loc !== patient.loc || surgeon.id === donor.id) return 'PATIENT_UNAVAILABLE';
  if (!canGraft(surgeon)) return 'GRAFT_SURGEON';
  if (patient.activity !== null && patient.activity.kind !== 'rest') return 'CHARACTER_BUSY';
  if (refuses(sim, surgeon, patient)) return 'HEALER_REFUSES';
  if (surgeon.energy < GRAFT.energy) return 'INSUFFICIENT_ENERGY';
  if (patient.coins < GRAFT.fee) return 'INSUFFICIENT_COINS';
  return herbsAt(sim, surgeon) === undefined ? 'HERB_MISSING' : null;
}

export function graft(sim: Sim, patient: Person, surgeon: Person, donor: Person): boolean {
  const chance = graftChance(surgeon, patient, donor);
  const [bloody, sighted] = [givesBlood(patient, donor), givesEye(patient, donor)];
  const blood = bloody ? donor.blood! : undefined;
  const taken = sighted ? { ...donor.eye! } : undefined;
  adjust(herbsAt(sim, surgeon)!, 'herbWound', -GRAFT.herbs);
  patient.coins -= GRAFT.fee;
  surgeon.coins += GRAFT.fee;
  surgeon.energy -= GRAFT.energy;
  donor.harvested = true;
  const alive = donor.died === null;
  if (alive) {
    if (bloody) donor.fused = null;
    if (sighted) {
      delete donor.eye;
      // 自己换来的眼又被取走，那次移植的瞳术记录也跟着了结。
      if (donor.graft?.eye === true) {
        delete donor.graft.eye;
        delete donor.graft.prior;
        if (donor.graft.noBlood === true) delete donor.graft;
      }
    }
    addInjury(sim, donor, { area: 'head', level: 3, months: 8 });
  }
  const success = sim.chance('graft', chance);
  if (success) {
    const prior = sighted && patient.eye !== undefined ? { ...patient.eye } : undefined;
    patient.graft = { donor: donor.id, month: sim.w.month, natures: [...patient.natures], ...(bloody ? {} : { noBlood: true as const }), ...(sighted ? { eye: true as const } : {}), ...(prior === undefined ? {} : { prior }) };
    if (bloody) {
      patient.blood = blood!;
      patient.natures = [...BLOOD[blood!].natures];
    }
    if (taken !== undefined) takeEye(patient, taken, prior);
    patient.conditions.push({ kind: 'rejection', severity: 2, since: sim.w.month, until: sim.w.month + GRAFT.rejection, calm: 0 });
  } else {
    addInjury(sim, patient, { area: 'head', level: 3, months: 8 });
    shorten(sim, patient, 'wounds', GRAFT.shorten);
  }
  sim.emit(success ? 'graft_done' : 'graft_failed', [patient.id, surgeon.id, donor.id], { ...(blood === undefined ? {} : { blood }), ...(taken === undefined ? {} : { eye: taken.kind }), chance }, sim.isPlayer(patient) || sim.isPlayer(surgeon) ? 3 : 2);
  if (success && bloody) awaken(sim, patient);
  reprisal(sim, patient, surgeon, donor);
  return success;
}

/**
 * 换上一双眼。自家血脉换同族的眼，视力跟着原主走，阶段取高的，日后照样进阶；
 * 外人换上最多到二阶，再也进不了，能力也更费力气。
 */
function takeEye(patient: Person, taken: Eye, prior: Eye | undefined): void {
  const own = prior !== undefined && prior.foreign !== true;
  const art = own && prior.art !== undefined && prior.stage >= taken.stage ? prior.art : taken.art;
  patient.eye = {
    kind: taken.kind, stage: own ? Math.max(prior.stage, taken.stage) : Math.min(2, taken.stage), ...(art === undefined ? {} : { art }),
    wear: taken.wear, fights: own ? Math.max(prior.fights, taken.fights) : 0, ...(own ? {} : { foreign: true as const }),
  };
}

/** 失主的家族和亲人记下这笔账。同族死者留给自己人的不算。 */
function reprisal(sim: Sim, patient: Person, surgeon: Person, donor: Person): void {
  if (donor.died !== null && donor.clan !== null && donor.clan === patient.clan) return;
  const wronged = sim.living.filter((other) => other.id !== patient.id && other.id !== surgeon.id && !sim.minor(other)
    && ((donor.clan !== null && other.clan === donor.clan) || other.parents.includes(donor.id) || donor.parents.includes(other.id)));
  for (const other of wronged) {
    sim.relate(other.id, patient.id, { rivalry: 3000, trust: -3000 });
    sim.relate(other.id, surgeon.id, { rivalry: 1000, trust: -1000 });
  }
  if (wronged.length > 0) sim.emit('graft_reprisal', [patient.id, donor.id], { count: wronged.length }, sim.isPlayer(patient) ? 3 : 1);
}

/** 眼保不住：血继和带来的招式一起没了，属性变回原样。 */
export function loseGraft(sim: Sim, person: Person, reason: 'rejected' | 'taken'): void {
  if (person.graft === undefined) return;
  const { noBlood, eye, prior, natures } = person.graft;
  const blood = noBlood === true ? undefined : person.blood!;
  const kind = eye === true ? person.eye?.kind : undefined;
  if (noBlood !== true) {
    person.natures = natures;
    person.blood = null;
    person.fused = null;
  }
  if (eye === true) {
    if (prior === undefined) delete person.eye;
    else person.eye = prior;
  }
  delete person.graft;
  const gone = new Set(noBlood === true ? [] : sim.c.techniques.filter((item) => item.blood !== undefined).map((item) => item.id));
  person.techniques = person.techniques.filter((id) => !gone.has(id));
  if (sim.isPlayer(person)) sim.w.player.orders = sim.w.player.orders.filter((order) => order.technique === null || !gone.has(order.technique));
  person.conditions = person.conditions.filter((item) => item.kind !== 'rejection');
  addInjury(sim, person, { area: 'head', level: 3, months: 8 });
  sim.emit('graft_lost', [person.id], { ...(blood === undefined ? {} : { blood }), ...(kind === undefined ? {} : { eye: kind }), reason }, sim.isPlayer(person) ? 3 : 2);
}

/** 猎眼人：同地心硬又够胆的忍者找上门，赢了就把眼夺走。 */
function eyeHunt(sim: Sim, holder: Person, power: (person: Person) => number): void {
  if (!present(holder) || !sim.chance('graft', GRAFT.huntBP)) return;
  const hunters = sim.living.filter((other) => other.id !== holder.id && !sim.isPlayer(other) && other.loc === holder.loc && present(other) && other.activity === null
    && other.ninja > 0 && !sim.minor(other) && other.temper.empathy < 3500 && other.temper.caution < 6000);
  if (hunters.length === 0) return;
  const hunter = sim.pick('graft', hunters);
  sim.emit('eye_hunt', [hunter.id, holder.id], {}, sim.isPlayer(holder) ? 3 : 1);
  const { down } = runCombat(sim, { mode: 'hostile', objective: 'defeat', sides: [[hunter.id], [holder.id]], orders: sim.isPlayer(holder) ? { [holder.id]: sim.w.player.orders } : {} }, power);
  sim.relate(holder.id, hunter.id, { rivalry: 3000, trust: -3000 });
  if (hunter.died === null && !down.includes(hunter.id) && (down.includes(holder.id) || holder.died !== null)) loseGraft(sim, holder, 'taken');
}

/** 每月：排异、猎眼人、不治之症起病、垂危者寻访名医。 */
export function ailmentMonth(sim: Sim, power: (person: Person) => number): void {
  const doctors = sim.living.filter((person) => present(person) && topDoctor(person));
  const surgeons = sim.living.filter((person) => !sim.isPlayer(person) && present(person) && canGraft(person));
  for (const person of sim.living.slice()) {
    if (person.died !== null) continue;
    const rejection = conditionOf(person, 'rejection');
    if (rejection !== undefined) {
      if (sim.w.month >= rejection.until) loseGraft(sim, person, 'rejected');
      else sim.hurt(person, GRAFT.drain);
    }
    if (person.graft !== undefined) eyeHunt(sim, person, power);
    if (person.died !== null) continue;
    const age = sim.age(person);
    if (!sim.minor(person) && conditionOf(person, 'incurable') === undefined && sim.int('ailment', 100000) < (age >= INCURABLE.oldAge ? INCURABLE.old : INCURABLE.young)) {
      person.conditions.push({ kind: 'incurable', severity: 3, since: sim.w.month, until: sim.w.month + INCURABLE.least + sim.int('ailment', INCURABLE.spread), calm: 0 });
      sim.emit('illness', [person.id], { kind: 'incurable', severity: 3 }, sim.isPlayer(person) ? 3 : 1);
    }
    if (sim.isPlayer(person)) continue;
    const fatal = person.conditions.some((item) => item.kind === 'incurable' || item.kind === 'backlash');
    if (fatal && present(person) && person.activity === null && !sim.minor(person) && doctors.length > 0 && !doctors.some((item) => item.loc === person.loc) && sim.chance('ailment', INCURABLE.seekBP)) {
      startTravel(sim, person, doctors[0].loc);
    }
    // 野心重、心肠硬的人偶尔自己去换一双眼。
    if (person.blood === null && person.eye === undefined && person.graft === undefined && person.temper.ambition >= 7000 && person.temper.empathy < 3500 && person.ninja > 0 && surgeons.length > 0 && sim.chance('graft', GRAFT.npcBP)) {
      const surgeon = surgeons.find((item) => item.loc === person.loc && item.id !== person.id);
      const donor = surgeon === undefined ? undefined : donorsFor(sim, person).find((item) => item.id !== surgeon.id && !sim.isPlayer(item));
      if (surgeon !== undefined && donor !== undefined && graftProblem(sim, person, surgeon, donor) === null) graft(sim, person, surgeon, donor);
    }
  }
}
