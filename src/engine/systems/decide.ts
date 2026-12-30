import { COMBAT_SKILLS, SKILLS, type Axis, type SeekDelay, type Person, type Skill } from '../types';
import { findPath, idle, rankOf, relationOf, type Sim } from '../sim';
import { clamp } from '../util';
import { conditionOf } from './health';
import { contractOf } from './contracts';
import { nextStep, startWork } from './jobs';
import { startTeaching, startTraining, startTravel, teachProblem, TRAIN_ENERGY } from './activity';
import { assessSeek } from './seek-plan';
import { needsTeacher } from './grade';
import { AVERAGE } from './talent';
import { COMBO, comboDef, combosOf, partnersFor, startDrill, teamsOf } from './combo';

const THRIFT = 6;
/** 一次决定里想起要传授高级招式的机会。太高则人人很快都会。 */
const PASS_BP = 800;

type Choice =
  | { kind: 'train'; skill: Skill; score: number }
  | { kind: 'travel' | 'seek'; to: string; score: number }
  | { kind: 'rest'; score: number }
  | { kind: 'teach'; student: number; skill: Skill; technique?: string; score: number }
  | { kind: 'rehearse'; combo: string; partners: number[]; score: number };

/** 性格修正：每轴以 5000 为中性，合计限制在 ±1500。 */
function leaning(person: Person, weights: Partial<Record<Axis, number>>): number {
  let total = 0;
  for (const [axis, weight] of Object.entries(weights) as [Axis, number][]) total += Math.floor(((person.temper[axis] - 5000) * weight) / 5000);
  return clamp(total, -1500, 1500);
}

/** 每人天生偏向某类技能，避免所有人练成一样；由属性与身份决定，不额外随机。 */
function bent(person: Person, skill: Skill): number {
  return lean(person, skill) + (person.talent[skill] - AVERAGE) * 200;
}

function lean(person: Person, skill: Skill): number {
  switch (skill) {
    case 'ninjutsu': return Math.floor((person.attr.foc + person.attr.agi) / 8);
    case 'taijutsu': return Math.floor((person.attr.str + person.attr.agi) / 8);
    case 'genjutsu': return Math.floor((person.attr.foc * 2) / 8);
    case 'medicine': return Math.floor((person.temper.empathy + person.attr.foc) / 9);
    case 'craft': return Math.floor((person.temper.caution + person.attr.str) / 9);
    case 'administration': return Math.floor((person.temper.loyalty + person.temper.ambition) / 9);
    case 'scholarship': return Math.floor((person.temper.curiosity + person.attr.foc) / 9);
  }
}

export function choices(sim: Sim, person: Person): Choice[] {
  return scoreChoices(sim, person, assessSeek(sim, person));
}

