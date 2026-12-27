/**
 * 供需：有产地的货物按季产出、商队运往别处，缺了就涨价。见 docs/SUPPLY.md。
 * 稀有材料是头一批货物；以后的药材在 GOODS 里添几行就能接上。
 */
import { fiveMap } from '../realm';
import { present, type Sim } from '../sim';
import { GOOD_IDS, type GoodId, type Goods, type Nation, type Person, type Settlement } from '../types';
import { byText } from '../util';
import { TOWN_RESERVE } from './economy';
import { mint, sink } from './treasury';
import { clanRank, clanState, houseOf } from './clan';

/** five 为真的是五大国版图上的国家特产，只在那张版图上出产。 */
/** herb 是药材：出得多、运得勤。 */
export interface GoodDef { name: string; desc: string; origins: string[]; price: number; five?: true; herb?: true }

export const GOODS: Record<GoodId, GoodDef> = {
  herbWound: { name: '疗伤草', desc: '治重伤、配伤药要用。', origins: ['s1', 'se2'], price: 3, herb: true },
  herbAntidote: { name: '解毒藤', desc: '解毒、配解毒丸要用。', origins: ['s5', 'st2'], price: 4, herb: true },
  herbFever: { name: '退热花', desc: '治热病、配退热散要用。', origins: ['s2', 's4'], price: 3, herb: true },
  herbPoison: { name: '断肠草', desc: '配毒药和奇毒要用。', origins: ['s6', 'sf2'], price: 5, herb: true },
  iron: { name: '玄铁', desc: '打名器兵器与护具要用。', origins: ['s3'], price: 8 },
  powder: { name: '火硝', desc: '做机关的料。', origins: ['s6'], price: 6 },
  wood: { name: '灵木', desc: '做傀儡的料。', origins: ['s5'], price: 7 },
  jade: { name: '寒玉', desc: '做封印卷轴的料。', origins: ['s4'], price: 9 },
  silk: { name: '风绢', desc: '风见国特产，轻得能被气息吹起来。', origins: ['s2'], price: 10, five: true },
  ginseng: { name: '雪参', desc: '霜岭国特产，冻土里长十年才挖得。', origins: ['s4'], price: 11, five: true },
  sulfur: { name: '硫晶', desc: '炎阳国特产，硫谷里凝出的黄晶。', origins: ['sf2'], price: 10, five: true },
  bluestone: { name: '青冈石', desc: '岩垣国特产，砌墙刻印都用它。', origins: ['se2'], price: 10, five: true },
  bamboo: { name: '雷纹竹', desc: '鸣雷国特产，雷劈过的竹子，纹路像电光。', origins: ['st2'], price: 10, five: true },
};

export const SUPPLY = {
  /** 一处最多存几份；一个人身上最多几份。 */
  cap: 12,
  hold: 20,
  /** 开局和旧存档里产地存的份数。 */
  seed: 3,
  /** 药材每季每级出几份，商队一次补几份。 */
  herbYield: 4,
  herbLoad: 3,
  mineMax: 2,
  mineCoins: 30,
  mineMaterials: 8,
  /** 卖出价按当地价的百分之几算。 */
  sellShare: 75,
  /** 商队被劫的机会（万分比），路上有战事时更高。 */
  robbery: 600,
  warRobbery: 2000,
  gatherMonths: 2,
  gatherEnergy: 100,
} as const;

/** 开局和旧存档：产地先存几份。 */
export function seedGoods(towns: Settlement[], five = false): void {
  for (const good of GOOD_IDS.filter((id) => five || !GOODS[id].five)) for (const town of towns) if (GOODS[good].origins.includes(town.id)) town.goods = { ...town.goods, [good]: SUPPLY.seed };
}

/** 药材各处开局都存一点，产地和别处一样。 */
export function seedHerbs(towns: Settlement[]): void {
  for (const good of GOOD_IDS) if (GOODS[good].herb) for (const town of towns) town.goods = { ...town.goods, [good]: SUPPLY.seed };
}
export const RARE_IDS = (): GoodId[] => GOOD_IDS.filter((id) => !GOODS[id].herb);

export const held = (person: Person, good: GoodId): number => person.goods?.[good] ?? 0;
export const stockOf = (town: Settlement, good: GoodId): number => town.goods?.[good] ?? 0;
export const goodsValue = (goods: Goods | undefined): number => GOOD_IDS.reduce((total, id) => total + (goods?.[id] ?? 0) * GOODS[id].price, 0);

/** 加减一种货物，减到零就删掉。 */
export function adjust(holder: { goods?: Goods }, good: GoodId, amount: number): void {
  const next = (holder.goods?.[good] ?? 0) + amount;
  if (next > 0) (holder.goods ??= {})[good] = next;
  else if (holder.goods !== undefined) {
    delete holder.goods[good];
    if (Object.keys(holder.goods).length === 0) delete holder.goods;
  }
}

