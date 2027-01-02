import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { gunzipSync } from 'node:zlib';
import { Database } from '../../src/store/db';
import { GameService, type Hooks, type NewWorld } from '../../src/store/service';
import { worldSchema } from '../../src/store/schema';
import { hashOf } from '../../src/engine/util';
import { draw } from '../../src/engine/rng';
import { ROGUE } from '../../src/engine/systems/rogue';
import type { World } from '../../src/engine/types';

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
const base: NewWorld = { name: '观察世界', seed: 'store', start: 0, scenario: null, mods: [] };
const code = async (work: Promise<unknown>): Promise<string> => work.then(() => 'ok', (error: { code?: string; message: string }) => error.code ?? error.message);
const searchKeys = (value: unknown, keys: string[]): boolean => {
  if (Array.isArray(value)) return value.some((item) => searchKeys(item, keys));
  if (value !== null && typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>).some(([key, item]) => keys.includes(key) || searchKeys(item, keys));
  }
  return false;
};

async function fresh() {
  const database = await Database.open(new IDBFactory());
  const game = new GameService(database, hooks);
  const opened = (await game.create(base))!;
  return { database, game, opened, key: opened.branch.key, target: opened.world.player.id! };
}

function advanceOne(game: GameService, key: string, extra: Partial<{ manual: boolean }> = {}) {
  return game.advance({ months: 1, interrupts: [], expectedBranch: key, ...extra });
}

async function installChallenge(game: GameService, database: Database, key: string): Promise<void> {
  game.close();
  await database.run('readwrite', async (tx) => {
    const record = (await tx.get('branches', key))!;
    const world = structuredClone(record.world);
    const me = world.people[world.player.id!];
    const busy = new Set<number>([
      ...world.offices.map((office) => office.holder).filter((id): id is number => id !== null),
      ...world.institutions.flatMap((item) => item.roles.filter((id): id is number => id !== null)),
      ...(world.squads ?? []).flatMap((item) => [item.leader, ...item.members.map((member) => member.id)]),
      ...(world.bonds ?? []).flatMap((item) => [item.pupil, item.mentor]),
    ]);
    const others = world.people.filter((person) => person.id !== me.id && person.died === null && person.captive === null
      && person.activity === null && world.month - person.born >= 216 && !busy.has(person.id));
    const from = others[0];
    for (const person of [me, from]) {
      person.loc = me.loc;
      person.captive = null;
      person.activity = null;
      person.vitality = 1000;
      person.energy = 1000;
    }
    from.skills = { ninjutsu: 700, taijutsu: 700, genjutsu: 700, medicine: 0, craft: 0, administration: 0, scholarship: 0 };
    world.challenge = { from: from.id, to: me.id, player: me.id, side: 0, mode: 'sparring', ours: [], theirs: [], hired: [], hunt: true, expires: world.month };
    let rogue = 0;
    while (draw(world.seed, { rogue }, 'rogue', 10000) < ROGUE.evadeBP) rogue += 1;
    world.rng.rogue = rogue;
    tx.put('branches', { ...record, world, hash: hashOf(world) });
  });
  await game.open(key);
}

beforeEach(async () => {
  factory = new IDBFactory();
  locks.clear();
  db = await Database.open(factory);
  service = new GameService(db, hooks);
});

