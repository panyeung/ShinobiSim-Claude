/**
 * 师徒与亲子的培养：培养方向、陪练、嫡传弟子与突破时刻。见 docs/MENTOR.md。
 */
import { mayInherit } from './clan-art';
import { seniorTo, teachingMerit } from './clan';
import { ADULT, idle, present, type Sim } from '../sim';
import { COMBAT_SKILLS, type BreakthroughChoice, type BreakthroughKind, type Bond, type Person, type Skill } from '../types';
import { interruptible, monthlyXp, TRAIN_ENERGY } from './activity';
import { bodyReady } from './grade';
import { needXp } from './nature';
import { inheritArt } from './medicine';
import { NINJA } from './ninja';
import { squadLedBy, willing } from './squad';
import { TALENTS } from './talent';

export const MENTOR = {
  /** 受指点的年纪：满 6 岁、不满 30 岁。 */
  minAge: 72,
  maxAge: 360,
  /** 定了方向以后自己修习这一门多学百分之几。 */
  focusBonus: 20,
  /** 陪练一个月按自己修习的百分之几算。 */
  nurtureShare: 200,
  /** 嫡传弟子陪练时学到师父一招的机会（万分比）。 */
  passBP: 2500,
  /** 收嫡传弟子：弟子至少 12 岁，愿意的门槛。 */
  heirAge: 144,
  heirWilling: 300,
  /** 旁人收嫡传弟子的机会与要的信任。 */
  npcHeirBP: 100,
  npcHeirTrust: 3000,
  /** 弟子升上忍时师父得的名声，弟子承衣钵时得的名声。 */
  honor: 15,
  legacyRenown: 10,
  /** 师父去世时弟子得到两人差距四分之一的心得，最多这么多。 */
  insightCap: 300,
  /** 突破时刻：每月出现的机会、两次之间隔多少个月、多久不答复作罢。 */
  momentBP: 500,
  npcMomentBP: 30,
  cooldown: 24,
  answerWithin: 2,
  /** 选对时天赋升一档的机会。 */
  raiseBP: 4000,
} as const;

export const bondsOf = (sim: Sim): Bond[] => sim.w.bonds ?? [];
export const bondOf = (sim: Sim, pupil: number): Bond | undefined => bondsOf(sim).find((bond) => bond.pupil === pupil);
export const heirPupilOf = (sim: Sim, mentor: number): Bond | undefined => bondsOf(sim).find((bond) => bond.mentor === mentor && bond.heir === true);

/** 有资格指点：自己的孩子、小队里的下忍、教出来的人，或早已结下的师徒。 */
export function guides(sim: Sim, mentor: Person, pupil: Person): boolean {
  if (mentor.id === pupil.id || mentor.died !== null || pupil.died !== null) return false;
  return pupil.parents.includes(mentor.id) || bondOf(sim, pupil.id)?.mentor === mentor.id || sim.w.mentors.includes(`${mentor.id}>${pupil.id}`)
    || seniorTo(sim, mentor, pupil)
    || squadLedBy(sim, mentor.id)?.members.some((member) => member.id === pupil.id) === true;
}

export function focusProblem(sim: Sim, mentor: Person, pupil: Person): string | null {
  if (!guides(sim, mentor, pupil)) return 'NOT_YOUR_PUPIL';
  if (sim.age(mentor) < ADULT) return 'TOO_YOUNG';
  if (sim.age(pupil) < MENTOR.minAge || sim.age(pupil) >= MENTOR.maxAge) return 'PUPIL_AGE';
  if (!present(mentor) || !present(pupil) || mentor.loc !== pupil.loc) return 'PARTNER_UNAVAILABLE';
  const bond = bondOf(sim, pupil.id);
  return bond?.heir === true && bond.mentor !== mentor.id ? 'PUPIL_TAKEN' : null;
}

