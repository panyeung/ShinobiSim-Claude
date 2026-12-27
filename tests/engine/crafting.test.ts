import { describe, expect, it } from 'vitest';
import { bidPay, commissions, craftMonth, masterChance, orderCost, purchase, RECIPES, selfFee } from '../../src/engine/systems/crafting';
import { feat, resalePrice, kitOf, weaponOf } from '../../src/engine/systems/gear';
import { power } from '../../src/engine/systems/supernatural';
import { problems, netCoins } from '../../src/engine/invariants';
import { Sim } from '../../src/engine/sim';
import { GEAR_IDS, type World } from '../../src/engine/types';
import { codeOf, content, idleAll, locals, must, newWorld, player, run } from './helpers';

/** 主角是成年匠人，同地另一个人做客户；两人都有钱，钱从镇库里拿。 */
function shop(craft = 400) {
  const world = newWorld('forge');
  idleAll(world);
  const me = player(world);
  const other = locals(world).find((person) => world.month - person.born >= 192)!;
  const town = new Sim(world, content).mainSettlement(me.loc)!;
  for (const person of [me, other]) {
    person.gear = { worn: [], pouch: [], spare: {} };
    person.energy = 1000;
    // 凑到两人手上各有钱，镇库不能掏空。
    const give = Math.min(20, town.stock.coins);
    town.stock.coins -= give;
    person.coins += give;
  }
  me.born = Math.min(me.born, world.month - 240);
  me.skills.craft = craft;
  town.stock.materials = 50;
  return { world, me, other, town };
}
const after = (world: World, months: number): World => run(world, months);

