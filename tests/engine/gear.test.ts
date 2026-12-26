import { describe, expect, it } from 'vitest';
import { resolveCombat, DEFAULT_ORDERS } from '../../src/engine/systems/combat';
import { claim, defaultPick, movesOf, receive } from '../../src/engine/systems/gear';
import { power } from '../../src/engine/systems/supernatural';
import { problems, totalCoins } from '../../src/engine/invariants';
import { Sim } from '../../src/engine/sim';
import { heirsOf } from '../../src/engine/systems/death';
import { upgrade } from '../../src/store/upgrade';
import type { Order, World } from '../../src/engine/types';
import { codeOf, content, idleAll, locals, must, newWorld, player, run } from './helpers';

/** 主角和同地一个成年人，对方空手、虚弱，主角一心处决或制服。 */
function duel(action: 'restrain' | 'finish', loot: boolean, pending = false) {
  const world = newWorld('gear');
  idleAll(world);
  const me = player(world);
  const foe = locals(world)[0];
  me.born = world.month - 240;
  me.attr = { str: 9000, agi: 9000, foc: 9000 };
  me.gear = { worn: [], pouch: [], spare: {} };
  foe.gear = { worn: ['mail'], pouch: [], spare: { blade: 1 } };
  foe.attr = { str: 1000, agi: 1000, foc: 1000 };
  foe.vitality = 200;
  const coins = foe.coins;
  world.player.loot = { gear: loot, coins: loot, artifacts: loot };
  const total = totalCoins(world);
  const sim = new Sim(world, content);
  const orders: Order[] = [{ when: 'always', action, threshold: 0, technique: null }, ...DEFAULT_ORDERS];
  resolveCombat(sim, { mode: 'hostile', objective: 'defeat', sides: [[me.id], [foe.id]], orders: { [me.id]: orders, [foe.id]: DEFAULT_ORDERS } }, (person) => power(sim, person));
  expect(totalCoins(world)).toBe(total);
  const spoil = world.spoils[0];
  if (!pending && spoil !== undefined) claim(sim, spoil, defaultPick(sim, spoil), heirsOf(sim, spoil.from));
  expect(totalCoins(world)).toBe(total);
  return { world, sim, me, foe, coins };
}

describe('装备', () => {
  it('买下的东西先装上，钱进镇库，总数不变', () => {
    const world = newWorld('gear');
    idleAll(world);
    player(world).born = world.month - 240;
    player(world).gear = { worn: [], pouch: [], spare: {} };
    const total = totalCoins(world);
    const settlement = new Sim(world, content).mainSettlement(player(world).loc)!;
    world.settlements.find((item) => item.id === settlement.id)!.stock.coins -= 40;
    player(world).coins += 40;
    let next = must(world, { type: 'buyGear', item: 'blade' });
    next = must(next, { type: 'buyGear', item: 'spear' });
    expect(player(next).gear).toEqual({ worn: ['blade'], pouch: [], spare: { spear: 1 } });
    next = must(next, { type: 'equip', item: 'spear' });
    expect(player(next).gear).toEqual({ worn: ['spear'], pouch: [], spare: { blade: 1 } });
    expect(movesOf(new Sim(world, content), player(next)).map((item) => item.id)).toContain('w2');
    expect(totalCoins(next)).toBe(total);
    expect(codeOf(next, { type: 'sellGear', item: 'bow' })).toBe('GEAR_NOT_HELD');
  });

  it('家传招式只传本族，熟练度够了才使得出', () => {
    const world = newWorld('gear');
    const person = player(world);
    person.gear = { worn: [], pouch: [], spare: {} };
    receive(person, 'bow');
    person.clan = 'c1';
    person.arms.bow = 0;
    expect(movesOf(new Sim(world, content), person).map((item) => item.id)).toEqual(['w3']);
    person.arms.bow = 500;
    expect(movesOf(new Sim(world, content), person).map((item) => item.id)).toEqual(['w3', 'w4']);
    person.clan = 'c2';
    expect(movesOf(new Sim(world, content), person).map((item) => item.id)).toEqual(['w3']);
  });

  it.each(['restrain', 'finish'] as const)('%s 之后照选择全拿，并记下仇', (action) => {
    const { world, sim, me, foe, coins } = duel(action, true);
    expect(sim.events.some((event) => event.type === 'looted')).toBe(true);
    expect([...me.gear.worn, ...Object.keys(me.gear.spare)].sort()).toEqual(['blade', 'mail']);
    expect(foe.coins).toBe(0);
    expect(me.coins).toBeGreaterThanOrEqual(coins);
    if (action === 'restrain') expect(world.grudges.find((item) => item.from === foe.id && item.to === me.id)?.value).toBeGreaterThanOrEqual(30);
    expect(problems(world, content)).toEqual([]);
  });

  it('打赢后逐件挑，没挑的还给对方', () => {
    const { world, sim, me, foe } = duel('restrain', false, true);
    const before = world.spoils[0];
    expect(before.gear).toEqual(['mail', 'blade']);
    expect(foe.gear.worn).toEqual([]);
    claim(sim, before, { gear: ['blade'], coins: false, artifacts: [] }, []);
    expect(me.gear.worn).toEqual(['blade']);
    expect(foe.gear.worn).toEqual(['mail']);
    expect(world.spoils).toEqual([]);
    expect(problems(world, content)).toEqual([]);
  });

  it('没选就什么也不拿', () => {
    const { me, sim } = duel('restrain', false);
    expect(me.gear.worn).toEqual([]);
    expect(sim.events.some((event) => event.type === 'looted')).toBe(false);
  });

  it('旧存档补上装备与熟练度，每次补得一样', () => {
    const world = newWorld('gear');
    const old = JSON.parse(JSON.stringify(world)) as World;
    old.engine = '1.27.0';
    for (const person of old.people) {
      delete (person as Partial<typeof person>).gear;
      delete (person as Partial<typeof person>).arms;
    }
    delete (old as Partial<World>).grudges;
    delete (old.player as Partial<World['player']>).loot;
    const once = upgrade(JSON.parse(JSON.stringify(old)) as World);
    expect(once).toEqual(upgrade(old));
    expect(once.people.some((person) => person.gear.worn.length > 0)).toBe(true);
    expect(problems(once, content)).toEqual([]);
  });

  it('二十年里装备与账目始终合规', () => {
    const world = run(newWorld('gear-long'), 240);
    expect(problems(world, content)).toEqual([]);
  });
});