function scoreChoices(sim: Sim, person: Person, seek: ReturnType<typeof assessSeek>): Choice[] {
  const { w, c } = sim;
  const list: Choice[] = [];
  const policy = sim.isPlayer(person) ? w.player.assist : null;
  if (person.energy >= TRAIN_ENERGY) {
    for (const skill of SKILLS) {
      if (policy !== null && policy.focus !== null && policy.focus !== skill) continue;
      const target = c.rules.skillTarget * (1 + Math.floor(person.skills[skill] / c.rules.skillTarget));
      const need = Math.floor((10000 * (target - person.skills[skill])) / target);
      const starving = Math.min(120, w.month - person.lastTrained[skill]);
      const role = w.institutions.some((item) => item.roles.includes(person.id) && c.careers.some((career) => career.id === c.get('blueprints', item.blueprint).career && career.skills.includes(skill))) ? 1500 : 0;
      const bias = person.goal === skill ? 600 : 0;
      const guided = w.bonds?.some((bond) => bond.pupil === person.id && bond.skill === skill) ? 800 : 0;
      list.push({ kind: 'train', skill, score: Math.floor(need / 5) + 2500 + bent(person, skill) + starving * 10 + role + bias + guided + leaning(person, { curiosity: 800, ambition: 700 }) });
    }
  }
  const need = 10 * Math.max(1000 - person.vitality, 1000 - person.energy, person.stress);
  if (need >= 4000) list.push({ kind: 'rest', score: Math.floor((need * 6) / 10) + leaning(person, { caution: 800, ambition: -700 }) });
  if (seek?.phase === 'ready') {
    list.push({ kind: 'seek', to: seek.lead.place, score: 3000 + 2000 * seek.severity + leaning(person, { caution: 1500 }) });
  }
  if (policy === null || policy.allowTravel) {
    const holds = w.offices.some((office) => office.holder === person.id) || w.institutions.some((item) => item.roles.includes(person.id));
    const home = person.clan === null ? null : sim.w.settlements.find((item) => item.id === c.clans.find((clan) => clan.id === person.clan)?.home)?.province ?? null;
    if (!holds && sim.age(person) >= 180) {
      // 每人只考虑一个去处：离家在外的倾向回家，其余由好奇心决定目的地。
      const others = c.provinces.filter((item) => item.id !== person.loc);
      const to = home !== null && person.loc !== home ? home : others[(person.id * 7 + Math.floor(w.month / 12)) % others.length]?.id;
      const route = to === undefined ? null : findPath(c, person.loc, to);
      const local = sim.living.filter((other) => other.loc === person.loc).length;
      if (route) list.push({ kind: 'travel', to, score: 2600 - 250 * route.months + Math.min(1500, local * 25) + (to === home ? 1200 : 0) + leaning(person, { curiosity: 800, caution: -700 }) + sim.int('decide', 1500) });
    }
  }
  if (policy === null || policy.focus === null) {
    const skill = SKILLS.reduce((a, b) => (person.skills[b] > person.skills[a] ? b : a));
    if (person.skills[skill] >= c.rules.teacherMinXp) {
      const student = sim.living.filter((other) => !sim.isPlayer(other) && relationOf(w, person.id, other.id).trust >= 1000 && teachProblem(sim, person, other, skill) === null && other.skills[skill] * 2 <= person.skills[skill])
        .sort((a, b) => relationOf(w, person.id, b.id).trust - relationOf(w, person.id, a.id).trust || a.id - b.id)[0];
      if (student !== undefined) list.push({ kind: 'teach', student: student.id, skill, score: 5000 + rankOf(person, 'teacher') * 400 + leaning(person, { empathy: 1000, loyalty: 500 }) });
    }
    // 会高级招式的人肯传给信得过、本领也到了的人。对方正在修习或歇着时可以叫过来。
    const heirloom = sim.chance('pass', PASS_BP) ? passOn(sim, person) : null;
    if (heirloom !== null) list.push({ kind: 'teach', ...heirloom, score: 5200 + rankOf(person, 'teacher') * 400 + leaning(person, { empathy: 1000, loyalty: 500 }) });
  }
  // 会合练的招又有合得来的人，偶尔结队。受控角色结队由自己定。
  if (!sim.isPlayer(person) && sim.age(person) >= COMBO.age && fighting(person) && teamsOf(sim, person.id).length === 0 && sim.chance('combo', COMBO.seekBP)) {
    const found = seekTeam(sim, person);
    if (found !== null) list.push({ kind: 'rehearse', ...found, score: 5400 + leaning(person, { loyalty: 800, ambition: 400 }) });
  }
  return list;
}

const fighting = (person: Person): boolean => COMBAT_SKILLS.some((skill) => person.skills[skill] >= COMBO.seekXp);

function seekTeam(sim: Sim, person: Person): { combo: string; partners: number[] } | null {
  const pool = sim.living.filter((other) => !sim.isPlayer(other) && other.loc === person.loc && fighting(other) && teamsOf(sim, other.id).length === 0);
  // 难凑齐的招先试：秘传在前，公开的在后。
  for (const combo of [...combosOf(sim)].reverse()) {
    const group = partnersFor(sim, person, combo, pool);
    if (group !== null) return { combo: combo.id, partners: group.map((other) => other.id) };
  }
  return null;
}

