import { hasSystem } from '../realm';
import { mayInherit } from './clan-art';
import { LIFE, nurture } from './lifespan';
import { drilled, sameSquad, squadLedBy } from './squad';
import { accompanied, bondOf, MENTOR } from './mentor';
import { recoverChakra, trainChakra } from './chakra';
import { natureTraining, needXp, provinceNature } from './nature';
import type { Activity, Person, Skill } from '../types';
import { COMBAT_SKILLS } from '../types';
import { edgeMonths, energyCap, findPath, idle, present, rankOf, trainingXp, vitalityCap, type Sim } from '../sim';
import { BLOOD_INSIGHT, BLOOD_RATE, tryAwaken } from './blood';
import { cast, comboDef, formTeam } from './combo';
import { conditionOf } from './health';
import { finishStudy } from './medicine';
import { escort } from './captivity';
import { finishForge, addLine, RECIPES, FORGE_ENERGY } from './crafting';
import { finishGather, SUPPLY } from './supply';
import { bodyGain, growBody, TALENTS } from './talent';
import { SEAL_ART } from './tailed';
import { finishSage, SAGE } from './summons';
import { bodyReady, gradeOf, INSIGHT_BP, LOST_INSIGHT, needsTeacher } from './grade';
import { contractOf } from './contracts';
import { finishWork, settle } from './jobs';
import { nationAt, shut, treatment } from './customs';

export const TRAIN_ENERGY = 110;
export const INTENSE_ENERGY = 200;

export function monthlyXp(sim: Sim, person: Person, skill: Skill, intense = false): number {
  let xp = trainingXp(sim.c, person, sim.age(person), skill);
  if (person.bloodline !== null && sim.c.get('bloodlines', person.bloodline).skill === skill) xp = Math.floor((xp * 11) / 10);
  if ((COMBAT_SKILLS as readonly Skill[]).includes(skill)) xp = Math.floor((xp * (10 + rankOf(person, 'warrior'))) / 10);
  if (person.stress >= 700 || conditionOf(person, 'trauma') !== undefined) xp = Math.floor((xp * 3) / 4);
  if (intense) xp = Math.floor((xp * 3) / 2);
  if ((skill === 'ninjutsu' || skill === 'taijutsu') && hasSystem(sim.w, person.nation, 'drill')) xp = Math.floor((xp * 11) / 10);
  // 忍术分属性：在利于自身属性的地方练得快，水火相冲的地方练得慢。
  if (skill === 'ninjutsu') xp = Math.floor((xp * natureTraining(person, provinceNature(sim.c, person.loc))) / 100);
  const bond = bondOf(sim, person.id);
  if (bond?.skill === skill) xp = Math.floor((xp * (100 + MENTOR.focusBonus)) / 100);
  return Math.max(1, xp);
}

/** 自悟：高级招式没有师父时的出路。经验够了，修习这项本领的每个月都有一点机会；一个月至多悟出一招。秘传只能靠家传和师承。 */
function insight(sim: Sim, person: Person, skill: Skill): void {
  for (const technique of sim.c.techniques) {
    if (technique.skill !== skill || technique.clan !== null || technique.own || technique.id === SEAL_ART || !needsTeacher(technique)) continue;
    if (needXp(person, technique) > person.skills[skill] || person.techniques.includes(technique.id) || !bodyReady(person, technique)) continue;
    const lost = !sim.living.some((other) => other.techniques.includes(technique.id));
    const bp = technique.blood !== undefined ? BLOOD_INSIGHT[gradeOf(technique) === 'S' ? 'S' : 'A'] : INSIGHT_BP[gradeOf(technique)] * (lost ? LOST_INSIGHT[gradeOf(technique)] : 1);
    if (!sim.chance('insight', bp)) continue;
    person.techniques.push(technique.id);
    sim.emit('technique_learned', [person.id], { technique: technique.id, from: null }, sim.isPlayer(person) ? 2 : 1);
    return;
  }
}

