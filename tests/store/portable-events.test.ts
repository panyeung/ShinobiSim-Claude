import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import fc from 'fast-check';
import type { Arbitrary } from 'fast-check';
import { gunzipSync } from 'node:zlib';
import { Database } from '../../src/store/db';
import { GameService, type Hooks } from '../../src/store/service';
import { decodeWorld, encodeWorld, StoreError } from '../../src/store/portable';
import { createContent } from '../../src/engine/registry';
import { createWorld } from '../../src/engine/worldgen';
import { hashOf } from '../../src/engine/util';
import type { GameEvent, World } from '../../src/engine/types';

interface ExportedBody {
  name: string;
  branchName: string;
  hash: string;
  world: World;
  events: GameEvent[];
  mods: unknown[];
}

interface Fixture {
  world: World;
  events: GameEvent[];
}

let worlds: Fixture[] = [];

const makeHooks = (): Hooks => {
  const locks = new Set<string>();
  let clock = 0;
  let ids = 0;
  return {
    now: () => (clock += 1),
    newId: () => `id${(ids += 1)}`,
    clock: () => 0,
    pause: () => Promise.resolve(),
    lock: (name) => {
      if (locks.has(name)) return Promise.resolve(null);
      locks.add(name);
      return Promise.resolve(() => void locks.delete(name));
    },
  };
};

const snapshot = (database: Database) => database.run('readonly', async (tx) => ({
  timelines: { keys: await tx.keys('timelines'), rows: await tx.all('timelines') },
  branches: { keys: await tx.keys('branches'), rows: await tx.all('branches') },
  chunks: { keys: await tx.keys('chunks'), rows: await tx.all('chunks') },
  points: { keys: await tx.keys('points'), rows: await tx.all('points') },
  mods: { keys: await tx.keys('mods'), rows: await tx.all('mods') },
  sets: { keys: await tx.keys('sets'), rows: await tx.all('sets') },
  drafts: { keys: await tx.keys('drafts'), rows: await tx.all('drafts') },
}));

let factory: IDBFactory;
let db: Database;
let service: GameService;
let existingKey = '';
let baselineWorld: World;
let baseline: ExportedBody;

beforeAll(() => {
  const content = createContent();
  worlds = [
    createWorld(content, { seed: 'events-zero', start: 0, scenario: null })!,
    createWorld(content, { seed: 'events-small', start: 6, scenario: null })!,
    createWorld(content, { seed: 'events-wide', start: 12, scenario: null })!,
  ];
  for (const { world, events } of worlds) {
    expect(world.nextEvent).toBe(events.length);
    expect(events.every((event, index) => event.id === index)).toBe(true);
  }
  expect(worlds[2].events.length).toBeGreaterThan(3);
});

beforeEach(async () => {
  factory = new IDBFactory();
  db = await Database.open(factory);
  service = new GameService(db, makeHooks());
  const opened = (await service.create({ name: '已有世界', seed: 'events-existing', start: 6, scenario: null, mods: [] }))!;
  existingKey = opened.branch.key;
  baselineWorld = structuredClone(opened.world);
  baseline = JSON.parse(gunzipSync(Buffer.from(await service.exportWorld(false))).toString('utf8')) as ExportedBody;
  expect(baseline.hash).toBe(hashOf(baselineWorld));
  expect(baseline.events).toHaveLength(baselineWorld.nextEvent);
  service.close();
});

afterEach(() => {
  service.close();
  db.close();
});

const expectRejectedImport = async (file: Uint8Array, expectedMessage: string): Promise<void> => {
  const before = await snapshot(db);
  let writes = 0;
  const run = db.run.bind(db);
  db.run = (mode, work) => {
    if (mode === 'readwrite') writes += 1;
    return run(mode, work);
  };
  let failure: unknown;
  try {
    await service.importWorld(file);
  } catch (error) {
    failure = error;
  } finally {
    db.run = run;
  }
  expect(failure).toBeInstanceOf(StoreError);
  expect(failure).toMatchObject({ code: 'CORRUPT', message: expectedMessage });
  expect(writes).toBe(0);
  expect(await snapshot(db)).toEqual(before);

  const reopened = await service.open(existingKey);
  try {
    expect(reopened.recovered).toBe(false);
    expect(reopened.world).toEqual(baselineWorld);
    expect(hashOf(reopened.world)).toBe(baseline.hash);
    expect(hashOf(reopened.world)).toBe(hashOf(baseline.world));
    expect(reopened.events).toEqual(baseline.events);
    expect(reopened.events).toHaveLength(baseline.events.length);
    const exported = await service.exportWorld(false);
    const body = JSON.parse(gunzipSync(Buffer.from(exported)).toString('utf8')) as ExportedBody;
    expect(body.hash).toBe(baseline.hash);
    expect(body.hash).toBe(hashOf(body.world));
    expect(body.world.engine).toBe(baseline.world.engine);
    expect(body.world).toEqual(baseline.world);
    expect(body.events).toEqual(baseline.events);
    expect(body.events).toHaveLength(baseline.events.length);
    expect(body.events.map((event) => event.id)).toEqual(baseline.events.map((_, index) => index));
  } finally {
    service.close();
  }
};

