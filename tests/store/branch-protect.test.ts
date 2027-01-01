import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { expect, it } from 'vitest';
import fc from 'fast-check';
import {
  Database, type BranchRecord, type ChunkRecord, type DraftRecord, type ModRecord, type PointRecord, type SetRecord, type TimelineRecord,
} from '../../src/store/db';
import { GameService, type Hooks } from '../../src/store/service';
import { hashOf } from '../../src/engine/util';
import { createContent } from '../../src/engine/registry';
import { createWorld } from '../../src/engine/worldgen';
import { modKey } from '../../src/mods/load';
import { draft, pack } from '../mods/helpers';

const ROOT_MESSAGE = '主线分支不能删除';
const PARENT_MESSAGE = '这条分支还有子分支，不能删除';

const world = createWorld(createContent(), { seed: 'branch-protect', start: 0, scenario: null })!.world;
const template: BranchRecord = {
  key: '', timeline: 't', name: '', created: 0, updated: 0, from: null,
  summary: { month: 0, startMonth: 0, seed: 'branch-protect', player: null, living: 0, sandboxed: false, mods: [] },
  world, events: 0, hash: hashOf(world), mods: [],
};
const installed = pack(draft('mod-protect'));
const installedKey = modKey(installed);
const savedDraft = draft('mod-draft-protect');

interface TreeInput {
  size: number;
  parents: number[];
  chunks: number[];
  points: number[];
  leafPick: number;
}

const treeCase = fc.integer({ min: 1, max: 6 }).chain((size) =>
  fc.tuple(
    fc.array(fc.integer({ min: 0, max: 6 }), { minLength: Math.max(0, size - 1), maxLength: Math.max(0, size - 1) }),
    fc.array(fc.integer({ min: 0, max: 3 }), { minLength: size, maxLength: size }),
    fc.array(fc.integer({ min: 0, max: 2 }), { minLength: size, maxLength: size }),
  ).chain(([parents, chunks, points]) =>
    fc.record({
      size: fc.constant(size),
      // 每个非根节点从更早的节点里选父节点，可生成任意父子链与多子分支。
      parents: fc.constant(parents.map((raw, index) => raw % (index + 1))),
      chunks: fc.constant(chunks),
      points: fc.constant(points),
      leafPick: fc.nat(),
    })),
);

const branchKey = (index: number): string => (index === 0 ? 't/main' : `t/b${index}`);

const parentOf = (input: TreeInput, index: number): string | null => (index === 0 ? null : branchKey(input.parents[index - 1]));

const protectedReason = (input: TreeInput, index: number): string | null => {
  if (index === 0) return ROOT_MESSAGE;
  for (let other = 1; other < input.size; other += 1) {
    if (other !== index && input.parents[other - 1] === index) return PARENT_MESSAGE;
  }
  return null;
};

const leafIndexes = (input: TreeInput): number[] => {
  const out: number[] = [];
  for (let index = 1; index < input.size; index += 1) if (protectedReason(input, index) === null) out.push(index);
  return out;
};

