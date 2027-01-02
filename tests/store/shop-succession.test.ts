import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import fc, { type Arbitrary } from 'fast-check';
import { advanceMonth } from '../../src/engine/advance';
import { execute, type Command } from '../../src/engine/commands';
import { Sim } from '../../src/engine/sim';
import { PROJECTS, handoverShop } from '../../src/engine/systems/projects';
import type { GameEvent, World } from '../../src/engine/types';
import { hashOf } from '../../src/engine/util';
import { createWorld } from '../../src/engine/worldgen';
import { CHUNK, Database, type BranchRecord, type ChunkRecord, type PointRecord, type TimelineRecord } from '../../src/store/db';
import { decodeWorld, encodeWorld } from '../../src/store/portable';
import { worldSchema } from '../../src/store/schema';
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

interface StoreSnapshot {
  timelines: TimelineRecord[];
  branches: BranchRecord[];
  chunks: ChunkRecord[];
  points: PointRecord[];
}

const readStores = (db: Database): Promise<StoreSnapshot> => db.run('readonly', async (tx) => ({
  timelines: await tx.all('timelines') as TimelineRecord[],
  branches: await tx.all('branches') as BranchRecord[],
  chunks: await tx.all('chunks') as ChunkRecord[],
  points: await tx.all('points') as PointRecord[],
}));

/** 把 1.105.0 世界改回 1.104.0 写下的旧项目形状：项目只留旧必填字段。 */
function toLegacy104(world: World): World {
  const old = structuredClone(world) as unknown as {
    engine: string;
    projects?: { running: Array<Record<string, unknown>>; shops: unknown[]; nets: unknown[]; moves: unknown[]; pending?: unknown; sealed?: unknown };
  };
  old.engine = '1.104.0';
  if (old.projects !== undefined) {
    for (const run of old.projects.running) for (const key of ['runId', 'owner', 'town', 'fee', 'revision', 'previous']) delete run[key];
    delete old.projects.pending;
    delete old.projects.sealed;
  }
  return old as unknown as World;
}

interface Legacy65 {
  db: Database;
  key: string;
  before: StoreSnapshot;
}

/** 旧本地 96 月 65 招且有较早恢复点：64 招起始档经真实 GameService 指令写出第 65 招，再把记录改回 1.104.0 旧形状。 */
async function legacySixtyFive(): Promise<Legacy65> {
  const db = await Database.open(new IDBFactory());
  const made = createWorld(content, { seed: 'legacy-0', start: 60, scenario: null })!;
  const selected = execute(made.world, content, { type: 'selectStart', person: 0 });
  if (!selected.ok) throw new Error(selected.code);
  const events = [...made.events, ...selected.events];
  const world = selected.world;
  world.projects = {
    running: [], pending: [], sealed: [], shops: [], nets: [],
    moves: Array.from({ length: 64 }, (_, i) => ({ id: `own${i + 1}`, name: `花${String.fromCodePoint(0x4e00 + i)}`, owner: 1 + Math.floor(i / 3), skill: 'ninjutsu' as const, power: 260, hit: 7300 })),
  };
  const key = 't/main';
  const seed = toLegacy104(world);
  await db.run('readwrite', async (tx) => {
    tx.put('timelines', { key: 't', name: '旧档', created: 1 });
    tx.put('branches', {
      key, timeline: 't', name: '主线', created: 2, updated: 3, from: null,
      summary: {
        month: seed.month, startMonth: seed.startMonth, seed: seed.seed, player: seed.player.id === null ? null : seed.people[seed.player.id].name,
        living: seed.people.filter((person) => person.died === null).length, sandboxed: seed.player.sandboxed, mods: [],
      },
      world: seed, events: events.length, hash: hashOf(seed), mods: [],
    });
    for (let i = 0; i * CHUNK < events.length; i += 1) tx.put('chunks', { key: [key, i], events: events.slice(i * CHUNK, (i + 1) * CHUNK) });
  });
  const service = new GameService(db, hooks);
  try {
    await service.open(key);
    await service.snapshot('较早', key);
    expect(await service.command({ type: 'cancelActivity' }, key)).not.toHaveProperty('code');
    expect(await service.command({ type: 'startProject', project: 'create', name: '冬雪' }, key)).not.toHaveProperty('code');
    const first = await service.advance({ months: 12, interrupts: [], expectedBranch: key });
    expect([first.months, first.world.month, first.world.projects!.moves.length]).toEqual([12, 72, 64]);
    await service.snapshot('中段', key);
    const second = await service.advance({ months: 24, interrupts: [], expectedBranch: key });
    expect([second.months, second.world.month, second.world.projects!.moves.length]).toEqual([24, 96, 65]);
    await service.snapshot('终段', key);
  } finally {
    service.close();
  }
  const saved = await db.run('readonly', async (tx) => ({
    branch: (await tx.get('branches', key))! as BranchRecord,
    points: await tx.all('points') as PointRecord[],
  }));
  await db.run('readwrite', async (tx) => {
    const branchWorld = toLegacy104(saved.branch.world);
    tx.put('branches', { ...saved.branch, world: branchWorld, hash: hashOf(branchWorld) });
    for (const point of saved.points) {
      const pointWorld = toLegacy104(point.world);
      tx.put('points', { ...point, world: pointWorld, hash: hashOf(pointWorld) });
    }
  });
  const before = await readStores(db);
  return { db, key, before };
}