/** 挑一个最信得过的人和一招对方还不会的高级招式。 */
function passOn(sim: Sim, person: Person): { student: number; skill: Skill; technique: string } | null {
  const arts = sim.c.techniques.filter((item) => person.techniques.includes(item.id) && item.clan === null && needsTeacher(item) && person.skills[item.skill] >= sim.c.rules.teacherMinXp);
  if (arts.length === 0) return null;
  let best: { student: number; skill: Skill; technique: string } | null = null;
  let trust = 999;
  for (const other of sim.living) {
    if (sim.isPlayer(other) || other.loc !== person.loc) continue;
    const value = relationOf(sim.w, person.id, other.id).trust;
    if (value <= trust) continue;
    const art = arts.find((item) => teachProblem(sim, person, other, item.skill, true, item.id) === null);
    if (art === undefined) continue;
    best = { student: other.id, skill: art.skill, technique: art.id };
    trust = value;
  }
  return best;
}

function apply(sim: Sim, person: Person, choice: Choice): void {
  switch (choice.kind) {
    case 'train':
      person.goal = choice.skill;
      // 手头宽裕又有志气的人肯花钱苦修。
      return startTraining(person, choice.skill, 3, person.coins >= THRIFT && person.energy >= 700 && person.temper.ambition >= 6000 && person.stress < 500);
    case 'travel':
    case 'seek':
      return startTravel(sim, person, choice.to);
    case 'rest':
      person.activity = { kind: 'rest', left: 1, total: 1 };
      return;
    case 'teach':
      return startTeaching(sim, person, sim.person(choice.student), choice.skill, choice.technique);
    case 'rehearse':
      return startDrill(sim, comboDef(choice.combo)!, [person, ...choice.partners.map((id) => sim.person(id))]);
  }
}

function postpone(sim: Sim, person: Person, reason: SeekDelay): void {
  const plan = assessSeek(sim, person, reason);
  if (plan && plan.phase !== 'ready') person.seekPlan = plan;
  else if (person.seekPlan) delete person.seekPlan;
}

/** NPC 与开启辅助的受控角色走同一个函数。 */
export function decisionsMonth(sim: Sim): void {
  const { w } = sim;
  for (const person of sim.living) {
    if (!idle(person) || sim.age(person) < 72) {
      postpone(sim, person, 'busy');
      continue;
    }
    const player = sim.isPlayer(person);
    if (player && !w.player.assist.enabled) {
      delete person.seekPlan;
      continue;
    }
    if (player && (person.vitality < w.player.assist.restBelow || person.energy < w.player.assist.restBelow)) {
      postpone(sim, person, 'busy');
      person.activity = { kind: 'rest', left: 1, total: 1 };
      continue;
    }
    const contract = player ? undefined : contractOf(sim, person.id);
    if (contract !== undefined) {
      const step = nextStep(sim, person, contract);
      if (step === 'work') {
        postpone(sim, person, 'contract');
        startWork(sim, person, contract);
        continue;
      }
      if (step !== null) {
        postpone(sim, person, 'contract');
        startTravel(sim, person, step, contract.id);
        continue;
      }
    }
    if (conditionOf(person, 'fever') !== undefined && person.vitality < 400) {
      postpone(sim, person, 'fever');
      person.activity = { kind: 'rest', left: 1, total: 1 };
      continue;
    }
    const seek = assessSeek(sim, person);
    let pick: Choice | null = null;
    for (const choice of scoreChoices(sim, person, seek)) if (pick === null || choice.score > pick.score) pick = choice;
    if (pick !== null) apply(sim, person, pick);
    else person.activity = { kind: 'rest', left: 1, total: 1 };

    // 只有可达且评分胜出的线索才会进入旅行。用已有活动确定结束月。
    if (seek?.phase === 'ready') {
      person.seekPlan = pick?.kind === 'seek' && person.activity?.kind === 'travel'
        ? { phase: 'travel', lead: seek.lead, review: w.month + person.activity.left, tried: seek.tried }
        : { phase: 'waiting', reason: 'outscored', review: w.month + 1, tried: seek.tried };
    } else if (seek) person.seekPlan = seek;
    else if (person.seekPlan) delete person.seekPlan;
  }
}
