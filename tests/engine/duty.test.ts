import { describe, expect, it } from 'vitest';
import { Sim } from '../../src/engine/sim';
import { advanceMonth } from '../../src/engine/advance';
import { problems } from '../../src/engine/invariants';
import { blamedFor, DUTY, dutyChoices, dutyMonth, escortOdds, liveCall } from '../../src/engine/systems/duty';
import type { War, World } from '../../src/engine/types';
import { worldSchema } from '../../src/store/schema';
import { codeOf, content, must, newWorld, player } from './helpers';

const sim = (world: World): Sim => new Sim(world, content);
const sound = (world: World): void => {
  expect(problems(world, content)).toEqual([]);
  expect(worldSchema.safeParse(world).success).toBe(true);
};
const coins = (world: World): number => world.people.reduce((sum, p) => sum + p.coins, 0) + world.settlements.reduce((sum, s) => sum + s.stock.coins, 0) + world.contracts.reduce((sum, c) => sum + c.escrow, 0) + world.nations.reduce((sum, n) => sum + n.purse.coins, 0) + world.clans.reduce((sum, c) => sum + (c.purse?.coins ?? 0), 0) - world.money.in + world.money.out;
const population = (world: World): number => world.settlements.reduce((sum, s) => sum + s.population, 0);

/** 把受控角色放到一国国都，再摆一场仗，发出军令。 */
function called(role: 'attack' | 'defend', seed = 'duty'): { world: World; war: War } {
  const world = newWorld(seed);
  const [home, foe] = world.nations;
  const me = player(world);
  me.loc = world.settlements.find((item) => item.id === home.capital)!.province;
  Object.assign(me, { activity: null, captive: null, energy: 1000, vitality: 1000, conditions: [], born: world.month - 300 });
  if (home.ruler === me.id) home.ruler = null;
  const war: War = {
    id: 'w-test', aggressor: role === 'attack' ? home.id : foe.id, defender: role === 'attack' ? foe.id : home.id, declared: world.month, score: 0,
    foodA: 0, foodD: 0, materialsA: 0, materialsD: 0, casualtiesA: 0, casualtiesD: 0, vacantA: 0, vacantD: 0,
  };
  world.wars.push(war);
  dutyMonth(sim(world));
  return { world, war };
}

describe('军令', () => {
  it('本国开战时问到受控角色，答复后军令撤下', () => {
    const { world, war } = called('attack');
    expect(world.duty?.call).toMatchObject({ war: war.id, role: 'attack', person: world.player.id });
    expect(dutyChoices(sim(world), world.duty!.call!, war)).toEqual(['front', 'stay']);
    sound(world);
    const after = must(world, { type: 'warDuty', choice: 'stay' });
    expect(after.duty!.call).toBeNull();
    expect(codeOf(after, { type: 'warDuty', choice: 'stay' })).toBe('DUTY_NONE');
  });

  it('应征记下名字，下一场战役上阵，钱币只转移', () => {
    const { world, war } = called('attack');
    const after = must(world, { type: 'warDuty', choice: 'front' });
    expect(after.duty!.join).toMatchObject({ war: war.id, post: 'front', person: world.player.id });
    expect(player(after).energy).toBe(1000 - DUTY.energy.front);
    sound(after);
    const { events } = advanceMonth(after, content);
    expect(events.some((event) => event.type === 'war_battle' && event.who.includes(world.player.id!))).toBe(true);
    expect(events.some((event) => event.type === 'war_return')).toBe(true);
    expect(coins(after)).toBe(coins(world));
    sound(after);
  });

  it('守方可以护送难民，人口守恒', () => {
    const { world, war } = called('defend');
    const nation = world.nations.find((item) => item.id === war.defender)!;
    if (nation.members.length < 2) nation.members.push(world.nations[2].members.pop()!);
    expect(dutyChoices(sim(world), world.duty!.call!, war)).toEqual(['hold', 'escort', 'stay']);
    expect(escortOdds(player(world))).toBeGreaterThan(5000);
    const after = must(world, { type: 'warDuty', choice: 'escort' });
    expect(population(after)).toBe(population(world));
    expect(after.settlements.find((item) => item.id === nation.capital)!.population).toBeGreaterThan(world.settlements.find((item) => item.id === nation.capital)!.population);
  });

  it('任主事的人不去会掉名声，过期也按不去算', () => {
    const { world, war } = called('defend');
    const me = player(world);
    const nation = world.nations.find((item) => item.id === war.defender)!;
    world.offices.find((item) => item.settlement === nation.capital)!.holder = me.id;
    expect(blamedFor(sim(world), me, war, 'defend')).toBe(true);
    const had = me.renown;
    world.month = world.duty!.call!.expires;
    dutyMonth(sim(world));
    expect(player(world).renown).toBe(had + DUTY.blameRenown);
    // 同一场仗只扣一次。
    world.month = world.duty!.call!.expires;
    dutyMonth(sim(world));
    expect(player(world).renown).toBe(had + DUTY.blameRenown);
  });

  it('只有某影能定方略，只有某影和主事能定阵法', () => {
    const { world } = called('attack');
    expect(codeOf(world, { type: 'warStrategy', strategy: 'siege' })).toBe('NOT_RULER');
    expect(codeOf(world, { type: 'warDuty', choice: 'front', formation: 'ambush' })).toBe('FORMATION_NOT_ALLOWED');
    world.nations[0].ruler = world.player.id;
    expect(must(world, { type: 'warStrategy', strategy: 'siege' }).duty!.strategy).toBe('siege');
    expect(must(world, { type: 'warDuty', choice: 'front', formation: 'ambush' }).duty!.join!.formation).toBe('ambush');
  });

  it('仗打完军令就撤了', () => {
    const { world } = called('defend');
    world.wars = [];
    expect(liveCall(sim(world))).toBeNull();
    expect(codeOf(world, { type: 'warDuty', choice: 'stay' })).toBe('DUTY_NONE');
    dutyMonth(sim(world));
    expect(world.duty!.call).toBeNull();
  });

  it('发出军令时推进停下', () => {
    const world = newWorld('duty-pause');
    const [home, foe] = world.nations;
    player(world).loc = world.settlements.find((item) => item.id === home.capital)!.province;
    player(world).born = world.month - 300;
    world.wars.push({ id: 'w-test', aggressor: foe.id, defender: home.id, declared: world.month, score: 0, foodA: 0, foodD: 0, materialsA: 0, materialsD: 0, casualtiesA: 0, casualtiesD: 0, vacantA: 0, vacantD: 0 });
    const { reasons, events } = advanceMonth(world, content);
    expect(events.some((event) => event.type === 'war_summons')).toBe(true);
    expect(reasons).toContain('choice');
    sound(world);
  });

  it('没有受控角色的世界不会多出军令', () => {
    const world = newWorld('duty-npc');
    world.player.id = null;
    for (let month = 0; month < 240; month += 1) advanceMonth(world, content);
    expect(world.duty).toBeUndefined();
  });
});
