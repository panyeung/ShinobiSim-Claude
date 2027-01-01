import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterAll, expect, it, vi } from 'vitest';
import fc from 'fast-check';
import { Database } from '../../src/store/db';
import { GameService, type Hooks } from '../../src/store/service';
import type { Reply, Request } from '../../src/worker/protocol';
import { RemoteError } from '../../src/worker/protocol';
import { hashOf } from '../../src/engine/util';

class Locks {
  private readonly held = new Set<string>();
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

const workers: StubWorker[] = [];

class StubWorker {
  onmessage: ((event: MessageEvent<Reply>) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  onmessageerror: ((event: MessageEvent) => void) | null = null;
  readonly posted: Request[] = [];
  dead = false;
  private cleaned = false;
  private pendingCrash: { method: string; kind: 'error' | 'messageerror' } | null = null;
  private ready: Promise<{ db: Database; service: GameService }> | null = null;
  private readonly factory: IDBFactory;
  private readonly locks: Locks;

  constructor() {
    this.factory = currentFactory;
    this.locks = currentLocks;
    workers.push(this);
  }

  armCrash(method: string, kind: 'error' | 'messageerror'): void {
    this.pendingCrash = { method, kind };
  }

  postMessage(message: Request): void {
    this.posted.push(message);
    void this.dispatch(message);
  }

  private open(): Promise<{ db: Database; service: GameService }> {
    if (this.ready === null) {
      this.ready = Database.open(this.factory).then((db) => ({ db, service: new GameService(db, hooksFor(this.locks)) }));
    }
    return this.ready;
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
      if (this.dead) return;
      this.onmessage?.({ data: { id: request.id, result } } as MessageEvent<Reply>);
    } catch (error) {
      if (this.dead) return;
      const known = error as { code?: unknown; at?: unknown; message?: unknown };
      this.onmessage?.({
        data: {
          id: request.id,
          error: { code: typeof known.code === 'string' ? known.code : 'ERROR', at: typeof known.at === 'string' ? known.at : '', message: error instanceof Error ? error.message : String(error) },
        },
      } as MessageEvent<Reply>);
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
afterAll(() => {
  for (const worker of workers) worker.crash('error');
  vi.unstubAllGlobals();
});

const store = await import('../../src/ui/store');
const saves = await import('../../src/ui/pages/saves');

type Outcome = { status: 'resolved'; value: unknown } | { status: 'rejected'; error: unknown };
const observe = (promise: Promise<unknown>): Promise<Outcome> => promise.then(
  (value) => ({ status: 'resolved' as const, value }),
  (error: unknown) => ({ status: 'rejected' as const, error }),
);

const reset = (): void => {
  for (const worker of workers) if (!worker.dead) worker.crash('error');
  currentFactory = new IDBFactory();
  currentLocks = new Locks();
  store.set({ screen: 'menu', page: 'home', game: null, busy: null, notice: null, person: null, report: null, focus: null, duel: null });
};

interface Setup { months: number; snaps: number; sibling: boolean }

const openForSaves = async (input: Setup): Promise<{ key: string; timelineKey: string; opened: Awaited<ReturnType<typeof store.service.open>> }> => {
  const created = (await store.service.create({ name: '重试世界', seed: 'retry', start: 0, scenario: null, mods: [] }))!;
  const key = created.branch.key;
  const timelineKey = created.branch.timeline;
  for (let i = 0; i < input.months; i += 1) await store.service.advance({ months: 1, interrupts: [] });
  for (let i = 0; i < input.snaps; i += 1) await store.service.snapshot(`快照${i}`);
  if (input.sibling) {
    await store.service.branch(null, '另一条');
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
  const outcome = await observe(call());
  expect(outcome.status).toBe('rejected');
  if (outcome.status !== 'rejected') return;
  expect(outcome.error).toBeInstanceOf(RemoteError);
  expect((outcome.error as RemoteError).code).toBe('WORKER_LOST');
  expect((outcome.error as RemoteError).message).toBe('后台线程中断了，请重试。');
};

it('真实读取中断后重试读取：安全重开原分支并读到同一分支与逐项相同的 points', async () => {
  reset();
  const { key, timelineKey, opened } = await openForSaves({ months: 1, snaps: 2, sibling: false });
  const pointsBefore = await store.service.points();
  const listBefore = await store.service.list();
  const beforeHash = hashOf(opened.world);
  await interrupt('points', 'error');
  const loaded = await saves.retryRead(key, timelineKey);
  expect(loaded.points).toEqual(pointsBefore);
  expect(loaded.points.every((point) => point.branch === key)).toBe(true);
  expect(loaded.timeline).toEqual(listBefore.find((item) => item.key === timelineKey) ?? null);
  const game = store.getState().game!;
  expect(game.branch.key).toBe(key);
  expect(game.branch.timeline).toBe(timelineKey);
  expect(hashOf(game.world)).toBe(beforeHash);
  expect(game.events).toHaveLength(opened.events.length);
  expect((await store.service.list()).map((item) => ({ key: item.key, branches: item.branches.map((branch) => branch.key) })))
    .toEqual(listBefore.map((item) => ({ key: item.key, branches: item.branches.map((branch) => branch.key) })));
});

it('另一标签页已持锁：重试读取拒绝 ALREADY_OPEN，不切换分支、不改界面与库', async () => {
  reset();
  const { key, timelineKey, opened } = await openForSaves({ months: 1, snaps: 1, sibling: false });
  const pointsBefore = await store.service.points();
  const beforeHash = hashOf(opened.world);
  await interrupt('list', 'messageerror');
  const other = new GameService(await Database.open(currentFactory), hooksFor(currentLocks));
  await other.open(key);
  try {
    const readDb = await Database.open(currentFactory);
    const snapshot = async () => readDb.run('readonly', async (tx) => ({
      timelines: await tx.all('timelines'), branches: await tx.all('branches'), chunks: await tx.all('chunks'),
      points: await tx.all('points'), mods: await tx.all('mods'), sets: await tx.all('sets'), drafts: await tx.all('drafts'),
    }));
    const dbBefore = await snapshot();
    await expect(saves.retryRead(key, timelineKey)).rejects.toMatchObject({ code: 'ALREADY_OPEN', message: '这个世界正在另一个标签页中打开' });
    const game = store.getState().game!;
    expect(game.branch.key).toBe(key);
    expect(hashOf(game.world)).toBe(beforeHash);
    expect(store.getState().screen).toBe('game');
    expect(await readDb.run('readonly', async (tx) => ({
      timelines: await tx.all('timelines'), branches: await tx.all('branches'), chunks: await tx.all('chunks'),
      points: await tx.all('points'), mods: await tx.all('mods'), sets: await tx.all('sets'), drafts: await tx.all('drafts'),
    }))).toEqual(dbBefore);
    await expect(store.service.points()).rejects.toMatchObject({ code: 'NOT_OPEN' });
    expect(await other.points()).toEqual(pointsBefore);
    readDb.close();
  } finally {
    other.close();
  }
});

it('worker 重启后另一处已提交新进度：重试读取同步最新状态与最新 points', async () => {
  reset();
  const { key, timelineKey, opened } = await openForSaves({ months: 0, snaps: 1, sibling: false });
  await interrupt('points', 'error');
  const other = new GameService(await Database.open(currentFactory), hooksFor(currentLocks));
  let latest: { points: Awaited<ReturnType<GameService['points']>>; hash: string; events: number };
  try {
    await other.open(key);
    await other.advance({ months: 1, interrupts: [] });
    await other.snapshot('外部新增');
    const readDb = await Database.open(currentFactory);
    const record = await (async () => {
      try { return (await readDb.run('readonly', (tx) => tx.get('branches', key)))!; } finally { readDb.close(); }
    })();
    latest = { points: await other.points(), hash: record.hash, events: record.events };
  } finally {
    other.close();
  }
  expect(hashOf(opened.world)).not.toBe(latest.hash);
  const loaded = await saves.retryRead(key, timelineKey);
  expect(loaded.points).toEqual(latest.points);
  const game = store.getState().game!;
  expect(game.branch.key).toBe(key);
  expect(game.events).toHaveLength(latest.events);
  expect(hashOf(game.world)).toBe(latest.hash);
});

const retryCase = fc.record({
  months: fc.integer({ min: 0, max: 2 }),
  snaps: fc.integer({ min: 0, max: 2 }),
  sibling: fc.boolean(),
  interrupt: fc.constantFrom('points' as const, 'list' as const, 'crash' as const),
  kind: fc.constantFrom('error' as const, 'messageerror' as const),
});

it('任意中断形态与存档形态：重连后重试读取得到同一分支、points 逐项相同且不发生分支切换（属性测试）', async () => {
  await fc.assert(fc.asyncProperty(retryCase, async (input) => {
    reset();
    const { key, timelineKey, opened } = await openForSaves(input);
    const pointsBefore = await store.service.points();
    const listBefore = await store.service.list();
    const beforeHash = hashOf(opened.world);
    const beforeUpdated = opened.branch.updated;
    if (input.interrupt === 'crash') workers.at(-1)!.crash(input.kind);
    else await interrupt(input.interrupt, input.kind);
    const loaded = await saves.retryRead(key, timelineKey);
    expect(loaded.points).toEqual(pointsBefore);
    expect(loaded.points.every((point) => point.branch === key)).toBe(true);
    expect(loaded.timeline).toEqual(listBefore.find((item) => item.key === timelineKey) ?? null);
    const game = store.getState().game!;
    expect(game.branch.key).toBe(key);
    expect(game.branch.timeline).toBe(timelineKey);
    expect(game.branch.updated).toBe(beforeUpdated);
    expect(hashOf(game.world)).toBe(beforeHash);
    expect(game.events).toHaveLength(opened.events.length);
    const listed = await store.service.list();
    expect(listed.map((item) => ({ key: item.key, branches: item.branches.map((branch) => branch.key) })))
      .toEqual(listBefore.map((item) => ({ key: item.key, branches: item.branches.map((branch) => branch.key) })));
  }), { numRuns: 16, seed: 20270104 });
});
