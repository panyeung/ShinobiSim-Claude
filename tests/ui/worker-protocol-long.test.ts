import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import fc from 'fast-check';
import { connect, RemoteError } from '../../src/worker/protocol';
import type { Reply, Request } from '../../src/worker/protocol';

const LOST_CODE = 'WORKER_LOST';
const LOST_MESSAGE = '后台线程中断了，请重试。';
const LONG_MS = 120_000;

/** 受控的假 worker：只记录主线程发出的请求，由测试决定何时回进度、结果或崩溃。 */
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

  crash(kind: 'error' | 'messageerror'): void {
    if (kind === 'error') this.onerror?.(new Error('worker crashed') as unknown as ErrorEvent);
    else this.onmessageerror?.({} as MessageEvent);
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2027-01-01T00:00:00.000Z'));
});

afterEach(() => {
  vi.useRealTimers();
});

const advance = { months: 6, interrupts: [] as never[], manual: true, expectedBranch: 't/main' };

it('未完成请求跨过 120 秒仍持续收到进度并正常 resolve，协议不装总时长定时器', async () => {
  const timers = vi.getTimerCount();
  const worker = new FakeWorker();
  const client = connect(worker);
  const seen: number[][] = [];
  const pending = client.advance(advance, (...values) => seen.push(values));
  expect(worker.posted).toEqual([{ id: 1, method: 'advance', args: [advance] }]);
  expect(vi.getTimerCount(), '发起请求后不能挂总时长定时器').toBe(timers);
  const started = Date.now();

  let settled = false;
  const observing = pending.then(() => { settled = true; }, () => { settled = true; });

  vi.advanceTimersByTime(59_000);
  worker.send({ id: 1, progress: [1, 6, 1] });
  expect(seen).toEqual([[1, 6, 1]]);
  await Promise.resolve();
  expect(settled).toBe(false);

  vi.advanceTimersByTime(62_000);
  expect(Date.now() - started).toBeGreaterThan(LONG_MS);
  expect(vi.getTimerCount(), '跨过 120 秒后也不应出现超时定时器').toBe(timers);
  worker.send({ id: 1, progress: [2, 6, 2] });
  expect(seen).toEqual([[1, 6, 1], [2, 6, 2]]);
  await Promise.resolve();
  expect(settled, '跨过 120 秒后请求仍未完成时不能自行失败').toBe(false);

  worker.send({ id: 1, result: { months: 6, cancelled: false } });
  await expect(pending).resolves.toEqual({ months: 6, cancelled: false });
  await observing;
  expect(settled).toBe(true);
});

it('跨过 120 秒后调用 cancel，由取消请求与挂起请求各自的结果结束', async () => {
  const timers = vi.getTimerCount();
  const worker = new FakeWorker();
  const client = connect(worker);
  const seen: number[][] = [];
  const pending = client.advance(advance, (...values) => seen.push(values));
  vi.advanceTimersByTime(60_000);
  worker.send({ id: 1, progress: [1, 6, 1] });
  vi.advanceTimersByTime(61_000);
  expect(Date.now() - new Date('2027-01-01T00:00:00.000Z').getTime()).toBeGreaterThan(LONG_MS);
  worker.send({ id: 1, progress: [2, 6, 2] });
  expect(seen).toEqual([[1, 6, 1], [2, 6, 2]]);

  const cancelling = client.cancel();
  expect(worker.posted).toEqual([
    { id: 1, method: 'advance', args: [advance] },
    { id: 2, method: 'cancel', args: [] },
  ]);
  let cancelSettled = false;
  void cancelling.then(() => { cancelSettled = true; });
  await Promise.resolve();
  expect(cancelSettled).toBe(false);

  worker.send({ id: 2, result: undefined });
  await expect(cancelling).resolves.toBeUndefined();
  worker.send({ id: 1, result: { months: 2, cancelled: true } });
  await expect(pending).resolves.toEqual({ months: 2, cancelled: true });
  expect(seen).toEqual([[1, 6, 1], [2, 6, 2]]);
  expect(vi.getTimerCount()).toBe(timers);
});

