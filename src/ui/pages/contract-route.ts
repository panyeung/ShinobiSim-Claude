import { findPath, type Sim } from '../../engine/sim';
import { destination } from '../../engine/systems/jobs';
import type { Contract } from '../../engine/types';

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
