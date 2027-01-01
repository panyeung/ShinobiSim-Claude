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

const INSTALLED: readonly string[] = ['mod-a@1.0.0', 'mod-a@2.0.0', 'mod-b@1.0.0', 'mod-c@2.0.0'];
const TIMELINES = [{ key: 't0', name: '时间线一', created: 1 }, { key: 't1', name: '时间线二', created: 2 }] as const;

const world = createWorld(createContent(), { seed: 'mod-reference', start: 0, scenario: null })!.world;
const packageOf = (key: string) => {
  const [id, version] = key.split('@') as [string, string];
  return pack(draft(id, { manifest: { version } }));
};
const installedMods = INSTALLED.map((key) => ({ key: modKey(packageOf(key)), mod: packageOf(key), installed: 1 }));
const installedKey = (key: string): string => installedMods.find((item) => item.mod.manifest.id === key.split('@')[0] && item.mod.manifest.version === key.split('@')[1])!.key;

const template: BranchRecord = {
  key: '', timeline: 't0', name: '', created: 0, updated: 0, from: null,
  summary: { month: 0, startMonth: 0, seed: 'mod-reference', player: null, living: 0, sandboxed: false, mods: [] },
  world, events: 0, hash: hashOf(world), mods: [],
};

interface RefBranch { timeline: number; name: string; refs: number[] }
interface RefCase { target: number; branches: RefBranch[]; sets: number[][] }

const refCase: fc.Arbitrary<RefCase> = fc.record({
  target: fc.integer({ min: 0, max: INSTALLED.length - 1 }),
  branches: fc.array(fc.record({
    timeline: fc.integer({ min: 0, max: 1 }),
    name: fc.constantFrom('主线', '分支甲', '分支乙', '分支丙'),
    refs: fc.uniqueArray(fc.integer({ min: 0, max: INSTALLED.length - 1 }), { maxLength: INSTALLED.length }),
  }), { maxLength: 5 }),
  sets: fc.array(fc.uniqueArray(fc.integer({ min: 0, max: INSTALLED.length - 1 }), { maxLength: INSTALLED.length }), { maxLength: 3 }),
});