interface SampleCounts { running: number; shops: number; nets: number; moves: number }
interface ProjectsSample { tag: string; projects: unknown; counts: SampleCounts; localOk: boolean; fileOk: boolean }
interface MutableProjects {
  running?: Array<Record<string, unknown>>;
  shops?: unknown[];
  nets?: unknown[];
  moves?: unknown[];
  [key: string]: unknown;
}

const OLD_RUN_IDS = ['dojo', 'garden', 'beast', 'estate', 'network'] as const;
const oldMove = (i: number) => ({ id: `own${i + 1}`, name: `花${String.fromCodePoint(0x4e00 + (i % 200))}`, owner: 1 + Math.floor(i / 3), skill: 'ninjutsu' as const, power: 260, hit: 7300 });
const oldRun = (i: number) => ({ id: OLD_RUN_IDS[i % OLD_RUN_IDS.length], person: Math.floor(i / 2), done: 2, quality: 100, next: 5, asked: 0 });
const oldShop = (i: number) => ({ owner: i, town: 's1', income: 2 });
const oldNet = (i: number) => ({ owner: i, income: 6 });
const oldProjects = (counts: SampleCounts): MutableProjects => ({
  running: Array.from({ length: counts.running }, (_, i) => ({ ...oldRun(i) })),
  shops: Array.from({ length: counts.shops }, (_, i) => oldShop(i)),
  nets: Array.from({ length: counts.nets }, (_, i) => oldNet(i)),
  moves: Array.from({ length: counts.moves }, (_, i) => oldMove(i)),
});
const fileWithinLimits = (counts: SampleCounts): boolean => counts.running <= 8 && counts.shops <= 64 && counts.nets <= 64 && counts.moves <= 64;

type BadKind = 'extra-key' | 'run-extra-key' | 'ask-extra-key' | 'ask-missing' | 'ask-null' | 'missing-running' | 'missing-done' | 'missing-owner' | 'null-move' | 'null-running' | 'bad-shop' | 'bad-skill' | 'negative-count';
const badKinds: readonly BadKind[] = ['extra-key', 'run-extra-key', 'ask-extra-key', 'ask-missing', 'ask-null', 'missing-running', 'missing-done', 'missing-owner', 'null-move', 'null-running', 'bad-shop', 'bad-skill', 'negative-count'];

