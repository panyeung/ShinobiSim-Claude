import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { expect, it } from 'vitest';
import { hashOf } from '../../src/engine/util';
import type { Command } from '../../src/engine/commands';
import { ENGINE_VERSION } from '../../src/engine/types';
import { Database } from '../../src/store/db';
import { StoreError } from '../../src/store/portable';
import { GameService, type Hooks } from '../../src/store/service';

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
  await a.command({ type: 'selectStart', person: id });
  const { world } = await b.open(key);
  const request = { key, id, revision: world.revision, budget: 0, risk: 0, command: train };
  const stored = () => db.run('readonly', async tx => hashOf([await tx.all('branches'), await tx.all('chunks'), await tx.all('points')]));
  return { a, b, db, key, id, world, request, stored };
}

it('另一页已实练一月，旧页的手动安排、推进、快照、回退和修习都不能改写进度', async () => {
  const { a, b, key, request, stored } = await tabs();
  const [point] = await a.snapshot('开局');
  const fresh = await a.practice(request);
  const before = await stored();
  await expect(b.command(other)).rejects.toThrow(stale);
  await expect(b.advance({ months: 1, interrupts: [] })).rejects.toThrow(stale);
  await expect(b.snapshot('过期')).rejects.toThrow(stale);
  await expect(b.rewind(point.key)).rejects.toThrow(stale);
  await expect(b.deletePoint(point.key)).rejects.toThrow(stale);
  await expect(b.branch(null, '过期分支')).rejects.toThrow(stale);
  await expect(b.practice(request)).rejects.toThrow(stale);
  expect(await stored()).toBe(before);
  expect((await b.open(key)).world).toEqual(fresh.world);
  expect(await b.command(other)).not.toHaveProperty('code');
});

it('无锁双服务冲突的错误码为 BRANCH_CHANGED，写事务与随后重开都不受影响', async () => {
  const { a, b, key, request, stored } = await tabs();
  const [point] = await a.snapshot('开局');
  const fresh = await a.practice(request);
  const before = await stored();
  const conflicts: [string, () => Promise<unknown>][] = [
    ['command', () => b.command(other)],
    ['advance', () => b.advance({ months: 1, interrupts: [] })],
    ['snapshot', () => b.snapshot('过期')],
    ['rewind', () => b.rewind(point.key)],
    ['deletePoint', () => b.deletePoint(point.key)],
    ['branch', () => b.branch(null, '过期分支')],
    ['practice', () => b.practice(request)],
  ];
  for (const [name, call] of conflicts) {
    const error: unknown = await call().then(() => null, (caught: unknown) => caught);
    expect(error, `${name} 必须被 BRANCH_CHANGED 拒绝`).toBeInstanceOf(StoreError);
    expect((error as StoreError).code, `${name} 错误码`).toBe('BRANCH_CHANGED');
  }
  expect(await stored()).toBe(before);
  expect((await b.open(key)).world).toEqual(fresh.world);
  expect(await b.command(other)).not.toHaveProperty('code');
});

it('推进前核对恢复点，推演期间别处刚写入的命令也不会在月末被覆盖', async () => {
  const { a, b, db, key, stored } = await tabs();
  const run = db.run.bind(db);
  let writes = 0, latest = '';
  db.run = async (mode, work) => {
    if (mode === 'readwrite' && ++writes === 2) {
      await a.command(other);
      latest = await stored();
    }
    return run(mode, work);
  };
  await expect(b.advance({ months: 1, interrupts: [] })).rejects.toThrow(stale);
  expect(await stored()).toBe(latest);
  db.run = run;
  const points = await a.points();
  await expect(b.advance({ months: 1, interrupts: [] })).rejects.toThrow(stale);
  expect(await a.points()).toEqual(points);
  expect((await b.open(key)).world.month).toBe(0);
});

