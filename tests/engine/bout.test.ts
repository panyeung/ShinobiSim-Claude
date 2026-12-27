import { describe, expect, it } from 'vitest';
import { problems } from '../../src/engine/invariants';
import { Sim } from '../../src/engine/sim';
import { aftermath, BOUT } from '../../src/engine/systems/bout';
import { ENCOUNTER, encounterMonth } from '../../src/engine/systems/encounter';
import type { Person, World } from '../../src/engine/types';
import { content, locals, must, newWorld, player } from './helpers';

const fit = (person: Person): Person => Object.assign(person, { vitality: 1000, energy: 1000, activity: null, captive: null, injuries: [], conditions: [] });
const ring = (seed: string): { world: World; me: Person; foe: Person } => {
  const world = newWorld(seed);
  return { world, me: fit(player(world)), foe: fit(locals(world)[0]) };
};
/** 一个月一个月地试，直到有事找上门。 */
function wait(world: World, done: (sim: Sim) => boolean): Sim | null {
  for (let i = 0; i < 200; i += 1) {
    world.month += 1;
    world.acted = {};
    const sim = new Sim(world, content);
    encounterMonth(sim, () => 0);
    if (done(sim)) return sim;
    for (const person of world.people) if (person.died === null) Object.assign(person, { vitality: 1000, energy: 1000, injuries: [] });
  }
  return null;
}

describe('找上门的架', () => {
  it('结了仇的人同在一地会来伏击，没血仇的打完不下死手', () => {
    const { world, me, foe } = ring('ambush');
    world.relations[`${foe.id}>${me.id}`] = { trust: 0, affection: 0, fear: 0, obligation: 0, rivalry: ENCOUNTER.grudge };
    const sim = wait(world, (run) => run.events.some((event) => event.type === 'encounter'));
    expect(sim).not.toBeNull();
    expect(sim!.events.find((event) => event.type === 'combat')!.data.killed).toEqual([]);
    expect(me.died).toBeNull();
    expect(me.captive).toBeNull();
    expect(problems(world, content)).toEqual([]);
  });

  it('有点名气以后会有人慕名来请切磋', () => {
    const { world, me, foe } = ring('visit');
    me.renown = ENCOUNTER.renown;
    Object.assign(foe, { ninja: 1, renown: me.renown, skills: { ...me.skills } });
    me.ninja = 1;
    foe.temper.ambition = 8000;
    expect(wait(world, () => world.challenge !== undefined)).not.toBeNull();
    expect(world.challenge).toMatchObject({ to: me.id, mode: 'sparring' });
  });

  it('伤着的时候没人找', () => {
    const { world, me, foe } = ring('hurt');
    world.relations[`${foe.id}>${me.id}`] = { trust: 0, affection: 0, fear: 0, obligation: 0, rivalry: 9000 };
    me.injuries = [{ area: 'arm', level: 2, months: 3 }];
    const sim = new Sim(world, content);
    for (let i = 0; i < 100; i += 1) encounterMonth(sim, () => 0);
    expect(sim.events).toEqual([]);
  });
});

describe('输赢的后果', () => {
  it('赢强敌涨名声，欺负弱的反而掉', () => {
    for (const [mine, theirs, sign] of [[100, 8000, 1], [8000, 100, -1]]) {
      const { world, me, foe } = ring('renown');
      for (const [person, xp] of [[me, mine], [foe, theirs]] as const) Object.assign(person, { ninja: 0, renown: 0, skills: { ...person.skills, ninjutsu: xp, taijutsu: 0, genjutsu: 0 } });
      const sim = new Sim(world, content);
      aftermath(sim, { hero: me, foes: [foe], hostile: true, won: true, lost: false, seen: [], brink: false });
      expect(Math.sign(me.renown)).toBe(sign);
    }
  });

  it('同一个对手一个月里只有头一场长本事，动手费体力', () => {
    const { world, me, foe } = ring('again');
    const command = { type: 'fight', mode: 'sparring', objective: 'defeat', allies: [] as number[], enemies: [foe.id] as number[] } as const;
    const once = must(world, command);
    expect(once.people[me.id].energy).toBeLessThanOrEqual(1000 - BOUT.energy);
    fit(once.people[me.id]);
    fit(once.people[foe.id]);
    const twice = must(once, command);
    expect(twice.people[me.id].deeds).toBe(once.people[me.id].deeds);
    expect(twice.people[me.id].skills).toEqual(once.people[me.id].skills);
    expect(once.people[me.id].deeds).toBeGreaterThan(me.deeds);
  });
});