function badSample(kind: BadKind): ProjectsSample {
  const counts = { running: 1, shops: 1, nets: 1, moves: 2 };
  const projects = oldProjects(counts);
  const run = projects.running![0];
  const move = projects.moves![0] as Record<string, unknown>;
  switch (kind) {
    case 'extra-key': projects.extra = 1; break;
    case 'run-extra-key': run.extra = 1; break;
    case 'ask-extra-key': run.ask = { event: 1, month: 78, extra: 1 }; break;
    case 'ask-missing': run.ask = { event: 1 }; break;
    case 'ask-null': run.ask = null; break;
    case 'missing-running': delete projects.running; break;
    case 'missing-done': delete run.done; break;
    case 'missing-owner': delete (projects.shops![0] as Record<string, unknown>).owner; break;
    case 'null-move': projects.moves![0] = null; break;
    case 'null-running': projects.running = [null] as unknown as Array<Record<string, unknown>>; break;
    case 'bad-shop': projects.shops![0] = 'oops'; break;
    case 'bad-skill': move.skill = 'oops'; break;
    case 'negative-count': move.owner = -1; break;
  }
  return { tag: `bad/${kind}`, projects, counts, localOk: false, fileOk: false };
}

const validSample = (tag: string, counts: SampleCounts): ProjectsSample => ({
  tag, projects: oldProjects(counts), counts, localOk: true, fileOk: fileWithinLimits(counts),
});

const boundarySamples: ProjectsSample[] = [
  validSample('valid/moves64', { running: 0, shops: 0, nets: 0, moves: 64 }),
  validSample('valid/moves65', { running: 0, shops: 0, nets: 0, moves: 65 }),
  validSample('valid/moves80', { running: 0, shops: 0, nets: 0, moves: 80 }),
  validSample('valid/running9', { running: 9, shops: 0, nets: 0, moves: 2 }),
  validSample('valid/shops65', { running: 0, shops: 65, nets: 0, moves: 2 }),
  validSample('valid/nets65', { running: 0, shops: 0, nets: 65, moves: 2 }),
  validSample('valid/all-at-limit', { running: 8, shops: 64, nets: 64, moves: 64 }),
  badSample('extra-key'),
  badSample('run-extra-key'),
  badSample('ask-extra-key'),
  badSample('ask-missing'),
  badSample('ask-null'),
  badSample('missing-running'),
  badSample('missing-done'),
  badSample('missing-owner'),
  badSample('null-move'),
  badSample('null-running'),
  badSample('bad-shop'),
  badSample('bad-skill'),
  badSample('negative-count'),
];

const lengthChoices = (fixed: readonly number[], max: number): Arbitrary<number> => fc.oneof(fc.constantFrom(...fixed), fc.integer({ min: 0, max }));
const randomValidSamples: Arbitrary<ProjectsSample> = fc.record({
  running: lengthChoices([0, 1, 2, 8, 9], 9),
  shops: lengthChoices([0, 1, 64, 65], 70),
  nets: lengthChoices([0, 1, 64, 65], 70),
  moves: lengthChoices([0, 8, 63, 64, 65, 66, 80], 85),
}).map((counts) => validSample(`valid/random/${counts.running}/${counts.shops}/${counts.nets}/${counts.moves}`, counts));
const randomBadSamples: Arbitrary<ProjectsSample> = fc.constantFrom(...badKinds).map(badSample);

