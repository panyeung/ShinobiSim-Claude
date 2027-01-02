import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterAll, expect, it, vi } from 'vitest';
import fc from 'fast-check';
import { Database, type BranchRecord, type ChunkRecord, type PointRecord } from '../../src/store/db';
import { GameService, type Hooks } from '../../src/store/service';
import type { Method, Reply, Request } from '../../src/worker/protocol';
import { RemoteError } from '../../src/worker/protocol';
import { hashOf } from '../../src/engine/util';
import type { Game } from '../../src/ui/store';
import type { SavesSnapshot, SavesView } from '../../src/ui/pages/saves';

class Locks {
  private readonly held = new Set<string>();
  names(): string[] {
    return [...this.held].sort();
  }
  request(name: string): Promise<(() => void) | null> {
    if (this.held.has(name)) return Promise.resolve(null);
    this.held.add(name);
    let released = false;
    return Promise.resolve(() => {
      if (released) return;
      released = true;
      this.held.delete(name);
    });
  }
}

let currentFactory = new IDBFactory();
let currentLocks = new Locks();
let clock = 0;
let ids = 0;

const hooksFor = (locks: Locks): Hooks => ({
  now: () => (clock += 1),
  newId: () => `id${(ids += 1)}`,
  clock: () => 0,
  pause: () => Promise.resolve(),
  lock: (name) => locks.request(name),
});

interface HeldReply {
  id: number;
  worker: StubWorker;
  method: Method;
  release: () => void;
}

interface HoldSlot {
  method: Method;
  resolve: (held: HeldReply) => void;
}

const armedHolds: HoldSlot[] = [];
const holdNext = (method: Method): Promise<HeldReply> => new Promise((resolve) => {
  armedHolds.push({ method, resolve });
});

const workers: StubWorker[] = [];

