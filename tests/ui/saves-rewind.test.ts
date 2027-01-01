import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterAll, expect, it, vi } from 'vitest';
import fc from 'fast-check';
import { Database, type BranchRecord, type PointRecord, type Tx } from '../../src/store/db';
import { GameService, type Hooks } from '../../src/store/service';
import { hashOf } from '../../src/engine/util';
import type { RewindRequest, RewindUi } from '../../src/ui/pages/saves';

const storage = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => void storage.set(key, String(value)),
  removeItem: (key: string) => void storage.delete(key),
  clear: () => storage.clear(),
  key: (index: number) => [...storage.keys()][index] ?? null,
  get length() { return storage.size; },
});
afterAll(() => vi.unstubAllGlobals());

const store = await import('../../src/ui/store');
const saves = await import('../../src/ui/pages/saves');

const prefKeys = (branch: string) => ({
  plan: `shinobi-practice:${branch}`,
  news: `shinobi-news:${branch}`,
  watched: `shinobi-watched:${branch}`,
});

const seedPrefs = (branch: string): void => {
  storage.clear();
  const keys = prefKeys(branch);
  storage.set(keys.plan, JSON.stringify({ skill: 'taijutsu' }));
  storage.set(keys.news, JSON.stringify({ id: null, read: ['event-0'] }));
  storage.set(keys.watched, '0');
};
const prefsSnapshot = (): [string, string][] => [...storage.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
const resetStore = (): void => {
  store.set({ screen: 'menu', page: 'home', game: null, busy: null, notice: null, person: null, report: null, focus: null, duel: null });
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

interface Ctx {
  database: Database;
  service: GameService;
  key: string;
  timeline: string;
  writes: () => number;
  run: <T>(mode: IDBTransactionMode, work: (tx: Tx) => Promise<T>) => Promise<T>;
  inject: (handler: ((mode: IDBTransactionMode, work: (tx: Tx) => Promise<unknown>) => Promise<unknown>) | null) => void;
}

const openWorld = async (): Promise<Ctx> => {
  const database = await Database.open(new IDBFactory());
  const service = new GameService(database, makeHooks());
  let writes = 0;
  let pending: ((mode: IDBTransactionMode, work: (tx: Tx) => Promise<unknown>) => Promise<unknown>) | null = null;
  const original = database.run.bind(database) as unknown as Ctx['run'];
  const wrap = (mode: IDBTransactionMode, work: (tx: Tx) => Promise<unknown>): Promise<unknown> => {
    if (mode === 'readwrite') writes += 1;
    if (pending !== null && mode === 'readwrite') {
      const handler = pending;
      pending = null;
      return handler(mode, work);
    }
    return original(mode, work);
  };
  database.run = wrap as unknown as Database['run'];
  const opened = (await service.create({ name: '回退世界', seed: 'rewind', start: 0, scenario: null, mods: [] }))!;
  return {
    database, service, key: opened.branch.key, timeline: opened.branch.timeline,
    writes: () => writes,
    run: original,
    inject: (handler) => { pending = handler; },
  };
};

const readBranch = (database: Database, key: string): Promise<BranchRecord> =>
  database.run('readonly', async (tx) => (await tx.get('branches', key))!);
const readPoint = (database: Database, key: string): Promise<PointRecord | undefined> =>
  database.run('readonly', (tx) => tx.get('points', key));

interface RewindCase {
  preMonths: number;
  extraLater: boolean;
  ops: number;
  mode: 'lostBefore' | 'abort' | 'lostAfterCommit' | 'staleLater';
}

const rewindCase: fc.Arbitrary<RewindCase> = fc.record({
  preMonths: fc.integer({ min: 0, max: 2 }),
  extraLater: fc.boolean(),
  ops: fc.integer({ min: 0, max: 2 }),
  mode: fc.constantFrom('lostBefore' as const, 'abort' as const, 'lostAfterCommit' as const, 'staleLater' as const),
});

interface RunSetup {
  ctx: Ctx;
  target: PointRecord;
  targetInfo: { key: string; events: number; month: number; hash: string };
  request: RewindRequest;
  api: Parameters<typeof saves.rewindFromPoint>[0];
}

const prepare = async (input: RewindCase): Promise<RunSetup> => {
  const ctx = await openWorld();
  for (let i = 0; i < input.preMonths; i += 1) await ctx.service.advance({ months: 1, interrupts: [], expectedBranch: ctx.key });
  await ctx.service.snapshot('目标', ctx.key);
  if (input.extraLater) {
    await ctx.service.advance({ months: 1, interrupts: [], expectedBranch: ctx.key });
    await ctx.service.snapshot('后续', ctx.key);
  }
  for (let i = 0; i < input.ops; i += 1) await ctx.service.command({ type: 'setWilling', willing: i % 2 === 0 }, ctx.key);
  const points = await ctx.service.points();
  const target = points.find((point) => point.name === '目标')!;
  const targetRecord = (await readPoint(ctx.database, target.key))!;
  const later = points.filter((point) => point.events > target.events).map((point) => point.key);
  const request: RewindRequest = { key: target.key, later, branchKey: ctx.key, timelineKey: ctx.timeline };
  const api = {
    rewind: (key: string, expectedBranch: string, confirmed?: readonly string[]) => {
      if (input.mode === 'lostBefore') return Promise.reject(new Error('后台线程中断了，请重试。'));
      if (input.mode === 'staleLater') return ctx.service.rewind(key, expectedBranch, [...(confirmed ?? []), 'ghost-point']);
      if (input.mode === 'abort') {
        ctx.inject((mode, work) => ctx.run(mode, async (tx) => {
          await work(tx);
          throw new Error('保存被中止');
        }));
      }
      if (input.mode === 'lostAfterCommit') {
        ctx.inject((mode, work) => ctx.run(mode, work).then((value) => {
          if (mode === 'readwrite') throw new Error('回退回执丢失');
          return value;
        }));
      }
      return ctx.service.rewind(key, expectedBranch, confirmed);
    },
    points: () => ctx.service.points(),
    list: () => ctx.service.list(),
    open: (key: string, recover?: boolean) => ctx.service.open(key, recover),
  };
  return {
    ctx,
    target: targetRecord,
    targetInfo: { key: targetRecord.key, events: targetRecord.events, month: targetRecord.world.month, hash: targetRecord.hash },
    request,
    api,
  };
};

const expectAtTarget = async (database: Database, key: string, target: PointRecord): Promise<void> => {
  const branch = await readBranch(database, key);
  expect(branch.world.month).toBe(target.world.month);
  expect(branch.events).toBe(target.events);
  expect(hashOf(branch.world)).toBe(target.hash);
  expect(branch.hash).toBe(target.hash);
};

it('同月同事件条数不同世界且回执丢失：不误报已回到目标，保留错误与偏好', async () => {
  resetStore();
  const { ctx, target, request, api } = await prepare({ preMonths: 0, extraLater: false, ops: 1, mode: 'lostBefore' });
  try {
    const current = await readBranch(ctx.database, ctx.key);
    expect(current.world.month).toBe(target.world.month);
    expect(current.events).toBe(target.events);
    expect(hashOf(current.world)).not.toBe(target.hash);
    seedPrefs(ctx.key);
    const before = prefsSnapshot();
    const beforeWrites = ctx.writes();
    const ui: RewindUi = {};
    const result = await store.attempt('回到过去', () => saves.rewindFromPoint(api, request, ui));
    expect(result).toBeUndefined();
    expect(store.getState().notice?.kind).toBe('bad');
    expect(store.getState().notice?.text).toContain('未收到回退回执');
    expect(prefsSnapshot()).toEqual(before);
    expect(ctx.writes()).toBe(beforeWrites);
    const after = await readBranch(ctx.database, ctx.key);
    expect(hashOf(after.world)).toBe(hashOf(current.world));
    expect(hashOf(after.world)).not.toBe(target.hash);
  } finally {
    ctx.service.close();
    ctx.database.close();
  }
});

it('事务中止：写入整体回滚，不报成功、不清偏好、不截断历史', async () => {
  resetStore();
  const { ctx, target, request, api } = await prepare({ preMonths: 0, extraLater: false, ops: 1, mode: 'abort' });
  try {
    const before = await readBranch(ctx.database, ctx.key);
    const pointsBefore = await ctx.database.run('readonly', async (tx) => await tx.all('points'));
    seedPrefs(ctx.key);
    const prefsBefore = prefsSnapshot();
    const writesBefore = ctx.writes();
    const result = await store.attempt('回到过去', () => saves.rewindFromPoint(api, request, {}));
    expect(result).toBeUndefined();
    expect(store.getState().notice?.kind).toBe('bad');
    expect(store.getState().notice?.text).toContain('未收到回退回执');
    expect(prefsSnapshot()).toEqual(prefsBefore);
    expect(ctx.writes()).toBe(writesBefore + 1);
    const after = await readBranch(ctx.database, ctx.key);
    expect(after.world).toEqual(before.world);
    expect(hashOf(after.world)).toBe(hashOf(before.world));
    expect(after.events).toBe(before.events);
    expect(hashOf(after.world)).not.toBe(target.hash);
    expect(await ctx.database.run('readonly', async (tx) => await tx.all('points'))).toEqual(pointsBefore);
  } finally {
    ctx.service.close();
    ctx.database.close();
  }
});

it('已提交后又被丢回：只读重开核对到真实目标状态才报成功并清偏好，不重放写入', async () => {
  resetStore();
  const { ctx, target, request, api } = await prepare({ preMonths: 1, extraLater: true, ops: 1, mode: 'lostAfterCommit' });
  try {
    seedPrefs(ctx.key);
    const writesBefore = ctx.writes();
    const result = await store.attempt('回到过去', () => saves.rewindFromPoint(api, request, {}));
    expect(result).toBeDefined();
    expect(result).toMatchObject({ outcome: 'reverted', verified: true });
    expect(store.getState().notice?.kind).toBe('ok');
    expect(store.getState().notice?.text).toBe('未收到回退回执，重新读取核实：已回到所选存档点。');
    expect(store.getState().screen).toBe('game');
    expect(store.getState().game?.branch.key).toBe(ctx.key);
    const keys = prefKeys(ctx.key);
    expect(storage.has(keys.plan)).toBe(false);
    expect(storage.has(keys.news)).toBe(false);
    expect(storage.has(keys.watched)).toBe(false);
    await expectAtTarget(ctx.database, ctx.key, target);
    expect(ctx.writes()).toBe(writesBefore + 1);
  } finally {
    ctx.service.close();
    ctx.database.close();
  }
});

it('明确拒绝（后续存档点已变动）保留原错误与偏好，不重放写入', async () => {
  resetStore();
  const { ctx, request, api } = await prepare({ preMonths: 0, extraLater: false, ops: 1, mode: 'staleLater' });
  try {
    seedPrefs(ctx.key);
    const before = prefsSnapshot();
    const writesBefore = ctx.writes();
    let openedCalls = 0;
    const watched = { ...api, open: (key: string, recover?: boolean) => { openedCalls += 1; return api.open(key, recover); } };
    const result = await store.attempt('回到过去', () => saves.rewindFromPoint(watched, request, {}));
    expect(result).toBeUndefined();
    expect(store.getState().notice?.kind).toBe('bad');
    expect(store.getState().notice?.text).toBe('后续存档点已变动，未回退。请核对列表后重新确认。');
    expect(prefsSnapshot()).toEqual(before);
    expect(ctx.writes()).toBe(writesBefore + 1);
    expect(openedCalls).toBe(0);
  } finally {
    ctx.service.close();
    ctx.database.close();
  }
});

it('任意场景：凡报告已回到目标则重开分支的月、事件数与校验和等于目标点，拒绝路径不清偏好（属性测试）', async () => {
  await fc.assert(fc.asyncProperty(rewindCase, async (input) => {
    resetStore();
    const { ctx, targetInfo, request, api } = await prepare(input);
    try {
      seedPrefs(ctx.key);
      const prefsBefore = prefsSnapshot();
      const writesBefore = ctx.writes();
      const result = await store.attempt('回到过去', () => saves.rewindFromPoint(api, request, {}));
      const after = await readBranch(ctx.database, ctx.key);
      const writesUsed = ctx.writes() - writesBefore;
      expect(writesUsed).toBeLessThanOrEqual(1);
      if (input.mode === 'staleLater') expect(result).toBeUndefined();
      const reverted = result !== undefined && result.outcome === 'reverted';
      const notice = store.getState().notice;
      const reported = (notice?.kind === 'ok' && notice.text === '未收到回退回执，重新读取核实：已回到所选存档点。');
      if (reverted || reported) {
        expect(after.world.month).toBe(targetInfo.month);
        expect(after.events).toBe(targetInfo.events);
        expect(hashOf(after.world)).toBe(targetInfo.hash);
        expect(after.hash).toBe(targetInfo.hash);
      } else {
        expect(prefsSnapshot()).toEqual(prefsBefore);
      }
      if (reverted) {
        expect(after.world.month).toBe(targetInfo.month);
        expect(after.events).toBe(targetInfo.events);
        expect(hashOf(after.world)).toBe(targetInfo.hash);
      }
      if (input.mode === 'lostAfterCommit') {
        expect(result).toMatchObject({ outcome: 'reverted', verified: true });
      }
      if (input.mode === 'lostBefore' || input.mode === 'abort' || input.mode === 'staleLater') {
        expect(writesUsed).toBe(input.mode === 'lostBefore' ? 0 : 1);
      }
    } finally {
      ctx.service.close();
      ctx.database.close();
    }
  }), { numRuns: 24, seed: 20270103 });
});
