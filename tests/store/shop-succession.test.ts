import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { advanceMonth } from '../../src/engine/advance';
import { execute, type Command } from '../../src/engine/commands';
import { Sim } from '../../src/engine/sim';
import { PROJECTS, handoverShop } from '../../src/engine/systems/projects';
import type { GameEvent, World } from '../../src/engine/types';
import { hashOf } from '../../src/engine/util';
import { createWorld } from '../../src/engine/worldgen';
import { Database } from '../../src/store/db';
import { decodeWorld, encodeWorld } from '../../src/store/portable';
import { GameService, type Hooks } from '../../src/store/service';
import { content } from '../engine/helpers';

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

/** #209 的固定开铺输入推进到第 78 月，在建铺子仍在运行列表。 */
function runningShop(): { world: World; events: GameEvent[] } {
  const made = createWorld(content, { seed: 'legacy-0', start: 60, scenario: null })!;
  let world = made.world;
  const events: GameEvent[] = [...made.events];
  const act = (command: Command): void => {
    const result = execute(world, content, command);
    if (!result.ok) throw new Error(result.code);
    world = result.world;
    events.push(...result.events);
  };
  act({ type: 'selectStart', person: 0 });
  act({ type: 'startProject', project: 'shop' });
  for (let i = 0; i < 18; i += 1) events.push(...advanceMonth(world, content).events);
  return { world, events };
}

/** #209 的固定开铺输入推进到第 78 月，再把铺子交到 12 名下。 */
function handedShop(): { world: World; events: GameEvent[] } {
  const { world, events } = runningShop();
  world.player.id = 12;
  expect(handoverShop(new Sim(world, content), 0, world.people[12])).toBe('handed');
  return { world, events };
}

/** 第 78 月退隐给 12 后的 1.104.0 旧结构：在建旧铺孤在 0 名下。 */
function oldRetiredShop(): { world: World; events: GameEvent[] } {
  const { world: base, events } = runningShop();
  const retired = execute(structuredClone(base), content, { type: 'retire', successor: 12 });
  if (!retired.ok) throw new Error(retired.code);
  const old = structuredClone(retired.world) as unknown as {
    engine: string;
    projects: { running: Array<Record<string, unknown>>; shops: unknown[]; nets: unknown[]; moves: unknown[]; pending?: unknown; sealed?: unknown };
  };
  old.engine = '1.104.0';
  for (const item of old.projects.running) for (const key of ['runId', 'owner', 'town', 'fee', 'revision', 'previous']) delete item[key];
  delete old.projects.pending;
  delete old.projects.sealed;
  return { world: old as unknown as World, events: [...events, ...retired.events] };
}

type OldMutate = (old: World, run: Record<string, unknown>, projects: Record<string, unknown>) => void;
const oldCases: Array<[string, OldMutate]> = [
  ['ask 多出键', (_old, run) => { run.ask = { event: 1, month: 78, extra: 1 }; }],
  ['ask 缺 month', (_old, run) => { run.ask = { event: 1 }; }],
  ['ask 为 null', (_old, run) => { run.ask = null; }],
  ['旧格式带 town', (_old, run) => { run.town = 's2'; }],
  ['旧格式带 fee', (_old, run) => { run.fee = 99999; }],
  ['越界引用并伪造归属', (_old, run) => { Object.assign(run, { person: 999999, owner: 0, previous: 0 }); }],
  ['running 含 null', (_old, _run, projects) => { projects.running = [null]; }],
  ['running 非数组', (_old, _run, projects) => { projects.running = 'oops'; }],
];

async function opened(bytes: Uint8Array) {
  const db = await Database.open(new IDBFactory());
  const service = new GameService(db, hooks);
  const imported = await service.importWorld(bytes);
  return { db, service, key: imported.branch.key, imported };
}

