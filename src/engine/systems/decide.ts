import { COMBAT_SKILLS, SKILLS, type Axis, type Person, type SeekDelay, type SeekLead, type SeekPlan, type Skill } from '../types';
import { findPath, idle, inRealm, rankOf, relationOf, type Sim } from '../sim';
import { clamp } from '../util';
import { conditionOf } from './health';
import { contractOf } from './contracts';
import { nextStep, startWork } from './jobs';
import { startTeaching, startTraining, startTravel, teachProblem, TRAIN_ENERGY } from './activity';
import { assessSeek } from './seek-plan';
import { needsTeacher } from './grade';
import { AVERAGE } from './talent';
import { COMBO, comboDef, combosOf, partnersFor, startDrill, teamsOf } from './combo';
import type {
  DecisionAction, DecisionBlockedKind, DecisionChoice, DecisionEvidence, DecisionGate, DecisionPlanView, DecisionStepView, DecisionStop, DecisionTrace, SeekAudit,
} from '../trace';

const THRIFT = 6;
/** 一次决定里想起要传授高级招式的机会。太高则人人很快都会。 */
const PASS_BP = 800;

type Choice = { action: DecisionAction; score: number };
interface Draft { trace: DecisionTrace; audit: SeekAudit }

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

const willIntense = (person: Person): boolean =>
  person.coins >= THRIFT && person.energy >= 700 && person.temper.ambition >= 6000 && person.stress < 500;

function block(draft: Draft | null | undefined, kind: DecisionBlockedKind, reason: string, detail: string | null = null): void {
  draft?.trace.blocked.push({ kind, reason, detail });
}

function pushGate(draft: Draft | null | undefined, gate: DecisionGate): void {
  draft?.trace.gates.push(gate);
}

function seekReason(seek: ReturnType<typeof assessSeek>, audit?: SeekAudit): string {
  if (seek === undefined) return audit?.reason ?? 'none';
  if (seek.phase === 'travel') return audit?.reason ?? 'travel';
  if (seek.phase === 'deferred') return `deferred:${seek.reason}`;
  if (seek.phase === 'waiting') return `waiting:${seek.reason}`;
  return 'ready';
}

type LegacyChoice =
  | { kind: 'train'; skill: Skill; score: number }
  | { kind: 'travel' | 'seek'; to: string; score: number }
  | { kind: 'rest'; score: number }
  | { kind: 'teach'; student: number; skill: Skill; technique?: string; score: number }
  | { kind: 'rehearse'; combo: string; partners: number[]; score: number };

function legacyChoice(action: DecisionAction, score: number): LegacyChoice {
  switch (action.kind) {
    case 'train': return { kind: 'train', skill: action.skill, score };
    case 'seek': return { kind: 'seek', to: action.to, score };
    case 'travel': return { kind: 'travel', to: action.to, score };
    case 'rest': return { kind: 'rest', score };
    case 'teach': return action.technique === null ? { kind: 'teach', student: action.student, skill: action.skill, score } : { kind: 'teach', student: action.student, skill: action.skill, technique: action.technique, score };
    case 'rehearse': return { kind: 'rehearse', combo: action.combo, partners: action.partners, score };
    case 'work': return { kind: 'rest', score };
  }
}

export function choices(sim: Sim, person: Person): LegacyChoice[] {
  return scoreChoices(sim, person, assessSeek(sim, person)).map((choice) => legacyChoice(choice.action, choice.score));
}

