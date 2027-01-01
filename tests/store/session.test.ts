import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { expect, it } from 'vitest';
import fc from 'fast-check';
import { hashOf } from '../../src/engine/util';
import type { Command } from '../../src/engine/commands';
import { ENGINE_VERSION } from '../../src/engine/types';
import { Database, type BranchRecord, type ChunkRecord, type PointRecord } from '../../src/store/db';
import { StoreError } from '../../src/store/portable';
import { GameService, type AdvanceOptions, type Hooks } from '../../src/store/service';

const train = { type: 'train', skill: 'taijutsu', intense: false, months: 1 } as const;
const other = { ...train, skill: 'medicine' } as const;
const stale = /另一处已更新存档.*重新打开/;

// 两页共用同一库，浏览器不支持独占锁。时钟故意固定，不能仅靠写入时间判别冲突。
async function tabs() {
  const db = await Database.open(new IDBFactory());
  let n = 0;
  const hooks: Hooks = { newId: () => String(++n), now: () => 100, clock: () => 0,
    pause: async () => {}, lock: async () => () => {} };
  const a = new GameService(db, hooks), b = new GameService(db, hooks);
  const initial = (await a.create({ name: '双窗', seed: 'smoke-4', mods: [], start: 0, scenario: null }))!;
  const key = initial.branch.key, id = initial.world.player.id!;
  await a.command({ type: 'selectStart', person: id }, key);
  const { world } = await b.open(key);
  const request = { key, id, revision: world.revision, budget: 0, risk: 0, command: train };
  const stored = () => db.run('readonly', async tx => hashOf([await tx.all('branches'), await tx.all('chunks'), await tx.all('points')]));
  return { a, b, db, key, id, world, request, stored };
}

it('另一页已实练一月，旧页的手动安排、推进、快照、回退和修习都不能改写进度', async () => {
  const { a, b, key, request, stored } = await tabs();
  const [point] = await a.snapshot('开局', key);
  const fresh = await a.practice(request);
  const before = await stored();
  await expect(b.command(other, key)).rejects.toThrow(stale);
  await expect(b.advance({ months: 1, interrupts: [], expectedBranch: key })).rejects.toThrow(stale);
  await expect(b.snapshot('过期', key)).rejects.toThrow(stale);
  await expect(b.rewind(point.key, key)).rejects.toThrow(stale);
  await expect(b.deletePoint(point.key, key)).rejects.toThrow(stale);
  await expect(b.branch(null, '过期分支', key)).rejects.toThrow(stale);
  await expect(b.practice(request)).rejects.toThrow(stale);
  expect(await stored()).toBe(before);
  expect((await b.open(key)).world).toEqual(fresh.world);
  expect(await b.command(other, key)).not.toHaveProperty('code');
});

it('无锁双服务冲突的错误码为 BRANCH_CHANGED，写事务与随后重开都不受影响', async () => {
  const { a, b, key, request, stored } = await tabs();
  const [point] = await a.snapshot('开局', key);
  const fresh = await a.practice(request);
  const before = await stored();
  const conflicts: [string, () => Promise<unknown>][] = [
    ['command', () => b.command(other, key)],
    ['advance', () => b.advance({ months: 1, interrupts: [], expectedBranch: key })],
    ['snapshot', () => b.snapshot('过期', key)],
    ['rewind', () => b.rewind(point.key, key)],
    ['deletePoint', () => b.deletePoint(point.key, key)],
    ['branch', () => b.branch(null, '过期分支', key)],
    ['practice', () => b.practice(request)],
  ];
  for (const [name, call] of conflicts) {
    const error: unknown = await call().then(() => null, (caught: unknown) => caught);
    expect(error, `${name} 必须被 BRANCH_CHANGED 拒绝`).toBeInstanceOf(StoreError);
    expect((error as StoreError).code, `${name} 错误码`).toBe('BRANCH_CHANGED');
  }
  expect(await stored()).toBe(before);
  expect((await b.open(key)).world).toEqual(fresh.world);
  expect(await b.command(other, key)).not.toHaveProperty('code');
});