/** 顿悟的机会（万分之）：修习一个月、名师教完一回、重伤下生还一次。 */
export const EPIPHANY = { training: 3, lesson: 200, brink: 500 } as const;

export function epiphany(sim: Sim, person: Person, skill: Skill, chance: number): void {
  if (person.talent[skill] >= TALENTS.length - 1 || !sim.chance('epiphany', chance)) return;
  person.talent[skill] += 1;
  sim.emit('talent_raised', [person.id], { skill, grade: person.talent[skill] }, sim.isPlayer(person) ? 2 : 1);
}

function trainBody(sim: Sim, person: Person, skill: Skill): void {
  const gain = bodyGain(skill);
  if (gain === undefined) return;
  const pace = trainingXp(sim.c, person, sim.age(person), skill);
  growBody(person, gain.map((value) => Math.floor((value * pace) / sim.c.rules.trainingXp)) as [number, number, number]);
}

export function startTraining(person: Person, skill: Skill, months: number, intense: boolean, squad = false): void {
  person.activity = { kind: 'train', skill, left: months, total: months, intense, ...(squad ? { squad: true as const } : {}) };
}

export function startTravel(sim: Sim, person: Person, to: string, contract: string | null = null): void {
  const route = findPath(sim.c, person.loc, to)!;
  person.activity = { kind: 'travel', path: route.path, leg: 1, legLeft: edgeMonths(sim.c, route.path[0], route.path[1]), left: route.months, total: route.months, contract };
  if (sim.isPlayer(person)) sim.emit('travel_started', [person.id], { from: person.loc, to, months: route.months });
  // 队员跟着队长走；受控角色自己拿主意。
  const squad = squadLedBy(sim, person.id);
  for (const id of [...(squad?.members ?? []).map((member) => member.id), ...(squad?.medic === undefined ? [] : [squad.medic])]) {
    const other = sim.person(id);
    if (!sim.isPlayer(other) && other.loc === person.loc && interruptible(other) && contractOf(sim, other.id) === undefined) startTravel(sim, other, to);
  }
}

export const teachingMonths = (sim: Sim, teacher: Person): number => Math.max(1, sim.c.rules.teachingMonths - 2 * rankOf(teacher, 'teacher'));
export const lessonFee = (sim: Sim, teacher: Person, student: Person): number =>
  sim.trusted(teacher.id, student) || sameSquad(sim, teacher.id, student.id) ? 0 : 3;

/** 空闲，或正在做可以随时放下的事（训练、休息）。 */
export const interruptible = (person: Person): boolean => idle(person) || (present(person) && (person.activity?.kind === 'train' || person.activity?.kind === 'drill' || person.activity?.kind === 'rest'));

/** technique 是指名要传的一招：须自己会、对方没学过且经验够。指名时不要求自己的经验更高。 */
export function teachProblem(sim: Sim, teacher: Person, student: Person, skill: Skill, asked = false, technique?: string): string | null {
  const free = asked ? interruptible : idle;
  if (teacher.id === student.id) return 'CHARACTER_UNAVAILABLE';
  if (!free(teacher)) return 'CHARACTER_BUSY';
  if (!free(student) || student.loc !== teacher.loc || sim.age(student) < 72) return 'PARTNER_UNAVAILABLE';
  if (teacher.skills[skill] < sim.c.rules.teacherMinXp) return 'SKILL_TOO_LOW';
  // 排外的地方，当地人不收外来弟子。
  const here = nationAt(sim, teacher.loc);
  if (here !== undefined && teacher.nation === here.id && shut(treatment(sim, here, student))) return 'OUTSIDER_SHUT';
  if (technique !== undefined) return teachable(sim, teacher, student, skill, technique) ? null : 'TECHNIQUE_NOT_TEACHABLE';
  if (teacher.skills[skill] <= student.skills[skill]) return 'NOTHING_TO_TEACH';
  return null;
}

