import { findPath, idle, rankOf, type Sim } from '../sim';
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
export function evaluateSeek(view: Observation, plan?: SeekPlan): Assessment {
  const { month, loc, delay, local, severity } = view;
  let tried = plan?.tried ?? [];
  if (plan?.phase === 'travel' && plan.lead.place === loc && !local) {
    tried = [...tried, plan.lead].slice(-MAX_BELIEFS);
  }
  if (delay) return { phase: 'deferred', reason: delay, tried, review: month + 1 };
  if (local) return { phase: 'waiting', reason: 'local', tried, review: month + 1 };
  let blocked = false;
  const byPriority = [...view.leads].sort((a, b) => b.confidence - a.confidence || a.doctor - b.doctor);
  for (const { doctor, place, source, learned, confidence } of byPriority) {
    if (place === loc || confidence < 1000) continue;
    const lead = { doctor, place, source, learned };
    if (tried.some(item => alreadyTried(item, lead))) continue;
    if (view.reachable(place)) return { phase: 'ready', lead, severity, tried };
    blocked = true;
  }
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

export function assessSeek(sim: Sim, p: Person, delay?: SeekDelay): Assessment | undefined {
  if (!p.conditions.length && !p.injuries.some(i => i.level >= 2)) return;
  const { w } = sim;
  const assist = w.player.assist;
  if (sim.age(p) < 72 || (sim.isPlayer(p) && (!assist.enabled || !assist.seekTreatment || !assist.allowTravel || sim.minor(p)))) return;
  const plan = p.seekPlan;
  if (plan?.phase === 'travel' && p.activity?.kind === 'travel' && p.activity.contract === null
    && p.activity.path.at(-1) === plan.lead.place) return plan;
  if (!idle(p)) delay ??= 'busy';
  if (delay === 'busy' && plan?.phase === 'deferred') return plan;
  if (delay && plan?.phase !== 'travel') return { phase: 'deferred', reason: delay, tried: plan?.tried ?? [], review: w.month + 1 };
  if (!delay && plan?.phase === 'waiting' && plan.review > w.month) return plan;
  const ill = treatmentOptions(p)[0];
  const leads: Lead[] = [];
  if (!delay) {
    for (const b of p.beliefs) {
      if (b.topic !== 'location' || beliefOf(p, 'alive', b.subject)?.value === 'no') continue;
      const doctor = Number(b.subject);
      if (doctor === p.id || rankOf(sim.person(doctor), 'healer') === 0) continue;
      leads.push({ doctor, place: b.value, source: b.source, learned: b.learned, confidence: b.confidence });
    }
  }
  return evaluateSeek({
    month: w.month, loc: p.loc, severity: ill.severity, delay, leads,
    local: localCare(sim, p, ill.target),
    reachable: place => findPath(sim.c, p.loc, place) !== null,
  }, plan);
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
