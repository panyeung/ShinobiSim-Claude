import { describe, expect, it } from 'vitest';
import { problems } from '../../src/engine/invariants';
import { Sim } from '../../src/engine/sim';
import { powerBonus, powerPlace, POWERS, powerStandings } from '../../src/engine/systems/powers';
import { purseOf } from '../../src/engine/systems/estate';
import { rankingsMonth } from '../../src/engine/systems/rankings';
import { worldSchema } from '../../src/store/schema';
import { content, newWorld, run } from './helpers';

function yearEnd(seed: string) {
  const world = run(newWorld(seed), 1);
  world.month += (12 - (world.month % 12)) % 12;
  delete world.rankings;
  return { world, sim: new Sim(world, content) };
}

describe('家族榜与忍村榜', () => {
  it('结榜记名次，赏钱进族库和国库，账目对得上', () => {
    const { world, sim } = yearEnd('power-a');
    rankingsMonth(sim);
    const { houses, villages } = world.rankings!;
    expect(houses!.length).toBeGreaterThan(1);
    expect(villages!.length).toBeGreaterThan(1);
    expect(powerPlace(sim, 'clan', houses![0])).toBe(1);
    expect(powerBonus(sim, 'clan', houses![0], 40)).toBe(10);
    expect(sim.events.some((event) => event.type === 'powers_posted')).toBe(true);
    expect(problems(world, content)).toEqual([]);
    expect(worldSchema.safeParse(world).success).toBe(true);
  });

  it('当年实绩从上一次结榜算起', () => {
    const { world, sim } = yearEnd('power-b');
    rankingsMonth(sim);
    const [first] = powerStandings(sim, 'village');
    expect(first.deeds).toBe(0);
    sim.living.find((person) => person.nation === first.id)!.deeds += 3;
    expect(powerStandings(sim, 'village').find((item) => item.id === first.id)!.deeds).toBe(3);
    expect(world.rankings!.tally).toBeDefined();
  });

  it('第二名挖走榜首的人，安家钱照付', () => {
    let poached = false;
    for (let seed = 0; seed < 12 && !poached; seed += 1) {
      const { world, sim } = yearEnd(`power-c${seed}`);
      for (const state of world.clans) purseOf(state).coins += 100;
      world.money.in += 100 * world.clans.length;
      for (const person of sim.living) person.temper.loyalty = 0;
      rankingsMonth(sim);
      poached = sim.events.some((event) => event.type.startsWith('power_poached'));
      expect(problems(world, content)).toEqual([]);
    }
    expect(poached).toBe(true);
    expect(POWERS.poachBP).toBeGreaterThan(0);
  });
});
