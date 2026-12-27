import { fiveMap, hasSystem } from '../realm';
import { priced } from './prices';
import { extraFood } from './population';
import type { Person } from '../types';
import { ADULT, present, traveling, type Sim } from '../sim';
import { byText } from '../util';

export const MAX_STOCK = 999;
/** 仓储损耗：超过 200 的部分每月损失二十分之一，存量因此有自然上限。 */
const store = (value: number): number => (value <= 200 ? value : Math.min(MAX_STOCK, value - Math.floor((value - 200) / 20)));

export function ratesOf(sim: Sim, id: string): { foodMade: number; foodUsed: number; materialsMade: number; materialsUsed: number } {
  const def = sim.c.settlements.find((item) => item.id === id);
  const rules = sim.c.rules;
  const base = def ?? { foodMade: rules.villageFoodMade, foodUsed: rules.villageFoodUsed, materialsMade: rules.villageMaterialsMade, materialsUsed: rules.villageMaterialsUsed };
  // 人多吃得多。
  const town = sim.w.settlements.find((item) => item.id === id);
  const foodUsed = Math.max(1, base.foodUsed + (town === undefined ? 0 : extraFood(town)));
  if (!fiveMap(sim.w)) return { foodMade: base.foodMade, foodUsed, materialsMade: base.materialsMade, materialsUsed: base.materialsUsed };
  const nation = sim.nationOf(id)?.id;
  return { materialsUsed: base.materialsUsed, foodUsed, foodMade: base.foodMade + Number(hasSystem(sim.w, nation, 'granary')), materialsMade: base.materialsMade + Number(hasSystem(sim.w, nation, 'forge')) };
}

/** 定居点留作周转的钱币；高出的部分才用来雇人。 */
export const TOWN_RESERVE = 10;
const SKILLED = 800;

/** 受控角色这个数以内的积蓄不加开销，好攒出一笔办事的钱。换人扮演后，原先那人回到旁人的算法。 */
export const PLAYER_KEEP = 30;
/** 每季的开销：基本生活费，另加积蓄（受控角色只算超过 PLAYER_KEEP 的部分）的五分之一，日子宽裕花得也多。 */
export const livingCost = (sim: Sim, person: Person): number =>
  priced(sim, sim.mainSettlement(person.loc), 'food', sim.c.rules.livingCost) + Math.floor(Math.max(0, person.coins - (sim.isPlayer(person) ? PLAYER_KEEP : 0)) / 5);
/**
 * 这一季实际要付的开销。受控角色在外领不到工钱：被囚、身在灵界时不付，赶路时付一半。
 * 半数用隔季进位，基本生活费 1 钱时就是隔一季付一次，免得靠来回赶路一直不花钱。
 */
export function dueNow(sim: Sim, person: Person): number {
  const cost = livingCost(sim, person);
  if (!sim.isPlayer(person) || present(person)) return cost;
  return traveling(person) ? Math.floor((cost + (Math.floor(sim.w.month / 3) % 2)) / 2) : 0;
}
/** 每季的工钱：积蓄不足两枚的人做零工得一枚，有公职或机构职位、有一门本领过硬的各多一枚。 */
export function wage(sim: Sim, person: Person): number {
  const role = sim.w.offices.some((item) => item.holder === person.id) || sim.w.institutions.some((item) => item.roles.includes(person.id));
  const base = Number(person.coins < 2) + Number(role) + Number(Object.values(person.skills).some((value) => value >= SKILLED));
  return priced(sim, sim.mainSettlement(person.loc), 'labor', base);
}

export function economyMonth(sim: Sim): void {
  for (const settlement of [...sim.w.settlements].sort((a, b) => byText(a.id, b.id))) {
    const rates = ratesOf(sim, settlement.id);
    const { stock } = settlement;
    const available = stock.food + rates.foodMade;
    const short = available < rates.foodUsed;
    if (short && !settlement.short) sim.emit('food_shortage', [], { settlement: settlement.id }, 2);
    settlement.short = short;
    stock.food = store(Math.max(0, available - rates.foodUsed));
    stock.materials = store(Math.max(0, stock.materials + rates.materialsMade - rates.materialsUsed));
  }
  // 国内调拨：最宽裕的成员接济断粮断料的成员，每国每月至多一次。
  for (const nation of sim.w.nations) {
    if (nation.ruler === null || nation.ruler === sim.w.player.id) continue;
    const members = nation.members.map((id) => sim.settlement(id));
    for (const [resource, low, high, quantity] of [['food', 8, 60, 10], ['materials', 2, 30, 5]] as const) {
      const poor = members.filter((item) => item.stock[resource] < low).sort((a, b) => a.stock[resource] - b.stock[resource] || byText(a.id, b.id))[0];
      const rich = members.filter((item) => item.stock[resource] >= high).sort((a, b) => b.stock[resource] - a.stock[resource] || byText(a.id, b.id))[0];
      if (poor === undefined || rich === undefined) continue;
      rich.stock[resource] -= quantity;
      poor.stock[resource] += quantity;
      break;
    }
  }
  // 开销与工钱：成年人每季度各一次，都与当地往来，这一步只转手，不增不减。
  for (const person of sim.living) {
    if (sim.age(person) < ADULT || (sim.w.month + person.id) % 3 !== 0) continue;
    const home = sim.mainSettlement(person.loc);
    if (home === undefined) continue;
    const due = dueNow(sim, person);
    const paid = Math.min(due, person.coins);
    person.coins -= paid;
    home.stock.coins += paid;
    if (paid < due) sim.strain(person, 60);
    if (!present(person)) continue;
    const earned = Math.min(wage(sim, person), Math.max(0, home.stock.coins - TOWN_RESERVE));
    home.stock.coins -= earned;
    person.coins += earned;
  }
}