export function setFocus(sim: Sim, mentor: Person, pupil: Person, skill: Skill): void {
  const old = bondOf(sim, pupil.id);
  if (old?.mentor === mentor.id) old.skill = skill;
  else sim.w.bonds = [...bondsOf(sim).filter((bond) => bond !== old), { pupil: pupil.id, mentor: mentor.id, skill }];
}

export function dropBond(sim: Sim, pupil: number): void {
  sim.w.bonds = bondsOf(sim).filter((bond) => bond.pupil !== pupil);
  if (sim.w.breakthrough?.pupil === pupil) delete sim.w.breakthrough;
}

export function accompanyProblem(sim: Sim, mentor: Person, pupil: Person): string | null {
  const bond = bondOf(sim, pupil.id);
  if (bond === undefined || bond.mentor !== mentor.id) return 'PUPIL_NO_FOCUS';
  const problem = focusProblem(sim, mentor, pupil);
  if (problem !== null) return problem;
  if (!idle(mentor)) return 'CHARACTER_BUSY';
  if (!interruptible(pupil)) return 'PARTNER_UNAVAILABLE';
  if (mentor.energy < TRAIN_ENERGY || pupil.energy < TRAIN_ENERGY) return 'INSUFFICIENT_ENERGY';
  return mentor.skills[bond.skill] > pupil.skills[bond.skill] ? null : 'NOTHING_TO_TEACH';
}

/** 陪练占两人一个月，师父自己练不了。 */
export function accompany(sim: Sim, mentor: Person, pupil: Person): void {
  const { skill } = bondOf(sim, pupil.id)!;
  teachingMerit(sim, mentor, pupil);
  mentor.energy -= TRAIN_ENERGY;
  mentor.activity = { kind: 'teach', student: pupil.id, skill, left: 1, total: 1 };
  pupil.activity = { kind: 'learn', teacher: mentor.id, skill, left: 1, total: 1, nurture: true };
  sim.emit('accompany_started', [mentor.id, pupil.id], { skill }, sim.isPlayer(mentor) || sim.isPlayer(pupil) ? 2 : 1);
}

/** 师父会、弟子够得上的一招。 */
const inheritable = (sim: Sim, mentor: Person, pupil: Person, skill?: Skill): string | undefined =>
  [...sim.c.techniques].reverse().find((item) => (skill === undefined || item.skill === skill) && mentor.techniques.includes(item.id)
    && !pupil.techniques.includes(item.id) && needXp(pupil, item) <= pupil.skills[item.skill] && bodyReady(pupil, item) && mayInherit(sim, pupil, item))?.id;

function pass(sim: Sim, mentor: Person, pupil: Person, technique: string): void {
  pupil.techniques.push(technique);
  sim.emit('technique_learned', [pupil.id, mentor.id], { technique, from: mentor.id }, 2);
}

/** 陪练满月。 */
export function accompanied(sim: Sim, mentor: Person, pupil: Person, skill: Skill): void {
  sim.relate(pupil.id, mentor.id, { trust: 200, affection: 100 });
  sim.relate(mentor.id, pupil.id, { affection: 150 });
  if (bondOf(sim, pupil.id)?.heir !== true) return;
  const technique = inheritable(sim, mentor, pupil, skill);
  if (technique !== undefined && sim.chance('mentor', MENTOR.passBP)) pass(sim, mentor, pupil, technique);
  if (skill === 'medicine' && sim.chance('medical', MENTOR.passBP)) inheritArt(sim, mentor, pupil);
}

export function heirProblem(sim: Sim, mentor: Person, pupil: Person): string | null {
  const bond = bondOf(sim, pupil.id);
  if (bond === undefined || bond.mentor !== mentor.id) return 'PUPIL_NO_FOCUS';
  const problem = focusProblem(sim, mentor, pupil);
  if (problem !== null) return problem;
  if (heirPupilOf(sim, mentor.id) !== undefined) return 'HEIR_PUPIL_TAKEN';
  if (sim.age(pupil) < MENTOR.heirAge) return 'PUPIL_AGE';
  return willing(sim, pupil, mentor, MENTOR.heirWilling) ? null : 'SQUAD_UNWILLING';
}

