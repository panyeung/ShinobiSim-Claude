import { priced } from './prices';
import { rankBonus } from './rankings';
import { present, rankOf, type Sim } from '../sim';
import { EDGES, GEAR_IDS, CRAFT_LINES, type Commission, type CraftLine, type GearId, type GoodId, type SideLine, type Make, type Person, type Settlement } from '../types';
import { interruptible, monthlyXp } from './activity';
import { ARTIFACT_LIMIT, BUY_AGE, GEAR, gearPrice, receive, receiveMade } from './gear';
import { PACE } from './talent';
import { adjust, held as goodsHeld, secure } from './supply';
import { sink } from './treasury';
import { monthsSaved, secretFor, shopTax, workshopOf } from './workshop';

/**
 * 打造与定做。规则见 docs/EQUIPMENT.md。
 * 普通装备只记种类；极少数成品成为名器，记在文物里，带着打造者。
 */
export interface Recipe { xp: number; materials: number; months: number; batch: number; line: CraftLine; rank: number }
const recipe = (xp: number, materials: number, months: number, batch = 1, line: CraftLine = 'arms', rank = 0): Recipe => ({ xp, materials, months, batch, line, rank });

export const RECIPES: Record<GearId, Recipe> = {
  shuriken: recipe(100, 1, 1, 2), pill: recipe(100, 1, 1, 2), tag: recipe(100, 1, 1),
  brow: recipe(200, 2, 2), bracer: recipe(200, 2, 2), greave: recipe(200, 3, 2),
  blade: recipe(200, 3, 2), spear: recipe(200, 4, 2), bow: recipe(300, 4, 2), mail: recipe(300, 5, 3),
  snare: recipe(100, 1, 1, 2, 'trap'), blast: recipe(200, 2, 1, 1, 'trap', 1),
  striker: recipe(100, 4, 4, 1, 'puppet'), warder: recipe(100, 4, 4, 1, 'puppet'),
  wardscroll: recipe(100, 1, 1, 1, 'scroll'), drain: recipe(200, 2, 1, 1, 'scroll', 1),
};
/** 开工以后镇库至少还要剩这么多材料，不跟制度抢。 */
export const MATERIAL_RESERVE = 5;
/** 打一件（忍具两件）每月耗的能量。 */
export const FORGE_ENERGY = 110;
export const FORGED_LIMIT = 16;
/** 匠阶：学徒、匠人、名匠、宗匠。看手艺经验和交出的件数。 */
export const RANK_NAMES = ['学徒', '匠人', '名匠', '宗匠'] as const;
export const RANKS = [{ xp: 0, works: 0 }, { xp: 300, works: 3 }, { xp: 800, works: 12 }, { xp: 1500, works: 30 }] as const;
/** 全世界同时只有这么几位宗匠。 */
export const GRAND_LIMIT = 3;
export const LINE_NAME: Record<CraftLine, string> = { arms: '兵器护具', trap: '机关', puppet: '傀儡', scroll: '卷轴' };
/** 每一门的稀有材料：高阶成品、精品和名器用它。 */
export const LINE_GOOD: Record<CraftLine, GoodId> = { arms: 'iron', trap: 'powder', puppet: 'wood', scroll: 'jade' };
export const lineStats = (person: Person, line: CraftLine): { xp: number; works: number } =>
  (line === 'arms' ? { xp: person.skills.craft, works: person.works ?? 0 } : person.lines?.[line] ?? { xp: 0, works: 0 });