type MutationFn = (world: World, events: GameEvent[]) => void;

const explicitCases: [string, MutationFn, string][] = [
  ['截尾缺末条', (_world, events) => { events.pop(); }, '历史记录不完整'],
  ['删首', (_world, events) => { events.shift(); }, '历史记录不完整'],
  ['删中间条', (_world, events) => { events.splice(Math.floor(events.length / 2), 1); }, '历史记录不完整'],
  ['重复条', (_world, events) => { events.splice(1, 0, structuredClone(events[1])); }, '历史记录不完整'],
  ['乱序', (_world, events) => { [events[0], events[1]] = [events[1], events[0]]; }, '历史记录不完整'],
  ['换 id', (_world, events) => { events[2] = { ...events[2], id: 0 }; }, '历史记录不完整'],
  ['超出 nextEvent', (world, events) => { events.push({ ...structuredClone(events[events.length - 1]), id: world.nextEvent }); }, '历史记录不完整'],
  ['非法 who 引用', (world, events) => { events[1] = { ...events[1], who: [...events[1].who, world.people.length] }; }, '历史记录不连续'],
];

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
const mutationCases: Arbitrary<{ worldIndex: number; ops: Mutation[] }> = fc.record({
  worldIndex: fc.integer({ min: 0, max: 2 }),
  ops: fc.array(mutationArb, { minLength: 1, maxLength: 3 }),
});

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

describe('导入事件完整序列', () => {
  it('合法世界截尾后应被 decodeWorld 以历史记录不完整拒绝', async () => {
    const { world, events } = worlds[1];
    const truncated = events.slice(0, -1);
    expect(truncated.length).toBe(world.nextEvent - 1);
    const file = await encodeWorld('截尾档', world, truncated, [], false);
    await expect(decodeWorld(file, new Map())).rejects.toMatchObject({ code: 'CORRUPT', message: '历史记录不完整' });
  });

  it.each(explicitCases)('%s 被拒绝且零写入', async (_label, mutate, expectedMessage) => {
    const { world, events } = worlds[2];
    const changed = events.map((event) => structuredClone(event));
    mutate(world, changed);
    const file = await encodeWorld('坏档', world, changed, [], false);
    await expectRejectedImport(file, expectedMessage);
  });

  it('任何违反完整序列或引用的组合都被拒绝且零写入（属性）', async () => {
    await fc.assert(fc.asyncProperty(mutationCases, async ({ worldIndex, ops }) => {
      const { world, events } = worlds[worldIndex];
      const changed = applyOps(world, events, ops);
      const { sequence, reference } = violations(world, changed);
      fc.pre(sequence || reference);
      const expected = sequence ? '历史记录不完整' : '历史记录不连续';
      const file = await encodeWorld('组合坏档', world, changed, [], false);
      await expectRejectedImport(file, expected);
    }), { numRuns: 50, seed: 20270101 });
  });

  it('合法完整序列通过 decodeWorld 并返回原值（属性）', async () => {
    await fc.assert(fc.asyncProperty(fc.constantFrom(...worlds.map((_, index) => index)), async (worldIndex) => {
      const { world, events } = worlds[worldIndex];
      const file = await encodeWorld('完整档', world, events, [], false);
      const portable = await decodeWorld(file, new Map());
      expect(portable.world).toEqual(world);
      expect(portable.events).toEqual(events);
      expect(hashOf(portable.world)).toBe(hashOf(world));
      expect(portable.name).toBe('完整档');
      expect(portable.branchName).toBe('主线');
      expect(portable.mods).toEqual([]);
      expect(portable.missing).toEqual([]);
    }), { numRuns: 12, seed: 20270101 });
  });
});
