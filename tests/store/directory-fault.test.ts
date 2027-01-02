import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { expect, it } from 'vitest';
import fc from 'fast-check';
import {
  Database, type BranchRecord, type ChunkRecord, type DraftRecord, type ModRecord, type PointRecord, type SetRecord, type TimelineRecord, type Tx,
} from '../../src/store/db';
import { GameService, type Hooks } from '../../src/store/service';
import { hashOf } from '../../src/engine/util';
import { createContent } from '../../src/engine/registry';
import { createWorld } from '../../src/engine/worldgen';
import { modKey } from '../../src/mods/load';
import { draft, pack } from '../mods/helpers';

// 这些属性在修复前的基线上已成立（store 事务本就整体回滚），保留作回归护栏；
// M10-14 的失败证据由 tools/consolidation-smoke-branches.mjs 在基线上跑出的失败行提供。
const INJECTED = '注入的存储故障';
type ReadStore = 'timelines' | 'branches' | 'points';

const world = createWorld(createContent(), { seed: 'directory-fault', start: 0, scenario: null })!.world;
const installed = pack(draft('mod-directory'));
const installedKey = modKey(installed);
const template: BranchRecord = {
  key: '', timeline: 't', name: '', created: 0, updated: 0, from: null,
  summary: { month: 0, startMonth: 0, seed: 'directory-fault', player: null, living: 0, sandboxed: false, mods: [] },
  world, events: 0, hash: hashOf(world), mods: [],
};

const ROOT = 't/main';
const LEAF = 't/leaf';
const OTHER = 'other/main';