const meets = (person: Person, line: CraftLine, rank: number): boolean => {
  const stats = lineStats(person, line);
  return stats.xp >= RANKS[rank].xp && stats.works >= RANKS[rank].works;
};
export function lineRank(sim: Sim, person: Person, line: CraftLine): number {
  if (meets(person, line, 3)) {
    const works = lineStats(person, line).works;
    const ahead = sim.living.filter((other) => meets(other, line, 3) && (lineStats(other, line).works > works || (lineStats(other, line).works === works && other.id < person.id)));
    if (ahead.length < GRAND_LIMIT) return 3;
  }
  return meets(person, line, 2) ? 2 : meets(person, line, 1) ? 1 : 0;
}
/** 四门里最高的匠阶：开铺子、收徒看这个。 */
export const craftRank = (sim: Sim, person: Person): number => Math.max(...CRAFT_LINES.map((line) => lineRank(sim, person, line)));
/** 手艺够不够做这一样。 */
export const canMake = (sim: Sim, person: Person, item: GearId): boolean => person.skills.craft >= RECIPES[item].xp && lineRank(sim, person, RECIPES[item].line) >= RECIPES[item].rank;
/** 开工要用掉几份本门稀有材料。 */
export const rareNeed = (item: GearId, make?: Make): number => Number(RECIPES[item].rank > 0) + Number(make?.fine === true);
/** 给一门单独记的手艺添经验和件数。 */
export function addLine(person: Person, line: SideLine, xp: number, works = 0): void {
  const stats = lineStats(person, line);
  (person.lines ??= {})[line] = { xp: Math.min(RANKS[3].xp * 2, stats.xp + xp), works: stats.works + works };
}
/** 精品要本门名匠以上，外加一份本门稀有材料。 */
export const FINE_RANK = 2;
/** 这件能选哪几种做法：忍具不分，护具不讲锋利。 */
export const edgesFor = (item: GearId): readonly Make['edge'][] => (GEAR[item].kind === 'tool' ? [] : GEAR[item].kind === 'armor' ? ['light', 'sturdy'] : EDGES);

/** 本领到这里才可能出名器。 */
export const MASTER_XP = 500;
/** 旁人每月来找受控角色定做的机会。 */
export const BID_CHANCE = 2500;
export const WORK_NAMES = '惊蛰 霜降 寒露 流萤 孤松 残雪 鸣泉 长夜 暮鼓 晓星 断虹 空蝉 不言 归雁 无铭 薄暮 听雨 照胆 秋水 野火'.split(' ');

/** 成品按铺子价合多少钱。 */
export const worth = (item: GearId): number => GEAR[item].price * RECIPES[item].batch;
/** 自己打只付料钱，正好是卖掉能拿回的数，打了卖不赚钱。 */
/** 一件活在这人所在地值多少：随当地材料行情。 */
export const worthAt = (sim: Sim, person: Person, item: GearId): number => gearPrice(sim, person, item) * RECIPES[item].batch;
export const selfFee = (sim: Sim, person: Person, item: GearId): number => Math.floor(worthAt(sim, person, item) / 2);
/** 请匠人打：料钱开工时扣下，工钱交货时付。料随材料行情，工钱随人工行情。 */
export const orderCost = (sim: Sim, client: Person, item: GearId): { fee: number; wage: number } =>
  ({ fee: selfFee(sim, client, item), wage: priced(sim, sim.mainSettlement(client.loc), 'labor', Math.max(1, Math.floor(worth(item) / 4))) });
/** 旁人来定做时按铺子价付，匠人得一半。 */
export const bidPay = (sim: Sim, client: Person, item: GearId): { fee: number; wage: number } => {
  const total = worthAt(sim, client, item);
  const wage = Math.max(1, Math.floor(total / 2));
  return { fee: total - wage, wage };
};

export const commissions = (sim: Sim): Commission[] => sim.w.commissions ?? [];
export const commissionBy = (sim: Sim, crafter: number): Commission | undefined => commissions(sim).find((item) => item.crafter === crafter);

/** 开工缺什么。payer 出料钱 fee。null 表示可以开工。 */
export function forgeProblem(sim: Sim, crafter: Person, item: GearId, payer: Person, fee: number, make?: Make): string | null {
  if (!GEAR_IDS.includes(item)) return 'INVALID_VALUE';
  if (make !== undefined && !edgesFor(item).includes(make.edge)) return 'INVALID_VALUE';
  const line = RECIPES[item].line;
  if (lineRank(sim, crafter, line) < Math.max(RECIPES[item].rank, make?.fine ? FINE_RANK : 0)) return 'CRAFT_RANK_LOW';
  const need = rareNeed(item, make);
  if (goodsHeld(payer, LINE_GOOD[line]) + (payer.id === crafter.id ? 0 : goodsHeld(crafter, LINE_GOOD[line])) < need) return 'GOODS_NOT_HELD';
  if (sim.age(crafter) < BUY_AGE) return 'TOO_YOUNG';
  if (!interruptible(crafter)) return 'CHARACTER_BUSY';
  const town = sim.mainSettlement(crafter.loc);
  if (town === undefined) return 'GEAR_NO_SHOP';
  if (crafter.skills.craft < RECIPES[item].xp) return 'CRAFT_SKILL_LOW';
  return payer.coins < fee + surcharge(town, item) ? 'INSUFFICIENT_COINS' : null;
}