describe('铺子交接的存档', () => {
  it('底层导出再导入：待接手记录、进度与资金不变，再导出一致', async () => {
    const { world, events } = handedShop();
    const before = {
      projects: structuredClone(world.projects), coins: world.people.map((person) => person.coins),
      towns: world.settlements.map((town) => town.stock.coins), month: world.month,
    };
    const bytes = await encodeWorld('换人后', world, events, [], false);
    const imported = await decodeWorld(bytes, new Map());
    expect(imported.world.month).toBe(before.month);
    expect(imported.world.projects).toEqual(before.projects);
    expect(imported.world.projects!.pending[0]).toMatchObject({ person: 12, previous: 0, done: 18, quality: 100, revision: 1, town: 's1' });
    expect(imported.world.people.map((person) => person.coins)).toEqual(before.coins);
    expect(imported.world.settlements.map((town) => town.stock.coins)).toEqual(before.towns);
    const again = await decodeWorld(await encodeWorld('换人后', imported.world, imported.events, [], false), new Map());
    expect(again.world.projects).toEqual(before.projects);
    expect(again.world.people.map((person) => person.coins)).toEqual(before.coins);
    expect(again.world.settlements.map((town) => town.stock.coins)).toEqual(before.towns);
  });

  it('开关关闭时玩家导入不装入无法处置的待接记录，底层文件仍可往返', async () => {
    const { world, events } = handedShop();
    const bytes = await encodeWorld('无法处置', world, events, [], false);
    const db = await Database.open(new IDBFactory());
    const service = new GameService(db, hooks);
    await expect(service.importWorld(bytes)).rejects.toMatchObject({ code: 'FILE_INVALID' });
    expect(await db.run('readonly', (tx) => tx.all('branches'))).toEqual([]);
    const low = await decodeWorld(bytes, new Map());
    expect(low.world.projects!.pending).toHaveLength(1);
    expect(low.world.projects!.pending[0]).toMatchObject({ person: 12, previous: 0, done: 18, quality: 100, revision: 1, town: 's1' });
    expect(low.world.people.map((person) => person.coins)).toEqual(world.people.map((person) => person.coins));
  });

  it('属性：任意进度的待接档底层可往返，但开关关闭时玩家导入一律拒绝且不写存档', async () => {
    const { world: base, events } = handedShop();
    await fc.assert(fc.asyncProperty(
      fc.integer({ min: 0, max: 35 }), fc.integer({ min: 40, max: 220 }),
      async (done, quality) => {
        const world = structuredClone(base);
        Object.assign(world.projects!.pending[0], { done, quality });
        const bytes = await encodeWorld('任意进度', world, events, [], false);
        const low = await decodeWorld(bytes, new Map());
        expect(low.world.projects!.pending[0]).toMatchObject({ person: 12, previous: 0, done, quality, revision: 1, town: 's1' });
        const db = await Database.open(new IDBFactory());
        const service = new GameService(db, hooks);
        await expect(service.importWorld(bytes)).rejects.toMatchObject({ code: 'FILE_INVALID' });
        expect(await db.run('readonly', (tx) => tx.all('branches'))).toEqual([]);
      },
    ), { numRuns: 8 });
  });

  it('写盘失败不污染内存，重试后在建设施与进度仍在', async () => {
    const { world, events } = runningShop();
    const bytes = await encodeWorld('写盘失败', world, events, [], false);
    const { db, service, key } = await opened(bytes);
    await service.open(key);
    const running = structuredClone(world.projects!.running);
    const coins = world.people.map((person) => person.coins);
    const run = db.run.bind(db);
    let failed = false;
    db.run = (mode, work) => run(mode, (tx) => work({
      ...tx,
      put: (store, value) => {
        tx.put(store, value);
        if (store === 'branches' && 'world' in value && value.world.month === 79) {
          failed = true;
          throw new Error('存档中断');
        }
      },
    }));
    await expect(service.advance({ months: 1, interrupts: [], expectedBranch: key })).rejects.toThrow('存档中断');
    expect(failed).toBe(true);
    db.run = run;
    const afterFailure = await decodeWorld(await service.exportWorld(false), new Map());
    expect(afterFailure.world.month).toBe(world.month);
    expect(afterFailure.world.projects!.running).toEqual(running);
    expect(afterFailure.world.projects!.pending).toEqual([]);
    expect(afterFailure.world.people.map((person) => person.coins)).toEqual(coins);

    const retry = await service.advance({ months: 1, interrupts: [], expectedBranch: key });
    expect(retry.months).toBe(1);
    const afterRetry = await decodeWorld(await service.exportWorld(false), new Map());
    expect(afterRetry.world.month).toBe(world.month + 1);
    expect(afterRetry.world.projects!.running).toHaveLength(1);
    expect(afterRetry.world.projects!.running[0]).toMatchObject({
      runId: running[0].runId, id: 'shop', person: 0, owner: 0,
      town: 's1', fee: 10, revision: 0, done: 19, quality: 100, next: 20, asked: 3,
    });
    expect('previous' in afterRetry.world.projects!.running[0]).toBe(false);
    expect(afterRetry.world.projects!.pending).toEqual([]);
    expect(afterRetry.world.projects!.sealed).toEqual([]);
  });
});

