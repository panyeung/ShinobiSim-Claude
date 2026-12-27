import { describe, expect, it } from 'vitest';
import { execute } from '../../src/engine/commands';
import { problems } from '../../src/engine/invariants';
import { dossierOf, INTEL, isTrump } from '../../src/engine/systems/dossier';
import { needsTeacher } from '../../src/engine/systems/grade';
import type { Person, World } from '../../src/engine/types';
import { worldSchema } from '../../src/store/schema';
import { content, locals, must, newWorld, player } from './helpers';

const fit = (person: Person): Person => Object.assign(person, { vitality: 1000, energy: 1000, activity: null, captive: null, injuries: [], conditions: [] });
const art = content.techniques.find((item) => needsTeacher(item) && item.clan === null && item.skill === 'taijutsu' && item.distances.includes(0))!;
const ring = (seed: string): { world: World; me: Person; foe: Person } => {
  const world = newWorld(seed);
  return { world, me: fit(player(world)), foe: fit(locals(world)[0]) };
};
/** 让人手里正好有这些钱，账目跟着记。 */
const give = (world: World, coins: number): void => {
  const me = player(world);
  world.money.in += coins - me.coins;
  me.coins = coins;
};
/** 一个月一试，直到打探成。 */
function learn(world: World, target: number): World {
  let now = world;
  for (let i = 0; i < 40 && dossierOf({ w: now } as never, target)?.full !== true; i += 1) {
    give(now, 10);
    now = must(now, { type: 'scout', target });
    now.month += 1;
    now.acted = {};
  }
  return now;
}

describe('打探底细', () => {
  it('花钱记下对方会的招，钱进镇库，同一个月不能再探', () => {
    const { world, me, foe } = ring('scout');
    give(world, 10);
    const total = (state: World): number => state.people.reduce((sum, p) => sum + p.coins, 0) + state.settlements.reduce((sum, s) => sum + s.stock.coins, 0);
    const next = must(world, { type: 'scout', target: foe.id });
    expect(next.people[me.id].coins).toBe(10 - INTEL.price);
    expect(total(next)).toBe(total(world));
    expect(execute(next, content, { type: 'scout', target: foe.id })).toEqual({ ok: false, code: 'ALREADY_ACTED' });
    const known = learn(world, foe.id);
    expect(known.player.dossiers![0].arts).toEqual([...new Set(known.people[foe.id].techniques)].sort());
    expect(worldSchema.safeParse(known).success).toBe(true);
    expect(problems(known, content)).toEqual([]);
  });
});

describe('底牌', () => {
  it('头一次亮出来记进战报，之后不再是底牌', () => {
    const { world, me, foe } = ring('trump');
    me.techniques = [art.id];
    me.skills.taijutsu = 9000;
    world.player.orders = [{ when: 'always', action: 'strike', threshold: 0, technique: art.id }, { when: 'always', action: 'advance', threshold: 0, technique: null }, { when: 'always', action: 'guard', threshold: 0, technique: null }];
    expect(isTrump(me, art)).toBe(true);
    const next = execute(world, content, { type: 'fight', mode: 'sparring', objective: 'defeat', allies: [], enemies: [foe.id] });
    if (!next.ok) throw new Error(next.code);
    const log = next.events.find((event) => event.type === 'combat')!.data.log as unknown[][];
    expect(log.filter((line) => line[1] === me.id && line[2] === 'trump')).toHaveLength(1);
    expect(isTrump(next.world.people[me.id], art)).toBe(false);
  });
});