export function takeHeir(sim: Sim, mentor: Person, pupil: Person): void {
  bondOf(sim, pupil.id)!.heir = true;
  sim.relate(pupil.id, mentor.id, { trust: 500, obligation: 1000 });
  sim.relate(mentor.id, pupil.id, { trust: 500, affection: 500 });
  const link = `${mentor.id}>${pupil.id}`;
  if (!sim.w.mentors.includes(link)) sim.w.mentors.push(link);
  sim.emit('heir_pupil', [mentor.id, pupil.id], {}, sim.isPlayer(mentor) || sim.isPlayer(pupil) ? 2 : 1);
}

/** 师父去世时嫡传弟子承衣钵；任一方去世，师徒记录作废。 */
export function dropFromBonds(sim: Sim, dead: Person): void {
  if (sim.w.breakthrough !== undefined && (sim.w.breakthrough.pupil === dead.id || sim.w.breakthrough.mentor === dead.id)) delete sim.w.breakthrough;
  const bond = heirPupilOf(sim, dead.id);
  if (bond !== undefined) {
    const pupil = sim.person(bond.pupil);
    if (pupil.died === null) {
      sim.addXp(pupil, bond.skill, Math.min(MENTOR.insightCap, Math.max(0, Math.floor((dead.skills[bond.skill] - pupil.skills[bond.skill]) / 4))));
      const technique = inheritable(sim, dead, pupil);
      if (technique !== undefined) pass(sim, dead, pupil, technique);
      inheritArt(sim, dead, pupil);
      sim.fame(pupil, MENTOR.legacyRenown);
      sim.emit('legacy_passed', [pupil.id, dead.id], {}, sim.isPlayer(dead) || sim.isPlayer(pupil) ? 3 : 2);
    }
  }
  if (sim.w.bonds !== undefined) sim.w.bonds = sim.w.bonds.filter((item) => item.pupil !== dead.id && item.mentor !== dead.id);
}

/** 哪种回应管用，看弟子的性情：有野心的要逼一把，重情的要开解，好奇的让对方自己悟。 */
export function rightChoice(pupil: Person): BreakthroughChoice {
  const { ambition, empathy, caution, curiosity } = pupil.temper;
  const scores: [BreakthroughChoice, number][] = [['push', ambition], ['talk', Math.max(empathy, caution)], ['wait', curiosity]];
  return scores.reduce((a, b) => (b[1] > a[1] ? b : a))[0];
}

export function resolveBreakthrough(sim: Sim, mentor: Person, pupil: Person, skill: Skill, choice: BreakthroughChoice): void {
  const bond = bondOf(sim, pupil.id);
  if (bond !== undefined) bond.last = sim.w.month;
  const mine = sim.isPlayer(mentor) || sim.isPlayer(pupil);
  if (choice !== rightChoice(pupil)) {
    sim.strain(pupil, 100);
    sim.relate(pupil.id, mentor.id, { trust: -100 });
    sim.emit('breakthrough_missed', [pupil.id, mentor.id], { choice }, mine ? 2 : 1);
    return;
  }
  sim.relate(pupil.id, mentor.id, { trust: 300, affection: 200 });
  sim.strain(pupil, -200);
  if (pupil.talent[skill] < TALENTS.length - 1 && sim.chance('mentor', MENTOR.raiseBP)) {
    pupil.talent[skill] += 1;
    sim.emit('talent_raised', [pupil.id], { skill, grade: pupil.talent[skill] }, mine ? 2 : 1);
  } else sim.addXp(pupil, skill, monthlyXp(sim, pupil, skill) * 4);
  sim.emit('breakthrough_made', [pupil.id, mentor.id], { choice, skill }, mine ? 2 : 1);
}

