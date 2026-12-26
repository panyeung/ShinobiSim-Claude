import { describe, expect, it } from 'vitest';
import { BOUNTY, confront } from '../../src/engine/systems/supernatural';
import { totalCoins } from '../../src/engine/invariants';
import { Sim } from '../../src/engine/sim';
import { content, newWorld, player } from './helpers';

/** 反复赶同一只异兽，直到得手一次，返回那次的赏钱事件。 */
function drive(stock: number, slay = false, asPlayer = true) {
  const world = newWorld('bounty');
  const me = player(world);
  const sim = new Sim(world, content);
  const creature = world.creatures[0];
  creature.province = me.loc;
  const town = sim.mainSettlement(me.loc)!;
  world.settlements.find((item) => item.id !== town.id)!.stock.coins += town.stock.coins - stock;
  town.stock.coins = stock;
  if (!asPlayer) world.player.id = null;
  const before = { coins: me.coins, total: totalCoins(world) };
  for (let i = 0; i < 50 && !sim.events.some((event) => event.type === 'creature_slain' || event.data.outcome === 'driven_off'); i += 1) {
    me.vitality = 1000;
    confront(sim, me, creature, slay);
  }
  expect(totalCoins(world)).toBe(before.total);
  return { gained: me.coins - before.coins, town, event: sim.events.find((event) => event.type === 'bounty') };
}

describe('赏钱', () => {
  it('赶走给赏钱，猎杀加倍，都从当地镇库出', () => {
    const chased = drive(20);
    expect([chased.gained, chased.town.stock.coins]).toEqual([BOUNTY.pay, 20 - BOUNTY.pay]);
    expect(drive(20, true).gained).toBe(BOUNTY.pay * 2);
  });
  it('镇库只给周转钱之外的部分，记下应给与实给', () => {
    const short = drive(BOUNTY.reserve + 1);
    expect(short.event!.data).toMatchObject({ paid: 1, due: BOUNTY.pay });
    const none = drive(BOUNTY.reserve - 1);
    expect([none.gained, none.event!.data.paid]).toEqual([0, 0]);
  });
  it('旁人没有赏钱', () => {
    const other = drive(20, false, false);
    expect([other.gained, other.event]).toEqual([0, undefined]);
  });
});
