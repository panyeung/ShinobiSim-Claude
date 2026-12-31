import type { AdvanceResult } from '../store/service';
import type { Sim } from '../engine/sim';
import { monthlyXp, type TrainingMonth } from '../engine/systems/activity';
import { SKILLS, type GameEvent, type Person, type Skill, type World } from '../engine/types';

/** 旧档没有单练月结。只认有完整明细的记录，不用相邻快照推算。 */
export function trainingData(event: GameEvent): TrainingMonth | null {
  const { data } = event;
  if (event.type !== 'training_month' || !SKILLS.includes(data.skill as Skill) || typeof data.intense !== 'boolean') return null;
  const fields = ['total', 'trained', 'energyStart', 'recovered', 'energyBefore', 'energyAfter', 'energyEnd', 'spent', 'xpBefore', 'xpAfter'];
  if (!fields.every((field) => Number.isSafeInteger(data[field]) && Number(data[field]) >= 0)) return null;
  if (data.stopped !== null && data.stopped !== 'town' && data.stopped !== 'coins' && data.stopped !== 'energy') return null;
  return data as TrainingMonth;
}

/** 同月代为打理可能已排下一轮，保留刚结算的收支。手动重排会改变修订号。 */
export function trainingReport(world: World, last: GameEvent, report: Pick<AdvanceResult, 'world' | 'events' | 'months'> | null) {
  const id = world.player.id;
  const data = trainingData(last);
  if (id === null || last.who[0] !== id || data === null) return null;
  const activity = world.people[id].activity;
  const plan = activity?.kind === 'train' && !activity.squad ? activity : null;
  const fresh = plan !== null && plan.left === plan.total;
  const recent = report?.world.month === world.month && report.events.includes(last);
  if (!recent || report.world.revision !== world.revision) {
    if (fresh || last.month !== world.month) return null;
    if (data.stopped === null && data.trained < data.total && plan?.skill !== data.skill) return null;
  }
  return { fresh, total: recent && report.months > 1 ? trainingTotals(report.events, id) : null };
}

/** 本次推进中确实练了几个月。只计受控人物本人的修习，停练当月的恢复另记。 */
export function trainingTotals(events: readonly GameEvent[], id: number) {
  const total = { months: 0, xp: 0, energy: 0, coins: 0 };
  for (const event of events) {
    if (event.who[0] !== id) continue;
    const data = trainingData(event);
    if (data === null || data.stopped !== null) continue;
    total.months += 1;
    total.xp += data.xpAfter - data.xpBefore;
    total.energy += data.energyBefore - data.energyAfter;
    total.coins += data.spent;
  }
  return total;
}

export function trainingEstimate(sim: Sim, me: Person, skill: Skill, intense: boolean, gap: number) {
  const gain = sim.allowedXp(me, skill, monthlyXp(sim, me, skill, intense));
  const limited = sim.allowedXp(me, skill, gap) < gap;
  const months = gap > 0 && gain > 0 && !limited ? Math.ceil(gap / gain) : null;
  return { gain, limited, months };
}