it('跨过 120 秒后真实的 error 或 messageerror 仍按 B25 失败，迟到消息忽略', async () => {
  for (const kind of ['error', 'messageerror'] as const) {
    const timers = vi.getTimerCount();
    const worker = new FakeWorker();
    const client = connect(worker);
    let progressCalls = 0;
    const pending = client.advance(advance, () => { progressCalls += 1; });
    vi.advanceTimersByTime(61_000);
    worker.send({ id: 1, progress: [1, 6, 1] });
    vi.advanceTimersByTime(61_000);
    worker.send({ id: 1, progress: [2, 6, 2] });
    expect(progressCalls).toBe(2);
    expect(vi.getTimerCount()).toBe(timers);

    worker.crash(kind);
    const error = await pending.then(() => null, (caught: unknown) => caught);
    expect(error, `${kind} 必须让跨过 120 秒的请求按 B25 拒绝`).toBeInstanceOf(RemoteError);
    expect(error).toMatchObject({ code: LOST_CODE, message: LOST_MESSAGE });
    expect(worker.terminated).toBe(1);

    worker.send({ id: 1, progress: [9, 9, 9] });
    worker.send({ id: 1, result: { months: 6 } });
    expect(progressCalls).toBe(2);
  }
});

type Outcome = 'resolve' | 'cancel' | 'error' | 'messageerror';

it('任意进度序列在跨过 120 秒前后持续送达时都按 resolve、cancel 或 B25 失败结束（属性测试）', async () => {
  const outcomes = new Map<Outcome, number>();
  let crossed = 0;
  await fc.assert(
    fc.asyncProperty(
      fc.integer({ min: 0, max: 120_000 }),
      fc.array(fc.array(fc.integer({ min: 0, max: 999 }), { minLength: 1, maxLength: 3 }), { minLength: 1, maxLength: 4 }),
      fc.array(fc.array(fc.integer({ min: 0, max: 999 }), { minLength: 1, maxLength: 3 }), { minLength: 0, maxLength: 4 }),
      fc.constantFrom<Outcome>('resolve', 'cancel', 'error', 'messageerror'),
      fc.integer({ min: 1, max: 1000 }),
      async (beforeMs, beforeValues, afterValues, outcome, result) => {
        outcomes.set(outcome, (outcomes.get(outcome) ?? 0) + 1);
        const timers = vi.getTimerCount();
        const worker = new FakeWorker();
        const client = connect(worker);
        const seen: number[][] = [];
        let state: 'pending' | 'resolved' | 'rejected' = 'pending';
        let value: unknown;
        const pending = client.advance(advance, (...values) => seen.push(values));
        void pending.then((resolved) => { state = 'resolved'; value = resolved; }, (caught: unknown) => { state = 'rejected'; value = caught; });
        expect(worker.posted).toEqual([{ id: 1, method: 'advance', args: [advance] }]);
        expect(vi.getTimerCount()).toBe(timers);
        const started = Date.now();

        vi.advanceTimersByTime(beforeMs);
        for (const values of beforeValues) worker.send({ id: 1, progress: values });
        expect(seen).toEqual(beforeValues);
        expect(state).toBe('pending');

        vi.advanceTimersByTime(LONG_MS + 1);
        expect(Date.now() - started).toBeGreaterThan(LONG_MS);
        crossed += 1;
        expect(vi.getTimerCount()).toBe(timers);
        for (const values of afterValues) worker.send({ id: 1, progress: values });
        expect(seen).toEqual([...beforeValues, ...afterValues]);
        expect(state).toBe('pending');

        if (outcome === 'resolve') {
          const reply = { months: result, cancelled: false };
          worker.send({ id: 1, result: reply });
          await pending;
          expect(state).toBe('resolved');
          expect(value).toEqual(reply);
        } else if (outcome === 'cancel') {
          const cancelling = client.cancel();
          expect(worker.posted).toEqual([
            { id: 1, method: 'advance', args: [advance] },
            { id: 2, method: 'cancel', args: [] },
          ]);
          let cancelSettled = false;
          void cancelling.then(() => { cancelSettled = true; });
          await Promise.resolve();
          expect(cancelSettled).toBe(false);
          worker.send({ id: 2, result: undefined });
          await expect(cancelling).resolves.toBeUndefined();
          const reply = { months: result, cancelled: true };
          worker.send({ id: 1, result: reply });
          await pending;
          expect(value).toEqual(reply);
        } else {
          worker.crash(outcome);
          const error = await pending.then(() => null, (caught: unknown) => caught);
          expect(error).toBeInstanceOf(RemoteError);
          expect(error).toMatchObject({ code: LOST_CODE, message: LOST_MESSAGE });
          expect(state).toBe('rejected');
          expect(worker.terminated).toBe(1);
          worker.send({ id: 1, progress: [9, 9, 9] });
          worker.send({ id: 1, result: { months: 1 } });
          expect(seen).toEqual([...beforeValues, ...afterValues]);
        }
      },
    ),
    { numRuns: 60 },
  );
  expect([...outcomes.keys()].sort()).toEqual(['cancel', 'error', 'messageerror', 'resolve']);
  expect(crossed).toBeGreaterThan(0);
});