describe('1.104.0 旧孤铺损坏结构的导入与本地打开边界', () => {
  const mutateOld = (mutate: OldMutate): { old: World; events: GameEvent[] } => {
    const { world, events } = oldRetiredShop();
    const projects = world.projects as unknown as Record<string, unknown>;
    mutate(world, (world.projects!.running[0] as unknown as Record<string, unknown>), projects);
    return { old: world, events };
  };

  it('合法 ask 的旧孤铺照旧导入并封存：保留进度与款项、清未决项、不写 pending', async () => {
    const { world, events } = oldRetiredShop();
    (world.projects!.running[0] as unknown as Record<string, unknown>).ask = { event: 1, month: 78 };
    const db = await Database.open(new IDBFactory());
    const service = new GameService(db, hooks);
    const imported = await service.importWorld(await encodeWorld('合法旧孤铺', world, events, [], false));
    const sealed = imported.world.projects!.sealed;
    expect(sealed).toHaveLength(1);
    expect(sealed[0]).toMatchObject({
      runId: 'r1', id: 'shop', owner: 0, previous: 0, town: null, fee: PROJECTS.shop.cost,
      revision: 1, done: 18, quality: 100, next: 20, asked: 3,
    });
    expect('ask' in sealed[0]).toBe(false);
    expect('person' in sealed[0]).toBe(false);
    expect(imported.world.projects!.pending).toEqual([]);
    expect(imported.world.projects!.running).toEqual([]);
    service.close();
  });

  it.each(oldCases)('%s：玩家导入返回 FILE_INVALID 且不写库（readwrite 0 次）', async (label, mutate) => {
    const { old, events } = mutateOld(mutate);
    const bytes = await encodeWorld(label, old, events, [], false);
    const db = await Database.open(new IDBFactory());
    const service = new GameService(db, hooks);
    const run = db.run.bind(db);
    let writes = 0;
    db.run = (mode, work) => { if (mode === 'readwrite') writes += 1; return run(mode, work); };
    await expect(service.importWorld(bytes), label).rejects.toMatchObject({ code: 'FILE_INVALID' });
    expect(writes, label).toBe(0);
    expect(await db.run('readonly', (tx) => tx.all('branches'))).toEqual([]);
  });

  it.each(oldCases)('%s：本地损坏存档打开返回 CORRUPT 且不写库（readwrite 0 次）', async (label, mutate) => {
    const seedBase = oldRetiredShop();
    const db = await Database.open(new IDBFactory());
    const service = new GameService(db, hooks);
    const seed = await service.importWorld(await encodeWorld('正常旧档', seedBase.world, seedBase.events, [], false));
    const { key } = seed.branch;
    service.close();
    const { old } = mutateOld(mutate);
    await db.run('readwrite', async (tx) => {
      const stored = (await tx.get('branches', key))!;
      tx.put('branches', { ...stored, world: old, hash: hashOf(old) });
    });
    const run = db.run.bind(db);
    let writes = 0;
    db.run = (mode, work) => { if (mode === 'readwrite') writes += 1; return run(mode, work); };
    await expect(service.open(key), label).rejects.toMatchObject({ code: 'CORRUPT' });
    expect(writes, label).toBe(0);
    const stored = await db.run('readonly', (tx) => tx.get('branches', key));
    expect(stored?.hash, label).toBe(hashOf(old));
  });
});