class StubWorker {
  onmessage: ((event: MessageEvent<Reply>) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  onmessageerror: ((event: MessageEvent) => void) | null = null;
  readonly posted: Request[] = [];
  dead = false;
  private cleaned = false;
  private pendingCrash: { method: Method; kind: 'error' | 'messageerror' } | null = null;
  private ready: Promise<{ db: Database; service: GameService }> | null = null;
  private queue: Promise<void> = Promise.resolve();
  private readonly factory: IDBFactory;
  private readonly locks: Locks;

  constructor() {
    this.factory = currentFactory;
    this.locks = currentLocks;
    workers.push(this);
  }

  armCrash(method: Method, kind: 'error' | 'messageerror'): void {
    this.pendingCrash = { method, kind };
  }

  postMessage(message: Request): void {
    this.posted.push(message);
    if (message.method === 'cancel') {
      void this.dispatch(message);
      return;
    }
    // 与 worker.ts 一样，除取消外串行执行。
    this.queue = this.queue.then(() => this.dispatch(message), () => this.dispatch(message));
  }

  private open(): Promise<{ db: Database; service: GameService }> {
    if (this.ready === null) {
      this.ready = Database.open(this.factory).then((db) => ({ db, service: new GameService(db, hooksFor(this.locks)) }));
    }
    return this.ready;
  }

  private deliver(message: Request, reply: Reply): void {
    if (this.dead) return;
    const index = armedHolds.findIndex((slot) => slot.method === message.method);
    if (index >= 0) {
      const [slot] = armedHolds.splice(index, 1);
      const cloned = structuredClone(reply);
      slot.resolve({
        id: message.id, worker: this, method: message.method,
        release: () => {
          if (this.dead) return;
          this.onmessage?.({ data: structuredClone(cloned) } as MessageEvent<Reply>);
        },
      });
      return;
    }
    this.onmessage?.({ data: structuredClone(reply) } as MessageEvent<Reply>);
  }

  private async dispatch(request: Request): Promise<void> {
    const { service } = await this.open();
    if (this.dead) return;
    if (this.pendingCrash !== null && this.pendingCrash.method === request.method) {
      const { kind } = this.pendingCrash;
      this.pendingCrash = null;
      this.crash(kind);
      return;
    }
    try {
      const call = (service as unknown as Record<string, (...args: unknown[]) => unknown>)[request.method];
      const result = await call.apply(service, request.args);
      this.deliver(request, { id: request.id, result });
    } catch (error) {
      const known = error as { code?: unknown; at?: unknown; message?: unknown };
      this.deliver(request, {
        id: request.id,
        error: { code: typeof known.code === 'string' ? known.code : 'ERROR', at: typeof known.at === 'string' ? known.at : '', message: error instanceof Error ? error.message : String(error) },
      });
    }
  }

  crash(kind: 'error' | 'messageerror'): void {
    if (this.dead) return;
    if (kind === 'error') this.onerror?.(new Error('worker crashed') as unknown as ErrorEvent);
    else this.onmessageerror?.({} as MessageEvent);
    if (!this.dead) this.terminate();
  }

  terminate(): void {
    this.dead = true;
    if (this.cleaned) return;
    this.cleaned = true;
    void this.ready?.then(({ db, service }) => {
      service.close();
      db.close();
    }).catch(() => undefined);
  }
}

vi.stubGlobal('Worker', StubWorker);

const originalRun = Database.prototype.run;
let dbWrites = 0;
Database.prototype.run = function (this: Database, mode, work) {
  if (mode === 'readwrite') dbWrites += 1;
  return originalRun.call(this, mode, work);
} as typeof originalRun;

afterAll(() => {
  for (const worker of workers) worker.crash('error');
  Database.prototype.run = originalRun;
  vi.unstubAllGlobals();
});

const store = await import('../../src/ui/store');
const saves = await import('../../src/ui/pages/saves');

const reset = (): void => {
  for (const worker of workers) if (!worker.dead) worker.crash('error');
  workers.length = 0;
  armedHolds.length = 0;
  currentFactory = new IDBFactory();
  currentLocks = new Locks();
  dbWrites = 0;
  store.set({ screen: 'menu', page: 'home', game: null, busy: null, notice: null, person: null, report: null, focus: null, duel: null });
  store.set({ prefs: { ...store.getState().prefs, manual: false, interrupts: [] } });
};

const readDb = async (): Promise<Database> => Database.open(currentFactory);
const branchRecord = async (key: string): Promise<BranchRecord | undefined> => {
  const db = await readDb();
  try { return await db.run('readonly', (tx) => tx.get('branches', key)); } finally { db.close(); }
};
const branchRows = async (key: string): Promise<{ branch: BranchRecord | undefined; chunks: ChunkRecord[]; points: PointRecord[] }> => {
  const db = await readDb();
  try {
    return await db.run('readonly', async (tx) => ({
      branch: await tx.get('branches', key),
      chunks: (await tx.all('chunks')).filter((chunk) => chunk.key[0] === key),
      points: (await tx.all('points')).filter((point) => point.branch === key),
    }));
  } finally { db.close(); }
};
const allStores = async () => {
  const db = await readDb();
  try {
    return await db.run('readonly', async (tx) => ({
      timelines: await tx.all('timelines'), branches: await tx.all('branches'), chunks: await tx.all('chunks'),
      points: await tx.all('points'), mods: await tx.all('mods'), sets: await tx.all('sets'), drafts: await tx.all('drafts'),
    }));
  } finally { db.close(); }
};
const updateBranch = async (key: string, change: (record: BranchRecord) => void): Promise<void> => {
  const db = await readDb();
  try {
    await db.run('readwrite', async (tx) => {
      const record = (await tx.get('branches', key))!;
      change(record);
      tx.put('branches', record);
    });
  } finally { db.close(); }
};

interface WorldSetup {
  keyA: string;
  keyB: string;
  timeline: string;
  source: Game;
}

const setupAB = async (input: { months: number; snaps: number }): Promise<WorldSetup> => {
  const created = (await store.service.create({ name: '交错世界', seed: 'interleave', start: 0, scenario: null, mods: [] }))!;
  const keyA = created.branch.key;
  const timeline = created.branch.timeline;
  await store.service.command({ type: 'selectStart', person: created.world.player.id! }, keyA);
  for (let i = 0; i < input.snaps; i += 1) await store.service.snapshot(`A快照${i}`, keyA);
  const b = await store.service.branch(null, 'B', keyA);
  const keyB = b.branch.key;
  for (let i = 0; i < input.months; i += 1) await store.service.advance({ months: 1, interrupts: [], expectedBranch: keyB });
  for (let i = 0; i < input.snaps; i += 1) await store.service.snapshot(`B快照${i}`, keyB);
  const openedA = await store.service.open(keyA);
  store.enter(openedA, 'saves');
  return { keyA, keyB, timeline, source: store.getState().game! };
};

interface PageView {
  view: SavesView;
  applied: { snapshot: SavesSnapshot; whileBusy: boolean }[];
  failures: string[];
  failure: string | null;
}

const makeView = (): PageView => {
  const page: PageView = { view: null as unknown as SavesView, applied: [], failures: [], failure: null };
  page.view = saves.createSavesView({
    apply: (snapshot) => {
      page.applied.push({ snapshot, whileBusy: store.getState().busy !== null });
      page.failure = null;
    },
    fail: (message) => {
      page.failure = message;
      if (message !== null) page.failures.push(message);
    },
  });
  return page;
};

const openRequests = (worker: StubWorker): string[] => worker.posted
  .filter((request) => request.method === 'open')
  .map((request) => String(request.args[0]));

it('切换 B 回包被扣住时重试 A 与其它操作都不发包不写入；释放后只 B 进一月，A 完整不变', async () => {
  reset();
  const { keyA, keyB, source } = await setupAB({ months: 1, snaps: 2 });
  const page = makeView();
  await page.view.load(source);
  expect(page.applied).toHaveLength(1);
  const listedBefore = page.applied[0].snapshot;
  expect(listedBefore.points.every((point) => point.branch === keyA)).toBe(true);
  expect(listedBefore.timeline?.branches.map((branch) => branch.key).sort()).toEqual([keyA, keyB].sort());
  // 先读到 B 的旧列表，再让读取崩溃，保留 A 来源与旧列表。
  const crashed = workers.at(-1)!;
  crashed.armCrash('points', 'error');
  await page.view.refresh(source);
  expect(page.failure).toBe('后台线程中断了，请重试。');
  expect(page.applied).toHaveLength(1);
  await Promise.resolve();
  const aBefore = await branchRows(keyA);
  const bBefore = (await branchRows(keyB)).branch!;

  const opened = holdNext('open');
  const switching = store.openBranch(keyB, source);
  const held = await opened;
  const worker = held.worker;
  expect(worker.posted.filter((request) => request.method === 'open').map((request) => request.args[0])).toEqual([keyB]);
  expect(store.getState().busy).not.toBeNull();
  const postedBefore = worker.posted.length;
  const writesBefore = dbWrites;
  const retry = await page.view.retry(source);
  expect(retry).toEqual({ status: 'busy' });
  const advance = store.advance(1);
  const switchAgain = store.openBranch(keyA, source);
  const retryAgain = await page.view.retry(source);
  expect(retryAgain).toEqual({ status: 'busy' });
  await Promise.resolve();
  await Promise.resolve();
  expect(worker.posted.length).toBe(postedBefore);
  expect(dbWrites).toBe(writesBefore);
  expect(store.getState().busy).not.toBeNull();
  expect(store.getState().game).toBe(source);
  expect(worker.posted.some((request) => request.method === 'open' && request.args[0] === keyA)).toBe(false);
  held.release();
  expect(await switching).toBe(true);
  await advance;
  await switchAgain;
  expect(store.getState().busy).toBeNull();
  expect(store.getState().game?.branch.key).toBe(keyB);
  expect(openRequests(worker)).not.toContain(keyA);

  // 旧 A 来源的界面操作过期，不再发 open(A) 或打开旧分支。
  const lateRetry = await page.view.retry(source);
  expect(lateRetry).toEqual({ status: 'stale' });
  expect(openRequests(worker)).not.toContain(keyA);
  expect(worker.posted.length).toBe(postedBefore);

  // 检查前不用 open 修现场：只看当前会话、锁与库。
  await store.advance(1);
  const game = store.getState().game!;
  const recordB = (await branchRecord(keyB))!;
  const pointsB = await store.service.points();
  const expectedPoints = (await branchRows(keyB)).points
    .map(({ world: _world, ...rest }) => rest)
    .sort((a, b) => b.created - a.created || b.month - a.month);
  expect(store.getState().busy).toBeNull();
  expect(game.branch.key).toBe(keyB);
  expect(game.world.month).toBe(bBefore.world.month + 1);
  expect(recordB.world.month).toBe(bBefore.world.month + 1);
  expect(hashOf(game.world)).toBe(recordB.hash);
  expect(game.events).toHaveLength(recordB.events);
  expect(pointsB).toEqual(expectedPoints);
  expect(pointsB.some((point) => point.kind === 'recovery')).toBe(true);
  expect(await branchRows(keyA)).toEqual(aBefore);
  expect(currentLocks.names()).toEqual([`shinobi:${keyB}`]);
});

it('反向分别扣住重试 open、points、list：忙时零竞争包零写入，释放后显式推进一次只提交并应用一次', async () => {
  for (const holdMethod of ['open', 'points', 'list'] as const) {
    reset();
    const { keyA, keyB, source } = await setupAB({ months: 0, snaps: 1 });
    const page = makeView();
    await page.view.load(source);
    const aBefore = await branchRows(keyA);
    const bBefore = await branchRows(keyB);
    const heldPromise = holdNext(holdMethod);
    const retrying = page.view.retry(source);
    const held = await heldPromise;
    const worker = held.worker;
    expect(store.getState().busy).not.toBeNull();
    expect(page.applied).toHaveLength(1);
    if (holdMethod === 'open') expect(store.getState().game).toBe(source);
    else expect(store.getState().game).not.toBe(source);
    const postedBefore = worker.posted.length;
    const writesBefore = dbWrites;
    const competing = await Promise.all([
      store.advance(1),
      store.openBranch(keyB, source),
      page.view.retry(source),
      store.act({ type: 'setWilling', willing: true }),
    ]);
    expect(competing[1]).toBe(false);
    expect(competing[2]).toEqual({ status: 'busy' });
    expect(competing[3]).toBe(false);
    expect(worker.posted.length).toBe(postedBefore);
    expect(dbWrites).toBe(writesBefore);
    expect(store.getState().busy).not.toBeNull();
    held.release();
    const outcome = await retrying;
    await Promise.all([Promise.resolve(competing[0]), Promise.resolve(competing[1])]);
    expect(store.getState().busy).toBeNull();
    expect(outcome).toMatchObject({ status: 'loaded' });
    expect(page.applied).toHaveLength(2);
    expect(page.applied[1].whileBusy).toBe(true);
    expect(page.applied[1].snapshot.points.every((point) => point.branch === keyA)).toBe(true);
    expect(store.getState().game?.branch.key).toBe(keyA);
    expect(await branchRows(keyA)).toEqual(aBefore);
    expect(await branchRows(keyB)).toEqual(bBefore);

    const beforeAdvance = (await branchRecord(keyA))!;
    const writesBeforeAdvance = dbWrites;
    await store.advance(1);
    const afterAdvance = (await branchRecord(keyA))!;
    const game = store.getState().game!;
    expect(store.getState().busy).toBeNull();
    expect(dbWrites - writesBeforeAdvance).toBeGreaterThan(0);
    expect(afterAdvance.world.month).toBe(beforeAdvance.world.month + 1);
    expect(afterAdvance.events).toBeGreaterThan(beforeAdvance.events);
    expect(game.world.month).toBe(afterAdvance.world.month);
    expect(hashOf(game.world)).toBe(afterAdvance.hash);
    expect(game.events).toHaveLength(afterAdvance.events);
    expect(store.getState().report?.months).toBe(1);
  }
});

it('已落盘推进终包被扣住时重试不得插入或替换界面，释放后界面、月份、事件与报告和落盘相符', async () => {
  reset();
  const { keyA, source } = await setupAB({ months: 0, snaps: 1 });
  const page = makeView();
  const before = (await branchRecord(keyA))!;
  const heldPromise = holdNext('advance');
  const advancing = store.advance(1);
  const held = await heldPromise;
  const worker = held.worker;
  expect((await branchRecord(keyA))!.world.month).toBe(before.world.month + 1);
  expect(store.getState().game).toBe(source);
  expect(store.getState().busy).not.toBeNull();
  const postedBefore = worker.posted.length;
  const retry = await page.view.retry(source);
  expect(retry).toEqual({ status: 'busy' });
  expect(worker.posted.length).toBe(postedBefore);
  expect(store.getState().game).toBe(source);
  expect(page.applied).toHaveLength(0);
  held.release();
  await advancing;
  expect(store.getState().busy).toBeNull();
  const persisted = (await branchRecord(keyA))!;
  const game = store.getState().game!;
  expect(game).not.toBe(source);
  expect(game.branch.key).toBe(keyA);
  expect(game.world.month).toBe(persisted.world.month);
  expect(hashOf(game.world)).toBe(persisted.hash);
  expect(game.events).toHaveLength(persisted.events);
  expect(store.getState().report?.months).toBe(1);
  expect(store.getState().report?.world).toEqual(game.world);
  expect(page.applied).toHaveLength(0);
});

it('同键重开旧来源失效；过期的只读成功与失败都不更新页面', async () => {
  reset();
  const { keyA, keyB, source } = await setupAB({ months: 0, snaps: 1 });
  const page = makeView();
  await page.view.load(source);
  expect(page.applied).toHaveLength(1);
  const worker = workers.at(-1)!;
  expect(await store.openBranch(keyA)).toBe(true);
  const reopened = store.getState().game!;
  expect(reopened).not.toBe(source);
  expect(reopened.branch.key).toBe(keyA);
  const openedBefore = openRequests(worker).length;
  const stale = await page.view.retry(source);
  expect(stale).toEqual({ status: 'stale' });
  expect(openRequests(worker).length).toBe(openedBefore);
  const postedBeforeLoad = worker.posted.length;
  await page.view.load(source);
  expect(worker.posted.length).toBe(postedBeforeLoad);
  expect(page.applied).toHaveLength(1);

  // 过期的只读成功：读取期间来源切到 B，旧结果不应用。
  const heldSuccess = holdNext('points');
  const loadSuccess = page.view.refresh(reopened);
  const held1 = await heldSuccess;
  expect(await store.openBranch(keyB, reopened)).toBe(true);
  held1.release();
  await loadSuccess;
  expect(page.applied).toHaveLength(1);
  const switches = openRequests(worker).length;

  // 过期的只读失败：读取期间来源切到 A，旧错误不显示。
  await store.openBranch(keyA);
  const currentA = store.getState().game!;
  await store.service.close();
  const heldError = holdNext('points');
  const loadError = page.view.refresh(currentA);
  const held2 = await heldError;
  expect(await store.openBranch(keyB, currentA)).toBe(true);
  held2.release();
  await loadError;
  expect(page.failures).toHaveLength(0);
  expect(page.failure).toBeNull();
  expect(openRequests(worker).length).toBeGreaterThan(switches);
});

it('重试打开成功后页面卸载：全局会话仍同步，页面不再更新', async () => {
  reset();
  const { keyA, source } = await setupAB({ months: 0, snaps: 1 });
  const page = makeView();
  const heldPromise = holdNext('open');
  const retrying = page.view.retry(source);
  const held = await heldPromise;
  page.view.unmount();
  held.release();
  const outcome = await retrying;
  expect(store.getState().busy).toBeNull();
  expect(outcome).toMatchObject({ status: 'loaded' });
  expect(store.getState().game).not.toBe(source);
  expect(store.getState().game?.branch.key).toBe(keyA);
  expect(hashOf(store.getState().game!.world)).toBe((await branchRecord(keyA))!.hash);
  expect(page.applied).toHaveLength(0);
  expect(page.failures).toHaveLength(0);
});

it('重试失败保留原列表与中文原因、保留 ALREADY_OPEN，且损坏档不自动恢复', async () => {
  reset();
  {
    const { keyA, source } = await setupAB({ months: 0, snaps: 1 });
    const page = makeView();
    await page.view.load(source);
    expect(page.applied).toHaveLength(1);
    const original = page.applied[0].snapshot;
    await store.service.close();
    const other = new GameService(await Database.open(currentFactory), hooksFor(currentLocks));
    await other.open(keyA);
    try {
      const before = await allStores();
      const outcome = await page.view.retry(source);
      expect(outcome).toMatchObject({ status: 'failed', message: '这个世界正在另一个标签页中打开' });
      if (outcome.status !== 'failed') throw new Error('需要失败结果');
      expect(outcome.error).toBeInstanceOf(RemoteError);
      expect((outcome.error as RemoteError).code).toBe('ALREADY_OPEN');
      expect(store.getState().busy).toBeNull();
      expect(page.failure).toBe('这个世界正在另一个标签页中打开');
      expect(page.applied).toHaveLength(1);
      expect(page.applied[0].snapshot).toBe(original);
      expect(await allStores()).toEqual(before);
    } finally {
      other.close();
    }
  }
  reset();
  {
    const { keyA, source } = await setupAB({ months: 0, snaps: 1 });
    const page = makeView();
    await page.view.load(source);
    const original = page.applied[0].snapshot;
    await updateBranch(keyA, (record) => {
      record.hash = '损坏';
    });
    const before = await allStores();
    const outcome = await page.view.retry(source);
    expect(outcome).toMatchObject({ status: 'failed' });
    if (outcome.status !== 'failed') throw new Error('需要失败结果');
    expect(outcome.error).toBeInstanceOf(RemoteError);
    expect((outcome.error as RemoteError).code).toBe('CORRUPT');
    expect(outcome.message).toMatch(/[\u4e00-\u9fff]/);
    expect(store.getState().busy).toBeNull();
    expect(page.failure).toBe(outcome.message);
    expect(page.applied[0].snapshot).toBe(original);
    expect(await allStores()).toEqual(before);
    expect(currentLocks.names()).toEqual([`shinobi:${keyA}`]);
  }
});

it('重试读取遇 points 或 list 的 error/messageerror：保留原列表与中文原因，下一次重试恢复', async () => {
  for (const interrupt of ['points', 'list'] as const) {
    for (const kind of ['error', 'messageerror'] as const) {
      reset();
      const { keyA, source } = await setupAB({ months: 0, snaps: 1 });
      const page = makeView();
      await page.view.load(source);
      expect(page.applied).toHaveLength(1);
      const original = page.applied[0].snapshot;
      const worker = workers.at(-1)!;
      worker.armCrash(interrupt, kind);
      const outcome = await page.view.retry(source);
      expect(outcome).toMatchObject({ status: 'failed', message: '后台线程中断了，请重试。' });
      if (outcome.status !== 'failed') throw new Error('需要失败结果');
      expect(outcome.error).toBeInstanceOf(RemoteError);
      expect((outcome.error as RemoteError).code).toBe('WORKER_LOST');
      expect(store.getState().busy).toBeNull();
      expect(page.failure).toBe('后台线程中断了，请重试。');
      expect(page.applied).toHaveLength(1);
      expect(page.applied[0].snapshot).toBe(original);
      const synced = store.getState().game!;
      expect(synced.branch.key).toBe(keyA);
      expect(hashOf(synced.world)).toBe((await branchRecord(keyA))!.hash);
      const again = await page.view.retry(synced);
      expect(again).toMatchObject({ status: 'loaded' });
      expect(page.applied).toHaveLength(2);
      expect(page.failure).toBeNull();
      expect(page.applied[1].snapshot.points).toEqual(await store.service.points());
    }
  }
});

it('异常解锁：入口在失败后释放，下一次操作仍可受理', async () => {
  reset();
  const { keyA, source } = await setupAB({ months: 0, snaps: 1 });
  const page = makeView();
  expect(await store.openBranch('missing', source)).toBe(false);
  expect(store.getState().busy).toBeNull();
  expect(store.getState().notice?.kind).toBe('bad');
  expect(store.getState().game).toBe(source);
  const outcome = await page.view.retry(source);
  expect(outcome).toMatchObject({ status: 'loaded' });
  expect(store.getState().busy).toBeNull();
  expect(store.getState().game?.branch.key).toBe(keyA);
  expect(page.applied).toHaveLength(1);
});

it('推进失败后的只读重开也在原令牌内：重开期间互斥；无法确认同步时清除旧画面', async () => {
  reset();
  {
    const { keyA, keyB, source } = await setupAB({ months: 0, snaps: 1 });
    const page = makeView();
    const worker = workers.at(-1)!;
    worker.armCrash('advance', 'error');
    const opened = holdNext('open');
    const advancing = store.advance(1);
    const held = await opened;
    const nextWorker = held.worker;
    expect(nextWorker).not.toBe(worker);
    expect(store.getState().busy).not.toBeNull();
    expect(store.getState().game).toBe(source);
    const postedBefore = nextWorker.posted.length;
    const writesBefore = dbWrites;
    const competing = await Promise.all([
      page.view.retry(source),
      store.openBranch(keyB, source),
      store.advance(1),
      store.act({ type: 'setWilling', willing: true }),
    ]);
    expect(competing[0]).toEqual({ status: 'busy' });
    expect(competing[1]).toBe(false);
    expect(competing[3]).toBe(false);
    expect(nextWorker.posted.length).toBe(postedBefore);
    expect(dbWrites).toBe(writesBefore);
    held.release();
    await advancing;
    expect(store.getState().busy).toBeNull();
    const game = store.getState().game!;
    expect(game).not.toBe(source);
    expect(game.branch.key).toBe(keyA);
    expect(hashOf(game.world)).toBe((await branchRecord(keyA))!.hash);
    expect(store.getState().report).toBeNull();
    expect(store.getState().notice?.kind).toBe('bad');
    expect(store.getState().notice?.text).toContain('后台线程中断了，请重试。');
  }
  reset();
  {
    const { keyA } = await setupAB({ months: 0, snaps: 1 });
    const worker = workers.at(-1)!;
    worker.armCrash('advance', 'error');
    const db = await readDb();
    await db.run('readwrite', async (tx) => {
      const record = (await tx.get('branches', keyA))!;
      tx.del('branches', record.key);
    });
    db.close();
    await store.advance(1);
    expect(store.getState().busy).toBeNull();
    expect(store.getState().screen).toBe('menu');
    expect(store.getState().game).toBeNull();
    expect(store.getState().notice?.kind).toBe('bad');
    expect(store.getState().notice?.text).toContain('请重新打开存档后再试');
  }
});

interface RaceInput {
  first: 'switch' | 'retry' | 'advance';
  holdPick: 'open' | 'points' | 'list' | 'advance';
  interrupt: 'points' | 'list';
  fault: 'none' | 'error' | 'messageerror';
  months: number;
  snaps: number;
  compete: ('act' | 'advance' | 'retry' | 'switch')[];
}

const raceCase: fc.Arbitrary<RaceInput> = fc.record({
  first: fc.constantFrom<'switch' | 'retry' | 'advance'>('switch', 'retry', 'advance'),
  holdPick: fc.constantFrom<'open' | 'points' | 'list' | 'advance'>('open', 'points', 'list', 'advance'),
  interrupt: fc.constantFrom<'points' | 'list'>('points', 'list'),
  fault: fc.constantFrom<'none' | 'error' | 'messageerror'>('none', 'error', 'messageerror'),
  months: fc.integer({ min: 0, max: 2 }),
  snaps: fc.integer({ min: 0, max: 2 }),
  compete: fc.array(fc.constantFrom<'act' | 'advance' | 'retry' | 'switch'>('act', 'advance', 'retry', 'switch'), { minLength: 1, maxLength: 4 }),
});

it('任意先手、扣包点、读取故障与重复竞争序列：单一获准操作、忙时零竞争包、后续写一次收敛且非目标支不变（属性测试）', async () => {
  const seenFirst = new Set<RaceInput['first']>();
  const seenFault = new Set<string>();
  await fc.assert(fc.asyncProperty(raceCase, async (input) => {
    reset();
    seenFirst.add(input.first);
    if (input.first === 'retry' && input.fault !== 'none') seenFault.add(`${input.interrupt}-${input.fault}`);
    const { keyA, keyB, source } = await setupAB({ months: input.months, snaps: input.snaps });
    const page = makeView();
    await page.view.load(source);
    expect(page.applied).toHaveLength(1);
    const targetKey = input.first === 'switch' ? keyB : keyA;
    const nonTargetKey = input.first === 'switch' ? keyA : keyB;
    const nonTargetBefore = await branchRows(nonTargetKey);
    const targetBefore = (await branchRecord(targetKey))!;

    let holdMethod: Method;
    if (input.first === 'switch') {
      holdMethod = 'open';
    } else if (input.first === 'advance') {
      holdMethod = 'advance';
    } else {
      if (input.fault !== 'none') {
        workers.at(-1)!.armCrash(input.interrupt, input.fault);
        holdMethod = 'open';
      } else {
        holdMethod = input.holdPick === 'advance' ? 'open' : input.holdPick;
      }
    }
    const heldPromise = holdNext(holdMethod);
    let start: Promise<unknown>;
    if (input.first === 'switch') start = store.openBranch(keyB, source);
    else if (input.first === 'advance') start = store.advance(1);
    else start = page.view.retry(source);
    const held = await heldPromise;
    const poster = held.worker;
    expect(store.getState().busy).not.toBeNull();
    const postedBefore = poster.posted.length;
    const writesBefore = dbWrites;
    const busyRuns = await Promise.all(input.compete.map(async (op) => {
      if (op === 'act') return { op, result: await store.act({ type: 'setWilling', willing: true }) };
      if (op === 'advance') return { op, result: await store.advance(1) };
      if (op === 'retry') return { op, result: await page.view.retry(source) };
      return { op, result: await store.openBranch(keyB, source) };
    }));
    for (const run of busyRuns) {
      if (run.op === 'act') expect(run.result).toBe(false);
      if (run.op === 'advance') expect(run.result).toBeUndefined();
      if (run.op === 'retry') expect(run.result).toMatchObject({ status: 'busy' });
      if (run.op === 'switch') expect(run.result).toBe(false);
    }
    expect(poster.posted.length).toBe(postedBefore);
    expect(dbWrites).toBe(writesBefore);
    expect(store.getState().busy).not.toBeNull();

    held.release();
    const outcome = await start;
    expect(store.getState().busy).toBeNull();
    if (input.first === 'switch') {
      expect(outcome).toBe(true);
      expect(store.getState().game?.branch.key).toBe(keyB);
      const record = (await branchRecord(keyB))!;
      expect(hashOf(store.getState().game!.world)).toBe(record.hash);
    } else if (input.first === 'advance') {
      expect(store.getState().game?.branch.key).toBe(keyA);
      const record = (await branchRecord(keyA))!;
      expect(hashOf(store.getState().game!.world)).toBe(record.hash);
      expect(record.world.month).toBe(targetBefore.world.month + 1);
      expect(store.getState().report?.months).toBe(1);
    } else {
      if (input.fault !== 'none') {
        expect(outcome).toMatchObject({ status: 'failed', message: '后台线程中断了，请重试。' });
        expect(page.failure).toBe('后台线程中断了，请重试。');
        expect(page.applied).toHaveLength(1);
        expect(await store.openBranch(keyA)).toBe(true);
      } else {
        expect(outcome).toMatchObject({ status: 'loaded' });
        expect(page.applied).toHaveLength(2);
        expect(page.applied[1].whileBusy).toBe(true);
        expect(store.getState().game).toBe((outcome as { game: Game }).game);
      }
      expect(store.getState().game?.branch.key).toBe(keyA);
      const record = (await branchRecord(keyA))!;
      expect(hashOf(store.getState().game!.world)).toBe(record.hash);
    }

    const beforeWrite = (await branchRecord(targetKey))!;
    expect(await store.act({ type: 'setWilling', willing: true })).toBe(true);
    const afterWrite = (await branchRecord(targetKey))!;
    expect(afterWrite.world.revision).toBe(beforeWrite.world.revision + 1);
    expect(store.getState().game?.branch.key).toBe(targetKey);
    expect(hashOf(store.getState().game!.world)).toBe(afterWrite.hash);
    expect(store.getState().game!.events).toHaveLength(afterWrite.events);
    expect(await branchRows(nonTargetKey)).toEqual(nonTargetBefore);
  }), { numRuns: 12, seed: 20270106 });
  expect([...seenFirst].sort()).toEqual(['advance', 'retry', 'switch']);
  expect(seenFault.size).toBeGreaterThan(0);
});

interface RetrySetup {
  months: number;
  snaps: number;
  sibling: boolean;
}

const openForSaves = async (input: RetrySetup): Promise<{ key: string; timelineKey: string; opened: Awaited<ReturnType<typeof store.service.open>> }> => {
  const created = (await store.service.create({ name: '重试世界', seed: 'retry', start: 0, scenario: null, mods: [] }))!;
  const key = created.branch.key;
  const timelineKey = created.branch.timeline;
  await store.service.command({ type: 'selectStart', person: created.world.player.id! }, key);
  for (let i = 0; i < input.months; i += 1) await store.service.advance({ months: 1, interrupts: [], expectedBranch: key });
  for (let i = 0; i < input.snaps; i += 1) await store.service.snapshot(`快照${i}`, key);
  if (input.sibling) {
    await store.service.branch(null, '另一条', key);
    await store.service.open(key);
  }
  const opened = await store.service.open(key);
  store.enter(opened, 'saves');
  return { key, timelineKey, opened };
};

const interrupt = async (method: 'points' | 'list', kind: 'error' | 'messageerror'): Promise<void> => {
  const worker = workers.at(-1);
  if (worker === undefined) throw new Error('没有可用的 worker');
  worker.armCrash(method, kind);
  const call = (store.service as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>)[method];
  const outcome = await call().then(
    () => ({ status: 'resolved' as const }),
    (error: unknown) => ({ status: 'rejected' as const, error }),
  );
  expect(outcome.status).toBe('rejected');
  if (outcome.status !== 'rejected') return;
  expect(outcome.error).toBeInstanceOf(RemoteError);
  expect((outcome.error as RemoteError).code).toBe('WORKER_LOST');
  expect((outcome.error as RemoteError).message).toBe('后台线程中断了，请重试。');
};

it('worker 重启后另一处已提交新进度：按钮重试读取同步最新状态与最新 points', async () => {
  reset();
  const { key, timelineKey, opened } = await openForSaves({ months: 0, snaps: 1, sibling: false });
  const page = makeView();
  const source = store.getState().game!;
  await page.view.load(source);
  expect(page.applied).toHaveLength(1);
  await interrupt('points', 'error');
  const other = new GameService(await Database.open(currentFactory), hooksFor(currentLocks));
  let latest: { points: Awaited<ReturnType<GameService['points']>>; hash: string; events: number };
  try {
    await other.open(key);
    await other.advance({ months: 1, interrupts: [], expectedBranch: key });
    await other.snapshot('外部新增', key);
    const record = (await branchRecord(key))!;
    latest = { points: await other.points(), hash: record.hash, events: record.events };
  } finally {
    other.close();
  }
  expect(hashOf(opened.world)).not.toBe(latest.hash);
  const appliedBefore = page.applied.length;
  const writesBefore = dbWrites;
  const storesBefore = await allStores();
  // 不先 openBranch 重开现场，直接走按钮的重试入口。
  const outcome = await page.view.retry(store.getState().game!);
  expect(outcome.status).toBe('loaded');
  expect(page.applied).toHaveLength(appliedBefore + 1);
  expect(page.failure).toBeNull();
  const game = store.getState().game!;
  expect(game.branch.key).toBe(key);
  expect(game.branch.timeline).toBe(timelineKey);
  expect(hashOf(game.world)).toBe(latest.hash);
  expect(game.events).toHaveLength(latest.events);
  const snapshot = page.applied.at(-1)!.snapshot;
  expect(snapshot.points).toEqual(latest.points);
  expect(snapshot.points.every((point) => point.branch === key)).toBe(true);
  expect(snapshot.timeline).toEqual((await store.service.list()).find((item) => item.key === timelineKey) ?? null);
  expect(dbWrites).toBe(writesBefore);
  expect(await allStores()).toEqual(storesBefore);
});

interface RetryCase {
  months: number;
  snaps: number;
  sibling: boolean;
  interrupt: 'points' | 'list' | 'crash';
  kind: 'error' | 'messageerror';
}

const retryCase: fc.Arbitrary<RetryCase> = fc.record({
  months: fc.integer({ min: 0, max: 2 }),
  snaps: fc.integer({ min: 0, max: 2 }),
  sibling: fc.boolean(),
  interrupt: fc.constantFrom<'points' | 'list' | 'crash'>('points', 'list', 'crash'),
  kind: fc.constantFrom<'error' | 'messageerror'>('error', 'messageerror'),
});

it('任意中断形态与存档形态：重连后重试读取得到同一分支、points 逐项相同且不发生分支切换（属性测试）', async () => {
  const seenSibling = new Set<boolean>();
  const seenInterrupt = new Set<RetryCase['interrupt']>();
  const seenKind = new Set<RetryCase['kind']>();
  await fc.assert(fc.asyncProperty(retryCase, async (input) => {
    reset();
    seenSibling.add(input.sibling);
    seenInterrupt.add(input.interrupt);
    seenKind.add(input.kind);
    const { key, timelineKey, opened } = await openForSaves(input);
    const page = makeView();
    const source = store.getState().game!;
    await page.view.load(source);
    expect(page.applied).toHaveLength(1);
    const pointsBefore = await store.service.points();
    const listBefore = await store.service.list();
    const beforeHash = hashOf(opened.world);
    const beforeUpdated = opened.branch.updated;
    const beforeEvents = opened.events.length;
    const writesBefore = dbWrites;
    const storesBefore = await allStores();
    if (input.interrupt === 'crash') workers.at(-1)!.crash(input.kind);
    else await interrupt(input.interrupt, input.kind);
    const outcome = await page.view.retry(store.getState().game!);
    expect(outcome.status).toBe('loaded');
    expect(page.applied).toHaveLength(2);
    expect(page.failure).toBeNull();
    const game = store.getState().game!;
    expect(game.branch.key).toBe(key);
    expect(game.branch.timeline).toBe(timelineKey);
    expect(game.branch.updated).toBe(beforeUpdated);
    expect(hashOf(game.world)).toBe(beforeHash);
    expect(game.events).toHaveLength(beforeEvents);
    const snapshot = page.applied.at(-1)!.snapshot;
    expect(snapshot.points).toEqual(pointsBefore);
    expect(snapshot.points.every((point) => point.branch === key)).toBe(true);
    expect(snapshot.timeline).toEqual(listBefore.find((item) => item.key === timelineKey) ?? null);
    expect((await store.service.list()).map((item) => ({ key: item.key, branches: item.branches.map((branch) => branch.key) })))
      .toEqual(listBefore.map((item) => ({ key: item.key, branches: item.branches.map((branch) => branch.key) })));
    expect(dbWrites).toBe(writesBefore);
    expect(await allStores()).toEqual(storesBefore);
  }), { numRuns: 16, seed: 20270104 });
  expect([...seenSibling].sort()).toEqual([false, true]);
  expect([...seenInterrupt].sort()).toEqual(['crash', 'list', 'points']);
  expect([...seenKind].sort()).toEqual(['error', 'messageerror']);
});

it('固定成功对照：一月两快照无兄弟、points 中断后点按钮重试，同步同一分支且 points 与目录逐项不变', async () => {
  reset();
  const { key, timelineKey, opened } = await openForSaves({ months: 1, snaps: 2, sibling: false });
  const page = makeView();
  const source = store.getState().game!;
  await page.view.load(source);
  expect(page.applied).toHaveLength(1);
  const pointsBefore = await store.service.points();
  const listBefore = await store.service.list();
  const beforeHash = hashOf(opened.world);
  const beforeUpdated = opened.branch.updated;
  const beforeEvents = opened.events.length;
  await interrupt('points', 'error');
  const outcome = await page.view.retry(store.getState().game!);
  expect(outcome.status).toBe('loaded');
  expect(page.applied).toHaveLength(2);
  expect(page.failure).toBeNull();
  const snapshot = page.applied.at(-1)!.snapshot;
  expect(snapshot.points).toEqual(pointsBefore);
  expect(snapshot.points.every((point) => point.branch === key)).toBe(true);
  expect(snapshot.timeline).toEqual(listBefore.find((item) => item.key === timelineKey) ?? null);
  const game = store.getState().game!;
  expect(game.branch.key).toBe(key);
  expect(game.branch.timeline).toBe(timelineKey);
  expect(hashOf(game.world)).toBe(beforeHash);
  expect(game.branch.updated).toBe(beforeUpdated);
  expect(game.events).toHaveLength(beforeEvents);
  expect((await store.service.list()).map((item) => ({ key: item.key, branches: item.branches.map((branch) => branch.key) })))
    .toEqual(listBefore.map((item) => ({ key: item.key, branches: item.branches.map((branch) => branch.key) })));
});

it('中断后另一页已持锁：点按钮重试直接拒绝 ALREADY_OPEN，不改分支、界面、七表、写次数与持锁方数据', async () => {
  reset();
  const { key, timelineKey, opened } = await openForSaves({ months: 1, snaps: 1, sibling: false });
  const page = makeView();
  const source = store.getState().game!;
  await page.view.load(source);
  expect(page.applied).toHaveLength(1);
  const original = page.applied[0].snapshot;
  const pointsBefore = await store.service.points();
  const listBefore = await store.service.list();
  const beforeHash = hashOf(opened.world);
  const beforeUpdated = opened.branch.updated;
  const beforeEvents = opened.events.length;
  await interrupt('list', 'messageerror');
  const other = new GameService(await Database.open(currentFactory), hooksFor(currentLocks));
  await other.open(key);
  try {
    const storesBefore = await allStores();
    const writesBefore = dbWrites;
    // 不先 close 失败方会话，也不先 openBranch 重开现场：直接走按钮的重试入口。
    const outcome = await page.view.retry(store.getState().game!);
    expect(outcome).toMatchObject({ status: 'failed', message: '这个世界正在另一个标签页中打开' });
    if (outcome.status !== 'failed') throw new Error('需要失败结果');
    expect(outcome.error).toBeInstanceOf(RemoteError);
    expect((outcome.error as RemoteError).code).toBe('ALREADY_OPEN');
    expect(store.getState().busy).toBeNull();
    expect(page.failure).toBe('这个世界正在另一个标签页中打开');
    expect(page.applied).toHaveLength(1);
    expect(page.applied[0].snapshot).toBe(original);
    expect(store.getState().screen).toBe('game');
    const game = store.getState().game!;
    expect(game.branch.key).toBe(key);
    expect(game.branch.timeline).toBe(timelineKey);
    expect(hashOf(game.world)).toBe(beforeHash);
    expect(game.branch.updated).toBe(beforeUpdated);
    expect(game.events).toHaveLength(beforeEvents);
    expect((await other.list()).map((item) => ({ key: item.key, branches: item.branches.map((branch) => branch.key) })))
      .toEqual(listBefore.map((item) => ({ key: item.key, branches: item.branches.map((branch) => branch.key) })));
    // 失败方重试会新起 worker 且无会话，list 只读目录；断言它的实际返回与中断前目录结构一致。
    expect((await store.service.list()).map((item) => ({ key: item.key, branches: item.branches.map((branch) => branch.key) })))
      .toEqual(listBefore.map((item) => ({ key: item.key, branches: item.branches.map((branch) => branch.key) })));
    expect(await allStores()).toEqual(storesBefore);
    expect(dbWrites).toBe(writesBefore);
    await expect(store.service.points()).rejects.toMatchObject({ code: 'NOT_OPEN' });
    expect(await other.points()).toEqual(pointsBefore);
  } finally {
    other.close();
  }
});
