import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { expect, it } from 'vitest';
import fc from 'fast-check';
import type { Arbitrary } from 'fast-check';
import {
  Database, type BranchRecord, type ChunkRecord, type DraftRecord, type ModRecord, type PointRecord, type SetRecord, type TimelineRecord,
} from '../../src/store/db';
import { GameService, type Hooks, type Opened } from '../../src/store/service';
import { encodeWorld, StoreError } from '../../src/store/portable';
import { hashOf } from '../../src/engine/util';
import { createContent } from '../../src/engine/registry';
import { createWorld } from '../../src/engine/worldgen';
import { advanceMonth } from '../../src/engine/advance';
import type { GameEvent, World } from '../../src/engine/types';

const content = createContent();
const branchKey = 't/main';

interface OldFixture {
  world: World;
  events: GameEvent[];
  point: { world: World; events: GameEvent[] } | null;
}

const fixtures = new Map<string, OldFixture>();
const buildFixture = (seed: string, first: number, second: number, withPoint: boolean): OldFixture => {
  const cacheKey = `${seed}/${first}/${second}/${withPoint}`;
  const hit = fixtures.get(cacheKey);
  if (hit !== undefined) return hit;
  const created = createWorld(content, { seed, start: 0, scenario: null })!;
  const { world } = created;
  const events = [...created.events];
  for (let i = 0; i < first; i += 1) events.push(...advanceMonth(world, content).events);
  const point = withPoint ? { world: structuredClone(world), events: [...events] } : null;
  for (let i = 0; i < second; i += 1) events.push(...advanceMonth(world, content).events);
  const fixture = { world, events, point };
  fixtures.set(cacheKey, fixture);
  return fixture;
};

const makeHooks = (): Hooks => {
  const locked = new Set<string>();
  let clock = 0;
  let ids = 0;
  return {
    now: () => (clock += 1),
    newId: () => `id${(ids += 1)}`,
    clock: () => 0,
    pause: () => Promise.resolve(),
    lock: (name) => {
      if (locked.has(name)) return Promise.resolve(null);
      locked.add(name);
      return Promise.resolve(() => void locked.delete(name));
    },
  };
};

const readAll = (database: Database) => database.run('readonly', async (tx) => ({
  timelines: await tx.all('timelines') as TimelineRecord[],
  branches: await tx.all('branches') as BranchRecord[],
  chunks: await tx.all('chunks') as ChunkRecord[],
  points: await tx.all('points') as PointRecord[],
  mods: await tx.all('mods') as ModRecord[],
  sets: await tx.all('sets') as SetRecord[],
  drafts: await tx.all('drafts') as DraftRecord[],
}));

/** 旧版可读档：块长度与记录条数一致，世界校验和正确，nextEvent 仍较大，只是缺了末尾若干条。 */
const seedOld = async (database: Database, fixture: OldFixture, drop: number): Promise<{ world: World; events: GameEvent[] }> => {
  const events = fixture.events.slice(0, fixture.events.length - drop);
  const world = fixture.world;
  await database.run('readwrite', async (tx) => {
    tx.put('timelines', { key: 't', name: '旧档', created: 1 });
    tx.put('branches', {
      key: branchKey, timeline: 't', name: '主线', created: 2, updated: 3, from: null,
      summary: { month: world.month, startMonth: world.startMonth, seed: world.seed, player: null, living: 0, sandboxed: false, mods: [] },
      world, events: events.length, hash: hashOf(world), mods: [],
    });
    tx.put('chunks', { key: [branchKey, 0], events });
    if (fixture.point !== null) {
      tx.put('points', {
        key: `${branchKey}/p0`, branch: branchKey, kind: 'snapshot', name: '较早完整点',
        month: fixture.point.world.month, created: 4, world: fixture.point.world, events: fixture.point.events.length, hash: hashOf(fixture.point.world),
      });
    }
  });
  return { world, events };
};

it('旧档历史缺末条且有较早完整点：本地打开不自动回退、不截断、不删点，可继续', async () => {
  const fixture = buildFixture('store', 1, 1, true);
  expect(fixture.point!.events.length).toBeLessThan(fixture.events.length);
  const database = await Database.open(new IDBFactory());
  const seeded = await seedOld(database, fixture, 1);
  expect(seeded.events.length).toBeLessThan(seeded.world.nextEvent);
  const before = await readAll(database);
  const service = new GameService(database, makeHooks());
  try {
    const opened = await service.open(branchKey, true);
    expect(opened.recovered).toBe(false);
    expect(opened.recoveryReason).toBeUndefined();
    expect(opened.world.month).toBe(seeded.world.month);
    expect(hashOf(opened.world)).toBe(hashOf(seeded.world));
    expect(opened.events).toEqual(seeded.events);
    expect(await readAll(database)).toEqual(before);
    expect((await service.advance({ months: 1, interrupts: [], expectedBranch: branchKey })).months).toBe(1);
  } finally {
    service.close();
    database.close();
  }
});