it('两页分别重放同一场交锋，旧页不能再次结算或重开交锋', async () => {
  const { a, b, world, id, key, stored } = await tabs();
  const foe = world.people.find(p => p.id !== id && p.loc === world.people[id].loc && p.died === null
    && p.captive === null && world.month - p.born >= 216 && p.vitality >= 200)!;
  const fight: Command = { type: 'fight', mode: 'sparring', objective: 'defeat', allies: [], enemies: [foe.id] };
  const choice = { move: 'auto', technique: null, target: null, stance: 'free', focus: null } as const;
  expect(await a.command(fight, true)).toHaveProperty('duel.round', 1);
  await expect(b.command(fight, true)).rejects.toThrow(stale);
  await b.open(key);
  await a.choose(choice);
  const before = await stored();
  await expect(b.choose(choice)).rejects.toThrow(stale);
  expect(await stored()).toBe(before);
  expect((await b.open(key)).events.filter(e => e.type === 'combat')).toHaveLength(1);
});

it('同刻回退后重排，月份、修订和事件数相同的旧页仍须重开。并发改名不丢失', async () => {
  const { a, b, key, stored } = await tabs();
  const [point] = await a.snapshot('原地');
  await a.command(train);
  const earlier = await b.open(key);
  await a.rewind(point.key);
  await a.command(other);
  const latest = await a.open(key);
  expect([latest.world.month, latest.world.revision, latest.events.length]).toEqual(
    [earlier.world.month, earlier.world.revision, earlier.events.length]);
  expect(hashOf(latest.world)).not.toBe(hashOf(earlier.world));
  const before = await stored();
  await expect(b.command({ type: 'rest', months: 1 })).rejects.toThrow(stale);
  expect(await stored()).toBe(before);
  await b.open(key);
  await b.rename('branch', key, '新名字');
  await a.advance({ months: 1, interrupts: [] });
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
  await expect(b.command(other)).rejects.toThrow(stale);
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
  await expect(a.command(train)).rejects.toThrow('磁盘已满');
  db.run = run;
  expect(await stored()).toBe(before);
  expect(await a.command(train)).not.toHaveProperty('code');
  expect((await a.open(key)).world.revision).toBe(upgraded.world.revision + 1);
});

it('自动修复找到候选后，另一个窗口已经修好并继续游戏，不得再用先前的点截断历史', async () => {
  const { a, b, key, db, stored } = await tabs();
  await a.snapshot('恢复用');
  await a.command(train);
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
      await a.command(other);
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
  const [point] = await a.snapshot('开局');
  await a.practice(request);
  await b.open(key);
  const run = db.run.bind(db);
  let latest = '';
  // 在读完目标快照之后、回退写事务开始之前插入另一页的写入。
  db.run = async (mode, work) => {
    if (mode === 'readwrite') {
      db.run = run;
      await b.snapshot('另一页刚保存');
      latest = await stored();
    }
    return run(mode, work);
  };
  await expect(a.rewind(point.key, [])).rejects.toThrow(/存档点.*重新确认/);
  expect(await stored()).toBe(latest);
  await expect(a.rewind(point.key)).rejects.toThrow(/存档点.*重新确认/);
  expect(await stored()).toBe(latest);
});

it('确认回退按分支内的确切后续键核对，数量相同的替换也必须重新确认', async () => {
  const { a, b, key, request, stored } = await tabs();
  const [point] = await a.snapshot('开局');
  await a.practice(request);
  const list = await a.snapshot('后续');
  const later = list.filter(item => item.events > point.events).map(item => item.key);
  expect(later).toHaveLength(1);
  await b.open(key);
  await b.deletePoint(later[0]);
  await b.snapshot('后续');
  const before = await stored();
  await expect(a.rewind(point.key, later)).rejects.toThrow(/存档点.*重新确认/);
  expect(await stored()).toBe(before);
  const updated = await a.snapshot('第二份');
  const confirmed = updated.filter(item => item.events > point.events).map(item => item.key);
  expect(confirmed).toHaveLength(2);
  expect((await a.rewind(point.key, confirmed.reverse())).world.month).toBe(point.month);
  expect(await a.points()).toEqual(list.filter(item => item.events <= point.events));
});
