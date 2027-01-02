import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import fc from 'fast-check';
import type { Arbitrary } from 'fast-check';
import { gunzipSync, gzipSync } from 'node:zlib';
import { Database, type BranchRecord, type Tx } from '../../src/store/db';
import { GameService, type Hooks, type NewWorld } from '../../src/store/service';
import { danglingPeople, worldSchema } from '../../src/store/schema';
import { LIFE, MAX_MARKS } from '../../src/engine/life';
import { decodeWorld, encodeWorld } from '../../src/store/portable';
import { canonical, hashOf } from '../../src/engine/util';
import { ENGINE_VERSION, type Belief } from '../../src/engine/types';
import { ADDITIONS } from '../../src/engine/additions';
import { BASE } from '../../src/engine/content';
import { createContent, NO_MODS } from '../../src/engine/registry';
import { createWorld } from '../../src/engine/worldgen';
import { draft, pack, rule, text } from '../mods/helpers';

let factory: IDBFactory;
let db: Database;
let service: GameService;
let clock = 0;
let ids = 0;
const locks = new Set<string>();
const hooks: Hooks = {
  now: () => (clock += 1), newId: () => `id${(ids += 1)}`, clock: () => 0, pause: () => Promise.resolve(),
  lock: (name) => {
    if (locks.has(name)) return Promise.resolve(null);
    locks.add(name);
    return Promise.resolve(() => void locks.delete(name));
  },
};
const base: NewWorld = { name: '测试世界', seed: 'store', start: 0, scenario: null, mods: [] };
const code = async (work: Promise<unknown>): Promise<string> => work.then(() => 'ok', (error: { code?: string; message: string }) => error.code ?? error.message);
const bytes = (value: string) => new TextEncoder().encode(value);

interface DeleteCase {
  branches: number;
  otherBranches: number;
  mode: 'occupied' | 'joining' | 'clean';
  occupied: number[];
  points: number[];
  chunks: number[];
  otherPoints: number[];
  otherChunks: number[];
}

const branchKeys = (timeline: string, count: number): string[] =>
  Array.from({ length: count }, (_, index) => `${timeline}/${index === 0 ? 'main' : `b${index}`}`);

const arbitraryCounts = (length: number, max: number): Arbitrary<number[]> =>
  fc.array(fc.integer({ min: 0, max }), { minLength: length, maxLength: length });

const deleteCase: Arbitrary<DeleteCase> = fc.integer({ min: 2, max: 8 }).chain((branches) =>
  fc.integer({ min: 1, max: 3 }).chain((otherBranches) =>
    fc.record({
      branches: fc.constant(branches),
      otherBranches: fc.constant(otherBranches),
      mode: fc.constantFrom('occupied' as const, 'joining' as const, 'clean' as const),
      occupied: fc.uniqueArray(fc.integer({ min: 0, max: branches - 1 }), { minLength: 1, maxLength: branches }),
      points: arbitraryCounts(branches, 3),
      chunks: arbitraryCounts(branches, 3),
      otherPoints: arbitraryCounts(otherBranches, 2),
      otherChunks: arbitraryCounts(otherBranches, 2),
    }),
  ),
);

const writeRecord = (tx: Tx, template: BranchRecord, timeline: string, key: string, index: number, chunks: number, points: number, created: number): void => {
  const before = index === 0 ? null : `${timeline}/${index === 1 ? 'main' : `b${index - 1}`}`;
  tx.put('branches', {
    ...template, key, timeline, name: `分支 ${index}`, created, updated: created + 1,
    from: before === null ? null : { branch: before, month: 0 }, events: 0,
  });
  for (let i = 0; i < chunks; i += 1) tx.put('chunks', { key: [key, i], events: [] });
  for (let i = 0; i < points; i += 1) tx.put('points', {
    key: `${key}/p${i}`, branch: key, kind: i % 2 === 0 ? 'snapshot' : 'recovery', name: `存档点 ${i}`,
    month: i, created: created + 10 + i, world: template.world, events: 0, hash: template.hash,
  });
};

interface RecordState {
  timelines: { key: string; name: string; created: number }[];
  branches: { key: string; timeline: string; name: string; created: number; updated: number; events: number; hash: string; from: BranchRecord['from']; month: number; revision: number }[];
  chunks: { key: [string, number]; count: number }[];
  points: { key: string; branch: string; kind: string; name: string; month: number; created: number; events: number; hash: string; worldMonth: number; worldRevision: number }[];
}

const byKey = <T>(key: (item: T) => unknown) => (a: T, b: T): number => {
  const left = JSON.stringify(key(a));
  const right = JSON.stringify(key(b));
  return left < right ? -1 : left > right ? 1 : 0;
};

const readState = async (database: Database): Promise<RecordState> => {
  const [timelines, branches, chunks, points] = await database.run('readonly', async (tx) => [
    await tx.all('timelines'), await tx.all('branches'), await tx.all('chunks'), await tx.all('points'),
  ]);
  return {
    timelines: timelines.map(({ key, name, created }) => ({ key, name, created })).sort(byKey((item) => item.key)),
    branches: branches.map(({ key, timeline, name, created, updated, events, hash, from, world }) => ({
      key, timeline, name, created, updated, events, hash, from, month: world.month, revision: world.revision,
    })).sort(byKey((item) => item.key)),
    chunks: chunks.map(({ key, events }) => ({ key, count: events.length })).sort(byKey((item) => item.key)),
    points: points.map(({ key, branch, kind, name, month, created, events, hash, world }) => ({
      key, branch, kind, name, month, created, events, hash, worldMonth: world.month, worldRevision: world.revision,
    })).sort(byKey((item) => item.key)),
  };
};

const pickTimeline = (state: RecordState, timeline: string, keys: readonly string[]) => ({
  timelines: state.timelines.filter((item) => item.key === timeline),
  branches: state.branches.filter((item) => item.timeline === timeline),
  chunks: state.chunks.filter((item) => keys.includes(item.key[0])),
  points: state.points.filter((item) => keys.includes(item.branch)),
});
const EMPTY_TIMELINE = { timelines: [], branches: [], chunks: [], points: [] };

beforeEach(async () => {
  factory = new IDBFactory();
  locks.clear();
  db = await Database.open(factory);
  service = new GameService(db, hooks);
});

