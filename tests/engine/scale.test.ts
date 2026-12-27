import { describe, expect, it } from 'vitest';
import { createWorld } from '../../src/engine/worldgen';
import { SCALES } from '../../src/engine/sim';
import { problems } from '../../src/engine/invariants';
import { SCALE_IDS } from '../../src/engine/types';
import { worldSchema } from '../../src/store/schema';
import { content, run } from './helpers';

const living = (world: { people: { died: number | null }[] }): number => world.people.filter((person) => person.died === null).length;

describe('世界规模', () => {
  it.each(SCALE_IDS)('%s 档开局人数到位，并且能往下过', (scale) => {
    const world = createWorld(content, { seed: 'scale', start: 0, scenario: null, scale })!.world;
    expect(living(world)).toBe(SCALES[scale].start);
    run(world, 3);
    expect(living(world)).toBeLessThanOrEqual(SCALES[scale].cap);
    expect(problems(world, content)).toEqual([]);
    expect(worldSchema.safeParse(world).success).toBe(true);
  });

  it('多出来的人家分到每个国家的镇子上', () => {
    const world = createWorld(content, { seed: 'scale', start: 0, scenario: null, scale: 'mid' })!.world;
    for (const nation of world.nations) {
      const provinces = nation.members.map((id) => world.settlements.find((item) => item.id === id)!.province);
      expect(world.people.filter((person) => person.clan === null && provinces.includes(person.loc)).length).toBeGreaterThan(20);
    }
  });
});