const seed = async (database: Database, input: RefCase): Promise<void> => {
  await database.run('readwrite', async (tx) => {
    for (const timeline of TIMELINES) tx.put('timelines', timeline);
    input.branches.forEach((branch, index) => {
      const timeline = TIMELINES[branch.timeline]!.key;
      const key = `${timeline}/b${index}`;
      tx.put('branches', {
        ...template, key, timeline, name: branch.name, created: 10 + index, updated: 10 + index, from: null,
        mods: branch.refs.map((ref) => installedKey(INSTALLED[ref]!)),
      });
      tx.put('chunks', { key: [key, 0], events: [] });
    });
    for (const item of installedMods) tx.put('mods', item);
    input.sets.forEach((refs, index) => tx.put('sets', {
      key: `set-${index}`, name: `组合${index}`, mods: refs.map((ref) => installedKey(INSTALLED[ref]!)),
    }));
    tx.put('drafts', { key: 'draft-1', draft: draft('mod-draft-reference'), updated: 3 });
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

const expectedUsedBy = (input: RefCase, targetKey: string): string[] => {
  const branches = input.branches.map((branch, index) => ({ index, ...branch })).filter((branch) => branch.refs.some((ref) => installedKey(INSTALLED[ref]!) === targetKey));
  const keyOf = (branch: { index: number; timeline: number }) => `${TIMELINES[branch.timeline]!.key}/b${branch.index}`;
  return branches
    .sort((a, b) => (keyOf(a) < keyOf(b) ? -1 : keyOf(a) > keyOf(b) ? 1 : 0))
    .map((branch) => `${TIMELINES[branch.timeline]!.name} · ${branch.name}`);
};

it('被任一分支精确引用时拒绝卸载且七库不变，无引用时只删该模组并清理组合（属性测试）', async () => {
  await fc.assert(fc.asyncProperty(refCase, async (input) => {
    const database = await Database.open(new IDBFactory());
    try {
      await seed(database, input);
      const service = new GameService(database, makeHooks());
      const target = installedKey(INSTALLED[input.target]!);
      const before = await readAll(database);
      const listed = await service.listMods();
      const usedBy = expectedUsedBy(input, target);
      expect(listed.find((item) => item.key === target)?.usedBy).toEqual(usedBy);

      if (usedBy.length > 0) {
        const caught = await service.removeMod(target).then(() => null, (error: { code?: string; message?: string }) => error);
        expect(caught?.code).toBe('MOD_IN_USE');
        expect(caught?.message).toBe(`仍被使用：${usedBy.join('、')}`);
        expect(await readAll(database)).toEqual(before);
      } else {
        await service.removeMod(target);
        const after = await readAll(database);
        expect(after.mods).toEqual(before.mods.filter((item) => item.key !== target));
        expect(after.sets).toEqual(before.sets.map((set) => ({ ...set, mods: set.mods.filter((key) => key !== target) })));
        expect(after.timelines).toEqual(before.timelines);
        expect(after.branches).toEqual(before.branches);
        expect(after.chunks).toEqual(before.chunks);
        expect(after.points).toEqual(before.points);
        expect(after.drafts).toEqual(before.drafts);
      }
    } finally {
      database.close();
    }
  }), { numRuns: 50, seed: 20270106 });
});

it('用陈旧 listMods 快照发起卸载仍在写事务内被复核拒绝，新引用不会丢失（属性测试）', async () => {
  const staleCase = fc.record({
    target: fc.integer({ min: 0, max: INSTALLED.length - 1 }),
    branches: fc.array(fc.record({
      timeline: fc.integer({ min: 0, max: 1 }),
      name: fc.constantFrom('主线', '分支甲', '分支乙'),
      refs: fc.uniqueArray(fc.integer({ min: 0, max: INSTALLED.length - 1 }), { maxLength: INSTALLED.length }),
    }), { minLength: 1, maxLength: 4 }),
  });
  await fc.assert(fc.asyncProperty(staleCase, async (input) => {
    const target = installedKey(INSTALLED[input.target]!);
    const referencing = input.branches.map((branch, index) => ({ ...branch, index }))
      .filter((branch) => branch.refs.some((ref) => installedKey(INSTALLED[ref]!) === target));
    fc.pre(referencing.length > 0);

    const database = await Database.open(new IDBFactory());
    try {
      // 页面先读到「没有被任何世界使用」的旧列表。
      await seed(database, { target: input.target, branches: [], sets: [] });
      const service = new GameService(database, makeHooks());
      const stale = await service.listMods();
      expect(stale.find((item) => item.key === target)?.usedBy).toEqual([]);

      // 另一处随后在卸载写入事务开始前建出了引用该模组的存档分支。
      const run = database.run.bind(database);
      let inserted = false;
      let raceBefore: Stores | null = null;
      database.run = (mode, work) => {
        if (mode === 'readwrite' && !inserted) {
          inserted = true;
          return (async () => {
            await seed(database, { target: input.target, branches: input.branches, sets: [] });
            raceBefore = await readAll(database);
            return run(mode, work);
          })();
        }
        return run(mode, work);
      };
      const caught = await service.removeMod(target).then(() => null, (error: { code?: string; message?: string }) => error);
      expect(caught?.code).toBe('MOD_IN_USE');
      expect(caught?.message?.startsWith('仍被使用：')).toBe(true);
      expect(raceBefore).not.toBeNull();
      expect(await readAll(database)).toEqual(raceBefore);
    } finally {
      database.close();
    }
  }), { numRuns: 30, seed: 20270107 });
});

it('同 id 不同版本的引用互不混淆，解除全部引用后可卸载（属性测试）', async () => {
  await fc.assert(fc.asyncProperty(
    fc.integer({ min: 0, max: INSTALLED.length - 1 }),
    fc.integer({ min: 0, max: INSTALLED.length - 1 }),
    async (targetIndex, refIndex) => {
      const database = await Database.open(new IDBFactory());
      try {
        const targetKey = installedKey(INSTALLED[targetIndex]!);
        const refKey = installedKey(INSTALLED[refIndex]!);
        await seed(database, { target: targetIndex, branches: [{ timeline: 0, name: '主线', refs: [refIndex] }], sets: [] });
        const service = new GameService(database, makeHooks());
        if (targetKey === refKey) {
          const caught = await service.removeMod(targetKey).then(() => null, (error: { code?: string }) => error);
          expect(caught?.code).toBe('MOD_IN_USE');
        } else {
          // 同 id 不同版本（mod-a@1.0.0 与 mod-a@2.0.0）不互相阻塞卸载。
          await service.removeMod(targetKey);
          const left = await readAll(database);
          expect(left.mods.some((item) => item.key === targetKey)).toBe(false);
          expect(left.mods.some((item) => item.key === refKey)).toBe(true);
        }
      } finally {
        database.close();
      }
    },
  ), { numRuns: 25, seed: 20270108 });
});