it('旧档历史缺末条且无较早完整点：本地打开仍可继续，不改写任何库', async () => {
  const fixture = buildFixture('store', 1, 1, false);
  const database = await Database.open(new IDBFactory());
  const seeded = await seedOld(database, fixture, 1);
  expect(seeded.events.length).toBeLessThan(seeded.world.nextEvent);
  const before = await readAll(database);
  expect(before.points).toEqual([]);
  const service = new GameService(database, makeHooks());
  try {
    const opened = await service.open(branchKey, true);
    expect(opened.recovered).toBe(false);
    expect(opened.world.month).toBe(seeded.world.month);
    expect(hashOf(opened.world)).toBe(hashOf(seeded.world));
    expect(opened.events).toEqual(seeded.events);
    expect(await readAll(database)).toEqual(before);
    expect((await service.advance({ months: 1, interrupts: [], expectedBranch: branchKey })).months).toBe(1);
  } finally {
    service.close();
    database.close();
  }
});

const oldCase = fc.record({
  seed: fc.constantFrom('store', 'old-save'),
  first: fc.integer({ min: 0, max: 1 }),
  second: fc.integer({ min: 1, max: 2 }),
  withPoint: fc.boolean(),
  dropPick: fc.integer({ min: 1, max: 7 }),
});

it('任意旧版可读的缺末条存档：本地打开不改写既有分支与点，或明确中文原因拒绝且七库不变（属性测试）', async () => {
  await fc.assert(fc.asyncProperty(oldCase, async (input) => {
    const fixture = buildFixture(input.seed, input.first, input.second, input.withPoint);
    const reserve = fixture.point?.events.length ?? 0;
    const maxDrop = fixture.events.length - reserve;
    fc.pre(maxDrop >= 1);
    const drop = 1 + ((input.dropPick - 1) % maxDrop);
    const database = await Database.open(new IDBFactory());
    const service = new GameService(database, makeHooks());
    try {
      const seeded = await seedOld(database, fixture, drop);
      if (fixture.point !== null) expect(fixture.point.events.length).toBeLessThanOrEqual(seeded.events.length);
      const before = await readAll(database);
      let opened: Opened | null = null;
      let rejection: unknown = null;
      try {
        opened = await service.open(branchKey, true);
      } catch (error) {
        rejection = error;
      }
      const after = await readAll(database);
      if (rejection !== null) {
        expect(rejection).toBeInstanceOf(StoreError);
        expect((rejection as StoreError).code).toMatch(/^(CORRUPT|NO_RECOVERY)$/);
        expect((rejection as StoreError).message).toMatch(/[\u4e00-\u9fff]/);
        expect(after).toEqual(before);
        return;
      }
      expect(opened).not.toBeNull();
      expect(opened!.recovered).toBe(false);
      expect(opened!.recoveryReason).toBeUndefined();
      expect(opened!.world.month).toBe(seeded.world.month);
      expect(hashOf(opened!.world)).toBe(hashOf(seeded.world));
      expect(opened!.events).toEqual(seeded.events);
      expect(after.branches).toEqual(before.branches);
      expect(after.points).toEqual(before.points);
      expect(after.chunks).toEqual(before.chunks);
      expect(after).toEqual(before);
      expect((await service.advance({ months: 1, interrupts: [], expectedBranch: branchKey })).months).toBe(1);
    } finally {
      service.close();
      database.close();
    }
  }), { numRuns: 24, seed: 20270101 });
});

type Mutation =
  | { kind: 'drop'; index: number }
  | { kind: 'duplicate'; index: number }
  | { kind: 'swap'; index: number }
  | { kind: 'setId'; index: number; id: number }
  | { kind: 'appendExtra' }
  | { kind: 'badWho'; index: number; who: number };

const mutationArb: Arbitrary<Mutation> = fc.oneof(
  fc.record({ kind: fc.constant('drop' as const), index: fc.integer({ min: 0, max: 999 }) }),
  fc.record({ kind: fc.constant('duplicate' as const), index: fc.integer({ min: 0, max: 999 }) }),
  fc.record({ kind: fc.constant('swap' as const), index: fc.integer({ min: 0, max: 999 }) }),
  fc.record({ kind: fc.constant('setId' as const), index: fc.integer({ min: 0, max: 999 }), id: fc.integer({ min: 0, max: 999 }) }),
  fc.record({ kind: fc.constant('appendExtra' as const) }),
  fc.record({ kind: fc.constant('badWho' as const), index: fc.integer({ min: 0, max: 999 }), who: fc.integer({ min: 0, max: 999 }) }),
);
const mutationCases: Arbitrary<Mutation[]> = fc.array(mutationArb, { minLength: 1, maxLength: 3 });