/** 镇库缺料时改从外头买：每份料加一钱，工期加一个月。 */
export const shortOfStock = (town: Settlement, item: GearId): boolean => town.stock.materials < RECIPES[item].materials + MATERIAL_RESERVE;
export const surcharge = (town: Settlement, item: GearId): number => (shortOfStock(town, item) ? RECIPES[item].materials : 0);

function begin(sim: Sim, crafter: Person, item: GearId, payer: Person, make?: Make): { town: Settlement; short: boolean } {
  // 上一单撂下了还没收拾的，先退掉，免得挂到新活上。
  voidOrders(sim);
  const town = sim.mainSettlement(crafter.loc)!;
  const short = shortOfStock(town, item);
  if (short) sink(sim, payer, surcharge(town, item));
  else town.stock.materials -= RECIPES[item].materials;
  const months = Math.max(1, RECIPES[item].months + Number(short) - monthsSaved(sim, crafter));
  const good = LINE_GOOD[RECIPES[item].line];
  for (let i = 0; i < rareNeed(item, make); i += 1) adjust(goodsHeld(payer, good) > 0 ? payer : crafter, good, -1);
  if (make !== undefined && secretFor(sim, crafter.id, item) !== undefined) make = { ...make, secret: true };
  crafter.activity = { kind: 'forge', item, left: months, total: months, ...(make === undefined ? {} : { make }) };
  return { town, short };
}

export function forge(sim: Sim, crafter: Person, item: GearId, make?: Make): void {
  const fee = selfFee(sim, crafter, item);
  const { town } = begin(sim, crafter, item, crafter, make);
  crafter.coins -= fee;
  town.stock.coins += fee;
}

/** client 请 crafter 打造。料钱扣在定做单上，交货时才进镇库。 */
export function order(sim: Sim, crafter: Person, client: Person, item: GearId, price: { fee: number; wage: number }, make?: Make): void {
  const { town, short } = begin(sim, crafter, item, client, make);
  client.coins -= price.fee;
  (sim.w.commissions ??= []).push({ crafter: crafter.id, client: client.id, item, ...price, town: town.id, ...(short ? { short: true as const } : {}), ...(crafter.activity?.kind === 'forge' && crafter.activity.make !== undefined ? { make: crafter.activity.make } : {}) });
  sim.emit('commissioned', [client.id, crafter.id], { item }, sim.isPlayer(client) || sim.isPlayer(crafter) ? 2 : 1);
}

/** 可以请来打这一样的匠人，手艺高的在前。 */
export function craftersFor(sim: Sim, client: Person, item: GearId): Person[] {
  return sim.living.filter((person) => person.id !== client.id && !sim.isPlayer(person) && person.loc === client.loc && present(person)
    && interruptible(person) && canMake(sim, person, item) && sim.age(person) >= BUY_AGE)
    .sort((a, b) => Number(workshopOf(sim, b.id) !== undefined) - Number(workshopOf(sim, a.id) !== undefined)
      || (workshopOf(sim, b.id) === undefined ? 0 : b.renown - a.renown) || rankOf(b, 'artisan') - rankOf(a, 'artisan') || b.skills.craft - a.skills.craft || a.id - b.id);
}

/** 出名器的机会（万分比）：看手艺和匠人资格，再按工艺天赋增减。 */
export function masterChance(crafter: Person, line: CraftLine = 'arms'): number {
  const { xp } = lineStats(crafter, line);
  return xp < MASTER_XP ? 0 : Math.floor((Math.min(100, 30 + 20 * rankOf(crafter, 'artisan') + Math.floor((xp - MASTER_XP) / 20)) * PACE[crafter.talent.craft]) / 10000);
}