/** 把一个人身上的货物全挪给另一个持有者。 */
export function handOverGoods(from: { goods?: Goods }, to: { goods?: Goods }): void {
  for (const id of GOOD_IDS) if (from.goods?.[id] !== undefined) adjust(to, id, from.goods[id]);
  delete from.goods;
}

const warring = (sim: Sim, nation: string): boolean => sim.w.wars.some((war) => war.aggressor === nation || war.defender === nation);

/** 从 from 到 to 的货路是不是断了：禁运，或两国交战。 */
export function blocked(sim: Sim, from: Nation | undefined, to: Nation | undefined): boolean {
  if (from === undefined || to === undefined || from.id === to.id) return false;
  return (from.embargo ?? []).includes(to.id) || sim.w.wars.some((war) => (war.aggressor === from.id && war.defender === to.id) || (war.aggressor === to.id && war.defender === from.id));
}

export const originsOf = (sim: Sim, good: GoodId): Settlement[] => (GOODS[good].five && !fiveMap(sim.w) ? [] : sim.w.settlements.filter((town) => GOODS[good].origins.includes(town.id)));
/** 这个世界里有产地的货物。 */
export const goodsHere = (sim: Sim): GoodId[] => GOOD_IDS.filter((good) => originsOf(sim, good).length > 0);

/** 存货越少越贵。百分数，任何有存量的东西都能用。 */
export const scarcity = (stock: number, cut: boolean): number => (stock >= 4 ? 100 : stock >= 2 ? 150 : 200) + (cut ? 50 : 0);

/** 产地在打仗，或运不过来。 */
export function cutOff(sim: Sim, town: Settlement, good: GoodId): boolean {
  const here = sim.nationOf(town.id);
  return originsOf(sim, good).every((origin) => {
    const owner = sim.nationOf(origin.id);
    return (owner !== undefined && warring(sim, owner.id)) || blocked(sim, owner, here);
  });
}

/** 在这处存着 stock 份时的价钱。 */
export const priceAt = (sim: Sim, town: Settlement, good: GoodId, stock = stockOf(town, good)): number =>
  Math.floor((GOODS[good].price * scarcity(stock, cutOff(sim, town, good))) / 100);
/** 卖价按卖出以后的存量算，买进来立刻卖回去只会亏。 */
export const sellPrice = (sim: Sim, town: Settlement, good: GoodId): number =>
  Math.floor((priceAt(sim, town, good, stockOf(town, good) + 1) * SUPPLY.sellShare) / 100);

const market = (sim: Sim, actor: Person): Settlement | undefined => (present(actor) ? sim.mainSettlement(actor.loc) : undefined);

export function buyGoodProblem(sim: Sim, actor: Person, good: GoodId): string | null {
  if (!GOOD_IDS.includes(good)) return 'INVALID_VALUE';
  const town = market(sim, actor);
  if (town === undefined) return 'GEAR_NO_SHOP';
  if (stockOf(town, good) < 1) return 'GOODS_NONE';
  if (held(actor, good) >= SUPPLY.hold) return 'GOODS_FULL';
  return actor.coins < priceAt(sim, town, good) ? 'INSUFFICIENT_COINS' : null;
}

export function buyGood(sim: Sim, actor: Person, good: GoodId): void {
  const town = market(sim, actor)!;
  const paid = priceAt(sim, town, good);
  actor.coins -= paid;
  town.stock.coins += paid;
  adjust(town, good, -1);
  adjust(actor, good, 1);
  sim.emit('goods_bought', [actor.id], { good, paid }, 1);
}

export function sellGoodProblem(sim: Sim, actor: Person, good: GoodId): string | null {
  if (!GOOD_IDS.includes(good)) return 'INVALID_VALUE';
  if (held(actor, good) < 1) return 'GOODS_NOT_HELD';
  const town = market(sim, actor);
  if (town === undefined) return 'GEAR_NO_SHOP';
  return stockOf(town, good) >= SUPPLY.cap || town.stock.coins < sellPrice(sim, town, good) ? 'GOODS_UNWANTED' : null;
}

export function sellGood(sim: Sim, actor: Person, good: GoodId): void {
  const town = market(sim, actor)!;
  const paid = sellPrice(sim, town, good);
  town.stock.coins -= paid;
  actor.coins += paid;
  adjust(actor, good, -1);
  adjust(town, good, 1);
  sim.emit('goods_sold', [actor.id], { good, paid }, 1);
}