export const teachable = (sim: Sim, teacher: Person, student: Person, skill: Skill, id: string): boolean =>
  teacher.techniques.includes(id) && !student.techniques.includes(id) && sim.c.techniques.some((item) => item.id === id && item.skill === skill && needXp(student, item) <= student.skills[skill] && bodyReady(student, item) && mayInherit(sim, student, item));

export function startTeaching(sim: Sim, teacher: Person, student: Person, skill: Skill, technique?: string, total = teachingMonths(sim, teacher)): void {
  teacher.activity = { kind: 'teach', student: student.id, skill, left: total, total };
  student.activity = { kind: 'learn', teacher: teacher.id, skill, left: total, total, ...(technique === undefined ? {} : { technique }) };
  sim.emit('teaching_started', [teacher.id, student.id], { skill, months: total }, sim.isPlayer(teacher) || sim.isPlayer(student) ? 2 : 1);
}

function finishTeaching(sim: Sim, teacher: Person, student: Person, skill: Skill, technique?: string): void {
  const rules = sim.c.rules;
  teacher.taught += 1;
  sim.relate(student.id, teacher.id, { trust: rules.teachTrust, obligation: rules.teachObligation });
  sim.relate(teacher.id, student.id, { affection: rules.teachAffection });
  sim.shape(student, { curiosity: 100 });
  sim.shape(teacher, { empathy: 100 });
  const link = `${teacher.id}>${student.id}`;
  if (!sim.w.mentors.includes(link)) sim.w.mentors.push(link);
  // 师承是秘传技法离开家族的唯一途径。
  // 指名的那一招传不成时，仍照常传第一个传得了的。
  const secret = (technique !== undefined && teachable(sim, teacher, student, skill, technique) ? sim.c.techniques.find((item) => item.id === technique) : undefined)
    ?? sim.c.techniques.find((item) => teachable(sim, teacher, student, skill, item.id));
  if (secret !== undefined) {
    student.techniques.push(secret.id);
    sim.emit('technique_learned', [student.id, teacher.id], { technique: secret.id, from: teacher.id }, 2);
  }
  // 名师点拨：老师比学生高出一大截时，偶尔点开一层。
  if (rankOf(teacher, 'teacher') >= 2 || teacher.skills[skill] >= student.skills[skill] + 800) epiphany(sim, student, skill, EPIPHANY.lesson);
  const event = sim.emit('teaching_finished', [teacher.id, student.id], { skill }, sim.isPlayer(teacher) || sim.isPlayer(student) ? 2 : 1);
  sim.remember(student, event, 5000);
  sim.remember(teacher, event, 2500);
}

function advanceTravel(sim: Sim, person: Person, activity: Extract<Activity, { kind: 'travel' }>): void {
  activity.left -= 1;
  activity.legLeft -= 1;
  if (activity.legLeft > 0) return;
  person.loc = activity.path[activity.leg];
  escort(sim, person);
  activity.leg += 1;
  if (activity.leg < activity.path.length) {
    activity.legLeft = edgeMonths(sim.c, activity.path[activity.leg - 1], activity.path[activity.leg]);
    return;
  }
  person.activity = null;
  if (sim.isPlayer(person)) sim.emit('arrived', [person.id], { province: person.loc }, 2);
  settle(sim, person);
}

/**
 * 合练一个月。由编号最小的队员替全队结算；有人走开、被俘或改做别的，整队作罢。
 */
