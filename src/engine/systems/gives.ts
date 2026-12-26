import type { Gives } from '../content';
import type { Institution, Nation, Person, Settlement } from '../types';
import { ADULT, present, vitalityCap, type Sim } from '../sim';
import { sum } from '../util';

/**
 * 由内容写成的制度、学问与契约有什么作用。自带的六种制度和十二项学问写在 civics.ts，不走这里。
 * 制度给自己所在的地方；学问给某一种机构加一份，世上有人懂得时，每一处都算。
 */

/** 练到这么多经验就不再从机构里得益：它只教入门。 */
export const TEACH_CAP = 400;
/** 上学的最小年纪。 */
const PUPIL = 84;

/** 精研过的学问给的好处提高一半（向上取整）。 */
function deeper(gives: Gives): Gives {
  const half = (n: number): number => n + Math.ceil(n / 2);
  return Object.fromEntries(Object.entries(gives).map(([key, value]) => [key, typeof value === 'number' ? half(value) : { ...value, xp: half(value.xp) }])) as Gives;
}

/** 这处机构每月给的全部好处。 */
export function givesOf(sim: Sim, institution: Institution): Gives[] {
  const own = sim.c.get('blueprints', institution.blueprint).gives;
  const helped = sim.w.knowledge.flatMap((item) => {
    const helps = item.status === 'known' ? sim.c.get('knowledge', item.id).helps : undefined;
    return helps !== undefined && helps.at === institution.blueprint ? [item.refined === undefined ? helps.gives : deeper(helps.gives)] : [];
  });
  return own === undefined ? helped : [own, ...helped];
}

/** 每月发一次给当地的好处；兵力与合法性在算战争和国家时另取。 */
export function giveMonth(sim: Sim, settlement: Settlement, gives: readonly Gives[]): void {
  for (const { food = 0, materials = 0, vigor = 0, calm = 0, teach, mend = 0, bond = 0 } of gives) {
    const { stock } = settlement;
    stock.food = Math.min(999, stock.food + food);
    stock.materials = Math.min(999, stock.materials + materials);
    if (bond > 0) bondPair(sim, settlement, bond);
    if (vigor === 0 && calm === 0 && teach === undefined && mend === 0) continue;
    for (const person of sim.living) {
      if (!present(person) || person.loc !== settlement.province) continue;
      if (vigor > 0) person.vitality = Math.max(person.vitality, Math.min(vitalityCap(person), person.vitality + vigor));
      if (calm > 0) sim.strain(person, -calm);
      if (mend > 0 && person.injuries.length > 0 && sim.chance('mend', mend * 100)) mendMonth(sim, person);
      if (teach !== undefined && sim.age(person) >= PUPIL && person.skills[teach.skill] < TEACH_CAP) sim.addXp(person, teach.skill, Math.min(teach.xp, TEACH_CAP - person.skills[teach.skill]));
    }
  }
}

/** 带伤的人多好一个月，好全了的照常记一笔。 */
function mendMonth(sim: Sim, person: Person): void {
  for (const injury of person.injuries) injury.months -= 1;
  const healed = person.injuries.filter((injury) => injury.months <= 0).map((injury) => injury.area);
  person.injuries = person.injuries.filter((injury) => injury.months > 0);
  if (healed.length > 0) sim.emit('injury_healed', [person.id], { areas: healed });
}

/** 当地随机两个成人彼此亲近一些。 */
function bondPair(sim: Sim, settlement: Settlement, amount: number): void {
  const adults = sim.living.filter((person) => present(person) && person.loc === settlement.province && sim.age(person) >= ADULT);
  if (adults.length < 2) return;
  const first = sim.pick('bond', adults);
  const second = sim.pick('bond', adults.filter((person) => person !== first));
  const change = { trust: amount, affection: amount };
  sim.relate(first.id, second.id, change);
  sim.relate(second.id, first.id, change);
}

const working = (sim: Sim, settlement: string): Institution[] => sim.w.institutions.filter((item) => item.settlement === settlement && item.status === 'active');
/** 一地正管用的机构，与由此地供奉、没有失约的契约，给的全部好处。 */
const allOf = (sim: Sim, settlement: string): Gives[] => [
  ...working(sim, settlement).flatMap((item) => givesOf(sim, item)),
  ...sim.w.pacts.flatMap((item) => (item.settlement === settlement && item.breaches === 0 ? sim.c.get('pacts', item.kind).gives ?? [] : [])),
];
/** 打仗时多出的兵力，全国的都算。 */
export const guardOf = (sim: Sim, nation: Nation): number =>
  sum(nation.members.flatMap((id) => allOf(sim, id)).map((item) => item.guard ?? 0));
/** 每月多出的合法性，只算国都的。 */
export const orderOf = (sim: Sim, nation: Nation): number =>
  sum(allOf(sim, nation.capital).map((item) => item.order ?? 0));

/** 同省各处给的热病防护，取最大的一处。 */
export const wardOf = (sim: Sim, province: string): number =>
  Math.max(0, ...sim.local(province).flatMap((item) => allOf(sim, item.id)).map((item) => item.ward ?? 0));
/** 同省各处给学院添的研究点数。 */
export const studyOf = (sim: Sim, province: string): number =>
  sum(sim.local(province).flatMap((item) => allOf(sim, item.id)).map((item) => item.study ?? 0));

/** 当地眼下用不用得着：旁人只在用得着时才办。 */
export function wants(sim: Sim, settlement: Settlement, gives: Gives): boolean {
  const nation = sim.nationOf(settlement.id);
  const folk = sim.living.filter((person) => present(person) && person.loc === settlement.province);
  const adults = folk.filter((person) => sim.age(person) >= ADULT);
  const { teach } = gives;
  return (gives.food !== undefined && settlement.stock.food < 100)
    || (gives.materials !== undefined && settlement.stock.materials < 20)
    || (gives.guard !== undefined && nation !== undefined && (nation.legitimacy < 5000 || sim.w.wars.some((war) => war.aggressor === nation.id || war.defender === nation.id)))
    || (gives.order !== undefined && nation?.capital === settlement.id && nation.legitimacy < 6000)
    || (gives.vigor !== undefined && folk.some((person) => person.vitality < 700))
    || (gives.calm !== undefined && adults.length > 0 && sum(adults.map((person) => person.stress)) >= 200 * adults.length)
    || (gives.ward !== undefined && folk.length >= 8)
    || (gives.mend !== undefined && folk.some((person) => person.injuries.length > 0))
    || (gives.study !== undefined && sim.local(settlement.province).some((item) => working(sim, item.id).some((entry) => entry.blueprint === 'academy')))
    || (gives.bond !== undefined && adults.filter((person) => !sim.w.couples.some((couple) => couple.a === person.id || couple.b === person.id)).length >= 2)
    || (teach !== undefined && folk.filter((person) => sim.age(person) >= PUPIL && person.skills[teach.skill] < TEACH_CAP).length >= 3);
}