/** 在产地办成合约，有时另得一份当地的稀有材料。 */
export const BONUS_BP = 3000;
export function contractBonus(sim: Sim, taker: Person, issuer: string): void {
  const town = sim.settlement(issuer);
  const good = goodsHere(sim).find((id) => !GOODS[id].herb && GOODS[id].origins.includes(issuer) && stockOf(town, id) > 0);
  if (good === undefined || held(taker, good) >= SUPPLY.hold || !sim.chance('supply', BONUS_BP)) return;
  adjust(town, good, -1);
  adjust(taker, good, 1);
  sim.emit('goods_rewarded', [taker.id], { good, settlement: issuer }, sim.isPlayer(taker) ? 2 : 1);
}

/** 脚下这处产地。 */
export const sourceAt = (sim: Sim, person: Person, good: GoodId): Settlement | undefined => originsOf(sim, good).find((town) => town.province === person.loc);

export function gatherProblem(sim: Sim, actor: Person, good: GoodId): string | null {
  if (!GOOD_IDS.includes(good)) return 'INVALID_VALUE';
  if (sim.age(actor) < 192) return 'TOO_YOUNG';
  if (!present(actor) || sourceAt(sim, actor, good) === undefined) return 'GOODS_NOT_ORIGIN';
  if (held(actor, good) >= SUPPLY.hold) return 'GOODS_FULL';
  return actor.energy < SUPPLY.gatherEnergy ? 'INSUFFICIENT_ENERGY' : null;
}

/** 采集期满：得一两份，有时受伤。 */
export function finishGather(sim: Sim, actor: Person, good: GoodId): void {
  const found = sim.chance('supply', 3000) ? 2 : 1;
  const hurt = sim.chance('supply', 1500);
  adjust(actor, good, Math.min(found, SUPPLY.hold - held(actor, good)));
  if (hurt) {
    actor.vitality = Math.max(1, actor.vitality - 200);
    sim.strain(actor, 200);
  }
  sim.emit('gathered', [actor.id], { good, found, hurt }, 2);
}

export function mineProblem(sim: Sim, actor: Person, settlement: string, good: GoodId): string | null {
  if (!GOOD_IDS.includes(good)) return 'INVALID_VALUE';
  const town = originsOf(sim, good).find((item) => item.id === settlement);
  if (town === undefined) return 'GOODS_NOT_ORIGIN';
  if (!sim.w.offices.some((item) => item.settlement === settlement && item.holder === actor.id)) return 'GOODS_NOT_CHIEF';
  if ((town.mines?.[good] ?? 0) >= SUPPLY.mineMax) return 'GOODS_MINE_FULL';
  if (town.stock.coins < SUPPLY.mineCoins) return 'INSUFFICIENT_COINS';
  return town.stock.materials < SUPPLY.mineMaterials ? 'INSUFFICIENT_STOCK' : null;
}

/** 村里出钱出料扩一处矿场或林场，工钱花到外头。 */
export function openMine(sim: Sim, settlement: string, good: GoodId): void {
  const town = sim.settlement(settlement);
  sink(sim, town.stock, SUPPLY.mineCoins);
  town.stock.materials -= SUPPLY.mineMaterials;
  (town.mines ??= {})[good] = (town.mines[good] ?? 0) + 1;
  sim.emit('mine_opened', [], { settlement, good }, 2);
}

export function embargoProblem(sim: Sim, actor: Person, nation: string): string | null {
  const own = sim.w.nations.find((item) => item.ruler === actor.id);
  if (own === undefined) return 'GOODS_NOT_RULER';
  return own.id !== nation && sim.w.nations.some((item) => item.id === nation) ? null : 'INVALID_VALUE';
}

export function setEmbargo(sim: Sim, actor: Person, nation: string, on: boolean): void {
  const own = sim.w.nations.find((item) => item.ruler === actor.id)!;
  const rest = (own.embargo ?? []).filter((id) => id !== nation);
  if (on) rest.push(nation);
  if (rest.length > 0) own.embargo = rest.sort(byText);
  else delete own.embargo;
  sim.emit('embargo_set', [actor.id], { nation: own.id, target: nation, on }, 3);
}

/** 本族所在的国家控制着的产地；家族只能在自己国里开矿，打丢了就停工。 */
export function clanSource(sim: Sim, clan: string, good: GoodId): Settlement | undefined {
  const home = sim.nationOf(sim.c.get('clans', clan).home);
  return home === undefined ? undefined : originsOf(sim, good).find((town) => sim.nationOf(town.id)?.id === home.id);
}

