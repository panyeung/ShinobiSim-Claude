import { describe, expect, it } from 'vitest';
import { Sim } from '../../src/engine/sim';
import { problems } from '../../src/engine/invariants';
import { ratesOf } from '../../src/engine/systems/economy';
import { POPULATION, populationMonth } from '../../src/engine/systems/population';
import { content, newWorld, run } from './helpers';

const quarter = (world: ReturnType<typeof newWorld>): void => {
  world.month = 3;
  populationMonth(new Sim(world, content));
};

describe('村子人口', () => {
  it('粮足就长，缺粮就掉，账对得上', () => {
    const world = newWorld('people');
    for (const person of world.people) person.conditions = [];
    const [fed, hungry] = world.settlements;
    hungry.short = true;
    quarter(world);
    expect(fed.population).toBeGreaterThan(1000);
    expect(hungry.population).toBe(1000 - POPULATION.hunger / 10);
    expect(hungry.trend?.causes).toEqual(['hunger']);
    expect(problems(world, content)).toEqual([]);
  });

  it('打仗和疫病让人口少长，人多吃得多，有上下限', () => {
    const world = newWorld('people');
    const town = world.settlements[0];
    const nation = world.nations.find((item) => item.members.includes(town.id))!;
    world.wars.push({ aggressor: nation.id, defender: 'none' } as (typeof world.wars)[number]);
    for (const person of world.people) person.conditions = [];
    for (const person of world.people.filter((item) => item.loc === town.province).slice(0, 5)) person.conditions = [{ kind: 'fever', severity: 1, since: 0, until: 9, calm: 0 }];
    quarter(world);
    expect(town.trend).toEqual({ delta: -12, causes: ['fed', 'war', 'fever'] });

    const before = ratesOf(new Sim(world, content), town.id).foodUsed;
    town.population = 2500;
    expect(ratesOf(new Sim(world, content), town.id).foodUsed).toBe(before + 3);
    town.population = POPULATION.least;
    town.short = true;
    quarter(world);
    expect(town.population).toBe(POPULATION.least);
  });

  it('过上二十年，各村人口各不相同', () => {
    const world = run(newWorld('people'), 240);
    expect(new Set(world.settlements.map((item) => item.population)).size).toBeGreaterThan(3);
    expect(problems(world, content)).toEqual([]);
  });
});