function drillMonth(sim: Sim, person: Person, activity: Extract<Activity, { kind: 'rehearse' }>): void {
  const mates = activity.mates.map((id) => sim.person(id));
  const together = mates.every((mate) => mate.activity?.kind === 'rehearse' && mate.activity.combo === activity.combo && mate.loc === person.loc && mate.captive === null && mate.died === null);
  const combo = comboDef(activity.combo);
  if (!together || combo === undefined) {
    person.activity = null;
    for (const mate of mates) if (mate.activity?.kind === 'rehearse') mate.activity = null;
    if ([person, ...mates].some((item) => sim.isPlayer(item))) sim.emit('rehearsal_broken', [person.id, ...activity.mates], { combo: activity.combo }, 2);
    return;
  }
  if (activity.mates.some((id) => id < person.id)) return;
  const team = [person, ...mates];
  const left = activity.left - 1;
  for (const member of team) {
    const drill = member.activity as Extract<Activity, { kind: 'rehearse' }>;
    drill.left = left;
    const index = cast(combo, team)?.indexOf(member) ?? -1;
    const technique = index < 0 ? undefined : sim.c.get('techniques', combo.roles[index]);
    if (technique === undefined) continue;
    sim.addXp(member, technique.skill, monthlyXp(sim, member, technique.skill));
    trainChakra(sim, member, technique.skill, false);
    member.lastTrained[technique.skill] = sim.w.month;
  }
  if (left > 0) return;
  for (const member of team) member.activity = null;
  formTeam(sim, combo, team);
}

/** 只记录受控人物单练的收支。失败月份不算在已练月数里。 */
type TrainingStep = {
  skill: Skill; intense: boolean; total: number; trained: number;
  energyBefore: number; energyAfter: number; spent: number; xpBefore: number; xpAfter: number;
  stopped: 'energy' | 'coins' | 'town' | null;
};
export type TrainingMonth = TrainingStep & { energyStart: number; recovered: number; energyEnd: number };

