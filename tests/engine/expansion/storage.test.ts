import { describe, expect, it } from 'vitest';
import { content } from '../helpers';
import { hashOf } from '../../../src/engine/util';
import { advanceMonth } from '../../../src/engine/advance';
import { problems } from '../../../src/engine/invariants';
import { Sim } from '../../../src/engine/sim';
import { decisionsMonth } from '../../../src/engine/systems/decide';
import type { GameEvent, World } from '../../../src/engine/types';
import { decodeWorld, encodeWorld } from '../../../src/store/portable';
import { danglingPeople, worldSchema } from '../../../src/store/schema';
import {
  advanceMonths,
  assertSoundWorld,
  injectSeekMessage,
  runCommand,
  runningOf,
  seekDestination,
  seekFixture,
  SEEK_SAMPLE,
  SHOP_SAMPLE,
  shopFixture,
  simulationSummary,
} from './fixtures';

const roundTrip = async (name: string, world: World, events: readonly GameEvent[]) => {
  const bytes = await encodeWorld(name, world, events, [], false);
  const loaded = await decodeWorld(bytes, new Map());
  expect(hashOf(loaded.world)).toBe(hashOf(world));
  expect(hashOf(loaded.events)).toBe(hashOf(events));
  assertSoundWorld(loaded.world);
  return loaded;
};

describe('基线存档读写', () => {
  it('寻医世界与判定后的世界都能重载，重载后得到相同目的地与状态', async () => {
    const fixture = seekFixture();
    const loaded = await roundTrip('seek-base', fixture.world, fixture.events);
    expect(loaded.world.scale).toBeUndefined();
    expect(seekDestination(loaded.world)).toBeNull();

    const run = (world: World) => {
      const copy = structuredClone(world);
      injectSeekMessage(copy, SEEK_SAMPLE.strongConfidence);
      const sim = new Sim(copy, content);
      decisionsMonth(sim);
      return { world: copy, events: [...fixture.events, ...sim.events] };
    };
    const original = run(fixture.world);
    const reloaded = run(loaded.world);
    expect([seekDestination(original.world), seekDestination(reloaded.world)]).toEqual(['p3', 'p3']);
    expect(simulationSummary(original.world, original.events)).toEqual(simulationSummary(reloaded.world, reloaded.events));
    assertSoundWorld(reloaded.world);
  });

  it('开铺第 78 月、退隐当刻与退隐后首月都能重载并继续', async () => {
    const fixture = shopFixture();
    const loaded78 = await roundTrip('shop-78', fixture.world, fixture.events);
    expect(loaded78.world.month).toBe(78);
    expect(runningOf(loaded78.world)).toEqual([{ id: 'shop', person: 0, done: 18, quality: 100, next: 20, asked: 3 }]);

    const a = structuredClone(fixture.world);
    const b = structuredClone(loaded78.world);
    const eventsA = advanceMonth(a, content).events;
    const eventsB = advanceMonth(b, content).events;
    expect(eventsA).toEqual(eventsB);
    expect(hashOf(a)).toBe(hashOf(b));
    expect(runningOf(a)[0]?.done).toBe(19);
    expect(simulationSummary(a, [...fixture.events, ...eventsA])).toEqual(simulationSummary(b, [...loaded78.events, ...eventsB]));

    const retired = runCommand(structuredClone(fixture.world), { type: 'retire', successor: SHOP_SAMPLE.successor });
    const retiredEvents = [...fixture.events, ...retired.events];
    const loadedRetire = await roundTrip('shop-retire', retired.world, retiredEvents);
    expect(runningOf(loadedRetire.world)).toEqual([{ id: 'shop', person: 0, done: 18, quality: 100, next: 20, asked: 3 }]);

    const afterRetire = structuredClone(retired.world);
    const nextA = advanceMonths(afterRetire, 1);
    const afterEvents = [...retiredEvents, ...nextA];
    const loadedAfter = await roundTrip('shop-retire-after', afterRetire, afterEvents);
    expect(runningOf(loadedAfter.world)).toEqual([]);
    const advancedFromRetire = structuredClone(loadedRetire.world);
    const nextB = advanceMonths(advancedFromRetire, 1);
    expect(nextA).toEqual(nextB);
    expect(runningOf(advancedFromRetire)).toEqual([]);
    expect(hashOf(afterRetire)).toBe(hashOf(advancedFromRetire));

    const nextC = advanceMonths(structuredClone(afterRetire), 1);
    const nextD = advanceMonths(structuredClone(loadedAfter.world), 1);
    expect(nextC).toEqual(nextD);
    expect(hashOf(afterRetire)).toBe(hashOf(loadedAfter.world));
    assertSoundWorld(loadedRetire.world);
    assertSoundWorld(loadedAfter.world);
  });

  it('错误引用、错误地点、错误结构与重复事件都被拒绝，且不通过结构或不变量检查', async () => {
    const fixture = seekFixture();

    const badSource = structuredClone(fixture.world);
    badSource.people[SEEK_SAMPLE.patient].beliefs[0].source = badSource.people.length;
    expect(danglingPeople(badSource)).toBe(true);
    expect(problems(badSource, content).some((item) => item.includes('消息人物无效'))).toBe(true);
    await expect(decodeWorld(await encodeWorld('bad-source', badSource, fixture.events, [], false), new Map())).rejects.toMatchObject({ code: 'CORRUPT' });

    const badLocation = structuredClone(fixture.world);
    badLocation.people[SEEK_SAMPLE.patient].beliefs[0].value = 'p999';
    expect(danglingPeople(badLocation)).toBe(false);
    expect(problems(badLocation, content).some((item) => item.includes('消息地点无效'))).toBe(true);
    await expect(decodeWorld(await encodeWorld('bad-location', badLocation, fixture.events, [], false), new Map())).rejects.toMatchObject({ code: 'CORRUPT' });

    const badShape = structuredClone(fixture.world);
    (badShape as unknown as Record<string, unknown>).month = -1;
    expect(worldSchema.safeParse(badShape).success).toBe(false);
    await expect(decodeWorld(await encodeWorld('bad-shape', badShape, fixture.events, [], false), new Map())).rejects.toMatchObject({ code: 'FILE_INVALID' });

    const duplicate = fixture.events[0]!;
    await expect(decodeWorld(await encodeWorld('duplicate-event', fixture.world, [duplicate, duplicate], [], false), new Map())).rejects.toMatchObject({ code: 'CORRUPT' });
  });
});
