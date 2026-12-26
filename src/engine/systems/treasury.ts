/**
 * 村库与国库。村库就是定居点的存钱，归主事；国库归某影。每季结算一次，见 docs/TREASURY.md。
 * 钱的总数不再固定：凡是从世界之外进来的走 mint，花到世界之外的走 sink，两笔总账记在 world.money。
 */
import type { Books, Nation, Person, Settlement, TaxRate } from '../types';
import { ADULT, present, type Sim } from '../sim';
import { byText } from '../util';
import { PLAYER_KEEP, TOWN_RESERVE } from './economy';

export const TREASURY = {
  /** 居民税：超过免征额的积蓄按百分比收。 */
  tax: { low: 10, mid: 20, high: 30 } as Record<TaxRate, number>,
  /** 村库超过周转钱的部分，按百分比上缴国库。 */
  remit: { low: 20, mid: 35, high: 50 } as Record<TaxRate, number>,
  exempt: 3,
  highStrain: 30,
  /** 外来委托：本村忍者的等级相加，每季抽到这么多为止。 */
  commissionCap: 12,
  /** 物产：每这么多人口每季一钱。 */
  headsPerCoin: 500,
  foodSurplus: 100,
  materialsSurplus: 40,
  stipend: 1,
  /** 机构每季的维护钱；医馆含药材。 */
  upkeep: 1,
  clinicUpkeep: 2,
  /** 村库上缴之后留下的底，和国库可以拨款补到的数。 */
  keep: 20,
  grant: 5,
  grantFloor: 20,
  /** 超过这个数的部分每季花掉五分之一，存钱因此有上限。 */
  villageFull: 100,
  nationFull: 150,
  /** 军费：国库每季按辖下定居点数付守备钱，每打一场仗另付一笔。 */
  garrison: 2,
  warCost: 30,
  /** 开局和旧存档升级时国库里的钱，免得头一季就拿不出钱。 */
  seed: 40,
} as const;

export interface Purse { coins: number }

/** 从世界之外进钱。 */
export function mint(sim: Sim, into: Purse, amount: number): void {
  into.coins += amount;
  sim.w.money.in += amount;
}

/** 花到世界之外，有多少花多少。返回实际花掉的数。 */
export function sink(sim: Sim, from: Purse, amount: number): number {
  const paid = Math.max(0, Math.min(amount, from.coins));
  from.coins -= paid;
  sim.w.money.out += paid;
  return paid;
}

export function move(from: Purse, to: Purse, amount: number): number {
  const paid = Math.max(0, Math.min(amount, from.coins));
  from.coins -= paid;
  to.coins += paid;
  return paid;
}

const overflow = (sim: Sim, purse: Purse, full: number): number =>
  sink(sim, purse, Math.ceil(Math.max(0, purse.coins - full) / 5));

/** 分出去的新国带走旧国库里按定居点数均分的一份。 */
export function splitPurse(from: Nation, to: Nation): void {
  move(from.purse, to.purse, Math.floor(from.purse.coins / (from.members.length + 1)));
}

/** 旁人某影按战事和国库定税率。 */
function npcTax(sim: Sim, nation: Nation, ruler: Person): TaxRate {
  const fighting = sim.w.wars.some((war) => war.aggressor === nation.id || war.defender === nation.id);
  if (fighting || nation.purse.coins < TREASURY.grantFloor) return ruler.temper.ambition >= 6000 ? 'high' : 'mid';
  return nation.purse.coins > TREASURY.nationFull / 2 ? 'low' : 'mid';
}

/** 一个村子的一季：收委托抽成、物产和居民税，发俸禄、付维护，余钱上缴，不够时国库补。 */
function settleVillage(sim: Sim, town: Settlement, residents: Person[]): void {
  const nation = sim.nationOf(town.id);
  const stock = town.stock;
  const rate = nation?.tax ?? 'mid';
  const books: Books = { commission: 0, industry: 0, tax: 0, stipend: 0, upkeep: 0, remit: 0, grant: 0 };
  const ninja = residents.filter((person) => person.ninja > 0 && present(person) && nation !== undefined && person.nation === nation.id
    && !sim.w.rogues.some((item) => item.person === person.id));

  books.commission = Math.min(TREASURY.commissionCap, ninja.reduce((total, person) => total + person.ninja, 0));
  books.industry = Math.floor(town.population / TREASURY.headsPerCoin)
    + Number(stock.food > TREASURY.foodSurplus) + Number(stock.materials > TREASURY.materialsSurplus);
  mint(sim, stock, books.commission + books.industry);

  for (const person of residents) {
    if (!present(person) || sim.age(person) < ADULT) continue;
    const taxable = person.coins - (sim.isPlayer(person) ? PLAYER_KEEP : TREASURY.exempt);
    const due = Math.floor((Math.max(0, taxable) * TREASURY.tax[rate]) / 100);
    if (due === 0) continue;
    books.tax += move(person, stock, due);
    if (rate === 'high') sim.strain(person, TREASURY.highStrain);
  }

  for (const person of [...ninja].sort((a, b) => b.ninja - a.ninja || a.id - b.id)) books.stipend += move(stock, person, TREASURY.stipend);
  for (const institution of sim.w.institutions) {
    if (institution.settlement !== town.id) continue;
    books.upkeep += sink(sim, stock, institution.blueprint === 'clinic' ? TREASURY.clinicUpkeep : TREASURY.upkeep);
  }
  overflow(sim, stock, TREASURY.villageFull);

  if (nation !== undefined) {
    const surplus = Math.max(0, stock.coins - TREASURY.keep);
    books.remit = move(stock, nation.purse, Math.floor((surplus * TREASURY.remit[rate]) / 100));
    if (stock.coins < TOWN_RESERVE) {
      books.grant = move(nation.purse, stock, Math.min(TREASURY.grant, Math.max(0, nation.purse.coins - TREASURY.grantFloor)));
    }
  }
  town.books = books;
}

/** 三个月一轮：村子错开结算，国库在季初结算。 */
export function treasuryMonth(sim: Sim): void {
  const towns = [...sim.w.settlements].sort((a, b) => byText(a.id, b.id));
  const residents = new Map<string, Person[]>(towns.map((town) => [town.id, []]));
  for (const person of sim.living) {
    const home = sim.mainSettlement(person.loc);
    if (home !== undefined) residents.get(home.id)!.push(person);
  }
  towns.forEach((town, index) => {
    if ((sim.w.month + index) % 3 === 0) settleVillage(sim, town, residents.get(town.id)!);
  });
  if (sim.w.month % 3 !== 0) return;
  for (const nation of [...sim.w.nations].sort((a, b) => byText(a.id, b.id))) {
    const ruler = nation.ruler === null ? null : sim.person(nation.ruler);
    if (ruler !== null && !sim.isPlayer(ruler)) nation.tax = npcTax(sim, nation, ruler);
    sink(sim, nation.purse, TREASURY.garrison * nation.members.length);
    for (const war of sim.w.wars) {
      if (war.aggressor === nation.id || war.defender === nation.id) sink(sim, nation.purse, TREASURY.warCost);
    }
    overflow(sim, nation.purse, TREASURY.nationFull);
  }
}