export function activitiesMonth(sim: Sim): TrainingStep | undefined {
  let training: TrainingStep | undefined;
  for (const person of sim.living) {
    const activity = person.activity;
    // 考场上的日子由 exam.ts 管。
    if (activity === null || activity.kind === 'teach') continue;
    if (person.captive !== null) {
      person.activity = null;
      continue;
    }
    // 考场上的日子由 exam.ts 管。
    if (activity.kind === 'exam') continue;
    // 长期项目由 projects.ts 记进度。
    if (activity.kind === 'project') continue;
    if (activity.kind === 'rehearse') {
      drillMonth(sim, person, activity);
      continue;
    }
    if (activity.kind === 'travel') {
      advanceTravel(sim, person, activity);
      continue;
    }
    activity.left -= 1;
    const done = activity.left <= 0;
    if (activity.kind === 'rest') {
      person.vitality = Math.min(vitalityCap(person), person.vitality + 50);
      person.energy = Math.min(energyCap(person), person.energy + 100);
      recoverChakra(person);
      sim.strain(person, -100);
      // 上了年纪的人歇得住，也是养生。
      if (sim.age(person) >= LIFE.careAge && (activity.total - activity.left) % LIFE.restPer === 0) nurture(sim, person, 1, true);
    } else if (activity.kind === 'train') {
      const cost = activity.intense ? INTENSE_ENERGY : TRAIN_ENERGY;
      const home = sim.mainSettlement(person.loc);
      const stopped = person.energy < cost ? 'energy' : !activity.intense ? null : person.coins < 1 ? 'coins' : home === undefined ? 'town' : null;
      const record = sim.isPlayer(person) && !activity.squad;
      const { skill, intense, total, left } = activity;
      const energyBefore = person.energy;
      const coins = person.coins;
      const xpBefore = person.skills[skill];
      if (stopped !== null) {
        person.activity = null;
        if (record) training = { skill, intense, total, trained: total - left - 1, stopped, energyBefore, energyAfter: energyBefore, spent: 0, xpBefore, xpAfter: xpBefore };
        if (sim.isPlayer(person)) sim.emit('training_stopped', [person.id], { reason: stopped }, 2);
        continue;
      }
      person.energy -= cost;
      if (activity.intense) {
        person.coins -= 1;
        home!.stock.coins += 1;
      }
      sim.addXp(person, activity.skill, monthlyXp(sim, person, activity.skill, activity.intense));
      if (record) training = { skill, intense, total, trained: total - left, stopped, energyBefore, energyAfter: person.energy, spent: coins - person.coins, xpBefore, xpAfter: person.skills[skill] };
      trainChakra(sim, person, activity.skill, activity.intense);
      trainBody(sim, person, activity.skill);
      epiphany(sim, person, activity.skill, EPIPHANY.training);
      insight(sim, person, activity.skill);
      if (activity.skill === 'ninjutsu') tryAwaken(sim, person, BLOOD_RATE.training);
      person.lastTrained[activity.skill] = sim.w.month;
      if (activity.squad) drilled(sim, person);
    } else if (activity.kind === 'drill') {
      if (person.energy < TRAIN_ENERGY) {
        person.activity = null;
        if (sim.isPlayer(person)) sim.emit('training_stopped', [person.id], { reason: 'energy' }, 2);
        continue;
      }
      person.energy -= TRAIN_ENERGY;
      person.arms[activity.arm] += trainingXp(sim.c, person, sim.age(person), 'taijutsu');
    } else if (activity.kind === 'sage') {
      // 离开圣地就算白修；体力不济的月份停一停。
      if (person.energy < SAGE.energy) {
        activity.left += 1;
        continue;
      }
      person.energy -= SAGE.energy;
      if (done) {
        person.activity = null;
        finishSage(sim, person);
      }
    } else if (activity.kind === 'gather') {
      if (person.energy < SUPPLY.gatherEnergy) {
        activity.left += 1;
        continue;
      }
      person.energy -= SUPPLY.gatherEnergy;
      if (done) {
        person.activity = null;
        finishGather(sim, person, activity.good);
      }
    } else if (activity.kind === 'forge') {
      // 累得动不了手的月份，活计搁着。
      if (person.energy < FORGE_ENERGY) {
        activity.left += 1;
        continue;
      }
      person.energy -= FORGE_ENERGY;
      const { line } = RECIPES[activity.item];
      if (line === 'arms') sim.addXp(person, 'craft', monthlyXp(sim, person, 'craft'));
      else addLine(person, line, monthlyXp(sim, person, 'craft'));
      person.lastTrained.craft = sim.w.month;
      if (done) {
        person.activity = null;
        finishForge(sim, person, activity.item, activity.make);
      }
    } else if (activity.kind === 'learn') {
      const teacher = sim.person(activity.teacher);
      sim.addXp(person, activity.skill, Math.max(1, Math.floor((monthlyXp(sim, person, activity.skill) * (activity.nurture ? MENTOR.nurtureShare * 100 : sim.c.rules.teachingBP)) / 10000)));
      trainChakra(sim, person, activity.skill, false);
      trainBody(sim, person, activity.skill);
      if (activity.skill === 'ninjutsu') tryAwaken(sim, person, BLOOD_RATE.training);
      person.lastTrained[activity.skill] = sim.w.month;
      if (teacher.activity?.kind === 'teach') teacher.activity.left = activity.left;
      if (done) {
        teacher.activity = null;
        person.activity = null;
        if (activity.nurture) accompanied(sim, teacher, person, activity.skill);
        else finishTeaching(sim, teacher, person, activity.skill, activity.technique);
        if (activity.art !== undefined) finishStudy(sim, person, activity.art, teacher);
      }
    } else if (activity.kind === 'study') {
      if (done) {
        person.activity = null;
        finishStudy(sim, person, activity.art, null);
      }
    } else if (done) {
      const contract = contractOf(sim, person.id);
      person.activity = null;
      if (contract !== undefined && contract.id === activity.contract) finishWork(sim, person, contract);
    }
    if (done) {
      if (sim.isPlayer(person) && (activity.kind === 'train' || activity.kind === 'rest' || activity.kind === 'drill')) sim.emit('activity_done', [person.id], { kind: activity.kind, ...(activity.kind === 'train' ? { skill: activity.skill } : activity.kind === 'drill' ? { arm: activity.arm } : {}) });
      if (person.activity === activity) person.activity = null;
    }
  }
  for (const person of sim.living) if (person.activity === null && present(person)) settle(sim, person);
  return training;
}