const seedTree = async (database: Database, input: TreeInput, withOther = false): Promise<void> => {
  await database.run('readwrite', async (tx) => {
    tx.put('timelines', { key: 't', name: '目标时间线', created: 1 });
    for (let index = 0; index < input.size; index += 1) {
      const key = branchKey(index);
      const parent = parentOf(input, index);
      tx.put('branches', {
        ...template, key, timeline: 't', name: `分支${index}`, created: 10 + index, updated: 10 + index,
        from: parent === null ? null : { branch: parent, month: index },
      });
      for (let c = 0; c < input.chunks[index]; c += 1) tx.put('chunks', { key: [key, c], events: [] });
      for (let p = 0; p < input.points[index]; p += 1) {
        tx.put('points', {
          key: `${key}/p${p}`, branch: key, kind: p % 2 === 0 ? 'snapshot' : 'recovery', name: `存档点${p}`,
          month: p, created: 10 + p, world: template.world, events: 0, hash: template.hash,
        });
      }
    }
    if (withOther) {
      tx.put('timelines', { key: 'other', name: '其他时间线', created: 2 });
      tx.put('branches', {
        ...template, key: 'other/main', timeline: 'other', name: '主线', created: 3, updated: 4, from: null,
      });
      tx.put('chunks', { key: ['other/main', 0], events: [] });
      tx.put('points', {
        key: 'other/main/p0', branch: 'other/main', kind: 'snapshot', name: '其他点', month: 0, created: 13,
        world: template.world, events: 0, hash: template.hash,
      });
    }
    tx.put('mods', { key: installedKey, mod: installed, installed: 5 });
    tx.put('sets', { key: 'set1', name: '组合', mods: [installedKey] });
    tx.put('drafts', { key: 'draft1', draft: savedDraft, updated: 6 });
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

const failure = async (work: Promise<unknown>): Promise<{ code?: string; message?: string } | null> =>
  work.then(() => null, (error: { code?: string; message?: string }) => error);

const fresh = async (input: TreeInput, withOther = false): Promise<{ database: Database; service: GameService }> => {
  const database = await Database.open(new IDBFactory());
  await seedTree(database, input, withOther);
  return { database, service: new GameService(database, makeHooks()) };
};

it('任意分支树：根与有子分支的键拒删并保持七库不变，中文原因固定（属性测试）', async () => {
  await fc.assert(fc.asyncProperty(treeCase, async (input) => {
    const { database, service } = await fresh(input);
    try {
      const before = await readAll(database);
      for (let index = 0; index < input.size; index += 1) {
        const reason = protectedReason(input, index);
        if (reason === null) continue;
        const caught = await failure(service.deleteBranch(branchKey(index)));
        expect(caught?.code, branchKey(index)).toBe('BRANCH_PROTECTED');
        expect(caught?.message, branchKey(index)).toBe(reason);
      }
      expect(await readAll(database)).toEqual(before);
    } finally {
      database.close();
    }
  }), { numRuns: 50, seed: 20270101 });
});

it('任意分支树：叶支删除成功且只移除叶支及其 chunks 与 points（属性测试）', async () => {
  await fc.assert(fc.asyncProperty(treeCase.filter((input) => leafIndexes(input).length > 0), async (input) => {
    const leaves = leafIndexes(input);
    const index = leaves[input.leafPick % leaves.length]!;
    const key = branchKey(index);
    const { database, service } = await fresh(input);
    try {
      const before = await readAll(database);
      await service.deleteBranch(key);
      const after = await readAll(database);
      const expected: Stores = {
        ...before,
        branches: before.branches.filter((item) => item.key !== key),
        chunks: before.chunks.filter((item) => item.key[0] !== key),
        points: before.points.filter((item) => item.branch !== key),
      };
      expect(after).toEqual(expected);
      expect(after.branches.some((item) => item.key === 't/main')).toBe(true);
    } finally {
      database.close();
    }
  }), { numRuns: 40, seed: 20270102 });
});

it('根改名后仍按 from === null 判根（属性测试）', async () => {
  await fc.assert(fc.asyncProperty(treeCase, fc.string({ minLength: 1, maxLength: 8 }), async (input, newName) => {
    const { database, service } = await fresh(input);
    try {
      await service.rename('branch', 't/main', newName);
      const before = await readAll(database);
      const caught = await failure(service.deleteBranch('t/main'));
      expect(caught?.code).toBe('BRANCH_PROTECTED');
      expect(caught?.message).toBe(ROOT_MESSAGE);
      expect(await readAll(database)).toEqual(before);
    } finally {
      database.close();
    }
  }), { numRuns: 30, seed: 20270103 });
});

it('确认后才长出子分支的分支仍按保护拒绝，不按确认过期处理（属性测试）', async () => {
  await fc.assert(fc.asyncProperty(treeCase.filter((input) => leafIndexes(input).length > 0), async (input) => {
    const leaves = leafIndexes(input);
    const index = leaves[input.leafPick % leaves.length]!;
    const key = branchKey(index);
    const { database, service } = await fresh(input);
    try {
      const listed = await service.list();
      const confirmed = listed[0]!.branches.find((item) => item.key === key)!.deletionVersion;
      const childKey = `${key}/child`;
      await database.run('readwrite', async (tx) => {
        tx.put('branches', {
          ...template, key: childKey, timeline: 't', name: '新子支', created: 90, updated: 91,
          from: { branch: key, month: 0 },
        });
      });
      const before = await readAll(database);
      const caught = await failure(service.deleteBranch(key, confirmed));
      expect(caught?.code).toBe('BRANCH_PROTECTED');
      expect(caught?.message).toBe(PARENT_MESSAGE);
      expect(await readAll(database)).toEqual(before);
    } finally {
      database.close();
    }
  }), { numRuns: 30, seed: 20270104 });
});

it('整档删除不受单支保护限制，只清空目标时间线（属性测试）', async () => {
  await fc.assert(fc.asyncProperty(treeCase, async (input) => {
    const { database, service } = await fresh(input, true);
    try {
      const before = await readAll(database);
      await service.deleteTimeline('t');
      const after = await readAll(database);
      const expected: Stores = {
        timelines: before.timelines.filter((item) => item.key !== 't'),
        branches: before.branches.filter((item) => item.timeline !== 't'),
        chunks: before.chunks.filter((item) => item.key[0] !== 't/main' && !item.key[0]?.startsWith('t/')),
        points: before.points.filter((item) => item.branch !== 't/main' && !item.branch.startsWith('t/')),
        mods: before.mods,
        sets: before.sets,
        drafts: before.drafts,
      };
      expect(after).toEqual(expected);
      expect(after.branches.map((item) => item.key)).toEqual(['other/main']);
      expect(after.timelines.map((item) => item.key)).toEqual(['other']);
    } finally {
      database.close();
    }
  }), { numRuns: 30, seed: 20270105 });
});