describe('存档', () => {
  it('创建、推进、关闭后重开，内容一致', async () => {
    const opened = (await service.create(base))!;
    const result = await service.advance({ months: 30, interrupts: [], expectedBranch: opened.branch.key });
    expect(result.months).toBeGreaterThan(0);
    service.close();
    const again = await service.open(opened.branch.key);
    expect(hashOf(again.world)).toBe(hashOf(result.world));
    expect(again.events).toHaveLength(opened.events.length + result.events.length);
    expect(again.events.map((event) => event.id)).toEqual(again.events.map((_, index) => index));
  });

  it('被拒绝的命令不写入存档', async () => {
    const opened = (await service.create(base))!;
    const me = opened.world.people[opened.world.player.id!];
    expect(await service.command({ type: 'travel', to: me.loc }, opened.branch.key)).toEqual({ code: 'ALREADY_HERE' });
    expect((await service.open(opened.branch.key)).world.revision).toBe(opened.world.revision);
  });

  it('同一分支不能同时打开两次', async () => {
    const opened = (await service.create(base))!;
    const other = new GameService(await Database.open(factory), hooks);
    expect(await code(other.open(opened.branch.key))).toBe('ALREADY_OPEN');
    expect(await code(other.deleteBranch(opened.branch.key))).toBe('ALREADY_OPEN');
    service.close();
    expect(await code(other.open(opened.branch.key))).toBe('ok');
  });

  it('切换到被占用的分支失败后仍能保存，切换成功才释放原分支', async () => {
    const main = (await service.create(base))!.branch;
    const current = (await service.branch(null, '当前', main.key)).branch;
    const other = new GameService(db, hooks);
    await other.open(main.key);
    expect(await code(service.open(main.key, true))).toBe('ALREADY_OPEN');
    expect(await code(other.open(current.key))).toBe('ALREADY_OPEN');
    expect((await service.advance({ months: 1, interrupts: [], expectedBranch: current.key })).months).toBe(1);
    const points = await service.snapshot('继续保存', current.key);
    expect(points[0]).toMatchObject({ branch: current.key, name: '继续保存' });
    other.close();
    expect((await service.open(main.key)).branch.key).toBe(main.key);
    expect((await other.open(current.key)).world.month).toBe(1);
    expect(await other.points()).toEqual(points);
    other.close();
  });

  it('目标缺失或无法修复时只释放目标锁，保留原分支', async () => {
    const main = (await service.create(base))!.branch;
    const current = (await service.branch(null, '当前', main.key)).branch;
    await db.run('readwrite', async (tx) => {
      const record = (await tx.get('branches', main.key))!;
      tx.put('branches', { ...record, hash: '损坏' });
    });
    expect(await code(service.open('missing', true))).toBe('NOT_FOUND');
    expect(await code(service.open(main.key, true))).toBe('NO_RECOVERY');
    const other = new GameService(db, hooks);
    expect(await code(other.open(main.key))).toBe('CORRUPT');
    expect(await code(other.open(current.key))).toBe('ALREADY_OPEN');
    expect((await service.snapshot('仍能保存', current.key))[0].branch).toBe(current.key);
  });

  it('取消推进保留已完成的月份', async () => {
    const created = (await service.create(base))!;
    let tick = 0;
    const slow = new GameService(db, { ...hooks, clock: () => (tick += 100), pause: () => { slow.cancel(); return Promise.resolve(); } });
    service.close();
    await slow.open(created.branch.key);
    const result = await slow.advance({ months: 100, interrupts: [], expectedBranch: created.branch.key });
    expect(result.cancelled).toBe(true);
    expect(result.months).toBe(1);
    expect((await slow.open(created.branch.key)).world.month).toBe(1);
  });

  it('第十三个月保存失败时只保留前十二个月的修习，重试、分支及旧记录不串账', async () => {
    const opened = (await service.create(base))!;
    const [point] = await service.snapshot('修习之前', opened.branch.key);
    const order = await service.command({ type: 'train', skill: 'taijutsu', intense: false, months: 13 }, opened.branch.key);
    expect(order).toMatchObject({ events: [] });
    const run = db.run.bind(db);
    db.run = (mode, work) => run(mode, (tx) => work({ ...tx, put: (store, value) => {
      tx.put(store, value);
      if (store === 'branches' && 'world' in value && value.world.month === 13) throw new Error('存档中断');
    } }));
    await expect(service.advance({ months: 13, interrupts: [], expectedBranch: opened.branch.key })).rejects.toThrow('存档中断');
    db.run = run;
    const saved = await service.open(opened.branch.key);
    const dates = (events: typeof saved.events) => events.filter((event) => event.type === 'training_month').map((event) => event.month);
    expect(saved.world.month).toBe(12);
    expect(dates(saved.events)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
    const last = await service.advance({ months: 1, interrupts: ['done'], expectedBranch: opened.branch.key });
    expect(dates(last.events)).toEqual([13]);
    expect(last.reasons).toContain('done');
    const file = await service.exportWorld(true);
    expect(dates((await service.branch(point.key, '不修习', opened.branch.key)).events)).toEqual([]);
    const imported = await service.importWorld(file);
    expect(dates(imported.events)).toEqual([...dates(saved.events), 13]);
  });

  it('快照分支互不影响，且同样的后续得到同样的结果', async () => {
    const opened = (await service.create(base))!;
    await service.advance({ months: 6, interrupts: [], expectedBranch: opened.branch.key });
    const [point] = await service.snapshot('起点', opened.branch.key);
    const month = point.month;
    await service.advance({ months: 6, interrupts: [], expectedBranch: opened.branch.key });
    const main = (await service.open(opened.branch.key)).world;
    const branch = await service.branch(point.key, '另一条路', opened.branch.key);
    expect(branch.world.month).toBe(month);
    expect(branch.branch.from).toEqual({ branch: opened.branch.key, month });
    let world = branch.world;
    while (world.month < main.month) world = (await service.advance({ months: main.month - world.month, interrupts: [], expectedBranch: branch.branch.key })).world;
    expect(hashOf(world)).toBe(hashOf(main));
  });

  it.each(['回退', '另开分支'])('%s前验证存档点，失败时保留原历史、后续快照和当前会话', async (action) => {
    const { branch } = (await service.create(base))!;
    const [point] = await service.snapshot('旧快照', branch.key);
    await service.advance({ months: 2, interrupts: [], expectedBranch: branch.key });
    const points = await service.snapshot('后续快照', branch.key);
    const later = points.filter(item => item.events > point.events).map(item => item.key);
    const original = (await db.run('readonly', (tx) => tx.get('points', point.key)))!;
    const invalid = structuredClone(original);
    invalid.world.people[1].beliefs = [{ topic: 'alive', subject: '0', value: 'no', confidence: 6000, source: -1, learned: 0 }];
    invalid.hash = hashOf(invalid.world);
    const use = () => action === '回退' ? service.rewind(point.key, branch.key, later) : service.branch(point.key, '不应写入', branch.key);
    const rejected = async () => {
      const before = await readState(db);
      expect(await code(use())).toBe('CORRUPT');
      expect(await readState(db)).toEqual(before);
      expect((await service.points()).map((item) => item.name)).toContain('后续快照');
    };
    expect(original.events).toBeGreaterThan(0);
    for (const record of [invalid, { ...original, events: 0 }, { ...original, events: -1 }, { ...original, events: 999999 }]) {
      await db.run('readwrite', async (tx) => Promise.resolve(tx.put('points', record)));
      await rejected();
    }
    const first = (await db.run('readonly', (tx) => tx.get('chunks', [branch.key, 0])))!;
    await db.run('readwrite', async (tx) => {
      tx.put('points', original);
      tx.del('chunks', first.key);
      return Promise.resolve();
    });
    await rejected();
    await db.run('readwrite', async (tx) => Promise.resolve(tx.put('chunks', first)));
    const result = await use();
    expect(result.world.month).toBe(point.month);
    expect(result.events).toHaveLength(point.events);
    expect((await service.advance({ months: 1, interrupts: [], expectedBranch: 'branch' in result ? result.branch.key : branch.key })).months).toBe(1);
  });

  it('切换分支或关闭世界后不能删除先前的存档点', async () => {
    const main = (await service.create(base))!.branch;
    const [point] = await service.snapshot('主线快照', main.key);
    const otherBranch = await service.branch(null, '另一条路', main.key);
    const [other] = await service.snapshot('分支快照', otherBranch.branch.key);
    expect(await code(service.deletePoint(point.key, otherBranch.branch.key))).toBe('NOT_FOUND');
    expect(await service.points()).toEqual([other]);
    service.close();
    expect(await code(service.deletePoint(point.key, otherBranch.branch.key))).toBe('NOT_OPEN');
    await service.open(main.key);
    expect(await service.points()).toEqual([point]);
    expect(await service.deletePoint(point.key, main.key)).toEqual([]);
    expect(await code(service.deletePoint(point.key, main.key))).toBe('NOT_FOUND');
  });

  it('分支与快照数量有上限，恢复点只保留三个', async () => {
    const opened = (await service.create(base))!;
    let key = opened.branch.key;
    for (let i = 0; i < 4; i += 1) await service.snapshot(`${i}`, key);
    expect(await code(service.snapshot('多余', key))).toBe('SNAPSHOT_LIMIT');
    for (let i = 0; i < 6; i += 1) await service.advance({ months: 1, interrupts: [], expectedBranch: key });
    expect((await service.points()).filter((point) => point.kind === 'recovery')).toHaveLength(3);
    for (let i = 0; i < 3; i += 1) key = (await service.branch(null, `b${i}`, key)).branch.key;
    expect(await code(service.branch(null, '多余', key))).toBe('BRANCH_LIMIT');
  });

  it('回退时保持当前分支的独占锁，不给其他标签页抢占的机会', async () => {
    let requests = 0;
    const owner = new GameService(db, { ...hooks, lock: (name) => {
      requests += 1;
      return hooks.lock(name);
    } });
    try {
      const opened = (await owner.create(base))!;
      const [point] = await owner.snapshot('出发前', opened.branch.key);
      await owner.advance({ months: 1, interrupts: [], expectedBranch: opened.branch.key });
      const before = requests;
      const back = await owner.rewind(point.key, opened.branch.key);
      expect(requests).toBe(before);
      expect(back.world.month).toBe(point.month);
      expect(await code(service.open(opened.branch.key))).toBe('ALREADY_OPEN');
      owner.close();
      expect((await service.open(opened.branch.key)).world.month).toBe(point.month);
    } finally {
      owner.close();
    }
  });

  it('回到恢复点会截断历史', async () => {
    const opened = (await service.create(base))!;
    const key = opened.branch.key;
    await service.advance({ months: 24, interrupts: [], expectedBranch: key });
    const before = await service.points();
    await service.advance({ months: 24, interrupts: [], expectedBranch: key });
    const target = (await service.points()).find((point) => !before.some((item) => item.key === point.key))!;
    const back = await service.rewind(target.key, key);
    expect(back.world.month).toBe(target.month);
    expect(back.events).toHaveLength(target.events);
    expect(await code(service.advance({ months: 3, interrupts: [], expectedBranch: key }))).toBe('ok');
  });

  it('修复前先取得独占锁，另一页占用时不写入，健康分支也不倒退', async () => {
    const { key } = (await service.create(base))!.branch;
    await service.advance({ months: 3, interrupts: [], expectedBranch: key });
    const before = await readState(db);
    const other = new GameService(db, hooks);
    expect(await code(other.repair(key))).toBe('ALREADY_OPEN');
    expect(await readState(db)).toEqual(before);
    service.close();
    const opened = await service.repair(key);
    expect(opened.recovered).toBe(false);
    expect(opened.world.month).toBe(3);
    expect(await readState(db)).toEqual(before);
  });

  it('无法通过历史验证的恢复点不能覆盖主记录或截断历史，失败后释放锁', async () => {
    const { key } = (await service.create(base))!.branch;
    await service.advance({ months: 3, interrupts: [], expectedBranch: key });
    service.close();
    await db.run('readwrite', async (tx) => {
      const branch = (await tx.get('branches', key))!;
      tx.put('branches', { ...branch, hash: '损坏' });
      for (const point of await tx.all('points')) {
        point.world.nextEvent = 0;
        tx.put('points', { ...point, hash: hashOf(point.world) });
      }
    });
    const before = await readState(db);
    expect(before.points.length).toBeGreaterThan(0);
    expect(await code(service.repair(key))).toBe('NO_RECOVERY');
    expect(await readState(db)).toEqual(before);
    expect(await code(service.open(key))).toBe('CORRUPT');
  });

  it.each(['校验和错误', '记录条数偏小'])('自动修复跳过%s的最新快照，校验较早快照后才回写并保持分支锁', async (damage) => {
    const { key } = (await service.create(base))!.branch;
    await service.advance({ months: 2, interrupts: [], expectedBranch: key });
    const [latest] = await service.snapshot('最新', key);
    service.close();
    await db.run('readwrite', async (tx) => {
      const branch = (await tx.get('branches', key))!;
      const point = (await tx.get('points', latest.key))!;
      tx.put('branches', { ...branch, hash: '损坏' });
      tx.put('points', damage === '校验和错误' ? { ...point, hash: '损坏' } : { ...point, events: point.events - 1 });
    });
    let requests = 0;
    const owner = new GameService(db, { ...hooks, lock: (name) => { requests += 1; return hooks.lock(name); } });
    try {
      const fixed = await owner.open(key, true);
      expect(fixed.recovered).toBe(true);
      expect(fixed.recoveryReason).toBe('存档校验和不符');
      expect(fixed.world.month).toBe(0);
      expect(requests).toBe(1);
      expect(await code(service.open(key))).toBe('ALREADY_OPEN');
    } finally {
      owner.close();
    }
    expect((await service.open(key)).world.month).toBe(0);
  });

  it('主存档损坏时报错，并能从恢复点修复', async () => {
    const opened = (await service.create(base))!;
    await service.advance({ months: 5, interrupts: [], expectedBranch: opened.branch.key });
    service.close();
    await db.run('readwrite', async (tx) => {
      const record = (await tx.get('branches', opened.branch.key))!;
      tx.put('branches', { ...record, world: { ...record.world, month: 999 } });
    });
    expect(await code(service.open(opened.branch.key))).toBe('CORRUPT');
    const fixed = await service.repair(opened.branch.key);
    expect(fixed.recovered).toBe(true);
    expect(fixed.world.month).toBe(0);
  });

  it.each(['分支', '时间线'])('删除当前%s的确认已过期时保留会话，重新确认成功后才释放锁', async (kind) => {
    const { branch: root } = (await service.create(base))!;
    const leaf = kind === '分支' ? (await service.branch(null, '叶', root.key)).branch : root;
    const current = kind === '分支' ? leaf.key : root.key;
    const other = new GameService(await Database.open(factory), hooks);
    const version = async (): Promise<string> => {
      const [listed] = await service.list();
      return kind === '分支'
        ? listed.branches.find((item) => item.key === leaf.key)!.deletionVersion
        : listed.deletionVersion;
    };
    const remove = (confirmed: string) => kind === '分支'
      ? service.deleteBranch(leaf.key, confirmed)
      : service.deleteTimeline(leaf.timeline, confirmed);
    const stale = await version();
    await service.snapshot('确认后新增', current);
    expect(await code(remove(stale))).toBe(kind === '分支' ? 'BRANCH_CHANGED' : 'TIMELINE_CHANGED');
    expect(await code(other.open(leaf.key))).toBe('ALREADY_OPEN');
    expect((await service.snapshot('继续保存', current)).map((point) => point.name)).toEqual(['继续保存', '确认后新增']);
    await remove(await version());
    if (kind === '分支') {
      expect((await service.list()).map((item) => item.branches.map((branch) => branch.key))).toEqual([[root.key]]);
      expect(await code(service.points())).toBe('NOT_OPEN');
      expect(await code(other.open(leaf.key))).toBe('NOT_FOUND');
      expect(await code(other.open(root.key))).toBe('ok');
    } else {
      expect(await service.list()).toEqual([]);
      expect(await code(service.points())).toBe('NOT_OPEN');
      expect(await code(other.open(root.key))).toBe('NOT_FOUND');
    }
  });

  it('删除整条时间线会清空它的时间线、全部分支与历史记录', async () => {
    const opened = (await service.create(base))!;
    await service.advance({ months: 5, interrupts: [], expectedBranch: opened.branch.key });
    await service.deleteTimeline(opened.branch.timeline);
    expect(await service.list()).toEqual([]);
    expect(await db.run('readonly', (tx) => tx.keys('timelines'))).toEqual([]);
    expect(await db.run('readonly', (tx) => tx.keys('branches'))).toEqual([]);
    expect(await db.run('readonly', (tx) => tx.keys('chunks'))).toEqual([]);
    expect(await db.run('readonly', (tx) => tx.keys('points'))).toEqual([]);
  });

  it('删除分支前核对目标的进度、名称和存档点，其他分支的变化不影响确认', async () => {
    const main = (await service.create(base))!.branch;
    const leaf = (await service.branch(null, '叶子', main.key)).branch;
    await service.open(main.key);
    const other = new GameService(await Database.open(factory), hooks);
    const target = async () => (await service.list())[0].branches.find((branch) => branch.key === leaf.key)!;
    const change = async (work: () => Promise<unknown>) => {
      const shown = await target();
      await other.open(leaf.key);
      expect(await code(service.deleteBranch(leaf.key, shown.deletionVersion))).toBe('ALREADY_OPEN');
      await work();
      other.close();
      const before = await readState(db);
      expect(await code(service.deleteBranch(leaf.key, shown.deletionVersion))).toBe('BRANCH_CHANGED');
      expect(await readState(db)).toEqual(before);
    };
    await change(() => other.snapshot('刚刚保存', leaf.key));
    expect((await target()).pointCount).toBe(1);
    await change(() => other.advance({ months: 1, interrupts: [], expectedBranch: leaf.key }));
    await change(() => other.rename('branch', leaf.key, '新名字'));
    const latest = await target();
    await service.snapshot('另一条的快照', main.key);
    await service.deleteBranch(leaf.key, latest.deletionVersion);
    expect((await service.list())[0].branches.map((item) => item.key)).toEqual([main.key]);
    expect((await service.points()).map((item) => item.name)).toEqual(['另一条的快照']);
    expect((await readState(db)).points.some((point) => point.branch === leaf.key)).toBe(false);
  });

  it('菜单打开后新增存档点、分支、推进或改名都要重新确认删除', async () => {
    const opened = (await service.create(base))!;
    const key = opened.branch.timeline;
    const menu = new GameService(await Database.open(factory), hooks);
    const change = async (work: () => Promise<unknown>) => {
      const [shown] = await menu.list();
      await work();
      service.close();
      const before = await readState(db);
      expect(await code(menu.deleteTimeline(key, shown.deletionVersion))).toBe('TIMELINE_CHANGED');
      expect(await readState(db)).toEqual(before);
      await service.open(opened.branch.key);
    };
    await change(() => service.snapshot('新快照', opened.branch.key));
    await change(() => service.branch(null, '新分支', opened.branch.key));
    await change(() => service.advance({ months: 1, interrupts: [], expectedBranch: opened.branch.key }));
    await change(() => service.rename('branch', opened.branch.key, '改名分支'));
    await change(() => service.rename('timeline', key, '改名世界'));
    service.close();
    const [latest] = await menu.list();
    await menu.deleteTimeline(key, latest.deletionVersion);
    expect(await menu.list()).toEqual([]);
  });

  it('删除时间线时任一分支被占用，整条时间线的分支、历史和存档点都保留', async () => {
    const opened = (await service.create(base))!;
    const timeline = opened.branch.timeline;
    await service.advance({ months: 5, interrupts: [], expectedBranch: opened.branch.key });
    await service.snapshot('主快照', opened.branch.key);
    const second = await service.branch(null, '第二条', opened.branch.key);
    await service.advance({ months: 2, interrupts: [], expectedBranch: second.branch.key });
    await service.snapshot('第二条的快照', second.branch.key);
    const third = await service.branch(null, '第三条', second.branch.key);
    await service.advance({ months: 1, interrupts: [], expectedBranch: third.branch.key });
    await service.snapshot('第三条的快照', third.branch.key);
    const before = await service.list();
    expect(before[0].branches).toHaveLength(3);
    const keys = before[0].branches.map((item) => item.key);
    const chunks = await db.run('readonly', (tx) => tx.keys('chunks'));
    const points = await db.run('readonly', (tx) => tx.keys('points'));
    expect(points.length).toBeGreaterThanOrEqual(3);
    const other = new GameService(await Database.open(factory), hooks);
    await other.open(second.branch.key);
    expect(await code(service.deleteTimeline(timeline))).toBe('ALREADY_OPEN');
    expect(await service.list()).toEqual(before);
    expect(await db.run('readonly', (tx) => tx.keys('chunks'))).toEqual(chunks);
    expect(await db.run('readonly', (tx) => tx.keys('points'))).toEqual(points);
    other.close();
    expect(await code(other.open(third.branch.key))).toBe('ALREADY_OPEN');
    await service.snapshot('删除失败后保存', third.branch.key);
    const reopened = await service.open(third.branch.key);
    expect(reopened.events).toHaveLength(before[0].branches.find((item) => item.key === third.branch.key)!.events);
    expect(keys).toHaveLength(3);
  });

  it('删除时间线一次清掉它的全部分支、历史和存档点，不影响其他时间线', async () => {
    const first = (await service.create(base))!;
    const timeline = first.branch.timeline;
    await service.advance({ months: 4, interrupts: [], expectedBranch: first.branch.key });
    await service.snapshot('第一条', first.branch.key);
    const firstBranch = await service.branch(null, '分支', first.branch.key);
    await service.advance({ months: 2, interrupts: [], expectedBranch: firstBranch.branch.key });
    await service.snapshot('分支快照', firstBranch.branch.key);
    const second = (await service.create({ ...base, name: '另一条时间线', seed: 'other' }))!;
    const other = second.branch.timeline;
    await service.advance({ months: 3, interrupts: [], expectedBranch: second.branch.key });
    await service.snapshot('另一条', second.branch.key);
    const otherBranch = await service.branch(null, '另一分支', second.branch.key);
    await service.advance({ months: 1, interrupts: [], expectedBranch: otherBranch.branch.key });
    const listed = await service.list();
    const firstKeys = listed.find((item) => item.key === timeline)!.branches.map((item) => item.key);
    const otherKeys = listed.find((item) => item.key === other)!.branches.map((item) => item.key);
    expect(firstKeys).toHaveLength(2);
    expect(otherKeys).toHaveLength(2);
    await service.deleteTimeline(timeline);
    const left = await service.list();
    expect(left.map((item) => item.key)).toEqual([other]);
    expect(left[0].branches.map((item) => item.key).sort()).toEqual([...otherKeys].sort());
    const branchKeys = (await db.run('readonly', (tx) => tx.keys('branches'))) as string[];
    expect(branchKeys.sort()).toEqual([...otherKeys].sort());
    const chunkBranches = ((await db.run('readonly', (tx) => tx.keys('chunks'))) as [string, number][]).map(([key]) => key);
    expect(chunkBranches.some((key) => firstKeys.includes(key))).toBe(false);
    expect(new Set(chunkBranches)).toEqual(new Set(otherKeys));
    const pointBranches = (await db.run('readonly', (tx) => tx.all('points'))).map((item) => item.branch);
    expect(pointBranches.some((key) => firstKeys.includes(key))).toBe(false);
    expect(pointBranches).toContain(second.branch.key);
    expect(await db.run('readonly', (tx) => tx.keys('timelines'))).toEqual([other]);
  });

  it('删除时间线时有新分支加入就整次拒绝，可以重试', async () => {
    const opened = (await service.create(base))!;
    const timeline = opened.branch.timeline;
    await service.advance({ months: 3, interrupts: [], expectedBranch: opened.branch.key });
    await service.snapshot('开始', opened.branch.key);
    const added = await service.branch(null, '原有分支', opened.branch.key);
    await service.advance({ months: 2, interrupts: [], expectedBranch: added.branch.key });
    service.close();
    const keys = (await service.list())[0].branches.map((item) => item.key);
    const chunks = await db.run('readonly', (tx) => tx.keys('chunks'));
    const points = await db.run('readonly', (tx) => tx.keys('points'));
    const joined = `${timeline}/joined`;
    let injected = false;
    const racing = new GameService(db, {
      ...hooks,
      lock: async (name) => {
        const unlock = await hooks.lock(name);
        if (unlock !== null && !injected) {
          injected = true;
          await db.run('readwrite', async (tx) => {
            const source = (await tx.get('branches', keys[0]))!;
            tx.put('branches', { ...source, key: joined, name: '新加入的分支', created: source.created + 100, updated: source.updated });
          });
        }
        return unlock;
      },
    });
    expect(await code(racing.deleteTimeline(timeline))).toBe('TIMELINE_CHANGED');
    expect((await racing.list())[0].branches.map((item) => item.key).sort()).toEqual([...keys, joined].sort());
    expect(await db.run('readonly', (tx) => tx.keys('chunks'))).toEqual(chunks);
    expect(await db.run('readonly', (tx) => tx.keys('points'))).toEqual(points);
    await racing.deleteTimeline(timeline);
    expect(await racing.list()).toEqual([]);
    expect(await db.run('readonly', (tx) => tx.keys('branches'))).toEqual([]);
    expect(await db.run('readonly', (tx) => tx.keys('chunks'))).toEqual([]);
    expect(await db.run('readonly', (tx) => tx.keys('points'))).toEqual([]);
    expect(await db.run('readonly', (tx) => tx.keys('timelines'))).toEqual([]);
  });

  it('删除时间线时整条删除或全部保留，不影响其他时间线（属性测试）', async () => {
    const opened = (await service.create(base))!;
    const raw = (await db.run('readonly', (tx) => tx.get('branches', opened.branch.key)))!;
    // 只留主角与关系为空的世界，避免每轮生成几十份完整世界拖慢属性测试；删除逻辑不读世界内容。
    const templateWorld = { ...raw.world, people: raw.world.people.filter((person) => person.id === raw.world.player.id), relations: {} };
    const template: BranchRecord = { ...raw, world: templateWorld, hash: hashOf(templateWorld) };
    service.close();
    db.close();
    const TARGET = 'target';
    const OTHER = 'other';
    await fc.assert(fc.asyncProperty(deleteCase, async (input) => {
      const targetKeys = branchKeys(TARGET, input.branches);
      const otherKeys = branchKeys(OTHER, input.otherBranches);
      const joinedKey = `${TARGET}/joined`;
      const subsetKeys = [...targetKeys, joinedKey];
      const fresh = await Database.open(new IDBFactory());
      const locked = new Set<string>();
      const baseLock: Hooks['lock'] = (name) => {
        if (locked.has(name)) return Promise.resolve(null);
        locked.add(name);
        return Promise.resolve(() => void locked.delete(name));
      };
      let joinInsert: (() => Promise<void>) | null = null;
      const runHooks: Hooks = {
        now: () => (clock += 1),
        newId: () => `id${(ids += 1)}`,
        clock: () => 0,
        pause: () => Promise.resolve(),
        lock: async (name) => {
          const unlock = await baseLock(name);
          if (unlock !== null && joinInsert !== null) {
            const insert = joinInsert;
            joinInsert = null;
            await insert();
          }
          return unlock;
        },
      };
      const racing = new GameService(fresh, runHooks);
      const held: (() => void)[] = [];
      try {
        await fresh.run('readwrite', async (tx) => {
          tx.put('timelines', { key: TARGET, name: '目标时间线', created: 10 });
          tx.put('timelines', { key: OTHER, name: '其他时间线', created: 11 });
          targetKeys.forEach((key, index) => writeRecord(tx, template, TARGET, key, index, input.chunks[index], input.points[index], 100 + index));
          otherKeys.forEach((key, index) => writeRecord(tx, template, OTHER, key, index, input.otherChunks[index], input.otherPoints[index], 200 + index));
        });
        if (input.mode === 'joining') {
          joinInsert = () => fresh.run('readwrite', async (tx) => {
            writeRecord(tx, template, TARGET, joinedKey, input.branches, 1, 1, 9000);
          });
        }
        if (input.mode === 'occupied') {
          for (const index of [...new Set(input.occupied)].sort((a, b) => a - b)) {
            const unlock = await baseLock(`shinobi:${targetKeys[index]}`);
            if (unlock !== null) held.push(unlock);
          }
        }
        const before = await readState(fresh);
        const beforeTarget = pickTimeline(before, TARGET, subsetKeys);
        const beforeOther = pickTimeline(before, OTHER, otherKeys);
        const outcome = await code(racing.deleteTimeline(TARGET));
        const after = await readState(fresh);
        expect(pickTimeline(after, OTHER, otherKeys)).toEqual(beforeOther);
        if (input.mode === 'occupied') {
          expect(outcome).toBe('ALREADY_OPEN');
          expect(pickTimeline(after, TARGET, subsetKeys)).toEqual(beforeTarget);
        } else if (input.mode === 'joining') {
          expect(outcome).toBe('TIMELINE_CHANGED');
          expect(joinInsert).toBeNull();
          const target = pickTimeline(after, TARGET, subsetKeys);
          expect(target.timelines).toEqual(beforeTarget.timelines);
          expect(target.branches.filter((item) => targetKeys.includes(item.key))).toEqual(beforeTarget.branches);
          expect(target.chunks.filter((item) => targetKeys.includes(item.key[0]))).toEqual(beforeTarget.chunks);
          expect(target.points.filter((item) => targetKeys.includes(item.branch))).toEqual(beforeTarget.points);
          expect(target.branches.filter((item) => item.key === joinedKey)).toHaveLength(1);
          expect(target.chunks.filter((item) => item.key[0] === joinedKey)).toHaveLength(1);
          expect(target.points.filter((item) => item.branch === joinedKey)).toHaveLength(1);
          expect(await code(racing.deleteTimeline(TARGET))).toBe('ok');
          const retried = await readState(fresh);
          expect(pickTimeline(retried, TARGET, subsetKeys)).toEqual(EMPTY_TIMELINE);
          expect(pickTimeline(retried, OTHER, otherKeys)).toEqual(beforeOther);
        } else {
          expect(outcome).toBe('ok');
          expect(pickTimeline(after, TARGET, subsetKeys)).toEqual(EMPTY_TIMELINE);
        }
      } finally {
        for (const unlock of held) unlock();
        fresh.close();
      }
    }), { numRuns: 100, seed: 20261229 });
  });

  it('事务中途失败时整体回滚', async () => {
    await service.create(base);
    await expect(db.run('readwrite', (tx) => {
      tx.del('branches', 'x');
      tx.put('sets', { key: 'partial', name: '半成品', mods: [] });
      return Promise.reject(new Error('中断'));
    })).rejects.toThrow('中断');
    expect(await service.listSets()).toEqual([]);
  });
});

describe('分享文件', () => {
  it('备份保留当前分支名与历史，导入时另建世界，不带入其他分支或存档点', async () => {
    const main = (await service.create(base))!;
    const branch = await service.branch(null, '山路', main.branch.key);
    await service.rename('branch', branch.branch.key, '北方／远行');
    await service.snapshot('出发前', branch.branch.key);
    const restored = await service.importWorld(await service.exportWorld(false));
    expect(restored.branch.name).toBe('北方／远行');
    expect(restored.branch.timeline).not.toBe(main.branch.timeline);
    expect(restored.branch.from).toBeNull();
    expect(restored.events).toEqual(branch.events);
    expect(await service.points()).toEqual([]);
    const list = await service.list();
    expect(list.find((item) => item.key === restored.branch.timeline)?.branches).toHaveLength(1);
    expect(list.find((item) => item.key === main.branch.timeline)?.branches.map((item) => item.name)).toEqual(['主线', '北方／远行']);
  });

  it('往事记满的人也能导出再导入', async () => {
    const { world, events } = (await service.create(base))!;
    const full = structuredClone(world);
    const def = LIFE.find((item) => item.cast === null && item.options.some((option) => option.echo === undefined))!;
    const option = def.options.find((item) => item.echo === undefined)!.id;
    full.people[full.player.id!].life = Array.from({ length: MAX_MARKS }, () => ({ event: def.id, option, month: full.month, other: null, from: null, about: null, echo: null }));
    const opened = await service.importWorld(await encodeWorld('记满', full, events, [], false));
    expect(hashOf(opened.world)).toBe(hashOf(full));
    expect(opened.branch.name).toBe('主线'); // 旧文件没有分支名
  });

  it('长程世界符合结构定义，导出再导入得到相同世界', async () => {
    const created = (await service.create({ ...base, start: 240 }))!;
    let world = (await service.advance({ months: 60, interrupts: [], expectedBranch: created.branch.key })).world;
    const parsed = worldSchema.safeParse(world);
    expect(parsed.error?.issues ?? []).toEqual([]);
    const file = await service.exportWorld(true);
    world = structuredClone(world);
    const other = new GameService(await Database.open(new IDBFactory()), hooks);
    const opened = await other.importWorld(file);
    expect(canonical(opened.world)).toBe(canonical(world));
    expect(opened.events.length).toBeGreaterThan(100);
  });

  it('人物信念只允许规范编号，其他主题的主体仍是各自的标识', () => {
    const { world } = createWorld(createContent(), base)!;
    const belief: Belief = { topic: 'alive', subject: '0', value: 'no', confidence: 6000, source: 'witness', learned: -1 };
    world.people[1].beliefs = [belief];
    for (const subject of ['-1', '1.5', '01', '', ' 1', '1e0', '0x1', String(world.people.length)]) {
      belief.subject = subject;
      expect(danglingPeople(world), subject).toBe(true);
    }
    belief.subject = '0';
    expect(danglingPeople(world)).toBe(false);
    belief.topic = 'office';
    belief.subject = world.settlements[0].id;
    expect(danglingPeople(world)).toBe(false);
    belief.source = world.people.length;
    expect(danglingPeople(world)).toBe(true);
  });

  it('导入时拒绝无效消息引用，原有进度、随机状态和存档列表不变', async () => {
    const opened = (await service.create(base))!;
    const before = await service.list();
    const hash = hashOf(opened.world);
    const world = structuredClone(opened.world);
    const location: Belief = { topic: 'location', subject: '0', value: world.provinces[0], confidence: 8000, source: 0, learned: 0 };
    for (const patch of [{ subject: '-1' }, { subject: '1.5' }, { source: world.people.length }, { value: 'missing' }, { value: world.realms[0].id }]) {
      world.people[1].beliefs = [{ ...location, ...patch }];
      const file = await encodeWorld('无效消息', world, opened.events, [], false);
      expect(await code(service.importWorld(file)), JSON.stringify(patch)).toBe('CORRUPT');
    }
    expect(await service.list()).toEqual(before);
    expect(hashOf((await decodeWorld(await service.exportWorld(false), new Map())).world)).toBe(hash);
    expect((await service.advance({ months: 1, interrupts: [], expectedBranch: opened.branch.key })).months).toBe(1);
  });

  it('打开本地存档也要检查消息引用，不能只信校验和', async () => {
    const { branch, world } = (await service.create(base))!;
    const original = hashOf(world);
    await service.advance({ months: 1, interrupts: [], expectedBranch: branch.key });
    service.close();
    await db.run('readwrite', async (tx) => {
      const record = (await tx.get('branches', branch.key))!;
      record.world.people[1].beliefs = [{ topic: 'alive', subject: '0', value: 'no', confidence: 6000, source: -1, learned: 0 }];
      tx.put('branches', { ...record, hash: hashOf(record.world) });
    });
    expect(await code(service.open(branch.key))).toBe('CORRUPT');
    const fixed = await service.repair(branch.key);
    expect(fixed.recovered).toBe(true);
    expect(hashOf(fixed.world)).toBe(original);
  });

  it('五国地图上合法的过时传闻可重载和续推，不按真实位置改写', async () => {
    const opened = (await service.create({ ...base, map: 'five', scale: 'small' }))!;
    const world = structuredClone(opened.world);
    const value = world.provinces.find((id) => id !== world.people[0].loc && !BASE.provinces.some((province) => province.id === id))!;
    const rumor: Belief = { topic: 'location', subject: '0', value, confidence: 4000, source: 0, learned: -2 };
    world.people[1].beliefs = [rumor];
    const loaded = await service.importWorld(await encodeWorld('旧闻', world, opened.events, [], false));
    expect(loaded.world.people[1].beliefs).toEqual([rumor]);
    expect((await service.advance({ months: 1, interrupts: [], expectedBranch: loaded.branch.key })).months).toBe(1);
  });

  it('拒绝损坏、篡改与错误引用的文件', async () => {
    await service.create(base);
    const file = await service.exportWorld(true);
    const edit = (change: (body: { world: Record<string, unknown>; hash: string; events: unknown[] }) => void): Uint8Array => {
      const body = JSON.parse(gunzipSync(file).toString()) as { world: Record<string, unknown>; hash: string; events: unknown[] };
      change(body);
      return new Uint8Array(gzipSync(JSON.stringify(body)));
    };
    const rehash = (world: Record<string, unknown>) => hashOf(world);
    expect(await code(service.importWorld(bytes('不是文件')))).toBe('FILE_INVALID');
    expect(await code(service.importWorld(file.slice(0, 100)))).toBe('FILE_INVALID');
    expect(await code(service.importWorld(edit((body) => { body.world.month = 5; })))).toBe('HASH_MISMATCH');
    expect(await code(service.importWorld(edit((body) => { body.world.extra = 5; body.hash = rehash(body.world); })))).toBe('FILE_INVALID');
    expect(await code(service.importWorld(edit((body) => { body.world.engine = '9.0.0'; body.hash = rehash(body.world); })))).toBe('ENGINE_MISMATCH');
    expect(await code(service.importWorld(edit((body) => { (body.world.player as { id: number }).id = 5000; body.hash = rehash(body.world); })))).toBe('CORRUPT');
    expect(await code(service.importWorld(edit((body) => { (body.world.settlements as { stock: { coins: number } }[])[0].stock.coins += 100; body.hash = rehash(body.world); })))).toBe('CORRUPT');
    expect(await code(service.importWorld(edit((body) => { body.events.reverse(); })))).toMatch(/CORRUPT|ok/);
    expect(await code(service.importWorld(new Uint8Array(17 * 1024 * 1024)))).toBe('FILE_TOO_LARGE');
  });

  it('旧版引擎的世界升级后继续，历史不变', async () => {
    // 旧世界里没有由内容写成的地方与家族，所以另造一个没有它们的，换进导出的文件里。
    await service.create({ ...base, start: 60 });
    const swapped = JSON.parse(gunzipSync(await service.exportWorld(true)).toString()) as { world: unknown; events: unknown; hash: string };
    const older = createWorld(createContent(BASE, NO_MODS, { ...ADDITIONS, places: [], clans: [] }), { seed: base.seed, start: 60, scenario: null })!;
    const opened = await service.importWorld(new Uint8Array(gzipSync(JSON.stringify({ ...swapped, world: older.world, events: older.events, hash: hashOf(older.world) }))));
    const { key } = opened.branch;
    const file = await service.exportWorld(true);
    // 去掉新增的字段，还原成旧版写下的样子。
    // 旧世界里没有由内容写成的制度、学问与契约。
    const plain = (world: Record<string, unknown>): Record<string, unknown> => {
      const { blueprints: _blueprints, provinces: _provinces, ...rest } = world as Record<string, unknown> & { institutions: { blueprint: string }[]; knowledge: { id: string }[]; research: { knowledge: string }[]; pacts: { kind: string }[] };
      return { ...rest, institutions: rest.institutions.filter((item) => !item.blueprint.startsWith('b-')), knowledge: rest.knowledge.filter((item) => !item.id.startsWith('k-')), research: rest.research.filter((item) => !item.knowledge.startsWith('k-')), pacts: rest.pacts.filter((item) => !item.kind.startsWith('o-')) };
    };
    const age = (world: Record<string, unknown>): Record<string, unknown> => {
      const { crossroads: _roads, ...rest } = plain(world);
      return { ...rest, engine: '1.0.0', people: (world.people as Record<string, unknown>[]).map(({ renown: _renown, life: _life, ...person }) => person) };
    };
    const old = age(opened.world as unknown as Record<string, unknown>);
    expect(worldSchema.safeParse(old).success).toBe(false);
    service.close();
    await db.run('readwrite', async (tx) => {
      const record = (await tx.get('branches', key))!;
      tx.put('branches', { ...record, world: old as unknown as typeof record.world, hash: hashOf(old) });
    });
    const again = await service.open(key);
    expect(again.world.engine).toBe(ENGINE_VERSION);
    expect(again.world.people.every((person) => person.renown === 0 && person.life.length === 0)).toBe(true);
    expect(again.events).toEqual(opened.events);
    expect((await service.advance({ months: 24, interrupts: [], expectedBranch: key })).months).toBeGreaterThan(0);
    // 推进前的自动恢复点也能退回去。
    const [point] = await service.points();
    expect((await service.rewind(point.key, key)).world.month).toBe(60);

    const body = JSON.parse(gunzipSync(file).toString()) as { world: Record<string, unknown>; hash: string };
    body.world = age(body.world);
    const pack = (): Uint8Array => new Uint8Array(gzipSync(JSON.stringify(body)));
    expect(await code(service.importWorld(pack()))).toBe('HASH_MISMATCH');
    body.hash = hashOf(body.world);
    expect((await service.importWorld(pack())).world.crossroads).toEqual([]);

    // 之后的版本只缺连环故事，或只缺退隐过的人；已有的故事进度不能清掉。
    for (const engine of ['1.1.0', '1.2.0', '1.3.0', '1.4.0', '1.5.0', '1.6.0', '1.7.0', '1.8.0', '1.9.0', '1.10.0']) {
      const from = (version: string): boolean => Number(engine.split('.')[1]) >= Number(version.split('.')[1]);
      const newer = JSON.parse(gunzipSync(file).toString()) as { world: Record<string, unknown>; hash: string };
      // 1.10.0 起列出能办哪些制度，升级时要留着。
      newer.world = { ...plain(newer.world), engine, ...(from('1.10.0') ? { blueprints: BASE.blueprints.map((item) => item.id) } : {}) };
      const marks = (newer.world.people as { life: { about?: unknown }[] }[]).flatMap((person) => person.life);
      // 1.9.0 起记得往事说的是哪一样，升级时要留着。
      if (from('1.9.0')) for (const mark of marks) mark.about = mark === marks[0] ? 't01' : null;
      else for (const mark of [...marks, ...newer.world.crossroads as { about?: unknown }[]]) delete mark.about;
      if (!from('1.5.0')) delete (newer.world.player as { former?: unknown }).former;
      if (from('1.4.0')) newer.world.told = [{ story: 'late-letter', person: 0, month: 2, end: null }];
      newer.hash = hashOf(newer.world);
      const { world } = await service.importWorld(new Uint8Array(gzipSync(JSON.stringify(newer))));
      expect(world.engine).toBe(ENGINE_VERSION);
      expect(world.player.former).toEqual([]);
      expect(world.people.flatMap((person) => person.life).filter((mark) => mark.about !== null)).toHaveLength(from('1.9.0') ? 1 : 0);
      expect(world.blueprints).toEqual(['granary', 'workshop', 'academy', 'archive', 'garrison', 'council']);
      expect(world.provinces).toEqual(BASE.provinces.map((item) => item.id));
      expect(world.told).toHaveLength(from('1.4.0') ? 1 : 0);
    }
  });

  it('压缩炸弹在解压途中被截断', async () => {
    const bomb = new Uint8Array(gzipSync(Buffer.alloc(80 * 1024 * 1024)));
    expect(bomb.length).toBeLessThan(200_000);
    expect(await code(service.importWorld(bomb))).toBe('FILE_TOO_LARGE');
  });
});

describe('模组管理', () => {
  const mod = pack(draft('mod-rain', { definitions: [rule()], manifest: { permissions: ['change-health'] } }));

  it('同名组合必须确认当前内容，过期的确认不能覆盖或重建组合', async () => {
    const { key } = await service.installMod(bytes(text(mod)));
    const other = (await service.installMod(bytes(text(pack(draft('mod-sun')))))).key;
    const [original] = await service.saveSet('  ', [key]);
    expect(original.name).toBe('模组组合');
    expect(await code(service.saveSet(' 模组组合 ', [other]))).toBe('SET_CHANGED');
    expect(await service.listSets()).toEqual([original]);
    const [updated] = await service.saveSet('', [other], original);
    expect(updated).toEqual({ ...original, mods: [other] });
    expect(await code(service.saveSet('', [key], original))).toBe('SET_CHANGED');
    expect(await service.listSets()).toEqual([updated]);
    await service.deleteSet(original.key);
    expect(await code(service.saveSet('', [key], updated))).toBe('SET_CHANGED');
    expect(await service.listSets()).toEqual([]);
  });

  it('安装、建世界、使用中不可删除', async () => {
    const { key, already } = await service.installMod(bytes(text(mod)));
    expect(already).toBe(false);
    expect((await service.installMod(bytes(text(mod)))).already).toBe(true);
    expect((await service.checkSet([key])).order).toHaveLength(1);
    const opened = (await service.create({ ...base, mods: [key] }))!;
    expect(opened.world.mods).toEqual([{ id: 'mod-rain', version: '1.0.0', hash: mod.contentHash }]);
    expect(await code(service.removeMod(key))).toBe('MOD_IN_USE');
    await service.deleteTimeline(opened.branch.timeline);
    expect(await code(service.removeMod(key))).toBe('ok');
  });

  it('不内嵌模组的分享文件：缺少时说明缺什么，内嵌时自动安装', async () => {
    const { key } = await service.installMod(bytes(text(mod)));
    await service.create({ ...base, mods: [key] });
    const [bare, full] = [await service.exportWorld(false), await service.exportWorld(true)];
    const other = new GameService(await Database.open(new IDBFactory()), hooks);
    expect(await code(other.importWorld(bare))).toBe('MISSING_MODS');
    expect(await code(other.importWorld(full))).toBe('ok');
    expect(await other.listMods()).toHaveLength(1);

    // 缺包被拒绝时零写入；装回同一个包后，同一份文件直接导入成功，时间线恰好加一。
    const fresh = new GameService(await Database.open(new IDBFactory()), hooks);
    const [beforeList, beforeMods] = [await fresh.list(), await fresh.listMods()];
    expect(beforeList).toEqual([]);
    expect(beforeMods).toEqual([]);
    expect(await code(fresh.importWorld(bare))).toBe('MISSING_MODS');
    expect(await fresh.list()).toEqual(beforeList);
    expect(await fresh.listMods()).toEqual(beforeMods);
    await fresh.installMod(bytes(text(mod)));
    expect(await code(fresh.importWorld(bare))).toBe('ok');
    expect(await fresh.list()).toHaveLength(beforeList.length + 1);
  });

  it('创建世界的前史可以中止，不留下时间线，再次创建与同步推演一致', async () => {
    let tick = 0;
    let stop = true;
    const slow = new GameService(db, { ...hooks, clock: () => (tick += 100), pause: async () => { if (stop) slow.cancel(); } });
    const options = { ...base, start: 60 };
    const seen: number[] = [];
    expect(await slow.create(options, (done) => seen.push(done))).toBeNull();
    expect(seen).toEqual([1]);
    expect(await slow.list()).toEqual([]);
    stop = false;
    const opened = (await slow.create(options))!;
    const direct = createWorld(createContent(), options)!;
    expect(opened.world).toEqual(direct.world);
    expect(opened.events).toEqual(direct.events);
    expect(opened.world.startMonth).toBe(60);
    expect(opened.world.month).toBe(60);
    expect(opened.events[0].month).toBe(0);
    expect(opened.events.at(-1)!.month).toBe(60);
    expect(opened.events.map((event) => event.id)).toEqual(opened.events.map((_, index) => index));
    const zero = (await slow.create(base))!;
    expect(zero.world.startMonth).toBe(0);
    expect(zero.world.month).toBe(0);
    expect(zero.events).toHaveLength(1);
  });

  it('试运行的进度包括前史，前史与正式推演都可以中止并重试', async () => {
    const work = draft('mod-trial', { definitions: [
      { type: 'scenario', id: 'later', title: '五年后', intro: '', seed: null, start: 60, clan: null,
        objectives: [{ id: 'first', label: '开局', when: { month_index: { op: 'gte', value: 61 } } }] },
    ] });
    let tick = 0;
    let stopAt = 1;
    let current = 0;
    const slow = new GameService(db, { ...hooks, clock: () => (tick += 100), pause: async () => { if (current === stopAt) slow.cancel(); } });
    const run = () => slow.tryDraft(work, 3, (done, total) => {
      expect(total).toBe(63);
      current = done;
    });
    expect(await run()).toBeNull();
    expect(current).toBe(1);
    stopAt = 61;
    expect(await run()).toBeNull();
    expect(current).toBe(61);
    stopAt = -1;
    expect(await run()).toMatchObject({ months: 3, objectives: [61] });
    expect(current).toBe(63);
    expect(await slow.list()).toEqual([]);
  });

  it('草稿可保存、试运行与导出', async () => {
    const work = draft('mod-draft', { definitions: [rule()] });
    await service.saveDraft('d1', work);
    expect((await service.listDrafts())[0].draft).toEqual(work);
    const exported = await service.exportDraft(work);
    expect(exported.mod.manifest.permissions).toEqual(['change-health']);
    expect((await service.installMod(bytes(exported.text))).key).toContain('mod-draft@1.0.0');
    expect((await service.tryDraft(work, 12))?.months).toBe(12);
  });
});

describe('亲自打', () => {
  it('打到一半存下来，重开后接着打完', async () => {
    const opened = (await service.create(base))!;
    const world = opened.world;
    const me = world.people[world.player.id!];
    const foe = world.people.find((person) => person.id !== me.id && person.died === null && person.loc === me.loc && person.captive === null && world.month - person.born >= 216 && person.vitality >= 200)!;
    const started = await service.command({ type: 'fight', mode: 'sparring', objective: 'defeat', allies: [], enemies: [foe.id] }, opened.branch.key, true);
    if ('code' in started) throw new Error(started.code);
    expect(started.duel?.round).toBe(1);
    expect(await code(service.advance({ months: 1, interrupts: [], expectedBranch: opened.branch.key }))).toBe('DUEL_PENDING');
    service.close();
    await service.open(opened.branch.key);
    expect(service.duel()?.round).toBe(1);
    const done = await service.choose({ move: 'auto', technique: null, target: null, stance: 'free', focus: null }, opened.branch.key);
    expect(done.duel).toBeUndefined();
    expect(done.world.player.duel).toBeUndefined();
    expect(done.events.some((event) => event.type === 'combat')).toBe(true);
    expect(service.duel()).toBeNull();
  });
});
