import { afterAll, expect, it, vi } from 'vitest';
import fc from 'fast-check';
import { connect, RemoteError } from '../../src/worker/protocol';
import type { Reply, Request } from '../../src/worker/protocol';

const LOST_CODE = 'WORKER_LOST';
const LOST_MESSAGE = '后台线程中断了，请重试。';
const BRANCH = 't/main';

type CrashKind = 'error' | 'messageerror';

class FakeWorker {
  onmessage: ((event: MessageEvent<Reply>) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  onmessageerror: ((event: MessageEvent) => void) | null = null;
  readonly posted: Request[] = [];
  terminated = 0;

  postMessage(message: Request): void {
    this.posted.push(message);
  }

  terminate(): void {
    this.terminated += 1;
  }

  send(reply: Reply): void {
    this.onmessage?.({ data: reply } as MessageEvent<Reply>);
  }

  crash(kind: CrashKind): void {
    if (kind === 'error') this.onerror?.(new Error('worker crashed') as unknown as ErrorEvent);
    else this.onmessageerror?.({} as MessageEvent);
  }
}

const storeWorkers: FakeWorker[] = [];
let failCreate = 0;
class StubWorker extends FakeWorker {
  constructor() {
    super();
    if (failCreate > 0) {
      failCreate -= 1;
      throw new Error('脚本加载失败');
    }
    storeWorkers.push(this);
  }
}

vi.stubGlobal('Worker', StubWorker);
afterAll(() => vi.unstubAllGlobals());
const store = await import('../../src/ui/store');

type Outcome = { status: 'resolved'; value: unknown } | { status: 'rejected'; error: unknown };

const observe = (promise: Promise<unknown>): Promise<Outcome> => promise.then(
  (value) => ({ status: 'resolved' as const, value }),
  (error: unknown) => ({ status: 'rejected' as const, error }),
);

async function within<T>(promise: Promise<T>, ms: number): Promise<T | 'hung'> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<'hung'>((resolve) => { timer = setTimeout(() => resolve('hung'), ms); }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

function expectLost(outcome: Outcome): void {
  expect(outcome.status).toBe('rejected');
  if (outcome.status !== 'rejected') return;
  expect(outcome.error).toBeInstanceOf(RemoteError);
  expect((outcome.error as RemoteError).code).toBe(LOST_CODE);
  expect((outcome.error as RemoteError).message).toBe(LOST_MESSAGE);
}

async function liveWorker(): Promise<FakeWorker> {
  const warm = observe(store.service.list());
  const current = storeWorkers.at(-1);
  if (current === undefined) throw new Error('没有可用的 worker 连接');
  const request = current.posted.at(-1);
  if (request === undefined) throw new Error('预热没有发出请求');
  current.send({ id: request.id, result: [] });
  const outcome = await within(warm, 50);
  if (outcome === 'hung') throw new Error('预热请求没有完成');
  if (outcome.status !== 'resolved') throw new Error('预热请求被拒绝');
  return current;
}

it('worker 的 error 或 messageerror 都会让挂起调用以 WORKER_LOST 拒绝，等待表清空，迟到消息忽略', async () => {
  for (const kind of ['error', 'messageerror'] as const) {
    const worker = new FakeWorker();
    const client = connect(worker);
    let progressCalls = 0;
    const progress = (..._values: number[]): void => { progressCalls += 1; };
    const pending = [
      observe(client.list()),
      observe(client.advance({ months: 1, interrupts: [], manual: true, expectedBranch: BRANCH }, progress)),
    ];
    expect(worker.posted).toHaveLength(2);

    worker.crash(kind);
    const settled = await within(Promise.all(pending), 50);
    expect(settled, `${kind} 发生后挂起的调用必须拒绝，不能一直挂着`).not.toBe('hung');
    if (settled === 'hung') continue;
    for (const outcome of settled) expectLost(outcome);
    expect(progressCalls).toBe(0);

    for (const request of worker.posted) {
      worker.send({ id: request.id, progress: [7, 8] });
      worker.send({ id: request.id, result: [] });
    }
    expect(progressCalls).toBe(0);
  }
});

it('正常请求、进度、取消与错误回复的协议不变', async () => {
  const worker = new FakeWorker();
  const client = connect(worker);
  const progress = vi.fn();
  const advanced = client.advance({ months: 1, interrupts: [], manual: true, expectedBranch: BRANCH }, progress);
  expect(worker.posted).toEqual([{ id: 1, method: 'advance', args: [{ months: 1, interrupts: [], manual: true, expectedBranch: BRANCH }] }]);
  worker.send({ id: 1, progress: [3, 5] });
  expect(progress).toHaveBeenCalledWith(3, 5);
  worker.send({ id: 1, result: { months: 1 } });
  await expect(advanced).resolves.toEqual({ months: 1 });

  const listed = client.list();
  expect(worker.posted[1]).toEqual({ id: 2, method: 'list', args: [] });
  worker.send({ id: 2, error: { code: 'BRANCH_CHANGED', at: 'branch', message: '另一处已更新存档，本次未写入。请重新打开存档后再试。' } });
  await expect(listed).rejects.toMatchObject({ code: 'BRANCH_CHANGED', at: 'branch', message: '另一处已更新存档，本次未写入。请重新打开存档后再试。' });

  const cancelled = client.cancel();
  expect(worker.posted[2]).toEqual({ id: 3, method: 'cancel', args: [] });
  worker.send({ id: 3, result: undefined });
  await expect(cancelled).resolves.toBeUndefined();
});

it('新建 worker 失败时 attempt 显示固定提示并解除 busy，下一次操作重新创建 worker 成功', async () => {
  failCreate = 1;
  const first = store.attempt('读取', () => store.service.list());
  expect(await within(first, 50)).toBeUndefined();
  expect(store.getState().busy).toBeNull();
  expect(store.getState().notice?.kind).toBe('bad');
  expect(store.getState().notice?.text).toBe(LOST_MESSAGE);

  const workersBefore = storeWorkers.length;
  const second = store.attempt('读取', () => store.service.list());
  expect(storeWorkers.length).toBe(workersBefore + 1);
  const worker = storeWorkers.at(-1);
  if (worker === undefined) return;
  const request = worker.posted.at(-1);
  if (request === undefined) throw new Error('重试没有发出请求');
  worker.send({ id: request.id, result: [] });
  expect(await second).toEqual([]);
  expect(store.getState().busy).toBeNull();
  expect(failCreate).toBe(0);
});

it('worker 崩溃后 attempt 显示固定提示并解除 busy，下一次操作按需新建 worker', async () => {
  const crashed = await liveWorker();
  const postedBefore = crashed.posted.length;
  const first = store.attempt('读取', () => store.service.list());
  expect(crashed.posted).toHaveLength(postedBefore + 1);
  expect(crashed.posted.at(-1)?.method).toBe('list');

  crashed.crash('error');
  const firstResult = await within(first, 50);
  expect(firstResult, 'worker 崩溃后 attempt 必须结束，busy 才能解除').toBeUndefined();
  expect(store.getState().busy).toBeNull();
  expect(store.getState().notice?.kind).toBe('bad');
  expect(store.getState().notice?.text).toBe(LOST_MESSAGE);

  const workersBeforeRetry = storeWorkers.length;
  const second = store.attempt('读取', () => store.service.list());
  expect(storeWorkers.length).toBe(workersBeforeRetry + 1);
  const next = storeWorkers.at(-1);
  expect(next).not.toBe(crashed);
  expect(crashed.posted).toHaveLength(postedBefore + 1);
  if (next === undefined) return;
  const request = next.posted.at(-1);
  if (request === undefined) throw new Error('重试没有发出请求');
  next.send({ id: request.id, result: [] });
  expect(await second).toEqual([]);
  expect(store.getState().busy).toBeNull();
});

it('中止与崩溃同时发生时由 attempt 提示错误，中途中止请求不留下未处理拒绝', async () => {
  const unhandled: unknown[] = [];
  const recordUnhandled = (reason: unknown): void => { unhandled.push(reason); };
  process.on('unhandledRejection', recordUnhandled);
  try {
    const current = await liveWorker();
    const postedBefore = current.posted.length;
    const running = store.attempt('推进', () => store.service.advance({ months: 1, interrupts: [], manual: true, expectedBranch: BRANCH }, () => undefined), true);
    expect(current.posted).toHaveLength(postedBefore + 1);
    expect(current.posted.at(-1)?.method).toBe('advance');
    store.getState().busy!.cancel!();
    expect(current.posted).toHaveLength(postedBefore + 2);
    expect(current.posted.at(-1)?.method).toBe('cancel');

    current.crash('messageerror');
    expect(await within(running, 50)).toBeUndefined();
    expect(store.getState().busy).toBeNull();
    expect(store.getState().notice?.text).toBe(LOST_MESSAGE);
    await new Promise((resolve) => setImmediate(resolve));
    expect(unhandled).toEqual([]);
  } finally {
    process.off('unhandledRejection', recordUnhandled);
  }
});

it('任意挂起调用数与崩溃形态下，所有等待都以 WORKER_LOST 拒绝，等待表清空且重试走新 worker 成功（属性测试）', async () => {
  const seen = new Map<CrashKind, number>();
  const unhandled: unknown[] = [];
  const recordUnhandled = (reason: unknown): void => { unhandled.push(reason); };
  process.on('unhandledRejection', recordUnhandled);
  try {
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.record({ progress: fc.boolean() }), { minLength: 0, maxLength: 5 }),
        fc.constantFrom<CrashKind>('error', 'messageerror'),
        fc.constantFrom<'progress' | 'reply' | 'none'>('progress', 'reply', 'none'),
        async (pendingSpecs, kind, lateKind) => {
          seen.set(kind, (seen.get(kind) ?? 0) + 1);

          const current = await liveWorker();

          const progressCalls = pendingSpecs.map(() => 0);
          const postedBefore = current.posted.length;
          const pending = pendingSpecs.map((spec, index) => {
            const callback = (): void => { progressCalls[index] = (progressCalls[index] ?? 0) + 1; };
            const call = spec.progress
              ? store.service.advance({ months: 1, interrupts: [], manual: true, expectedBranch: BRANCH }, callback)
              : store.service.list();
            return observe(call);
          });
          const pendingRequests = current.posted.slice(postedBefore);
          expect(pendingRequests).toHaveLength(pendingSpecs.length);

          const workersBeforeCrash = storeWorkers.length;
          current.crash(kind);
          const settled = await within(Promise.all(pending), 50);
          expect(settled, '崩溃后所有挂起调用都必须拒绝').not.toBe('hung');
          if (settled === 'hung') return;
          for (const outcome of settled) expectLost(outcome);
          expect(progressCalls).toEqual(pendingSpecs.map(() => 0));

          if (lateKind !== 'none') {
            for (const request of pendingRequests) {
              if (lateKind === 'progress') current.send({ id: request.id, progress: [1, 2] });
              else current.send({ id: request.id, result: [] });
            }
            expect(progressCalls).toEqual(pendingSpecs.map(() => 0));
          }

          const retry = observe(store.service.list());
          expect(storeWorkers.length).toBe(workersBeforeCrash + 1);
          const next = storeWorkers.at(-1);
          if (next === undefined || next === current) throw new Error('重试没有重建 worker');
          expect(current.posted).toHaveLength(postedBefore + pendingRequests.length);
          const retryRequest = next.posted.at(-1);
          if (retryRequest === undefined) throw new Error('重试没有发出请求');
          next.send({ id: retryRequest.id, result: [] });
          const retryOutcome = await within(retry, 50);
          expect(retryOutcome === 'hung' ? retryOutcome : retryOutcome.status).toBe('resolved');
          if (retryOutcome !== 'hung' && retryOutcome.status === 'resolved') {
            expect(retryOutcome.value).toEqual([]);
          }
        },
      ),
      { numRuns: 80 },
    );
    await new Promise((resolve) => setImmediate(resolve));
    expect(unhandled).toEqual([]);
    expect([...seen.keys()].sort()).toEqual(['error', 'messageerror']);
  } finally {
    process.off('unhandledRejection', recordUnhandled);
  }
});
