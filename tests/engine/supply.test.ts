import { describe, expect, it } from 'vitest';
import { loot } from '../../src/engine/systems/gear';
import { clanSource, contractBonus, GOODS, held, priceAt, sellPrice, SUPPLY, stockOf, supplyMonth } from '../../src/engine/systems/supply';
import { netCoins, problems } from '../../src/engine/invariants';
import { Sim } from '../../src/engine/sim';
import { GOOD_IDS, type World } from '../../src/engine/types';
import { codeOf, content, idleAll, must, newWorld, player, run } from './helpers';

/** 主角站在玄铁产地的市集上，手里有钱。 */
function market() {
  const world = newWorld('supply');
  idleAll(world);
  const me = player(world);
  const town = world.settlements.find((item) => item.id === 's3')!;
  me.loc = town.province;
  me.born = Math.min(me.born, world.month - 240);
  me.energy = 1000;
  delete me.goods;
  for (const source of world.settlements) {
    const give = Math.min(10, source.stock.coins);
    source.stock.coins -= give;
    me.coins += give;
  }
  town.stock.coins += 30;
  me.coins -= 30;
  return { world, me, town };
}
const townOf = (world: World) => world.settlements.find((item) => item.id === 's3')!;

describe('稀有材料', () => {
  it('开局时各产地有存货', () => {
    const world = newWorld('supply');
    for (const good of GOOD_IDS.filter((id) => !GOODS[id].five)) expect(stockOf(world.settlements.find((item) => item.id === GOODS[good].origins[0])!, good)).toBeGreaterThan(0);
  });

  it('越少越贵，买了马上卖回去要亏，钱的总数不变', () => {
    const { world, town } = market();
    const sim = new Sim(world, content);
    town.goods = { iron: 6 };
    const cheap = priceAt(sim, town, 'iron');
    expect(priceAt(sim, town, 'iron', 1)).toBeGreaterThan(cheap);
    const total = netCoins(world);
    const bought = must(world, { type: 'buyGood', good: 'iron' });
    expect(held(player(bought), 'iron')).toBe(1);
    expect(sellPrice(new Sim(bought, content), townOf(bought), 'iron')).toBeLessThan(cheap);
    const sold = must(bought, { type: 'sellGood', good: 'iron' });
    expect(player(sold).coins).toBeLessThan(player(world).coins);
    expect(netCoins(sold)).toBe(total);
    expect(problems(sold, content)).toEqual([]);
  });

  it('只能在产地采，采完到手', () => {
    const { world } = market();
    expect(codeOf(world, { type: 'gather', good: 'jade' })).toBe('GOODS_NOT_ORIGIN');
    const done = run(must(world, { type: 'gather', good: 'iron' }), SUPPLY.gatherMonths);
    expect(held(player(done), 'iron')).toBeGreaterThan(0);
  });

  it('主事能扩矿场，扩了出货多', () => {
    const { world, me, town } = market();
    expect(codeOf(world, { type: 'openMine', settlement: 's3', good: 'iron' })).toBe('GOODS_NOT_CHIEF');
    world.offices.find((item) => item.settlement === 's3')!.holder = me.id;
    town.stock.coins += 40;
    world.money.in += 40;
    town.stock.materials = 20;
    const next = must(world, { type: 'openMine', settlement: 's3', good: 'iron' });
    expect(townOf(next).mines).toEqual({ iron: 1 });
    expect(problems(next, content)).toEqual([]);
    townOf(next).goods = {};
    next.wars = [];
    next.month = next.month - (next.month % 3);
    supplyMonth(new Sim(next, content));
    expect(stockOf(townOf(next), 'iron')).toBeGreaterThanOrEqual(1);
  });

  it('禁运之后别国进不到货', () => {
    const { world, me } = market();
    const sim = new Sim(world, content);
    const seller = sim.nationOf('s3')!;
    const buyer = world.nations.find((item) => item.id !== seller.id)!;
    seller.ruler = me.id;
    const next = must(world, { type: 'embargo', nation: buyer.id, on: true });
    for (const town of next.settlements) {
      town.stock.coins += 20;
      next.money.in += 20;
      town.goods = town.id === 's3' ? { iron: SUPPLY.cap } : {};
    }
    next.month = next.month - (next.month % 3);
    for (let i = 0; i < 8; i += 1) supplyMonth(new Sim(next, content));
    const after = new Sim(next, content);
    for (const id of after.nationOf(buyer.capital)!.members) expect(stockOf(after.settlement(id), 'iron')).toBe(0);
    expect(netCoins(next)).toBe(netCoins(world) );
  });

  it('打倒对手能缴走材料', () => {
    const { world, me } = market();
    const sim = new Sim(world, content);
    const other = sim.living.find((item) => item.id !== me.id)!;
    other.goods = { iron: 2 };
    loot(sim, me, other, false);
    expect(other.goods).toBeUndefined();
    const next = must(world, { type: 'claimSpoils', from: other.id, gear: [], coins: true, artifacts: [] });
    expect(held(player(next), 'iron')).toBe(2);
    expect(problems(next, content)).toEqual([]);
  });
});

describe('家族矿场与合约酬劳', () => {
  it('族长在本国产地开矿，每季添货进账', () => {
    const { world, me } = market();
    const sim = new Sim(world, content);
    const clan = world.clans.find((item) => clanSource(sim, item.id, 'iron') !== undefined)!;
    expect(codeOf(world, { type: 'clanMine', good: 'iron' })).not.toBeNull();
    me.clan = clan.id;
    clan.leader = me.id;
    clan.purse = { coins: 40 };
    world.money.in += 40;
    const next = must(world, { type: 'clanMine', good: 'iron' });
    expect(next.clans.find((item) => item.id === clan.id)!.mines).toEqual({ iron: 1 });
    townOf(next).goods = {};
    next.wars = [];
    next.month -= next.month % 3;
    supplyMonth(new Sim(next, content));
    expect(next.clans.find((item) => item.id === clan.id)!.purse!.coins).toBeGreaterThan(10);
  });

  it('产地办成合约有时送材料', () => {
    const { world, me } = market();
    delete me.goods;
    const sim = new Sim(world, content);
    townOf(world).goods = { iron: SUPPLY.cap };
    for (let i = 0; i < 40 && held(me, 'iron') === 0; i += 1) contractBonus(sim, me, 's3');
    expect(held(me, 'iron')).toBeGreaterThan(0);
  });
});