export function answerBreakthrough(sim: Sim, choice: BreakthroughChoice): void {
  const moment = sim.w.breakthrough;
  delete sim.w.breakthrough;
  if (moment === undefined) return;
  const bond = bondOf(sim, moment.pupil);
  if (bond !== undefined) resolveBreakthrough(sim, sim.person(moment.mentor), sim.person(moment.pupil), bond.skill, choice);
}

/** 眼下够得上哪一种时刻：这个月动过手、正受挫，或两人正交心。 */
function momentFor(sim: Sim, bond: Bond, fought: ReadonlySet<number>): BreakthroughKind | null {
  const pupil = sim.person(bond.pupil);
  if (fought.has(pupil.id)) return 'fight';
  if (pupil.injuries.length > 0 || pupil.stress >= 500) return 'setback';
  return sim.relation(pupil.id, bond.mentor).trust >= MENTOR.npcHeirTrust ? 'heart' : null;
}

export function mentorMonth(sim: Sim): void {
  if (sim.w.breakthrough !== undefined && sim.w.month >= sim.w.breakthrough.expires) delete sim.w.breakthrough;
  if (sim.w.bonds === undefined) return;
  const fought = new Set(sim.events.filter((event) => event.type === 'combat' || event.type === 'squad_hurt').flatMap((event) => event.who));
  for (const bond of sim.w.bonds) {
    const [mentor, pupil] = [sim.person(bond.mentor), sim.person(bond.pupil)];
    if (bond.heir === true && bond.honored !== true && pupil.ninja >= NINJA.jonin) {
      bond.honored = true;
      sim.fame(mentor, MENTOR.honor);
      sim.emit('pupil_honor', [mentor.id, pupil.id], {}, sim.isPlayer(mentor) || sim.isPlayer(pupil) ? 2 : 1);
    }
    if (!sim.isPlayer(mentor) && !sim.isPlayer(pupil) && bond.heir !== true && heirPupilOf(sim, mentor.id) === undefined
      && mentor.ninja >= NINJA.jonin && sim.relation(pupil.id, mentor.id).trust >= MENTOR.npcHeirTrust
      && heirProblem(sim, mentor, pupil) === null && sim.chance('mentor', MENTOR.npcHeirBP)) takeHeir(sim, mentor, pupil);
    if (mentor.loc !== pupil.loc || !present(mentor) || !present(pupil) || sim.age(pupil) >= MENTOR.maxAge) continue;
    if (bond.last !== undefined && sim.w.month - bond.last < MENTOR.cooldown) continue;
    const kind = momentFor(sim, bond, fought);
    if (kind === null) continue;
    const mine = sim.isPlayer(mentor) || sim.isPlayer(pupil);
    if (mine) {
      if (sim.w.breakthrough !== undefined || !sim.chance('mentor', MENTOR.momentBP)) continue;
      bond.last = sim.w.month;
      sim.w.breakthrough = { pupil: pupil.id, mentor: mentor.id, kind, expires: sim.w.month + MENTOR.answerWithin };
      sim.emit('breakthrough_open', [pupil.id, mentor.id], { kind }, 3);
    } else if (sim.chance('mentor', MENTOR.npcMomentBP)) {
      // 旁人的师父未必看得准。
      resolveBreakthrough(sim, mentor, pupil, bond.skill, sim.pick('mentor', ['push', 'talk', 'wait'] as const));
    }
  }
}

/** 小队收人时，队长按自己最拿手的战技给下忍定方向。受控角色带队时自己定。 */
export function squadFocus(sim: Sim, leader: Person, genin: Person): void {
  if (sim.isPlayer(leader) || bondOf(sim, genin.id) !== undefined) return;
  setFocus(sim, leader, genin, COMBAT_SKILLS.reduce((a, b) => (leader.skills[b] > leader.skills[a] ? b : a)));
}
