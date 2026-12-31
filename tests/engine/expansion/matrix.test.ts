import { describe, expect, it } from 'vitest';
import { advanceMonth } from '../../../src/engine/advance';
import { problems } from '../../../src/engine/invariants';
import { createContent } from '../../../src/engine/registry';
import { fiveMap } from '../../../src/engine/realm';
import { SCALES, Sim } from '../../../src/engine/sim';
import { runMonth } from '../../../src/engine/month';
import { hashOf } from '../../../src/engine/util';
import { createWorld } from '../../../src/engine/worldgen';
import { SCALE_IDS, type GameEvent, type Scale, type World } from '../../../src/engine/types';
import { decodeWorld, encodeWorld } from '../../../src/store/portable';
import { danglingPeople, worldSchema } from '../../../src/store/schema';
import { assertSoundWorld, simulationSummary } from './fixtures';

const SEED = 't01-five-01';
const MONTHS = 24;
const content = createContent();

const step = (world: World): readonly GameEvent[] => {
  const sim = new Sim(world, content);
  runMonth(sim);
  return sim.events;
};

async function measure(scale: Scale, expectedStart: number) {
  const begin = performance.now();
  const created = createWorld(content, { seed: SEED, map: 'five', scale, start: 0, scenario: null })!;
  const world = created.world;
  const events: GameEvent[] = [...created.events];
  expect([fiveMap(world), world.scale, world.provinces.length > 8, world.nations.length > 2]).toEqual([true, scale, true, true]);
  expect(world.people.filter((person) => person.died === null)).toHaveLength(expectedStart);
  expect([worldSchema.safeParse(world).success, danglingPeople(world), problems(world, content)]).toEqual([true, false, []]);

  const times: number[] = [];
  for (let month = 0; month < MONTHS; month += 1) {
    const start = performance.now();
    const emitted = step(world);
    times.push(performance.now() - start);
    events.push(...emitted);
    expect(problems(world, content)).toEqual([]);
  }
  const at24 = { world: structuredClone(world), events: [...events] };
  const deterministic = simulationSummary(world, events);
  const bytes = await encodeWorld('expansion-five', world, events, [], false);
  const loaded = await decodeWorld(bytes, new Map());
  expect(worldSchema.safeParse(loaded.world).success).toBe(true);
  expect(danglingPeople(loaded.world)).toBe(false);
  expect(problems(loaded.world, content)).toEqual([]);
  expect(hashOf(loaded.world)).toBe(hashOf(world));
  expect(hashOf(loaded.events)).toBe(hashOf(events));
  expect(loaded.world.rng).toEqual(world.rng);
  expect(simulationSummary(loaded.world, loaded.events)).toEqual(deterministic);

  const nextA = step(structuredClone(world));
  const nextB = step(structuredClone(loaded.world));
  expect(nextA).toEqual(nextB);
  const afterWorldA = structuredClone(world);
  const afterWorldB = structuredClone(loaded.world);
  step(afterWorldA);
  step(afterWorldB);
  expect(hashOf(afterWorldB)).toBe(hashOf(afterWorldA));
  expect(hashOf(afterWorldB.rng)).toBe(hashOf(afterWorldA.rng));
  const after25 = { state: hashOf(afterWorldA), events: hashOf(nextA), rng: hashOf(afterWorldA.rng) };
  const sortedTimes = [...times].sort((a, b) => a - b);
  const p95 = sortedTimes[Math.ceil(sortedTimes.length * 0.95) - 1] ?? 0;
  return {
    scale,
    start: expectedStart,
    after24: { state: deterministic.state, rng: deterministic.rng, events: deterministic.events, money: deterministic.money, projects: deterministic.projects, actions: deterministic.actions, eventCount: deterministic.eventCount },
    after25,
    deterministic,
    at24,
    exportBytes: bytes.length,
    timing: { totalMs: performance.now() - begin, p95 },
  };
}

describe('五国地图与三档规模基线矩阵', () => {
  it.each(SCALE_IDS)('%s：显式五国地图，两次运行摘要、随机流、钱、项目、事件、导出与续推一致', async (scale) => {
    const first = await measure(scale, SCALES[scale].start);
    const second = await measure(scale, SCALES[scale].start);
    expect(first.scale).toBe(scale);
    expect(first.deterministic).toEqual(second.deterministic);
    expect(first.after25).toEqual(second.after25);
    expect(Object.keys(first.deterministic)).toEqual(expect.arrayContaining(['state', 'events', 'rng', 'actions', 'money', 'projects']));
    expect(first.exportBytes).toBeGreaterThan(0);
    expect(first.timing.p95).toBeGreaterThan(0);
    // 导出字节和耗时单列，不参与两次运行的确定性比较。
    expect(hashOf(first.at24.events)).toBe(hashOf(second.at24.events));
  });

  it('五国样本按世界里可用的人物与地点存在，不依赖旧地图人物编号', () => {
    const created = createWorld(content, { seed: SEED, map: 'five', scale: 'small', start: 0, scenario: null })!;
    const world = created.world;
    const adults = world.people.filter((person) => person.died === null && person.captive === null && world.month - person.born >= 216);
    const healers = adults.filter((person) => person.careers.some((job) => job.career === 'healer'));
    const places = [...new Set(adults.map((person) => person.loc))];
    const healer = healers[0];
    expect(healer).toBeDefined();
    const patient = adults.find((person) => person.id !== healer!.id && person.loc !== healer!.loc);
    expect(patient).toBeDefined();
    expect(world.people[healer!.id]).toBe(healer);
    expect(world.people[patient!.id]).toBe(patient);
    expect(places.every((place) => world.provinces.includes(place))).toBe(true);
    expect(new Set(adults.map((person) => person.id)).size).toBe(adults.length);
    expect([healers.length > 0, places.length > 1]).toEqual([true, true]);
    assertSoundWorld(world, content);
  });

  it('旧地图默认保持未指定规模，不把旧地图结论外推到五国图', () => {
    const legacy = createWorld(content, { seed: 't01-seek-01', start: 0, scenario: null })!;
    expect([legacy.world.scale, fiveMap(legacy.world)]).toEqual([undefined, false]);
    const five = createWorld(content, { seed: SEED, map: 'five', scale: 'mid', start: 0, scenario: null })!;
    expect([five.world.scale, fiveMap(five.world)]).toEqual(['mid', true]);
    expect(five.world.provinces.length).toBeGreaterThan(legacy.world.provinces.length);
    const next = structuredClone(five.world);
    expect(advanceMonth(next, content).events.length).toBeGreaterThanOrEqual(0);
    assertSoundWorld(next, content);
  });
});