const applyOps = (world: World, source: readonly GameEvent[], ops: readonly Mutation[]): GameEvent[] => {
  const events = source.map((event) => structuredClone(event));
  for (const op of ops) {
    if (op.kind === 'appendExtra') {
      const last = events.at(-1);
      events.push(last === undefined
        ? { id: world.nextEvent, month: world.month, type: 'note', who: [], data: {}, weight: 1 }
        : { ...structuredClone(last), id: world.nextEvent });
      continue;
    }
    if (op.kind === 'badWho') {
      if (events.length === 0) continue;
      const at = op.index % events.length;
      events[at] = { ...events[at], who: [...events[at].who, world.people.length + (op.who % 4)] };
      continue;
    }
    if (events.length === 0) continue;
    const at = op.index % events.length;
    if (op.kind === 'drop') events.splice(at, 1);
    else if (op.kind === 'duplicate') events.splice(at, 0, structuredClone(events[at]));
    else if (op.kind === 'swap') {
      if (events.length < 2) continue;
      const other = (at + 1 + (op.index % (events.length - 1))) % events.length;
      [events[at], events[other]] = [events[other], events[at]];
    } else events[at] = { ...events[at], id: op.id % (world.nextEvent + 3) };
  }
  return events;
};

const violations = (world: World, events: readonly GameEvent[]): { sequence: boolean; reference: boolean } => ({
  sequence: events.length !== world.nextEvent || events.some((event, index) => event.id !== index),
  reference: events.some((event) => event.month > world.month || event.who.some((id) => id >= world.people.length)),
});

it('导入仍严格拒绝缺末条的旧式历史，零写入且七库逐条不变', async () => {
  const database = await Database.open(new IDBFactory());
  const service = new GameService(database, makeHooks());
  await service.create({ name: '已有世界', seed: 'existing', start: 0, scenario: null, mods: [] });
  service.close();
  const fixture = buildFixture('store', 1, 0, false);
  const file = await encodeWorld('截尾档', fixture.world, fixture.events.slice(0, -1), [], false);
  const before = await readAll(database);
  let writes = 0;
  const run = database.run.bind(database);
  database.run = (mode, work) => {
    if (mode === 'readwrite') writes += 1;
    return run(mode, work);
  };
  let failure: unknown = null;
  try {
    await service.importWorld(file);
  } catch (error) {
    failure = error;
  } finally {
    database.run = run;
  }
  expect(failure).toBeInstanceOf(StoreError);
  expect(failure).toMatchObject({ code: 'CORRUPT', message: '历史记录不完整' });
  expect(writes).toBe(0);
  expect(await readAll(database)).toEqual(before);
  database.close();
});

it('任意非法导入包都被拒绝，写入前后七个库逐条相等（属性测试）', async () => {
  const database = await Database.open(new IDBFactory());
  const service = new GameService(database, makeHooks());
  await service.create({ name: '已有世界', seed: 'existing', start: 0, scenario: null, mods: [] });
  service.close();
  const fixture = buildFixture('store', 1, 0, false);
  expect(fixture.events.length).toBe(fixture.world.nextEvent);
  const baseline = await readAll(database);
  try {
    await fc.assert(fc.asyncProperty(mutationCases, async (ops) => {
      const changed = applyOps(fixture.world, fixture.events, ops);
      const { sequence, reference } = violations(fixture.world, changed);
      fc.pre(sequence || reference);
      const file = await encodeWorld('非法包', fixture.world, changed, [], false);
      let writes = 0;
      const run = database.run.bind(database);
      database.run = (mode, work) => {
        if (mode === 'readwrite') writes += 1;
        return run(mode, work);
      };
      let failure: unknown = null;
      try {
        await service.importWorld(file);
      } catch (error) {
        failure = error;
      } finally {
        database.run = run;
      }
      expect(failure).toBeInstanceOf(StoreError);
      expect((failure as StoreError).code).toBe('CORRUPT');
      expect((failure as StoreError).message).toBe(sequence ? '历史记录不完整' : '历史记录不连续');
      expect(writes).toBe(0);
      expect(await readAll(database)).toEqual(baseline);
    }), { numRuns: 30, seed: 20270102 });
  } finally {
    database.close();
  }
});