export function clanMineProblem(sim: Sim, actor: Person, good: GoodId): string | null {
  if (!GOOD_IDS.includes(good)) return 'INVALID_VALUE';
  if (clanRank(sim, actor) !== 'leader') return 'CLAN_NOT_LEADER';
  const state = clanState(sim, houseOf(sim, actor)!)!;
  if (clanSource(sim, state.id, good) === undefined) return 'GOODS_NOT_ORIGIN';
  if ((state.mines?.[good] ?? 0) >= SUPPLY.mineMax) return 'GOODS_MINE_FULL';
  return (state.purse?.coins ?? 0) < SUPPLY.mineCoins ? 'CLAN_PURSE_SHORT' : null;
}

export function openClanMine(sim: Sim, clan: string, good: GoodId): void {
  const state = clanState(sim, clan)!;
  sink(sim, (state.purse ??= { coins: 0 }), SUPPLY.mineCoins);
  (state.mines ??= {})[good] = (state.mines[good] ?? 0) + 1;
  sim.emit('mine_opened', [], { settlement: clanSource(sim, clan, good)!.id, good }, 2);
}

/** 家族的矿场每季往产地市面上添货，货款归族库。旁人族长手头宽裕也会开。 */
function clanMines(sim: Sim): void {
  for (const state of sim.w.clans) {
    for (const good of GOOD_IDS) {
      const source = clanSource(sim, state.id, good);
      if (source === undefined) continue;
      const added = Math.min(state.mines?.[good] ?? 0, SUPPLY.cap - stockOf(source, good));
      if (added > 0) {
        adjust(source, good, added);
        mint(sim, (state.purse ??= { coins: 0 }), added * Math.floor(GOODS[good].price / 2));
      }
      if (state.leader !== null && state.leader !== sim.w.player.id && (state.mines?.[good] ?? 0) < SUPPLY.mineMax
        && (state.purse?.coins ?? 0) >= 2 * SUPPLY.mineCoins && sim.chance('supply', 300)) openClanMine(sim, state.id, good);
    }
  }
}

/** 旁人名器要用料：身上没有就自己从当地买。 */
export function secure(sim: Sim, person: Person, good: GoodId): boolean {
  if (held(person, good) > 0) return true;
  if (sim.isPlayer(person) || buyGoodProblem(sim, person, good) !== null) return false;
  buyGood(sim, person, good);
  return true;
}

/** 每季：产地出货，缺货的地方向产地进货，旁人主事有余力就扩矿。 */
export function supplyMonth(sim: Sim): void {
  if (sim.w.month % 3 !== 0) return;
  const towns = [...sim.w.settlements].sort((a, b) => byText(a.id, b.id));
  clanMines(sim);
  for (const good of GOOD_IDS) {
    const origins = originsOf(sim, good);
    for (const origin of origins) {
      const owner = sim.nationOf(origin.id);
      const made = (GOODS[good].herb ? SUPPLY.herbYield : 1) * (1 + (origin.mines?.[good] ?? 0));
      const output = owner !== undefined && warring(sim, owner.id) ? Math.floor(made / 2) : made;
      const room = SUPPLY.cap - stockOf(origin, good);
      if (output > 0 && room > 0) adjust(origin, good, Math.min(output, room));
      const holder = sim.w.offices.find((item) => item.settlement === origin.id)?.holder ?? null;
      if (holder !== null && holder !== sim.w.player.id && origin.stock.coins >= 2 * SUPPLY.mineCoins && origin.stock.materials >= 2 * SUPPLY.mineMaterials
        && (origin.mines?.[good] ?? 0) < SUPPLY.mineMax && sim.chance('supply', 500)) openMine(sim, origin.id, good);
    }
    for (const town of towns) {
      if (GOODS[good].origins.includes(town.id) || stockOf(town, good) >= 2) continue;
      const to = sim.nationOf(town.id);
      const source = origins.find((origin) => stockOf(origin, good) >= 3 && !blocked(sim, sim.nationOf(origin.id), to));
      const load = source === undefined || !GOODS[good].herb ? 1 : Math.min(SUPPLY.herbLoad, stockOf(source, good) - 2);
      const toll = Math.floor(GOODS[good].price / 2);
      if (source === undefined || town.stock.coins < toll + TOWN_RESERVE) continue;
      const war = [sim.nationOf(source.id), to].some((nation) => nation !== undefined && warring(sim, nation.id));
      adjust(source, good, -load);
      if (sim.chance('supply', war ? SUPPLY.warRobbery : SUPPLY.robbery)) {
        const me = sim.w.player.id === null ? null : sim.person(sim.w.player.id);
        const near = me !== null && (me.loc === town.province || me.loc === source.province);
        sim.emit('caravan_robbed', [], { good, from: source.id, to: town.id }, near ? 2 : 1);
        continue;
      }
      town.stock.coins -= toll;
      source.stock.coins += toll;
      adjust(town, good, load);
    }
  }
}
