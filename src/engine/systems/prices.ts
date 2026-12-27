/**
 * 浮动物价：按当地供需算出各类价钱相对底价的百分数，见 docs/PRICES.md。
 * 只看眼前的库存、人手和战事，不存状态、不掷骰子，钱也只是转手。黑市要定价也从这里取。
 * 稀有材料另有自己的价钱，见 supply.ts 的 priceAt。
 */
import type { Settlement } from '../types';
import { ADULT, present, type Sim } from '../sim';
import { ratesOf } from './economy';

/** 粮食、材料（装备忍具随它）、出手办事的人工、诊疗。 */
export type PriceKind = 'food' | 'materials' | 'labor' | 'medicine';

export const PRICES = {
  min: 50,
  max: 250,
  war: 50,
  medicineWar: 25,
  /** 粮食够吃几个月以下算紧、算缺；几个月以上算多。 */
  foodTight: 3,
  foodShort: 1,
  foodPlenty: 15,
  materialsTight: 4,
  materialsShort: 2,
  materialsPlenty: 60,
  /** 本地忍者、医师少于几人算稀缺，到几人算宽裕。 */
  ninjaFew: 1,
  ninjaMany: 8,
  healerFew: 1,
  healerMany: 5,
  healerXp: 200,
} as const;

const atWar = (sim: Sim, town: Settlement): boolean => {
  const nation = sim.nationOf(town.id)?.id;
  return nation !== undefined && sim.w.wars.some((war) => war.aggressor === nation || war.defender === nation);
};

const crowd = (count: number, few: number, many: number): number => (count < few ? 50 : count >= many ? -25 : 0);

/** 当地这类东西现在的价钱是底价的百分之几。 */
export function priceIndex(sim: Sim, town: Settlement, kind: PriceKind): number {
  const war = atWar(sim, town);
  let index = 100;
  if (kind === 'food') {
    const months = Math.floor(town.stock.food / Math.max(1, ratesOf(sim, town.id).foodUsed));
    index = months < PRICES.foodShort ? 200 : months < PRICES.foodTight ? 150 : months >= PRICES.foodPlenty ? 75 : 100;
  } else if (kind === 'materials') {
    const stock = town.stock.materials;
    index = stock < PRICES.materialsShort ? 200 : stock < PRICES.materialsTight ? 150 : stock >= PRICES.materialsPlenty ? 75 : 100;
  } else {
    const local = sim.living.filter((person) => person.loc === town.province && present(person) && sim.age(person) >= ADULT);
    index += kind === 'labor'
      ? crowd(local.filter((person) => person.ninja > 0).length, PRICES.ninjaFew, PRICES.ninjaMany)
      : crowd(local.filter((person) => person.skills.medicine >= PRICES.healerXp).length, PRICES.healerFew, PRICES.healerMany);
  }
  if (war) index += kind === 'medicine' ? PRICES.medicineWar : PRICES.war;
  return Math.max(PRICES.min, Math.min(PRICES.max, index));
}

/** 底价换成当地现价。有价的东西最少一钱。 */
export function priced(sim: Sim, town: Settlement | undefined, kind: PriceKind, base: number): number {
  if (town === undefined || base <= 0) return base;
  // 向下取整：一两钱的小数目要涨到两倍才变，日子不会因为小波动就翻番。
  return Math.max(1, Math.floor((base * priceIndex(sim, town, kind)) / 100));
}
