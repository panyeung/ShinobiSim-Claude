import { describe, expect, it } from 'vitest';
import { advanceMonth } from '../../src/engine/advance';
import { check, execute, type Command } from '../../src/engine/commands';
import { problems } from '../../src/engine/invariants';
import { LIFE, lifeDef } from '../../src/engine/life';
import { createContent } from '../../src/engine/registry';
import type { World } from '../../src/engine/types';
import { createWorld } from '../../src/engine/worldgen';

const content = createContent();
const fresh = (seed: string): World => createWorld(content, { seed, start: 0, scenario: null })!.world;
const me = (world: World) => world.people[world.player.id!];
const run = (world: World, command: Command): World => {
  const outcome = execute(world, content, command);
  if (!outcome.ok) throw new Error(outcome.code);
  return outcome.world;
};
const road = (world: World) => world.crossroads.find((item) => item.person === world.player.id && lifeDef(content, item.event)?.kind === 'road');
/** 来回赶远路，直到遇上一件合意的途中见闻。 */
function until(want: (world: World) => boolean): World {
  for (let seed = 0; seed < 60; seed += 1) {
    let world = fresh(`road-${seed}`);
    for (let month = 0; month < 120 && world.player.id !== null; month += 1) {
      if (me(world).activity === null) {
        const to = content.provinces.map((item) => item.id).find((id) => id !== me(world).loc && check(world, content, { type: 'travel', to: id }) === null && id === (me(world).loc === 'p1' ? 'p4' : 'p1'))
          ?? content.provinces.map((item) => item.id).find((id) => check(world, content, { type: 'travel', to: id }) === null);
        if (to !== undefined) world = run(world, { type: 'travel', to });
      }
      advanceMonth(world, content);
      if (world.player.id !== null && road(world) !== undefined && want(world)) return world;
    }
  }
  throw new Error('没有遇上');
}

describe('途中见闻', () => {
  it('首批约二十件，每件有一个不要代价的选项', () => {
    const events = LIFE.filter((item) => item.kind === 'road');
    expect(events.length).toBeGreaterThanOrEqual(20);
    for (const event of events) expect(event.options.some(({ effects }) => effects.energy === undefined && effects.coins === undefined && effects.detour === undefined)).toBe(true);
  });

  it('赶路中只放行对途中见闻的作答', () => {
    const world = until((item) => me(item).activity?.kind === 'travel');
    const choice = road(world)!;
    const option = lifeDef(content, choice.event)!.options.at(-1)!.id;
    expect(check(world, content, { type: 'lifeChoice', choice: choice.id, option })).toBeNull();
    expect(check(world, content, { type: 'train', skill: 'taijutsu', months: 3, intense: false })).toBe('TRAVELING');
    const next = run(world, { type: 'lifeChoice', choice: choice.id, option });
    expect(road(next)).toBeUndefined();
    expect(problems(next, content)).toEqual([]);
  });

  it('绕路晚到一个月', () => {
    const world = until((item) => me(item).activity?.kind === 'travel' && lifeDef(content, road(item)!.event)!.options.some((option) => option.effects.detour === true));
    const before = me(world).activity as { left: number; legLeft: number };
    const next = run(world, { type: 'lifeChoice', choice: road(world)!.id, option: 'detour' });
    expect(me(next).activity).toMatchObject({ left: before.left + 1, legLeft: before.legLeft + 1 });
    me(world).activity = null;
    expect(check(world, content, { type: 'lifeChoice', choice: road(world)!.id, option: 'detour' })).toBe('NOT_TRAVELING');
  });

  it('没理会的见闻按性情了结，不会替人绕路', () => {
    const world = until((item) => me(item).activity?.kind === 'travel' && lifeDef(content, road(item)!.event)!.options.some((option) => option.effects.detour === true));
    const { id, event } = road(world)!;
    const arrive = world.month + me(world).activity!.left;
    advanceMonth(world, content);
    expect(world.crossroads.some((item) => item.id === id)).toBe(false);
    expect(me(world).life.find((mark) => mark.event === event)?.option).not.toBe('detour');
    expect(me(world).activity === null || world.month + me(world).activity!.left === arrive).toBe(true);
  });

  it('一趟短途最多一件，长途最多两件', () => {
    for (let seed = 0; seed < 12; seed += 1) {
      let world = fresh(`trip-${seed}`);
      for (let trip = 0; trip < 12 && world.player.id !== null; trip += 1) {
        const to = content.provinces.map((item) => item.id).find((id, index) => index >= trip % 8 && check(world, content, { type: 'travel', to: id }) === null);
        if (to === undefined) { advanceMonth(world, content); continue; }
        world = run(world, { type: 'travel', to });
        const total = me(world).activity!.left;
        const seen = new Set<string>();
        while (world.player.id !== null && me(world).activity?.kind === 'travel') {
          advanceMonth(world, content);
          const found = world.player.id === null ? undefined : road(world);
          if (found !== undefined) seen.add(found.id);
        }
        expect(seen.size).toBeLessThanOrEqual(total >= 3 ? 2 : 1);
      }
    }
  });
});