it('推进前核对恢复点，推演期间别处刚写入的命令也不会在月末被覆盖', async () => {
  const { a, b, db, key, stored } = await tabs();
  const run = db.run.bind(db);
  let writes = 0, latest = '';
  db.run = async (mode, work) => {
    if (mode === 'readwrite' && ++writes === 2) {
      await a.command(other, key);
      latest = await stored();
    }
    return run(mode, work);
  };
  await expect(b.advance({ months: 1, interrupts: [], expectedBranch: key })).rejects.toThrow(stale);
  expect(await stored()).toBe(latest);
  db.run = run;
  const points = await a.points();
  await expect(b.advance({ months: 1, interrupts: [], expectedBranch: key })).rejects.toThrow(stale);
  expect(await a.points()).toEqual(points);
  expect((await b.open(key)).world.month).toBe(0);
});

it('两页分别重放同一场交锋，旧页不能再次结算或重开交锋', async () => {
  const { a, b, world, id, key, stored } = await tabs();
  const foe = world.people.find(p => p.id !== id && p.loc === world.people[id].loc && p.died === null
    && p.captive === null && world.month - p.born >= 216 && p.vitality >= 200)!;
  const fight: Command = { type: 'fight', mode: 'sparring', objective: 'defeat', allies: [], enemies: [foe.id] };
  const choice = { move: 'auto', technique: null, target: null, stance: 'free', focus: null } as const;
  expect(await a.command(fight, key, true)).toHaveProperty('duel.round', 1);
  await expect(b.command(fight, key, true)).rejects.toThrow(stale);
  await b.open(key);
  await a.choose(choice, key);
  const before = await stored();
  await expect(b.choose(choice, key)).rejects.toThrow(stale);
  expect(await stored()).toBe(before);
  expect((await b.open(key)).events.filter(e => e.type === 'combat')).toHaveLength(1);
});

it('同刻回退后重排，月份、修订和事件数相同的旧页仍须重开。并发改名不丢失', async () => {
  const { a, b, key, stored } = await tabs();
  const [point] = await a.snapshot('原地', key);
  await a.command(train, key);
  const earlier = await b.open(key);
  await a.rewind(point.key, key);
  await a.command(other, key);
  const latest = await a.open(key);
  expect([latest.world.month, latest.world.revision, latest.events.length]).toEqual(
    [earlier.world.month, earlier.world.revision, earlier.events.length]);
  expect(hashOf(latest.world)).not.toBe(hashOf(earlier.world));
  const before = await stored();
  await expect(b.command({ type: 'rest', months: 1 }, key)).rejects.toThrow(stale);
  expect(await stored()).toBe(before);
  await b.open(key);
  await b.rename('branch', key, '新名字');
  await a.advance({ months: 1, interrupts: [], expectedBranch: key });
  expect((await a.open(key)).branch.name).toBe('新名字');
});

it('同一时刻、同样多的事件，世界校验值不同就不能写回', async () => {
  const { a, b, db, key, request, stored } = await tabs();
  // 模拟旧版本另一页写入，除世界内容和校验值外，其余元数据均相同。
  await db.run('readwrite', async tx => {
    const record = (await tx.get('branches', key))!;
    record.world.people[request.id].name = '另一页';
    tx.put('branches', { ...record, hash: hashOf(record.world) });
  });
  const before = await stored();
  await expect(a.practice(request)).rejects.toThrow(stale);
  await expect(b.command(other, key)).rejects.toThrow(stale);
  expect(await stored()).toBe(before);
});

it('旧档按磁盘中的校验值核对首次写入。写入失败后同一会话可重试', async () => {
  const { a, db, key, stored } = await tabs();
  await db.run('readwrite', async tx => {
    const record = (await tx.get('branches', key))!;
    record.world.engine = '1.101.0';
    tx.put('branches', { ...record, hash: hashOf(record.world) });
  });
  const upgraded = await a.open(key);
  expect(upgraded.world.engine).toBe(ENGINE_VERSION);
  const before = await stored(), run = db.run.bind(db);
  db.run = (mode, work) => run(mode, async tx => {
    const result = await work(tx);
    if (mode === 'readwrite') throw Error('磁盘已满');
    return result;
  });
  await expect(a.command(train, key)).rejects.toThrow('磁盘已满');
  db.run = run;
  expect(await stored()).toBe(before);
  expect(await a.command(train, key)).not.toHaveProperty('code');
  expect((await a.open(key)).world.revision).toBe(upgraded.world.revision + 1);
});