/** 成品交到 owner 手里；运气好就是一件名器。 */
function deliver(sim: Sim, crafter: Person, owner: Person, item: GearId, make?: Make): void {
  const { line } = RECIPES[item];
  const before = lineRank(sim, crafter, line);
  if (line === 'arms') crafter.works = (crafter.works ?? 0) + 1;
  else addLine(crafter, line, 0, 1);
  const rank = lineRank(sim, crafter, line);
  if (rank > before && (sim.isPlayer(crafter) || rank >= FINE_RANK)) sim.emit('craft_rank', [crafter.id], { rank, line }, sim.isPlayer(crafter) || rank === 3 ? 2 : 1);
  const held = sim.w.artifacts.filter((entry) => entry.status === 'intact' && entry.holder.kind === 'person' && entry.holder.id === owner.id).length;
  const made = sim.w.artifacts.filter((entry) => entry.forged !== undefined);
  // 名器要一份本门稀有材料，主人或匠人身上的都行；没有就只出寻常货。
  const good = LINE_GOOD[line];
  const source = () => (goodsHeld(owner, good) > 0 ? owner : secure(sim, crafter, good) ? crafter : null);
  let rare: Person | null;
  const chance = masterChance(crafter, line);
  if (GEAR[item].kind === 'tool' || held >= ARTIFACT_LIMIT || made.filter((entry) => entry.status === 'intact').length >= FORGED_LIMIT || !sim.chance('forge', secretFor(sim, crafter.id, item) === undefined ? chance : Math.floor((chance * 3) / 2)) || (rare = source()) === null) {
    if (GEAR[item].kind === 'tool') for (let i = 0; i < RECIPES[item].batch; i += 1) receive(owner, item);
    else receiveMade(owner, item, make);
    return;
  }
  adjust(rare, good, -1);
  const free = WORK_NAMES.filter((name) => !made.some((entry) => entry.forged!.name === name));
  const name = sim.pick('forge', free.length > 0 ? free : WORK_NAMES);
  const id = sim.nextId('f');
  const namer = sim.isPlayer(crafter) ? crafter.id : sim.isPlayer(owner) ? owner.id : undefined;
  const holder = { kind: 'person', id: owner.id } as const;
  sim.w.artifacts.push({
    id, status: 'intact', holder, forged: { item, name, maker: crafter.id, deeds: 0, ...(make === undefined ? {} : { make }), ...(namer === undefined ? {} : { namer }) },
    provenance: [{ month: sim.w.month, kind: 'forged', from: { kind: 'none' }, to: holder }],
  });
  sim.fame(crafter, 40);
  sim.remember(crafter, sim.emit('masterwork', [crafter.id, owner.id], { artifact: id, item }, 3), 8000);
}

/** 打造期满。 */
export function finishForge(sim: Sim, crafter: Person, item: GearId, make?: Make): void {
  const job = commissionBy(sim, crafter.id);
  let owner = crafter;
  if (job !== undefined) {
    sim.w.commissions!.splice(sim.w.commissions!.indexOf(job), 1);
    const client = sim.person(job.client);
    sim.settlement(job.town).stock.coins += job.fee;
    if (client.died === null && client.coins >= job.wage) {
      // 工艺榜上的匠人加价，付不起抬价的按原价。
      const ranked = job.wage + rankBonus(sim, crafter, ['craft'], job.wage);
      const wage = client.coins >= ranked ? ranked : job.wage;
      client.coins -= wage;
      crafter.coins += wage;
      shopTax(sim, crafter, wage);
      owner = client;
    }
  }
  const shown = sim.isPlayer(crafter) || sim.isPlayer(owner) || (job !== undefined && sim.w.player.id === job.client);
  if (shown) sim.emit('forge_done', [crafter.id, job?.client ?? crafter.id], { item, delivered: owner.id !== crafter.id || job === undefined }, 2);
  deliver(sim, crafter, owner, item, make);
}

/** 匠人死了、被抓、走开或撂下活计：料钱退回托做的人，材料退回镇库。 */
export function voidOrders(sim: Sim): void {
  for (const job of [...commissions(sim)]) {
    const crafter = sim.person(job.crafter);
    if (crafter.died === null && crafter.captive === null && crafter.activity?.kind === 'forge' && crafter.activity.item === job.item && sim.mainSettlement(crafter.loc)?.id === job.town) continue;
    sim.w.commissions!.splice(sim.w.commissions!.indexOf(job), 1);
    const client = sim.person(job.client);
    const town = sim.settlement(job.town);
    if (!job.short) town.stock.materials = Math.min(999, town.stock.materials + RECIPES[job.item].materials);
    if (client.died === null) client.coins += job.fee;
    else town.stock.coins += job.fee;
    // 稀有材料退给托做的人。
    const need = rareNeed(job.item, job.make);
    if (need > 0 && client.died === null) adjust(client, LINE_GOOD[RECIPES[job.item].line], need);
    if (sim.isPlayer(client) || sim.isPlayer(crafter)) sim.emit('commission_void', [client.id, crafter.id], { item: job.item, refund: client.died === null ? job.fee : 0 }, 2);
  }
}