describe('打造', () => {
  it('打了卖不赚钱', () => {
    const { world, me } = shop();
    const sim = new Sim(world, content);
    // 同一处的料钱和卖价按同一个行情算。
    for (const item of GEAR_IDS) expect(selfFee(sim, me, item)).toBeGreaterThanOrEqual(RECIPES[item].batch * resalePrice(sim, me, item));
    for (const item of GEAR_IDS) expect(bidPay(sim, me, item).wage).toBeGreaterThan(0);
  });

  it('缺手艺、缺材料时开不了工', () => {
    const { world } = shop(150);
    expect(codeOf(world, { type: 'forge', item: 'blade' })).toBe('CRAFT_SKILL_LOW');
    const rich = shop();
    rich.town.stock.materials = 6;
    // 镇库缺料不再开不了工：加钱买料，多花一个月。
    const short = must(rich.world, { type: 'forge', item: 'blade' });
    expect(player(short).activity).toMatchObject({ kind: 'forge', total: RECIPES.blade.months + 1 });
    expect(player(short).coins).toBe(player(rich.world).coins - selfFee(new Sim(rich.world, content), player(rich.world), 'blade') - RECIPES.blade.materials);
    expect(short.settlements.find((item) => item.id === rich.town.id)!.stock.materials).toBe(6);
    expect(netCoins(short)).toBe(netCoins(rich.world));
  });

  it('自己打：扣料钱和材料，期满到手，钱的总数不变', () => {
    const { world, me, town } = shop();
    const total = netCoins(world);
    const coins = me.coins;
    const next = must(world, { type: 'forge', item: 'blade' });
    expect(player(next).coins).toBe(coins - selfFee(new Sim(world, content), me, 'blade'));
    expect(next.settlements.find((item) => item.id === town.id)!.stock.materials).toBe(50 - RECIPES.blade.materials);
    const done = after(next, RECIPES.blade.months);
    expect(player(done).gear.worn).toContain('blade');
    expect(player(done).skills.craft).toBeGreaterThan(400);
    expect(netCoins(done)).toBe(total);
    expect(problems(done, content)).toEqual([]);
  });

  it('请匠人打：料钱先扣，工钱交货时付', () => {
    const { world, me, other } = shop();
    me.skills.craft = 0;
    other.skills.craft = 400;
    const total = netCoins(world);
    const price = orderCost(new Sim(world, content), me, 'blade');
    const next = must(world, { type: 'commission', item: 'blade', crafter: other.id });
    expect(commissions(new Sim(next, content))).toHaveLength(1);
    expect(netCoins(next)).toBe(total);
    expect(player(next).coins).toBe(me.coins - price.fee);
    const before = next.people[other.id].coins;
    const done = after(next, RECIPES.blade.months);
    expect(done.commissions).toEqual([]);
    expect(player(done).gear.worn).toContain('blade');
    expect(done.people[other.id].coins).toBeGreaterThanOrEqual(before);
    expect(netCoins(done)).toBe(total);
  });

  it('匠人撂下活计，料钱和材料退回', () => {
    const { world, me, other, town } = shop();
    other.skills.craft = 400;
    const next = must(world, { type: 'commission', item: 'blade', crafter: other.id });
    next.people[other.id].activity = null;
    const sim = new Sim(next, content);
    craftMonth(sim);
    expect(next.commissions).toEqual([]);
    expect(player(next).coins).toBe(me.coins);
    expect(next.settlements.find((item) => item.id === town.id)!.stock.materials).toBe(50);
  });

  it('有人上门定做：应下后交货拿工钱，也可以回绝', () => {
    const { world, me, other } = shop();
    world.bid = { client: other.id, item: 'blade', expires: world.month + 3 };
    const total = netCoins(world);
    const pay = bidPay(new Sim(world, content), other, 'blade');
    expect(must(world, { type: 'answerBid', accept: false }).bid).toBeUndefined();
    const next = must(world, { type: 'answerBid', accept: true });
    expect(next.people[other.id].coins).toBe(other.coins - pay.fee);
    expect(player(next).activity?.kind).toBe('forge');
    const done = after(next, RECIPES.blade.months);
    expect(player(done).coins).toBeGreaterThanOrEqual(me.coins + pay.wage - 3);
    expect(netCoins(done)).toBe(total);
    expect(problems(done, content)).toEqual([]);
  });

  it('旁人从匠人处买，价钱一样，一半归匠人', () => {
    const { world, me, other, town } = shop(0);
    other.skills.craft = 400;
    const sim = new Sim(world, content);
    const [mine, theirs, stock] = [me.coins, other.coins, town.stock.coins];
    purchase(sim, me, 'blade', town);
    expect([me.coins, other.coins, town.stock.coins]).toEqual([mine - 10, theirs + 5, stock + 5]);
    expect(me.gear.worn).toEqual(['blade']);
  });

  it('名器：记着打造者，拿着就当装备用，可起一次名，不带异力', () => {
    const { world, me } = shop(3000);
    me.careers = [{ career: 'artisan', rank: 3, since: 0, issuer: 'n1' }];
    expect(masterChance(me)).toBeGreaterThan(0);
    // 名器要用一份玄铁。
    me.goods = { iron: 1 };
    let made: World | undefined;
    for (let seed = 0; seed < 400 && made === undefined; seed += 1) {
      const next = structuredClone(world);
      next.rng.forge = seed * 7919;
      const done = after(must(next, { type: 'forge', item: 'blade' }), RECIPES.blade.months);
      if (done.artifacts.some((item) => item.forged !== undefined)) made = done;
    }
    expect(made).toBeDefined();
    const work = made!.artifacts.find((item) => item.forged !== undefined)!;
    const sim = new Sim(made!, content);
    const holder = player(made!);
    expect(work.forged!.maker).toBe(holder.id);
    expect(holder.goods).toBeUndefined();
    expect(holder.gear.worn).not.toContain('blade');
    expect(kitOf(sim, holder)).toContain('blade');
    expect(weaponOf(sim, holder)).toBe('blade');
    expect(power(sim, holder)).toBe(0);
    const named = must(made!, { type: 'nameWork', artifact: work.id, name: '照夜' });
    expect(named.artifacts.find((item) => item.id === work.id)!.forged!.name).toBe('照夜');
    expect(codeOf(named, { type: 'nameWork', artifact: work.id, name: '再改' })).toBe('ARTIFACT_NOT_HELD');
    const renown = holder.renown;
    feat(sim, holder);
    expect(holder.renown).toBeGreaterThan(renown);
    expect(problems(named, content)).toEqual([]);
  });
});