describe('1.104.0 本地 65 招旧档：文件数组限额只拦外部导入', () => {
  it('旧本地 96 月 65 招且有较早恢复点：两种打开、修复与读点都不自动回滚、不写、不删历史', async () => {
    const { db, key, before } = await legacySixtyFive();
    try {
      const branchBefore = before.branches[0];
      expect(branchBefore.world.month).toBe(96);
      expect(branchBefore.world.projects!.moves).toHaveLength(65);
      expect(branchBefore.events).toBe(3044);
      expect(worldSchema.safeParse(branchBefore.world).success).toBe(false);
      const raw = db.run.bind(db);
      let writes = 0;
      db.run = (mode, work) => { if (mode === 'readwrite') writes += 1; return raw(mode, work); };
      const service = new GameService(db, hooks);
      try {
        for (const recover of [false, true]) {
          writes = 0;
          const opened = await service.open(key, recover);
          expect(opened.recovered, `recover=${recover}`).toBe(false);
          expect(opened.recoveryReason, `recover=${recover}`).toBeUndefined();
          expect(opened.world.month, `recover=${recover}`).toBe(96);
          expect(opened.world.projects!.moves, `recover=${recover}`).toHaveLength(65);
          expect(opened.world.projects!.moves.at(-1), `recover=${recover}`).toMatchObject({ name: '冬雪' });
          expect(opened.events, `recover=${recover}`).toHaveLength(3044);
          expect(writes, `recover=${recover}`).toBe(0);
          service.close();
          expect(await readStores(db), `recover=${recover}`).toEqual(before);
        }
        writes = 0;
        const repaired = await service.repair(key);
        expect(repaired.recovered).toBe(false);
        expect(repaired.world.month).toBe(96);
        expect(repaired.world.projects!.moves).toHaveLength(65);
        expect(repaired.events).toHaveLength(3044);
        expect(writes).toBe(0);
        expect(await readStores(db)).toEqual(before);

        const listed = await service.points();
        const stored = before.points.find((point) => point.name === '较早')!;
        const earlier = listed.find((point) => point.key === stored.key);
        expect(earlier).toMatchObject({ key: stored.key, branch: key, kind: 'snapshot', name: '较早', month: 60, events: stored.events, hash: stored.hash });
        expect(earlier!.month).toBeLessThan(branchBefore.world.month);
        expect(listed.some((point) => point.events > earlier!.events)).toBe(true);
        await expect(service.rewind(earlier!.key, key)).rejects.toMatchObject({ code: 'POINTS_CHANGED' });
        expect(await readStores(db)).toEqual(before);
      } finally {
        service.close();
      }
    } finally {
      db.close();
    }
  });

  it('同样 65 招的旧外部文件仍按文件限额拒绝：decodeWorld 与 importWorld 返回 FILE_INVALID 且零写', async () => {
    const { db, key, before } = await legacySixtyFive();
    try {
      const branch = before.branches[0];
      const events = before.chunks
        .filter((chunk) => chunk.key[0] === key)
        .sort((a, b) => (a.key[1] as number) - (b.key[1] as number))
        .flatMap((chunk) => chunk.events);
      expect(events).toHaveLength(branch.events);
      expect(events).toHaveLength(3044);
      const currentShape: World = {
        ...branch.world,
        engine: '1.105.0',
        projects: { running: [], pending: [], sealed: [], shops: [], nets: [], moves: branch.world.projects!.moves },
      };
      expect(worldSchema.safeParse(currentShape).success).toBe(false);
      expect(worldSchema.safeParse({ ...currentShape, projects: { ...currentShape.projects!, moves: currentShape.projects!.moves.slice(0, 64) } }).success).toBe(true);
      const bytes = await encodeWorld('旧 65 招文件', branch.world, events, [], false);
      await expect(decodeWorld(bytes, new Map())).rejects.toMatchObject({ code: 'FILE_INVALID' });
      const raw = db.run.bind(db);
      let writes = 0;
      db.run = (mode, work) => { if (mode === 'readwrite') writes += 1; return raw(mode, work); };
      const service = new GameService(db, hooks);
      try {
        await expect(service.importWorld(bytes)).rejects.toMatchObject({ code: 'FILE_INVALID' });
        expect(writes).toBe(0);
        expect(await readStores(db)).toEqual(before);
      } finally {
        service.close();
      }
    } finally {
      db.close();
    }
  });

  it('旧本地恢复点自身 65 招也可读：从该点新建分支保留 65 招且不截断原分支与历史', async () => {
    const { db, key, before } = await legacySixtyFive();
    try {
      const latest = before.points.find((point) => point.name === '终段')!;
      expect(latest.month).toBe(96);
      expect(latest.world.projects!.moves).toHaveLength(65);
      expect(worldSchema.safeParse(latest.world).success).toBe(false);
      const raw = db.run.bind(db);
      let writes = 0;
      db.run = (mode, work) => { if (mode === 'readwrite') writes += 1; return raw(mode, work); };
      const service = new GameService(db, hooks);
      try {
        await service.open(key);
        writes = 0;
        const forked = await service.branch(latest.key, '六十五招分叉', key);
        expect(forked.world.month).toBe(96);
        expect(forked.world.projects!.moves).toHaveLength(65);
        expect(forked.events).toHaveLength(3044);
        expect(writes).toBeGreaterThan(0);
        const after = await readStores(db);
        expect(after.timelines).toEqual(before.timelines);
        expect(after.branches.find((item) => item.key === key)).toEqual(before.branches[0]);
        expect(after.points).toEqual(before.points);
        expect(after.chunks.filter((chunk) => chunk.key[0] === key)).toEqual(before.chunks);
        expect(after.branches).toHaveLength(before.branches.length + 1);
      } finally {
        service.close();
      }
    } finally {
      db.close();
    }
  });

  it('属性：旧档文件限额只作用于外部导入，不作用于本地记录，坏形状两路零写拒绝', async () => {
    const made = createWorld(content, { seed: 'legacy-0', start: 0, scenario: null })!;
    const selected = execute(made.world, content, { type: 'selectStart', person: 0 });
    if (!selected.ok) throw new Error(selected.code);
    const baseEvents = [...made.events, ...selected.events];
    const base = selected.world;
    const worldOf = (projects: unknown): World => {
      const world = structuredClone(base);
      world.engine = '1.104.0';
      world.projects = projects as unknown as World['projects'];
      return world;
    };
    const seen = new Set<string>();
    const check = async (sample: ProjectsSample): Promise<void> => {
      seen.add(sample.tag);
      const world = worldOf(sample.projects);
      const key = 't/main';
      const db = await Database.open(new IDBFactory());
      try {
        const raw = db.run.bind(db);
        await raw('readwrite', async (tx) => {
          tx.put('timelines', { key: 't', name: '旧档', created: 1 });
          tx.put('branches', {
            key, timeline: 't', name: '主线', created: 2, updated: 3, from: null,
            summary: { month: world.month, startMonth: world.startMonth, seed: world.seed, player: null, living: 0, sandboxed: false, mods: [] },
            world, events: baseEvents.length, hash: hashOf(world), mods: [],
          });
          for (let i = 0; i * CHUNK < baseEvents.length; i += 1) tx.put('chunks', { key: [key, i], events: baseEvents.slice(i * CHUNK, (i + 1) * CHUNK) });
        });
        const before = await readStores(db);
        let writes = 0;
        db.run = (mode, work) => { if (mode === 'readwrite') writes += 1; return raw(mode, work); };
        const service = new GameService(db, hooks);
        try {
          if (sample.localOk) {
            const opened = await service.open(key);
            expect(opened.recovered, sample.tag).toBe(false);
            expect(opened.world.month, sample.tag).toBe(0);
            expect(opened.world.projects!.moves, sample.tag).toHaveLength(sample.counts.moves);
            expect(writes, sample.tag).toBe(0);
            service.close();
            expect(await readStores(db), sample.tag).toEqual(before);
          } else {
            await expect(service.open(key), sample.tag).rejects.toMatchObject({ code: 'CORRUPT' });
            expect(writes, sample.tag).toBe(0);
            expect(await readStores(db), sample.tag).toEqual(before);
          }
          writes = 0;
          const bytes = await encodeWorld('旧档样本', world, baseEvents, [], false);
          if (sample.fileOk) {
            const imported = await service.importWorld(bytes);
            expect(imported.world.projects!.moves, sample.tag).toHaveLength(sample.counts.moves);
            service.close();
          } else {
            await expect(service.importWorld(bytes), sample.tag).rejects.toMatchObject({ code: 'FILE_INVALID' });
            expect(writes, sample.tag).toBe(0);
            expect(await readStores(db), sample.tag).toEqual(before);
          }
        } finally {
          service.close();
        }
      } finally {
        db.close();
      }
    };
    for (const sample of boundarySamples) await check(sample);
    await fc.assert(fc.asyncProperty(
      fc.oneof(
        { arbitrary: fc.constantFrom(...boundarySamples), weight: 2 },
        { arbitrary: randomValidSamples, weight: 3 },
        { arbitrary: randomBadSamples, weight: 3 },
      ),
      async (sample) => { await check(sample); },
    ), { numRuns: 36, seed: 20270103 });
    expect(boundarySamples.map((sample) => sample.tag).filter((tag) => !seen.has(tag))).toEqual([]);
    expect([...seen].some((tag) => tag.startsWith('valid/random/'))).toBe(true);
  });
});