function scoreChoices(sim: Sim, person: Person, seek: ReturnType<typeof assessSeek>, draft?: Draft | null): Choice[] {
  const { w, c } = sim;
  const list: Choice[] = [];
  const policy = sim.isPlayer(person) ? w.player.assist : null;
  if (person.energy >= TRAIN_ENERGY) {
    for (const skill of SKILLS) {
      if (policy !== null && policy.focus !== null && policy.focus !== skill) { block(draft, 'train', 'policy-focus', skill); continue; }
      const target = c.rules.skillTarget * (1 + Math.floor(person.skills[skill] / c.rules.skillTarget));
      const need = Math.floor((10000 * (target - person.skills[skill])) / target);
      const starving = Math.min(120, w.month - person.lastTrained[skill]);
      const role = w.institutions.some((item) => item.roles.includes(person.id) && c.careers.some((career) => career.id === c.get('blueprints', item.blueprint).career && career.skills.includes(skill))) ? 1500 : 0;
      const bias = person.goal === skill ? 600 : 0;
      const guided = w.bonds?.some((bond) => bond.pupil === person.id && bond.skill === skill) ? 800 : 0;
      list.push({ action: { kind: 'train', skill, intense: willIntense(person) }, score: Math.floor(need / 5) + 2500 + bent(person, skill) + starving * 10 + role + bias + guided + leaning(person, { curiosity: 800, ambition: 700 }) });
    }
  } else block(draft, 'train', 'energy');
  const need = 10 * Math.max(1000 - person.vitality, 1000 - person.energy, person.stress);
  if (need >= 4000) list.push({ action: { kind: 'rest', reason: 'need' }, score: Math.floor((need * 6) / 10) + leaning(person, { caution: 800, ambition: -700 }) });
  else block(draft, 'rest', 'need-low');
  if (seek?.phase === 'ready') {
    list.push({ action: { kind: 'seek', to: seek.lead.place, doctor: seek.lead.doctor }, score: 3000 + 2000 * seek.severity + leaning(person, { caution: 1500 }) });
  } else block(draft, 'seek', seekReason(seek, draft?.audit));
  if (policy === null || policy.allowTravel) {
    const holds = w.offices.some((office) => office.holder === person.id) || w.institutions.some((item) => item.roles.includes(person.id));
    const home = person.clan === null ? null : sim.w.settlements.find((item) => item.id === c.clans.find((clan) => clan.id === person.clan)?.home)?.province ?? null;
    if (holds) block(draft, 'travel', 'holds');
    else if (sim.age(person) < 180) block(draft, 'travel', 'age');
    else {
      // 每人只考虑一个去处：离家在外的倾向回家，其余由好奇心决定目的地。
      const others = c.provinces.filter((item) => item.id !== person.loc);
      const to = home !== null && person.loc !== home ? home : others[(person.id * 7 + Math.floor(w.month / 12)) % others.length]?.id;
      const route = to === undefined ? null : findPath(c, person.loc, to);
      const local = sim.living.filter((other) => other.loc === person.loc).length;
      if (route !== null && to !== undefined) {
        const roll = sim.int('decide', 1500);
        pushGate(draft, { kind: 'decide', bound: 1500, value: roll });
        list.push({ action: { kind: 'travel', to, contract: null }, score: 2600 - 250 * route.months + Math.min(1500, local * 25) + (to === home ? 1200 : 0) + leaning(person, { curiosity: 800, caution: -700 }) + roll });
      } else block(draft, 'travel', 'no-route');
    }
  } else block(draft, 'travel', 'policy-travel');
  if (policy === null || policy.focus === null) {
    const skill = SKILLS.reduce((a, b) => (person.skills[b] > person.skills[a] ? b : a));
    if (person.skills[skill] >= c.rules.teacherMinXp) {
      const student = sim.living.filter((other) => !sim.isPlayer(other) && relationOf(w, person.id, other.id).trust >= 1000 && teachProblem(sim, person, other, skill) === null && other.skills[skill] * 2 <= person.skills[skill])
        .sort((a, b) => relationOf(w, person.id, b.id).trust - relationOf(w, person.id, a.id).trust || a.id - b.id)[0];
      if (student !== undefined) list.push({ action: { kind: 'teach', student: student.id, skill, technique: null }, score: 5000 + rankOf(person, 'teacher') * 400 + leaning(person, { empathy: 1000, loyalty: 500 }) });
      else block(draft, 'teach', 'no-student', skill);
    } else block(draft, 'teach', 'skill-low', skill);
    // 会高级招式的人肯传给信得过、本领也到了的人。对方正在修习或歇着时可以叫过来。
    const passed = sim.chance('pass', PASS_BP);
    pushGate(draft, { kind: 'pass', bound: PASS_BP, passed });
    const heirloom = passed ? passOn(sim, person) : null;
    if (heirloom !== null) list.push({ action: { kind: 'teach', student: heirloom.student, skill: heirloom.skill, technique: heirloom.technique }, score: 5200 + rankOf(person, 'teacher') * 400 + leaning(person, { empathy: 1000, loyalty: 500 }) });
    else block(draft, 'teach', passed ? 'no-heirloom' : 'pass-gate');
  } else block(draft, 'teach', 'policy-focus', policy.focus);
  // 会合练的招又有合得来的人，偶尔结队。受控角色结队由自己定。
  if (sim.isPlayer(person)) block(draft, 'rehearse', 'player');
  else if (sim.age(person) < COMBO.age) block(draft, 'rehearse', 'age');
  else if (!fighting(person)) block(draft, 'rehearse', 'skill-low');
  else if (teamsOf(sim, person.id).length > 0) block(draft, 'rehearse', 'in-team');
  else {
    const passed = sim.chance('combo', COMBO.seekBP);
    pushGate(draft, { kind: 'combo', bound: COMBO.seekBP, passed });
    if (!passed) block(draft, 'rehearse', 'combo-gate');
    else {
      const found = seekTeam(sim, person);
      if (found === null) block(draft, 'rehearse', 'no-partners');
      else list.push({ action: { kind: 'rehearse', combo: found.combo, partners: found.partners }, score: 5400 + leaning(person, { loyalty: 800, ambition: 400 }) });
    }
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

function apply(sim: Sim, person: Person, choice: DecisionAction): void {
  switch (choice.kind) {
    case 'train':
      person.goal = choice.skill;
      // 手头宽裕又有志气的人肯花钱苦修。
      return startTraining(person, choice.skill, 3, choice.intense);
    case 'travel':
    case 'seek':
      return startTravel(sim, person, choice.to);
    case 'rest':
      person.activity = { kind: 'rest', left: 1, total: 1 };
      return;
    case 'teach':
      return startTeaching(sim, person, sim.person(choice.student), choice.skill, choice.technique ?? undefined);
    case 'rehearse':
      return startDrill(sim, comboDef(choice.combo)!, [person, ...choice.partners.map((id) => sim.person(id))]);
    case 'work':
      return;
  }
}

function postpone(sim: Sim, person: Person, reason: SeekDelay, audit?: SeekAudit): void {
  const plan = assessSeek(sim, person, reason, audit);
  if (plan && plan.phase !== 'ready') person.seekPlan = plan;
  else if (person.seekPlan) delete person.seekPlan;
}

function copyLead(lead: SeekLead): SeekLead {
  return { doctor: lead.doctor, place: lead.place, source: lead.source, learned: lead.learned };
}

function planView(plan: SeekPlan | undefined): DecisionPlanView | null {
  if (plan === undefined) return null;
  const tried = plan.tried.map(copyLead);
  if (plan.phase === 'travel') return { phase: 'travel', lead: copyLead(plan.lead), reason: null, tried, review: plan.review };
  return { phase: plan.phase, lead: null, reason: plan.reason, tried, review: plan.review };
}

function stepView(person: Person): DecisionStepView {
  const activity = person.activity;
  return activity === null ? { activity: null, left: null, total: null } : { activity: activity.kind, left: activity.left, total: activity.total };
}

/** 提前返回时沿用中的线索，也记成依据。 */
function planEvidence(person: Person, plan: SeekPlan | undefined): DecisionEvidence[] {
  if (plan?.phase !== 'travel') return [];
  const lead = plan.lead;
  const belief = person.beliefs.find((item) => item.topic === 'location' && Number(item.subject) === lead.doctor
    && item.value === lead.place && item.source === lead.source && item.learned === lead.learned);
  return [{ doctor: lead.doctor, place: lead.place, source: lead.source, learned: lead.learned, confidence: belief?.confidence ?? null, status: 'active' }];
}

function beginTrace(sim: Sim, person: Person): Draft {
  return {
    trace: {
      month: sim.w.month, person: person.id,
      previousPlan: planView(person.seekPlan), plan: null, review: null,
      previousStep: stepView(person), step: stepView(person),
      stop: null, choices: [], blocked: [], evidence: [], gates: [], action: null,
    },
    audit: { reason: null, notes: [] },
  };
}

function finish(draft: Draft | null, sim: Sim, person: Person, stop: DecisionStop | null, action: DecisionAction | null): void {
  if (draft === null) return;
  const { trace } = draft;
  trace.stop = stop;
  trace.action = action;
  trace.plan = planView(person.seekPlan);
  trace.review = trace.plan?.review ?? null;
  trace.step = stepView(person);
  trace.evidence = draft.audit.notes.length > 0
    ? draft.audit.notes.map((note) => ({ ...note }))
    : planEvidence(person, person.seekPlan);
  sim.trace?.push(trace);
}

function busyDetail(person: Person): string {
  if (person.captive !== null) return 'captive';
  if (inRealm(person)) return 'realm';
  if (person.activity !== null) return person.activity.kind;
  return 'busy';
}

/** NPC 与开启辅助的受控角色走同一个函数。 */
export function decisionsMonth(sim: Sim): void {
  const { w } = sim;
  for (const person of sim.living) {
    const draft = sim.trace?.person === person.id ? beginTrace(sim, person) : null;
    const audit = draft?.audit;
    if (!idle(person) || sim.age(person) < 72) {
      const young = sim.age(person) < 72;
      postpone(sim, person, 'busy', audit);
      finish(draft, sim, person, young ? { kind: 'young', detail: null } : { kind: 'busy', detail: busyDetail(person) }, null);
      continue;
    }
    const player = sim.isPlayer(person);
    if (player && !w.player.assist.enabled) {
      delete person.seekPlan;
      finish(draft, sim, person, { kind: 'assist-off', detail: null }, null);
      continue;
    }
    if (player && (person.vitality < w.player.assist.restBelow || person.energy < w.player.assist.restBelow)) {
      postpone(sim, person, 'busy', audit);
      person.activity = { kind: 'rest', left: 1, total: 1 };
      finish(draft, sim, person, { kind: 'rest-below', detail: null }, { kind: 'rest', reason: 'policy' });
      continue;
    }
    const contract = player ? undefined : contractOf(sim, person.id);
    if (contract !== undefined) {
      const step = nextStep(sim, person, contract);
      if (step === 'work') {
        postpone(sim, person, 'contract', audit);
        startWork(sim, person, contract);
        finish(draft, sim, person, { kind: 'contract', detail: 'work' }, { kind: 'work', contract: contract.id });
        continue;
      }
      if (step !== null) {
        postpone(sim, person, 'contract', audit);
        startTravel(sim, person, step, contract.id);
        finish(draft, sim, person, { kind: 'contract', detail: 'travel' }, { kind: 'travel', to: step, contract: contract.id });
        continue;
      }
    }
    if (conditionOf(person, 'fever') !== undefined && person.vitality < 400) {
      postpone(sim, person, 'fever', audit);
      person.activity = { kind: 'rest', left: 1, total: 1 };
      finish(draft, sim, person, { kind: 'fever', detail: null }, { kind: 'rest', reason: 'fever' });
      continue;
    }
    const seek = assessSeek(sim, person, undefined, audit);
    const list = scoreChoices(sim, person, seek, draft);
    let pick: Choice | null = null;
    let pickIndex = -1;
    for (let index = 0; index < list.length; index += 1) {
      const choice = list[index];
      if (pick === null || choice.score > pick.score) {
        pick = choice;
        pickIndex = index;
      }
    }
    if (draft) {
      draft.trace.choices = list
        .map((choice, index): DecisionChoice => ({ action: choice.action, score: choice.score, chosen: index === pickIndex }))
        .sort((a, b) => b.score - a.score);
    }
    const action: DecisionAction = pick === null ? { kind: 'rest', reason: 'fallback' } : pick.action;
    if (pick !== null) apply(sim, person, pick.action);
    else person.activity = { kind: 'rest', left: 1, total: 1 };

    // 只有可达且评分胜出的线索才会进入旅行。用已有活动确定结束月。
    if (seek?.phase === 'ready') {
      person.seekPlan = pick?.action.kind === 'seek' && person.activity?.kind === 'travel'
        ? { phase: 'travel', lead: seek.lead, review: w.month + person.activity.left, tried: seek.tried }
        : { phase: 'waiting', reason: 'outscored', review: w.month + 1, tried: seek.tried };
    } else if (seek) person.seekPlan = seek;
    else if (person.seekPlan) delete person.seekPlan;
    finish(draft, sim, person, null, action);
  }
}