describe('决策观察', () => {
  it('默认关闭，只有显式开发开关才能查询、选择与清理', async () => {
    const opened = (await service.create(base))!;
    const person = opened.world.player.id!;
    const key = opened.branch.key;
    expect(await code(service.trackDecision(person, key, false))).toBe('DEV_ONLY');
    expect(await code(service.getDecisionTrace(person, key, false))).toBe('DEV_ONLY');
    expect(await code(service.getDecisionTrace(person, key))).toBe('DEV_ONLY');
    expect(await code(service.clearDecisionTrace(key, false))).toBe('DEV_ONLY');
    expect(await service.getDecisionTrace(person, key, true)).toEqual({ person: null, branch: null, traces: [], limit: 32 });
    await advanceOne(service, key);
    expect((await service.getDecisionTrace(person, key, true)).traces).toEqual([]);
    expect(await code(service.trackDecision(person, key, true))).toBe('ok');
    expect(await code(service.trackDecision(9999, key, true))).toBe('INVALID_REQUEST');
    expect(await code(service.trackDecision(person, 'other/branch', true))).toBe('BRANCH_CHANGED');
  });

  it('只跟踪选中人物，提交后才有记录，连读十次结果一致且不改存档', async () => {
    const opened = (await service.create(base))!;
    const key = opened.branch.key;
    const target = opened.world.people.find((person) => person.id !== opened.world.player.id && person.died === null)!.id;
    await service.trackDecision(target, key, true);
    expect((await service.getDecisionTrace(target, key, true)).traces).toEqual([]);
    const result = await advanceOne(service, key);
    expect(result.months).toBe(1);
    const before = await service.exportWorld(false);
    const first = await service.getDecisionTrace(target, key, true);
    expect(first.branch).toBe(key);
    expect(first.person).toBe(target);
    expect(first.traces.length).toBe(1);
    expect(first.traces[0].person).toBe(target);
    expect(first.traces[0].month).toBe(result.world.month);
    expect(first.traces[0].stop !== null || first.traces[0].action !== null).toBe(true);
    for (let i = 0; i < 10; i += 1) expect(await service.getDecisionTrace(target, key, true)).toEqual(first);
    expect(await service.exportWorld(false)).toEqual(before);
    const body = JSON.parse(gunzipSync(Buffer.from(before)).toString()) as { world: World; events: unknown[] };
    expect(worldSchema.safeParse(body.world).success).toBe(true);
    expect(searchKeys(body.world, ['trace', 'traces', 'decisionTrace', 'blocked', 'evidence'])).toBe(false);
    expect(searchKeys(body.events, ['trace', 'traces', 'decisionTrace', 'blocked', 'evidence'])).toBe(false);
    expect(hashOf(body.world)).toBe(hashOf(result.world));
    // 未跟踪的人与错误分支都看不到这份记录
    const other = opened.world.people.find((person) => person.id !== target && person.died === null)!.id;
    expect((await service.getDecisionTrace(other, key, true)).traces).toEqual([]);
    expect((await service.getDecisionTrace(target, 'other/branch', true)).traces).toEqual([]);
  });

  it('最近三十二次为上限，溢出淘汰最旧记录', async () => {
    const opened = (await service.create(base))!;
    const key = opened.branch.key;
    const target = opened.world.player.id!;
    await service.trackDecision(target, key, true);
    for (let i = 0; i < 40; i += 1) await advanceOne(service, key);
    const state = await service.getDecisionTrace(target, key, true);
    expect(state.traces).toHaveLength(32);
    expect(state.traces.map((trace) => trace.month)).toEqual(Array.from({ length: 32 }, (_, index) => index + 9));
  });

  it('换人、清除、关闭调试和切分支都会清空旧记录', async () => {
    const opened = (await service.create(base))!;
    const key = opened.branch.key;
    const [a, b] = opened.world.people.filter((person) => person.died === null).map((person) => person.id);
    await service.trackDecision(a, key, true);
    await advanceOne(service, key);
    expect((await service.getDecisionTrace(a, key, true)).traces.length).toBe(1);
    await service.trackDecision(b, key, true);
    expect((await service.getDecisionTrace(a, key, true)).traces).toEqual([]);
    expect((await service.getDecisionTrace(b, key, true)).traces).toEqual([]);
    await advanceOne(service, key);
    expect((await service.getDecisionTrace(b, key, true)).traces.every((trace) => trace.person === b)).toBe(true);
    await service.clearDecisionTrace(key, true);
    expect((await service.getDecisionTrace(b, key, true)).traces).toEqual([]);
    await service.trackDecision(a, key, true);
    await advanceOne(service, key);
    await service.trackDecision(null, key, true);
    expect((await service.getDecisionTrace(a, key, true)).traces).toEqual([]);
    await service.trackDecision(a, key, true);
    await advanceOne(service, key);
    const branch = await service.branch(null, '支线', key);
    expect((await service.getDecisionTrace(a, branch.branch.key, true)).traces).toEqual([]);
    await service.trackDecision(a, branch.branch.key, true);
    await advanceOne(service, branch.branch.key);
    expect((await service.getDecisionTrace(a, branch.branch.key, true)).traces.length).toBe(1);
    await service.open(key, true);
    expect((await service.getDecisionTrace(a, key, true)).traces).toEqual([]);
  });

  it('关闭、重开、回退恢复点和导入都清空记录，不串到别的会话', async () => {
    const opened = (await service.create(base))!;
    const key = opened.branch.key;
    const target = opened.world.player.id!;
    await service.snapshot('起点', key);
    await service.trackDecision(target, key, true);
    await advanceOne(service, key);
    const points = await service.points();
    expect((await service.getDecisionTrace(target, key, true)).traces.length).toBe(1);
    await service.rewind(points[0].key, key);
    expect((await service.getDecisionTrace(target, key, true)).traces).toEqual([]);
    await service.trackDecision(target, key, true);
    await advanceOne(service, key);
    service.close();
    await service.open(key, true);
    expect((await service.getDecisionTrace(target, key, true)).traces).toEqual([]);
    await service.trackDecision(target, key, true);
    await advanceOne(service, key);
    const file = await service.exportWorld(false);
    const imported = await service.importWorld(file);
    expect((await service.getDecisionTrace(target, imported.branch.key, true)).traces).toEqual([]);
    expect((await service.getDecisionTrace(target, key, true)).traces).toEqual([]);
    // 损坏后从恢复点还原同样清空
    await service.trackDecision(target, imported.branch.key, true);
    await advanceOne(service, imported.branch.key);
    expect((await service.getDecisionTrace(target, imported.branch.key, true)).traces.length).toBe(1);
    service.close();
    await db.run('readwrite', async (tx) => {
      const record = (await tx.get('branches', imported.branch.key))!;
      tx.put('branches', { ...record, hash: 'broken' });
    });
    const recovered = await service.open(imported.branch.key, true);
    expect(recovered.recovered).toBe(true);
    expect((await service.getDecisionTrace(target, imported.branch.key, true)).traces).toEqual([]);
  });

  it('写盘失败不发布草稿，重试成功只留下实际提交的记录', async () => {
    const opened = (await service.create(base))!;
    const key = opened.branch.key;
    const target = opened.world.player.id!;
    await service.trackDecision(target, key, true);
    const run = db.run.bind(db);
    db.run = (mode, work) => run(mode, (tx) => work({ ...tx, put: (store, value) => {
      tx.put(store, value);
      if (store === 'branches' && 'world' in value && value.world.month === 2) throw new Error('存档中断');
    } }));
    await expect(service.advance({ months: 2, interrupts: [], expectedBranch: key })).rejects.toThrow('存档中断');
    db.run = run;
    expect((await service.getDecisionTrace(target, key, true)).traces).toEqual([]);
    const retry = await service.advance({ months: 2, interrupts: [], expectedBranch: key });
    expect(retry.months).toBe(2);
    expect((await service.getDecisionTrace(target, key, true)).traces.map((trace) => trace.month)).toEqual([1, 2]);
  });

  it('推进中途取消只留下已提交的月份，续推到下月不重复记录', async () => {
    const db2 = await Database.open(new IDBFactory());
    let stop = false;
    let tick = 0;
    const slow = new GameService(db2, {
      ...hooks,
      clock: () => {
        tick += 100;
        return tick;
      },
      pause: async () => {
        if (stop) slow.cancel();
      },
    });
    const opened = (await slow.create(base))!;
    const key = opened.branch.key;
    const target = opened.world.player.id!;
    await slow.trackDecision(target, key, true);
    stop = true;
    const first = await slow.advance({ months: 5, interrupts: [], expectedBranch: key });
    expect(first.cancelled).toBe(true);
    expect(first.months).toBe(1);
    expect((await slow.getDecisionTrace(target, key, true)).traces.map((trace) => trace.month)).toEqual([1]);
    stop = false;
    const next = await slow.advance({ months: 1, interrupts: [], expectedBranch: key });
    expect(next.months).toBe(1);
    expect((await slow.getDecisionTrace(target, key, true)).traces.map((trace) => trace.month)).toEqual([1, 2]);
    slow.close();
  });

  it('NeedChoice 回退丢弃未提交草稿，重放打完后每个决定只记录一次', async () => {
    const opened = (await service.create(base))!;
    const key = opened.branch.key;
    const target = opened.world.player.id!;
    await installChallenge(service, db, key);
    await service.trackDecision(target, key, true);
    const first = await service.advance({ months: 1, interrupts: [], manual: true, expectedBranch: key });
    expect(first.reasons).toContain('duel');
    expect((await service.getDecisionTrace(target, key, true)).traces).toEqual([]);
    let finished = false;
    for (let i = 0; i < 60 && !finished; i += 1) {
      const reply = await service.choose({ move: 'auto', technique: null, target: null, stance: 'free', focus: null }, key);
      if (reply.duel === undefined) finished = true;
    }
    expect(finished).toBe(true);
    const state = await service.getDecisionTrace(target, key, true);
    expect(state.traces.map((trace) => trace.month)).toEqual([1]);
    expect(state.traces[0].person).toBe(target);
    expect(state.traces[0].stop !== null || state.traces[0].action !== null).toBe(true);
  });

  it('关闭、开启、反复切换三路推进的世界、事件、随机流与下一月结果完全一致', async () => {
    const worlds = await Promise.all([fresh(), fresh(), fresh()]);
    const target = worlds[0].opened.world.player.id!;
    const other = worlds[0].opened.world.people.find((person) => person.id !== target && person.died === null)!.id;
    const records: { hash: string; events: unknown[]; rng: Record<string, number>; next: unknown }[] = [];
    for (const index of [0, 1, 2]) {
      const { game, key } = worlds[index];
      if (index === 1) await game.trackDecision(target, key, true);
      for (let month = 1; month <= 3; month += 1) {
        if (index === 2) {
          if (month === 2) await game.trackDecision(null, key, true);
          else await game.trackDecision(target, key, true);
          if (month === 1) {
            for (let read = 0; read < 10; read += 1) await game.getDecisionTrace(target, key, true);
            await game.trackDecision(other, key, true);
            await game.trackDecision(target, key, true);
          }
        }
        const step = await advanceOne(game, key);
        if (index === 1) for (let read = 0; read < 10; read += 1) await game.getDecisionTrace(target, key, true);
        expect(step.months).toBe(1);
      }
      const next = await advanceOne(game, key);
      const exported = await game.exportWorld(false);
      const body = JSON.parse(gunzipSync(Buffer.from(exported)).toString()) as { world: World; events: unknown[] };
      records.push({ hash: hashOf(body.world), events: body.events, rng: body.world.rng, next: { events: next.events, month: next.world.month } });
      for (const stream of ['decide', 'pass', 'combo']) expect(body.world.rng[stream] ?? 0).toBeGreaterThanOrEqual(0);
    }
    expect(records[1].hash).toBe(records[0].hash);
    expect(records[2].hash).toBe(records[0].hash);
    expect(records[1].events).toEqual(records[0].events);
    expect(records[2].events).toEqual(records[0].events);
    expect(records[1].rng).toEqual(records[0].rng);
    expect(records[2].rng).toEqual(records[0].rng);
    expect(records[1].next).toEqual(records[0].next);
    expect(records[2].next).toEqual(records[0].next);
  });
});