it('自动修复找到候选后，另一个窗口已经修好并继续游戏，不得再用先前的点截断历史', async () => {
  const { a, b, key, db, stored } = await tabs();
  await a.snapshot('恢复用', key);
  await a.command(train, key);
  await db.run('readwrite', async tx => {
    const record = (await tx.get('branches', key))!;
    tx.put('branches', { ...record, hash: '损坏' });
  });
  const run = db.run.bind(db);
  let latest = '';
  db.run = async (mode, work) => {
    if (mode === 'readwrite') {
      db.run = run;
      await a.repair(key);
      await a.command(other, key);
      latest = await stored();
    }
    return run(mode, work);
  };
  await expect(b.repair(key)).rejects.toThrow(stale);
  expect(await stored()).toBe(latest);
  expect((await b.open(key)).recovered).toBe(false);
});

it('确认回退后另一页才存快照，同一进度也不能删除没确认的点', async () => {
  const { a, b, db, key, request, stored } = await tabs();
  const [point] = await a.snapshot('开局', key);
  await a.practice(request);
  await b.open(key);
  const run = db.run.bind(db);
  let latest = '';
  // 在读完目标快照之后、回退写事务开始之前插入另一页的写入。
  db.run = async (mode, work) => {
    if (mode === 'readwrite') {
      db.run = run;
      await b.snapshot('另一页刚保存', key);
      latest = await stored();
    }
    return run(mode, work);
  };
  await expect(a.rewind(point.key, key, [])).rejects.toThrow(/存档点.*重新确认/);
  expect(await stored()).toBe(latest);
  await expect(a.rewind(point.key, key)).rejects.toThrow(/存档点.*重新确认/);
  expect(await stored()).toBe(latest);
});

it('确认回退按分支内的确切后续键核对，数量相同的替换也必须重新确认', async () => {
  const { a, b, key, request, stored } = await tabs();
  const [point] = await a.snapshot('开局', key);
  await a.practice(request);
  const list = await a.snapshot('后续', key);
  const later = list.filter(item => item.events > point.events).map(item => item.key);
  expect(later).toHaveLength(1);
  await b.open(key);
  await b.deletePoint(later[0], key);
  await b.snapshot('后续', key);
  const before = await stored();
  await expect(a.rewind(point.key, key, later)).rejects.toThrow(/存档点.*重新确认/);
  expect(await stored()).toBe(before);
  const updated = await a.snapshot('第二份', key);
  const confirmed = updated.filter(item => item.events > point.events).map(item => item.key);
  expect(confirmed).toHaveLength(2);
  expect((await a.rewind(point.key, key, confirmed.reverse())).world.month).toBe(point.month);
  expect(await a.points()).toEqual(list.filter(item => item.events <= point.events));
});

const STALE_WRITE = '当前存档已切换，本次未写入。请重新打开存档后再试。';
type GuardedMethod = 'command' | 'advance' | 'choose' | 'snapshot' | 'deletePoint' | 'branch' | 'rewind';
type WrongKind = 'sameTimeline' | 'foreign' | 'empty' | 'missing' | 'other';
const choice = { move: 'auto', technique: null, target: null, stance: 'free', focus: null } as const;

const invokeGuard = (service: GameService, method: GuardedMethod, point: string, key: string | undefined): Promise<unknown> => {
  switch (method) {
    case 'command':
      return key === undefined
        ? (service.command as unknown as (command: Command) => Promise<unknown>)(other)
        : service.command(other, key);
    case 'advance': {
      const options = key === undefined
        ? ({ months: 1, interrupts: [] } as unknown as AdvanceOptions)
        : { months: 1, interrupts: [], expectedBranch: key };
      return service.advance(options);
    }
    case 'choose':
      return key === undefined
        ? (service.choose as unknown as (input: typeof choice) => Promise<unknown>)(choice)
        : service.choose(choice, key);
    case 'snapshot':
      return key === undefined
        ? (service.snapshot as unknown as (name: string) => Promise<unknown>)('过期')
        : service.snapshot('过期', key);
    case 'deletePoint':
      return key === undefined
        ? (service.deletePoint as unknown as (pointKey: string) => Promise<unknown>)(point)
        : service.deletePoint(point, key);
    case 'branch':
      return key === undefined
        ? (service.branch as unknown as (target: null, name: string) => Promise<unknown>)(null, '过期分支')
        : service.branch(null, '过期分支', key);
    case 'rewind':
      return key === undefined
        ? (service.rewind as unknown as (pointKey: string) => Promise<unknown>)(point)
        : service.rewind(point, key, []);
  }
};

