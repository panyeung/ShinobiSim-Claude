import type { GameService } from '../store/service';

type Methods = { [K in keyof GameService]: GameService[K] extends (...args: never[]) => unknown ? K : never }[keyof GameService];
export type Method = Methods;
export interface Request { id: number; method: Method; args: unknown[] }
export interface ReplyError { code: string; at: string; message: string }
export type Reply = { id: number; result: unknown } | { id: number; progress: number[] } | { id: number; error: ReplyError };

export class RemoteError extends Error {
  constructor(readonly code: string, readonly at: string, message: string) {
    super(message);
  }
}

type Client = { [K in Method]: (...args: Parameters<GameService[K]>) => Promise<Awaited<ReturnType<GameService[K]>>> };
type WorkerLike = Pick<Worker, 'postMessage' | 'onerror' | 'onmessageerror' | 'terminate'> & { onmessage: ((event: MessageEvent<Reply>) => void) | null };
type Pending = { resolve: (value: unknown) => void; reject: (error: Error) => void; progress?: (...values: number[]) => void };

const LOST_MESSAGE = '后台线程中断了，请重试。';
const lost = (): RemoteError => new RemoteError('WORKER_LOST', '', LOST_MESSAGE);

/** 主线程一侧：把方法调用变成消息。进度回调留在主线程。 */
export function connect(worker: WorkerLike, onLost?: () => void): Client {
  const waiting = new Map<number, Pending>();
  let next = 1;
  let dead = false;
  const abort = (): void => {
    if (dead) return;
    dead = true;
    const pending = [...waiting.values()];
    waiting.clear();
    const error = lost();
    for (const entry of pending) entry.reject(error);
    worker.terminate();
    onLost?.();
  };
  worker.onmessage = ({ data }) => {
    if (dead) return;
    const entry = waiting.get(data.id);
    if (entry === undefined) return;
    if ('progress' in data) return entry.progress?.(...data.progress);
    waiting.delete(data.id);
    if ('error' in data) entry.reject(new RemoteError(data.error.code, data.error.at, data.error.message));
    else entry.resolve(data.result);
  };
  worker.onerror = abort;
  worker.onmessageerror = abort;
  return new Proxy({} as Client, {
    get: (_target, method: string) => (...args: unknown[]) => new Promise((resolve, reject) => {
      if (dead) {
        reject(lost());
        return;
      }
      const last = args.at(-1);
      const progress = typeof last === 'function' ? (args.pop() as (...values: number[]) => void) : undefined;
      const id = next;
      next += 1;
      waiting.set(id, { resolve, reject, progress });
      worker.postMessage({ id, method: method as Method, args });
    }),
  });
}

/** 连接出错后丢弃，下一次调用按需重建。 */
export function connectLazy(create: () => WorkerLike): Client {
  let connection: Client | null = null;
  return new Proxy({} as Client, {
    get: (_target, method: string) => (...args: unknown[]) => {
      if (connection === null) {
        let worker: WorkerLike;
        try {
          worker = create();
        } catch {
          return Promise.reject(lost());
        }
        connection = connect(worker, () => { connection = null; });
      }
      const call = (connection as unknown as Record<string, (...input: unknown[]) => Promise<unknown>>)[method];
      return call(...args);
    },
  });
}
