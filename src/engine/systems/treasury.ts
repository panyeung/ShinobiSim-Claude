/**
 * 村库与国库。村库就是定居点的存钱，归主事；国库归某影。每季结算一次，见 docs/TREASURY.md。
 * 钱的总数不再固定：凡是从世界之外进来的走 mint，花到世界之外的走 sink，两笔总账记在 world.money。
 */
import { powerBonus } from './powers';
import { priced } from './prices';
import type { Books, Nation, Person, Settlement, TaxRate } from '../types';
import { ADULT, present, type Sim } from '../sim';
import { byText } from '../util';
import { PLAYER_KEEP, TOWN_RESERVE } from './economy';
import { partnerOf } from './family';
import { declare, defectProblem } from './rogue';
import { declareIndependence } from './rise';
import { nationCap } from './civics';
import { cover } from './loans';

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
  /** 打仗时每个村子每季另出的粮饷。 */
  warLevy: 6,
  /** 阵亡忍者发给家人的抚恤。 */
  pension: 8,
  /** 连欠几季到哪一级：停营造、生怨、衰败、出走。 */
  stages: [1, 2, 4, 6] as const,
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

/** 缺钱到了第几级，0 是不缺。 */
export const stageOf = (quarters: number): number => TREASURY.stages.filter((need) => quarters >= need).length;

/** 一个村子的处境看村库和国库里更糟的那个。 */
export const arrearsAt = (sim: Sim, settlement: string): number =>
  Math.max(sim.settlement(settlement).arrears ?? 0, sim.nationOf(settlement)?.arrears ?? 0);

/** 记一季的账：付不出就多欠一季，付清了就一笔勾销。 */
function reckon(sim: Sim, holder: { arrears?: number }, short: boolean, data: { settlement: string } | { nation: string }): void {
  const before = holder.arrears ?? 0;
  if (short) {
    holder.arrears = Math.min(99, before + 1);
    const stage = stageOf(holder.arrears);
    if (stage > stageOf(before)) sim.emit('arrears', [], { ...data, stage }, 3);
  } else if (before > 0) {
    delete holder.arrears;
    sim.emit('arrears_cleared', [], data, 2);
  }
}

/** 欠得久了，村里一季一季地坏下去。 */
function decline(sim: Sim, town: Settlement, residents: Person[], ninja: Person[]): void {
  const stage = stageOf(arrearsAt(sim, town.id));
  if (stage < 2) return;
  for (const person of ninja) sim.shape(person, { loyalty: -100 });
  if (stage < 3) return;
  const nation = sim.nationOf(town.id);
  if (nation !== undefined) nation.legitimacy = Math.max(0, nation.legitimacy - 100);
  for (const person of residents) if (present(person) && sim.age(person) >= ADULT) sim.strain(person, TREASURY.highStrain);
  for (const institution of sim.w.institutions) {
    if (institution.settlement !== town.id || institution.status !== 'active') continue;
    institution.status = 'declining';
    institution.declining = 0;
    sim.emit('institution_declined', [], { blueprint: institution.blueprint, settlement: town.id }, 2);
    break;
  }
  if (stage < 4 || nation === undefined) return;
  const chief = sim.w.offices.find((item) => item.settlement === town.id)?.holder ?? null;
  const head = chief === null ? null : sim.person(chief);
  if (head !== null && !sim.isPlayer(head) && head.temper.ambition >= 6000 && head.clan !== null && head.clan !== nation.clan
    && head.loc === town.province && nation.capital !== town.id && sim.w.nations.length < nationCap(sim.w)
    && !sim.w.wars.some((war) => war.aggressor === nation.id || war.defender === nation.id)
    && !sim.w.nations.some((item) => item.ruler === head.id)) {
    declareIndependence(sim, head, town.id);
    delete town.arrears;
    return;
  }
  // 每季至多走一个最不忠的。受控角色走不走自己定。
  const leaving = ninja.filter((person) => !sim.isPlayer(person) && defectProblem(sim, person) === null)
    .sort((a, b) => a.temper.loyalty - b.temper.loyalty || a.id - b.id)[0];
  if (leaving !== undefined) declare(sim, leaving, 'unpaid');
}

/** 阵亡的忍者，国库给家人发抚恤；伴侣优先，其次子女、双亲。 */
export function pension(sim: Sim, dead: Person): void {
  const nation = sim.w.nations.find((item) => item.id === dead.nation);
  if (nation === undefined || dead.ninja < 1) return;
  const partner = partnerOf(sim, dead.id);
  const heir = sim.living.find((person) => person.id === partner) ?? sim.living.find((person) => person.parents.includes(dead.id))
    ?? sim.living.find((person) => dead.parents.includes(person.id));
  if (heir !== undefined) move(nation.purse, heir, TREASURY.pension);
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

  books.commission = priced(sim, town, 'labor', Math.min(TREASURY.commissionCap, ninja.reduce((total, person) => total + person.ninja, 0)));
  if (nation !== undefined) books.commission += powerBonus(sim, 'village', nation.id, books.commission);
  books.industry = Math.floor((town.population + TREASURY.headsPerCoin / 2) / TREASURY.headsPerCoin)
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

  let due = 0;
  let paid = 0;
  const pay = (amount: number, done: number): number => { due += amount; paid += done; return done; };
  for (const person of [...ninja].sort((a, b) => b.ninja - a.ninja || a.id - b.id)) books.stipend += pay(TREASURY.stipend, move(stock, person, TREASURY.stipend));
  for (const institution of sim.w.institutions) {
    if (institution.settlement !== town.id) continue;
    const cost = institution.blueprint === 'clinic' ? TREASURY.clinicUpkeep : TREASURY.upkeep;
    books.upkeep += pay(cost, sink(sim, stock, cost));
  }
  if (nation !== undefined && sim.w.wars.some((war) => war.aggressor === nation.id || war.defender === nation.id)) {
    books.upkeep += pay(TREASURY.warLevy, sink(sim, stock, TREASURY.warLevy));
  }
  // 村库付不出时先向国库要。
  if (paid < due && nation !== undefined) {
    const help = move(nation.purse, stock, due - paid);
    books.grant += help;
    let left = help;
    for (const person of ninja.slice(books.stipend)) if (left > 0) { const done = move(stock, person, TREASURY.stipend); books.stipend += done; left -= done; paid += done; }
    paid += sink(sim, stock, Math.min(left, due - paid));
  }
  // 还差钱就去借，借到了这一季不算欠。
  reckon(sim, town, paid < due && !cover(sim, { kind: 'village', id: town.id }, due - paid), { settlement: town.id });
  decline(sim, town, residents, ninja);
  overflow(sim, stock, TREASURY.villageFull);

  if (nation !== undefined) {
    const surplus = Math.max(0, stock.coins - TREASURY.keep);
    books.remit = move(stock, nation.purse, Math.floor((surplus * TREASURY.remit[rate]) / 100));
    if (stock.coins < TOWN_RESERVE) {
      books.grant += move(nation.purse, stock, Math.min(TREASURY.grant, Math.max(0, nation.purse.coins - TREASURY.grantFloor)));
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
    const wars = sim.w.wars.filter((war) => war.aggressor === nation.id || war.defender === nation.id).length;
    const due = TREASURY.garrison * nation.members.length + TREASURY.warCost * wars;
    let paid = sink(sim, nation.purse, due);
    if (paid < due && cover(sim, { kind: 'nation', id: nation.id }, due - paid)) paid += sink(sim, nation.purse, due - paid);
    reckon(sim, nation, paid < due, { nation: nation.name });
    overflow(sim, nation.purse, TREASURY.nationFull);
  }
}