interface GuardSetup {
  service: GameService;
  keyA: string;
  keyB: string;
  keyForeign: string;
  pointKey: string;
  keyFor: (kind: WrongKind) => string | undefined;
  writes: () => number;
  resetWrites: () => void;
  locks: () => string[];
  stores: () => Promise<{ timelines: unknown[]; branches: BranchRecord[]; chunks: ChunkRecord[]; points: PointRecord[]; mods: unknown[]; sets: unknown[]; drafts: unknown[] }>;
  close: () => void;
}

const guardSetup = async (): Promise<GuardSetup> => {
  const factory = new IDBFactory();
  const db = await Database.open(factory);
  const readDb = await Database.open(factory);
  let n = 0;
  let clock = 0;
  const held = new Set<string>();
  const hooks: Hooks = {
    newId: () => String(++n), now: () => (clock += 1), clock: () => 0, pause: async () => {},
    lock: async (name) => {
      if (held.has(name)) return null;
      held.add(name);
      return () => void held.delete(name);
    },
  };
  const service = new GameService(db, hooks);
  const created = (await service.create({ name: '会话A', seed: 'session-r3', start: 0, scenario: null, mods: [] }))!;
  const keyA = created.branch.key;
  await service.snapshot('目标点', keyA);
  const [point] = await service.points();
  const sibling = await service.branch(null, 'B', keyA);
  const keyB = sibling.branch.key;
  await service.open(keyA);
  const foreign = (await service.create({ name: '异线', seed: 'session-other', start: 0, scenario: null, mods: [] }))!;
  const keyForeign = foreign.branch.key;
  await service.open(keyA);
  let writes = 0;
  const run = db.run.bind(db);
  db.run = (mode, work) => {
    if (mode === 'readwrite') writes += 1;
    return run(mode, work);
  };
  return {
    service, keyA, keyB, keyForeign, pointKey: point.key,
    keyFor: (kind) => {
      if (kind === 'sameTimeline') return keyB;
      if (kind === 'foreign') return keyForeign;
      if (kind === 'empty') return '';
      if (kind === 'missing') return undefined;
      return `${keyA}x`;
    },
    writes: () => writes,
    resetWrites: () => { writes = 0; },
    locks: () => [...held].sort(),
    stores: () => readDb.run('readonly', async (tx) => ({
      timelines: await tx.all('timelines'),
      branches: await tx.all('branches'),
      chunks: await tx.all('chunks'),
      points: await tx.all('points'),
      mods: await tx.all('mods'),
      sets: await tx.all('sets'),
      drafts: await tx.all('drafts'),
    })),
    close: () => { service.close(); db.close(); readDb.close(); },
  };
};

const expectRejected = async (setup: GuardSetup, method: GuardedMethod, kind: WrongKind): Promise<void> => {
  const key = setup.keyFor(kind);
  const before = await setup.stores();
  const locksBefore = setup.locks();
  setup.resetWrites();
  const error: unknown = await invokeGuard(setup.service, method, setup.pointKey, key).then(() => null, (caught: unknown) => caught);
  expect(error, `${method}/${kind} 必须以 StoreError 拒绝`).toBeInstanceOf(StoreError);
  expect((error as StoreError).code, `${method}/${kind} 拒绝码`).toBe('BRANCH_CHANGED');
  expect((error as StoreError).message, `${method}/${kind} 中文原因`).toBe(STALE_WRITE);
  expect(setup.writes(), `${method}/${kind} 不得开启写事务`).toBe(0);
  expect(await setup.stores(), `${method}/${kind} 库不得改变`).toEqual(before);
  expect(setup.locks(), `${method}/${kind} 持锁不得改变`).toEqual(locksBefore);
};

it('所有依赖当前会话的写入：同时间线 B、异线、空或缺失预期键均按 BRANCH_CHANGED 拒绝，零副作用', async () => {
  const setup = await guardSetup();
  try {
    const methods: GuardedMethod[] = ['command', 'advance', 'choose', 'snapshot', 'deletePoint', 'branch', 'rewind'];
    const kinds: WrongKind[] = ['sameTimeline', 'foreign', 'empty', 'missing', 'other'];
    expect(setup.locks()).toEqual([`shinobi:${setup.keyA}`]);
    for (const method of methods) {
      for (const kind of kinds) await expectRejected(setup, method, kind);
    }
  } finally {
    setup.close();
  }
});