const seed = async (database: Database): Promise<void> => {
  await database.run('readwrite', async (tx) => {
    tx.put('timelines', { key: 't', name: '目标时间线', created: 1 });
    tx.put('timelines', { key: 'other', name: '其他时间线', created: 2 });
    tx.put('branches', { ...template, key: ROOT, timeline: 't', name: '主线', created: 10, updated: 11, from: null });
    tx.put('branches', { ...template, key: LEAF, timeline: 't', name: '叶支', created: 12, updated: 13, from: { branch: ROOT, month: 0 } });
    tx.put('branches', { ...template, key: OTHER, timeline: 'other', name: '主线', created: 14, updated: 15, from: null });
    for (const key of [ROOT, LEAF, OTHER]) {
      tx.put('chunks', { key: [key, 0], events: [] });
      tx.put('points', {
        key: `${key}/p0`, branch: key, kind: 'snapshot', name: '点', month: 0, created: 20,
        world: template.world, events: 0, hash: template.hash,
      });
    }
    tx.put('mods', { key: installedKey, mod: installed, installed: 3 });
    tx.put('sets', { key: 'set1', name: '组合', mods: [installedKey] });
    tx.put('drafts', { key: 'draft1', draft: draft('mod-draft-directory'), updated: 4 });
  });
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
type Stores = Awaited<ReturnType<typeof readAll>>;

interface FaultControl {
  active: boolean;
  readStore: ReadStore | null;
  readLeft: number;
  writeLeft: number;
}

/** 包装 Database：注入读失败（all 指定库 reject）与读写事务中止（work 完成后抛错触发回滚）。 */
const wrapDatabase = (database: Database, control: FaultControl): Database => {
  const run = database.run.bind(database);
  database.run = <T>(mode: IDBTransactionMode, work: (tx: Tx) => Promise<T>): Promise<T> => run(mode, async (tx: Tx) => {
    const ops: Tx = {
      ...tx,
      all: (store) => {
        if (control.active && control.readStore === store && control.readLeft > 0) {
          control.readLeft -= 1;
          return Promise.reject(new Error(INJECTED)) as Promise<never>;
        }
        return tx.all(store);
      },
    };
    const result = await work(ops);
    if (control.active && mode === 'readwrite' && control.writeLeft > 0) {
      control.writeLeft -= 1;
      throw new Error(INJECTED);
    }
    return result;
  });
  return database;
};

const snapshot = async (database: Database, control: FaultControl): Promise<Stores> => {
  const active = control.active;
  control.active = false;
  try {
    return await readAll(database);
  } finally {
    control.active = active;
  }
};

const makeHooks = (): Hooks => {
  const locked = new Set<string>();
  let ids = 0;
  return {
    now: () => 100, newId: () => `id${(ids += 1)}`, clock: () => 0, pause: () => Promise.resolve(),
    lock: (name) => {
      if (locked.has(name)) return Promise.resolve(null);
      locked.add(name);
      return Promise.resolve(() => void locked.delete(name));
    },
  };
};

const build = async (): Promise<{ database: Database; service: GameService; control: FaultControl }> => {
  const database = await Database.open(new IDBFactory());
  await seed(database);
  const control: FaultControl = { active: true, readStore: null, readLeft: 0, writeLeft: 0 };
  wrapDatabase(database, control);
  return { database, service: new GameService(database, makeHooks()), control };
};

const expectedAfter = (before: Stores, op: 'branch' | 'timeline'): Stores => op === 'branch'
  ? {
    ...before,
    branches: before.branches.filter((item) => item.key !== LEAF),
    chunks: before.chunks.filter((item) => item.key[0] !== LEAF),
    points: before.points.filter((item) => item.branch !== LEAF),
  }
  : {
    ...before,
    timelines: before.timelines.filter((item) => item.key !== 't'),
    branches: before.branches.filter((item) => item.timeline !== 't'),
    chunks: before.chunks.filter((item) => item.key[0] !== ROOT && item.key[0] !== LEAF),
    points: before.points.filter((item) => item.branch !== ROOT && item.branch !== LEAF),
  };

const remove = (service: GameService, op: 'branch' | 'timeline'): Promise<void> =>
  op === 'branch' ? service.deleteBranch(LEAF) : service.deleteTimeline('t');

it('读取时间线或分支失败后重试恢复，七库键值不变（属性测试）', async () => {
  await fc.assert(fc.asyncProperty(
    fc.constantFrom<ReadStore>('timelines', 'branches'),
    fc.integer({ min: 1, max: 3 }),
    async (store, times) => {
      const { database, service, control } = await build();
      try {
        const expected = await service.list();
        const before = await snapshot(database, control);
        control.readStore = store;
        control.readLeft = times;
        for (let i = 0; i < times; i += 1) {
          await expect(service.list()).rejects.toThrow(INJECTED);
          expect(await snapshot(database, control)).toEqual(before);
        }
        expect(await service.list()).toEqual(expected);
        expect(await snapshot(database, control)).toEqual(before);
      } finally {
        database.close();
      }
    },
  ), { numRuns: 30, seed: 20270109 });
});

it.each(['branch', 'timeline'] as const)('删除%s的事务中止时七库键值全等，重试成功只删目标', async (op) => {
  const { database, service, control } = await build();
  try {
    const before = await snapshot(database, control);
    control.writeLeft = 1;
    await expect(remove(service, op)).rejects.toThrow(INJECTED);
    expect(await snapshot(database, control)).toEqual(before);
    control.writeLeft = 0;
    await remove(service, op);
    expect(await snapshot(database, control)).toEqual(expectedAfter(before, op));
  } finally {
    database.close();
  }
});

it('任意注入点与失败次数的删除：失败后七库恒等，最终成功只删目标（属性测试）', async () => {
  await fc.assert(fc.asyncProperty(
    fc.constantFrom<'branch' | 'timeline'>('branch', 'timeline'),
    fc.constantFrom<'branches' | 'points' | 'write'>('branches', 'points', 'write'),
    fc.integer({ min: 1, max: 4 }),
    async (op, fault, times) => {
      const { database, service, control } = await build();
      try {
        const before = await snapshot(database, control);
        if (fault === 'write') control.writeLeft = times;
        else {
          control.readStore = fault;
          control.readLeft = times;
        }
        for (let i = 0; i < times; i += 1) {
          await expect(remove(service, op)).rejects.toThrow(INJECTED);
          expect(await snapshot(database, control)).toEqual(before);
        }
        await remove(service, op);
        expect(await snapshot(database, control)).toEqual(expectedAfter(before, op));
      } finally {
        database.close();
      }
    },
  ), { numRuns: 40, seed: 20270110 });
});
