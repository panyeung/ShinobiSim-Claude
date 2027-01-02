import { findPath, idle, rankOf, type Sim } from '../sim';
import type { DecisionEvidence, SeekAudit } from '../trace';
import type { Person, SeekDelay, SeekLead, SeekPlan, World } from '../types';
import { beliefOf, MAX_BELIEFS } from './beliefs';
import { charge, refuses, treatmentOptions, treatmentProblem } from './health';

type Lead = SeekLead & { confidence: number };
type Assessment = SeekPlan | { phase: 'ready'; lead: SeekLead; tried: SeekLead[]; severity: number };
interface Observation {
  month: number;
  loc: string;
  severity: number;
  delay?: SeekDelay;
  local: boolean;
  leads: Lead[];
  reachable: (place: string) => boolean;
}

function alreadyTried(old: SeekLead, lead: SeekLead): boolean {
  return old.doctor === lead.doctor && old.place === lead.place && old.source === lead.source
    && (lead.source !== 'witness' || lead.learned <= old.learned);
}

/** 只对已知消息排序。未到目的地的中断不算扑空，复查到期也不清空扑空记录。 */
export function evaluateSeek(view: Observation, plan?: SeekPlan, notes?: DecisionEvidence[]): Assessment {
  const { month, loc, delay, local, severity } = view;
  let tried = plan?.tried ?? [];
  if (plan?.phase === 'travel' && plan.lead.place === loc && !local) {
    tried = [...tried, plan.lead].slice(-MAX_BELIEFS);
  }
  if (delay) return { phase: 'deferred', reason: delay, tried, review: month + 1 };
  if (local) return { phase: 'waiting', reason: 'local', tried, review: month + 1 };
  let blocked = false;
  let chosen: SeekLead | null = null;
  const byPriority = [...view.leads].sort((a, b) => b.confidence - a.confidence || a.doctor - b.doctor);
  for (const { doctor, place, source, learned, confidence } of byPriority) {
    const note = { doctor, place, source, learned, confidence };
    if (place === loc) { notes?.push({ ...note, status: 'local' }); continue; }
    if (confidence < 1000) { notes?.push({ ...note, status: 'weak' }); continue; }
    const lead = { doctor, place, source, learned };
    if (tried.some(item => alreadyTried(item, lead))) { notes?.push({ ...note, status: 'tried' }); continue; }
    if (chosen !== null) { notes?.push({ ...note, status: 'outranked' }); continue; }
    if (view.reachable(place)) {
      chosen = lead;
      notes?.push({ ...note, status: 'chosen' });
      continue;
    }
    blocked = true;
    notes?.push({ ...note, status: 'unreachable' });
  }
  if (chosen !== null) return { phase: 'ready', lead: chosen, severity, tried };
  return { phase: 'waiting', reason: blocked ? 'no-route' : tried.length ? 'missed' : 'no-lead', tried, review: month + 3 };
}

// 诊疗已在本月决策前发生。治疗过一次不再抢着走，也不能把治疗成功算作扑空。
function localCare(sim: Sim, p: Person, target: string): boolean {
  return p.treated === sim.w.month || sim.living.some(d => {
    if (d.loc !== p.loc || rankOf(d, 'healer') === 0) return false;
    const clinic = sim.isPlayer(d);
    if (clinic && (d.id === p.id || (d.clinic ?? 'closed') === 'closed' || (d.activity && d.activity.kind !== 'rest'))) return false;
    if (d.id !== p.id && refuses(sim, d, p)) return false;
    if (treatmentProblem(sim, d, p, target, clinic) !== null) return false;
    const fee = charge(sim, d, p, target);
    return fee !== null && (!sim.isPlayer(p) || fee === 0);
  });
}

export function assessSeek(sim: Sim, p: Person, delay?: SeekDelay, audit?: SeekAudit): Assessment | undefined {
  if (!p.conditions.length && !p.injuries.some(i => i.level >= 2)) {
    if (audit) audit.reason = 'no-need';
    return;
  }
  const { w } = sim;
  const assist = w.player.assist;
  if (sim.age(p) < 72 || (sim.isPlayer(p) && (!assist.enabled || !assist.seekTreatment || !assist.allowTravel || sim.minor(p)))) {
    if (audit) audit.reason = sim.age(p) < 72 ? 'too-young' : !assist.enabled ? 'assist-off' : !assist.seekTreatment ? 'assist-seek-off' : !assist.allowTravel ? 'assist-travel-off' : 'minor';
    return;
  }
  const plan = p.seekPlan;
  if (plan?.phase === 'travel' && p.activity?.kind === 'travel' && p.activity.contract === null
    && p.activity.path.at(-1) === plan.lead.place) {
    if (audit) audit.reason = 'travel-active';
    return plan;
  }
  if (!idle(p)) delay ??= 'busy';
  if (delay === 'busy' && plan?.phase === 'deferred') {
    if (audit) audit.reason = 'deferred-known';
    return plan;
  }
  if (delay && plan?.phase !== 'travel') return { phase: 'deferred', reason: delay, tried: plan?.tried ?? [], review: w.month + 1 };
  if (!delay && plan?.phase === 'waiting' && plan.review > w.month) return plan;
  const ill = treatmentOptions(p)[0];
  const leads: Lead[] = [];
  if (!delay) {
    for (const b of p.beliefs) {
      if (b.topic !== 'location') continue;
      const note = { doctor: Number(b.subject), place: b.value, source: b.source, learned: b.learned, confidence: b.confidence };
      if (beliefOf(p, 'alive', b.subject)?.value === 'no') {
        audit?.notes.push({ ...note, status: 'deceased' });
        continue;
      }
      const doctor = note.doctor;
      if (doctor === p.id) {
        audit?.notes.push({ ...note, status: 'self' });
        continue;
      }
      if (rankOf(sim.person(doctor), 'healer') === 0) {
        audit?.notes.push({ ...note, status: 'not-healer' });
        continue;
      }
      leads.push({ doctor, place: b.value, source: b.source, learned: b.learned, confidence: b.confidence });
    }
  }
  return evaluateSeek({
    month: w.month, loc: p.loc, severity: ill.severity, delay, leads,
    local: localCare(sim, p, ill.target),
    reachable: place => findPath(sim.c, p.loc, place) !== null,
  }, plan, audit?.notes);
}

/** 人物编号可以指向死者。只有当事人获知死亡才会剔除线索。 */
export function validSeekPlan(w: World, p: Person): boolean {
  const plan = p.seekPlan;
  if (!plan) return true;
  const personId = (id: number) => Number.isInteger(id) && id >= 0 && id < w.people.length;
  const valid = (item: SeekLead) => personId(item.doctor) && item.doctor !== p.id
    && (item.source === 'witness' || personId(item.source)) && w.provinces.includes(item.place)
    && Number.isInteger(item.learned) && item.learned <= w.month;
  return p.died === null && Number.isInteger(plan.review) && plan.review >= 0
    && plan.tried.length <= MAX_BELIEFS && plan.tried.every(valid)
    && (plan.phase !== 'travel' || valid(plan.lead));
}