it('任意受保护写方法与错键形态：BRANCH_CHANGED 拒绝、零写事务、库与持锁逐项不变（属性测试）', async () => {
  const seen = new Set<GuardedMethod>();
  await fc.assert(fc.asyncProperty(
    fc.shuffledSubarray<GuardedMethod>(['command', 'advance', 'choose', 'snapshot', 'deletePoint', 'branch', 'rewind'], { minLength: 1, maxLength: 3 }),
    fc.integer({ min: 0, max: 4 }),
    async (methods, rotation) => {
      const setup = await guardSetup();
      try {
        const kinds: WrongKind[] = ['sameTimeline', 'foreign', 'empty', 'missing', 'other'];
        for (const method of methods) {
          seen.add(method);
          for (let index = 0; index < kinds.length; index += 1) {
            await expectRejected(setup, method, kinds[(index + rotation) % kinds.length]);
          }
        }
      } finally {
        setup.close();
      }
    },
  ), { numRuns: 21, seed: 20270105 });
  expect(seen.size).toBe(7);
});

const freshService = async () => {
  const factory = new IDBFactory();
  const db = await Database.open(factory);
  let n = 0;
  let clock = 0;
  const hooks: Hooks = { newId: () => String(++n), now: () => (clock += 1), clock: () => 0, pause: async () => {}, lock: async () => () => {} };
  const service = new GameService(db, hooks);
  const opened = (await service.create({ name: '合法对照', seed: 'session-legal', start: 0, scenario: null, mods: [] }))!;
  return { service, db, key: opened.branch.key, world: opened.world, close: () => { service.close(); db.close(); } };
};

it('同一预期分支键的合法对照仍能写入；原同键旧头拒绝仍按原中文原因生效', async () => {
  {
    const s = await freshService();
    try {
      const id = s.world.player.id!;
      const result = await s.service.command({ type: 'selectStart', person: id }, s.key);
      expect(result).not.toHaveProperty('code');
      expect('world' in result && result.world.player.id).toBe(id);
    } finally { s.close(); }
  }
  {
    const s = await freshService();
    try {
      const result = await s.service.advance({ months: 1, interrupts: [], expectedBranch: s.key });
      expect(result.months).toBeGreaterThan(0);
    } finally { s.close(); }
  }
  {
    const s = await freshService();
    try {
      const points = await s.service.snapshot('合法快照', s.key);
      expect(points.some((point) => point.name === '合法快照')).toBe(true);
    } finally { s.close(); }
  }
  {
    const s = await freshService();
    try {
      const [point] = await s.service.snapshot('用完删除', s.key);
      expect(await s.service.deletePoint(point.key, s.key)).toEqual([]);
    } finally { s.close(); }
  }
  {
    const s = await freshService();
    try {
      const opened = await s.service.branch(null, '合法分支', s.key);
      expect(opened.branch.from).toEqual({ branch: s.key, month: s.world.month });
      expect(opened.branch.key).not.toBe(s.key);
    } finally { s.close(); }
  }
  {
    const s = await freshService();
    try {
      const [point] = await s.service.snapshot('起点', s.key);
      await s.service.advance({ months: 1, interrupts: [], expectedBranch: s.key });
      const back = await s.service.rewind(point.key, s.key, []);
      expect(back.world.month).toBe(point.month);
      expect(back.events).toHaveLength(point.events);
    } finally { s.close(); }
  }
  {
    const s = await freshService();
    try {
      const id = s.world.player.id!;
      await s.service.command({ type: 'selectStart', person: id }, s.key);
      const foe = s.world.people.find((person) => person.id !== id && person.loc === s.world.people[id].loc && person.died === null
        && person.captive === null && s.world.month - person.born >= 216 && person.vitality >= 200)!;
      const fight: Command = { type: 'fight', mode: 'sparring', objective: 'defeat', allies: [], enemies: [foe.id] };
      expect(await s.service.command(fight, s.key, true)).toHaveProperty('duel.round', 1);
      const next = await s.service.choose(choice, s.key);
      expect(next).toHaveProperty('world');
    } finally { s.close(); }
  }
});
