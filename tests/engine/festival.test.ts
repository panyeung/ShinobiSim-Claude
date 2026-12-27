import { describe, expect, it } from 'vitest';
import { problems } from '../../src/engine/invariants';
import { Sim } from '../../src/engine/sim';
import { festivalFor, festivalOpen, heldAt } from '../../src/engine/systems/festival';
import { createContent } from '../../src/engine/registry';
import { createWorld } from '../../src/engine/worldgen';
import { codeOf, content, must, newWorld, player } from './helpers';

const home = (sim: Sim) => sim.mainSettlement(sim.person(sim.w.player.id!).loc)!;

describe('节庆', () => {
  it('新年可以过一次，看热闹减压', () => {
    const world = newWorld();
    world.month = 12;
    const me = player(world);
    me.stress = 200;
    expect(festivalOpen(new Sim(world, content), me)).toBe(true);
    const next = must(world, { type: 'festival', choice: 'stroll' });
    expect(player(next).stress).toBe(160);
    expect(codeOf(next, { type: 'festival', choice: 'stroll' })).toBe('ALREADY_ACTED');
    expect(problems(next, content)).toEqual([]);
  });

  it('平常月份没有节庆', () => {
    const world = newWorld();
    world.month = 13;
    expect(codeOf(world, { type: 'festival', choice: 'stroll' })).toBe('NO_FESTIVAL');
  });

  it('缺粮从简，打仗停办', () => {
    const world = newWorld();
    world.month = 12;
    const sim = new Sim(world, content);
    const town = home(sim);
    town.short = true;
    expect(festivalFor(sim, player(world))).toMatchObject({ state: 'plain', why: 'hunger' });
    const nation = sim.nationOf(town.id)!;
    world.wars.push({ id: 'w', aggressor: nation.id, defender: 'x' } as never);
    expect(heldAt(sim, town)).toMatchObject({ state: 'cancelled', why: 'war' });
  });

  it('五大国的本国节庆认国都', () => {
    const five = createContent();
    const world = createWorld(five, { seed: 'festival', start: 0, scenario: null, scale: 'small', map: 'five', birth: 's1' })!.world;
    world.month = 14;
    world.wars = [];
    const sim = new Sim(world, five);
    expect(heldAt(sim, sim.settlement('s1'))?.festival.id).toBe('sail');
    expect(heldAt(sim, sim.settlement('sf1'))).toBeUndefined();
  });
});
