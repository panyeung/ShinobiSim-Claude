import { findPath, present, type Sim } from '../../engine/sim';
import { destination, patrolForecast } from '../../engine/systems/jobs';
import type { Contract, Person } from '../../engine/types';
import { percent } from '../text';

/** 运货要先去货源地。只按公开的路程估算，不用异地库存推断何时能装货。 */
export function deliveryRoute(sim: Sim, from: string, contract: Contract): string {
  const { goal } = contract;
  if (goal.kind !== 'deliver') return '';
  const pickup = goal.loaded ? from : sim.settlement(goal.from).province;
  const out = findPath(sim.c, from, pickup);
  const back = findPath(sim.c, pickup, destination(sim, contract));
  if (out === null || back === null) return '路不通，眼下无法送达。';
  const total = out.months + back.months;
  const first = goal.loaded ? '已装货' : out.months === 0 ? '在此地取货' : `取货 ${out.months} 个月`;
  const last = back.months === 0 ? '在当地交货' : `送货 ${back.months} 个月`;
  const sum = out.months > 0 && back.months > 0 ? `，路上共 ${total} 个月` : '';
  const wait = goal.loaded ? '' : '货不够还要等。';
  return `${first}，${last}${sum}。${sim.w.month + total > contract.deadline ? '预计送达时已过约定期限。' : wait}`;
}

/** 接单前、接单后都按当前的随行情况说明。遇险不一定受伤，受伤也不一定失约。 */
export function patrolNote(sim: Sim, me: Person): string {
  const timing = '赶路期间人数可能变化，以月末实际随行为准。';
  // 赶路时的所在地是上一站，不能据此判断有多少队员同行。
  if (!present(me)) return '到场后再看巡逻风险。' + timing;
  const { count, risk, retreat } = patrolForecast(sim, me);
  const party = count ? `随行 ${count} 人` : '独行';
  const outcome = retreat ? '遇险先撤，全队不会因此受伤，但会失约，拿不到酬金。'
    : count ? '遇险硬拼，你会受伤，队员也可能受伤，仍能交差。'
    : '独行不能先撤。遇险你会受伤，仍能交差。';
  return `按${party}估算，遇险 ${percent(risk)}，不遇险 ${percent(10000 - risk)}。${outcome}${timing}`;
}