export const bidOpen = (sim: Sim): boolean => {
  const { bid } = sim.w;
  if (bid === undefined || sim.w.player.id === null) return false;
  const client = sim.person(bid.client);
  return bid.expires > sim.w.month && client.died === null && client.id !== sim.w.player.id && present(client) && client.loc === sim.person(sim.w.player.id).loc;
};

/** 每月：收拾作废的定做单；有手艺的受控角色偶尔有人上门。 */
export function craftMonth(sim: Sim): void {
  voidOrders(sim);
  if (sim.w.bid !== undefined && !bidOpen(sim)) delete sim.w.bid;
  const me = sim.w.player.id === null ? null : sim.person(sim.w.player.id);
  if (sim.w.bid !== undefined || me === null || me.skills.craft < RECIPES.tag.xp || sim.age(me) < BUY_AGE || !present(me) || commissionBy(sim, me.id) !== undefined) return;
  // 开了铺子的上门客多一倍。
  if (!sim.chance('order', workshopOf(sim, me.id) === undefined ? BID_CHANCE : BID_CHANCE * 2)) return;
  // 镇上的料不够做的，客人不会来问。
  const stock = sim.mainSettlement(me.loc)?.stock.materials ?? 0;
  const able = GEAR_IDS.filter((id) => canMake(sim, me, id) && goodsHeld(me, LINE_GOOD[RECIPES[id].line]) >= rareNeed(id) && stock >= RECIPES[id].materials + MATERIAL_RESERVE);
  const around = sim.living.filter((person) => person.id !== me.id && person.loc === me.loc && present(person) && sim.age(person) >= BUY_AGE && able.some((id) => person.coins >= worth(id)));
  // 手头宽的人才常来定做，要的也是他买得起的好东西。
  const clients = [...around].sort((a, b) => b.coins - a.coins || a.id - b.id).slice(0, 4);
  if (clients.length === 0) return;
  const client = sim.pick('order', clients);
  const wanted = able.filter((id) => client.coins >= worthAt(sim, client, id)).sort((a, b) => worth(b) - worth(a) || (a < b ? -1 : 1)).slice(0, 3);
  const item = sim.pick('order', wanted);
  sim.w.bid = { client: client.id, item, expires: sim.w.month + 3 };
  sim.emit('order_offered', [me.id, client.id], { item }, 2);
}

/** 匠人以上给旁人打东西时按买主的性子选做法。 */
function npcMake(sim: Sim, crafter: Person, buyer: Person, item: GearId): Make | undefined {
  if (GEAR[item].kind === 'tool' || lineRank(sim, crafter, RECIPES[item].line) < 1) return undefined;
  const careful = buyer.temper.caution >= 6000;
  if (GEAR[item].kind === 'armor') return { edge: careful ? 'sturdy' : 'light' };
  return { edge: buyer.temper.ambition >= 6000 ? 'keen' : careful ? 'sturdy' : 'light' };
}

/** 旁人添置装备：当地有够手艺的匠人就从匠人那里买，价钱一样，一半归匠人。 */
export function purchase(sim: Sim, buyer: Person, item: GearId, town: Settlement): void {
  const price = gearPrice(sim, buyer, item);
  let crafter = town.stock.materials >= RECIPES[item].materials + MATERIAL_RESERVE ? craftersFor(sim, buyer, item)[0] : undefined;
  const { line, rank } = RECIPES[item];
  if (rank > 0 && crafter !== undefined && !secure(sim, crafter, LINE_GOOD[line])) crafter = undefined;
  if (crafter === undefined && GEAR[item].craftOnly) return;
  if (rank > 0) adjust(crafter!, LINE_GOOD[line], -1);
  buyer.coins -= price;
  if (crafter === undefined) {
    town.stock.coins += price;
    receive(buyer, item);
    return;
  }
  town.stock.materials -= RECIPES[item].materials;
  town.stock.coins += Math.floor(price / 2);
  crafter.coins += price - Math.floor(price / 2);
  shopTax(sim, crafter, price - Math.floor(price / 2));
  if (line === 'arms') sim.addXp(crafter, 'craft', monthlyXp(sim, crafter, 'craft'));
  else addLine(crafter, line, monthlyXp(sim, crafter, 'craft'), 1);
  // 现成买卖按件算，忍具不成双。
  if (GEAR[item].kind === 'tool') receive(buyer, item);
  else deliver(sim, crafter, buyer, item, npcMake(sim, crafter, buyer, item));
}
