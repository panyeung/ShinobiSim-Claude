/**
 * 身故者离开暗部、根与地下组织。放在一条命令或一个月的末尾做，不放在死亡结算里：
 * 那时打斗、劫掠还没走完，当场散掉组织会让后面进账的钱落空。
 */
import type { Sim } from '../sim';
import { dropStrays as leaveAnbu } from './anbu';
import { dropStrays as leaveRoots } from './root';
import { settleSpies } from './espionage';
import { settleBlades } from './blades';
import { buryGangs } from './underground';

export function buryMembers(sim: Sim): void {
  const dead = (id: number): boolean => sim.person(id).died !== null;
  if (sim.w.anbu?.members.some((item) => dead(item.person))) leaveAnbu(sim);
  if (sim.w.roots?.some((root) => root.members.some(dead))) leaveRoots(sim);
  buryGangs(sim);
  settleBlades(sim);
  settleSpies(sim);
}
