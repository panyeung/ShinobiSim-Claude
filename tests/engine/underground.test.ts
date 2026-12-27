import { describe, expect, it } from 'vitest';
import { problems } from '../../src/engine/invariants';
import { Sim } from '../../src/engine/sim';
import { gangOf, marketAt, undergroundMonth, UNDERGROUND } from '../../src/engine/systems/underground';
import { power } from '../../src/engine/systems/supernatural';
import type { Gang, Person, World } from '../../src/engine/types';
import { worldSchema } from '../../src/store/schema';
import { codeOf, content, must, newWorld, player, run } from './helpers';

/** 受控角色站在黑市所在的省，那里由三个成年人结成的组织管着。 */
function scene(seed: string): { world: World; me: Person; gang: Gang; members: Person[] } {
  const world = run(newWorld(seed), 1);
  const me = player(world);
  if (world.month - me.born < 300) me.born = world.month - 300;
  me.activity = null;
  me.captive = null;
  world.money.in += 200 - me.coins;
  me.coins = 200;
  const market = world.underground!.markets[0];
  const town = world.settlements.find((item) => item.id === market.settlement)!;
  me.loc = town.province;
  const busy = new Set([me.id, ...world.offices.map((item) => item.holder), ...world.nations.map((item) => item.ruler), ...(world.anbu?.members.map((item) => item.person) ?? [])]);
  const members = world.people.filter((person) => person.died === null && !busy.has(person.id) && world.month - person.born >= 240).slice(0, 3);
  for (const person of members) Object.assign(person, { loc: town.province, activity: null, captive: null, vitality: 1000 });
  const gang: Gang = { id: 90, name: '赤蝎组', leader: members[0].id, members: members.map((item) => item.id), base: town.province, founded: world.month, coins: 0 };
  world.underground!.gangs = [gang];
  world.underground!.markets[0].gang = gang.id;
  return { world, me, gang, members };
}

describe('地下组织与黑市', () => {
  it('开局有黑市城镇，世界通得过检查', () => {
    const world = run(newWorld('gang-start'), 2);
    expect(world.underground!.markets).toHaveLength(UNDERGROUND.markets);
    expect(problems(world, content)).toEqual([]);
    expect(worldSchema.safeParse(world).success).toBe(true);
  });

  it('长年运转下组织会出现，钱和名册不出错', { timeout: 60_000 }, () => {
    const world = newWorld('gang-long');
    let formed = 0;
    for (let i = 0; i < 360; i += 1) {
      run(world, 1);
      formed = Math.max(formed, world.underground!.next ?? 1);
    }
    expect(formed).toBeGreaterThan(1);
    expect(problems(world, content)).toEqual([]);
    expect(worldSchema.safeParse(world).success).toBe(true);
  });

  it('不在黑市省份做不了买卖', () => {
    const { world, me } = scene('gang-away');
    me.loc = world.provinces.find((id) => marketAt(new Sim(world, content), id) === undefined)!;
    expect(codeOf(world, { type: 'blackSell', item: 'blade' })).toBe('BLACK_NOT_HERE');
  });

  it('下单付钱，过期退回', () => {
    const { world, me, members } = scene('gang-order');
    const target = world.people.find((person) => person.died === null && person.id !== me.id && !members.some((item) => item.id === person.id) && world.month - person.born >= 240)!;
    const after = must(world, { type: 'blackOrder', job: 'kidnap', target: target.id });
    const order = after.underground!.orders[0];
    expect(player(after).coins).toBe(200 - order.price);
    expect(codeOf(after, { type: 'blackOrder', job: 'kill', target: target.id })).toBe('BLACK_ORDERED');
    expect(problems(after, content)).toEqual([]);
    after.month = order.expires + 1;
    const sim = new Sim(after, content);
    undergroundMonth(sim, (person) => power(sim, person));
    expect(sim.events.map((event) => event.type)).toContain('market_order_void');
  });

  it('买走私材料和打听行踪，钱只是转手', () => {
    const { world, me, members } = scene('gang-buy');
    const total = (w: World): number => w.people.reduce((sum, item) => sum + item.coins, 0) + w.settlements.reduce((sum, item) => sum + item.stock.coins, 0) + w.underground!.gangs.reduce((sum, item) => sum + item.coins, 0);
    for (const town of world.settlements) if (town.goods !== undefined) town.goods = { ...town.goods };
    const before = total(world);
    let after = must(world, { type: 'blackIntel', target: members[0].id });
    after = must(after, { type: 'blackBuy', good: 'iron' });
    expect(total(after)).toBe(before);
    expect(player(after).goods?.iron).toBe(1);
    expect(player(after).coins).toBeLessThan(me.coins);
  });

  it('读通过禁卷的中忍能在黑市买卷轴', () => {
    const { world, me } = scene('gang-scroll');
    me.ninja = 2;
    expect(codeOf(world, { type: 'blackScroll', art: 'burn' })).toBe('SCROLL_UNREAD');
    me.kin = { arts: {}, primed: true };
    const after = must(world, { type: 'blackScroll', art: 'burn' });
    expect(player(after).kin?.arts.burn).toBe(0);
    expect(problems(after, content)).toEqual([]);
  });

  it('头目死后没人接就解散', () => {
    const { world, members } = scene('gang-gone');
    members[0].died = world.month;
    for (const person of members) person.temper.ambition = 0;
    const sim = new Sim(world, content);
    undergroundMonth(sim, (person) => power(sim, person));
    expect(world.underground!.gangs.some((item) => item.id === 90)).toBe(false);
    expect(gangOf(sim, members[1].id)).toBeUndefined();
  });
});
