import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { expect, it } from 'vitest';
import { Database } from '../../src/store/db';
import { GameService, type Opened } from '../../src/store/service';
import { type PracticeRequest } from '../../src/store/practice';
import { advanceMonth } from '../../src/engine/advance';
import { execute } from '../../src/engine/commands';
import { content as baseContent, player } from '../engine/helpers';
import { encodeWorld } from '../../src/store/portable';
import { createWorld } from '../../src/engine/worldgen';
import { buildContent } from '../../src/mods/load';

function chosenStart(seed: string) {
  const { world: initial, events } = createWorld(baseContent, { seed, start: 0, scenario: null })!;
  const started = execute(initial, baseContent, { type: 'selectStart', person: player(initial).id });
  if (!started.ok) throw Error(started.code);
  events.push(...started.events);
  return { world: started.world, events };
}

async function start() {
  const db = await Database.open(new IDBFactory());
  let n = 0;
  const service = new GameService(db, { newId: () => String(++n), now: () => ++n, clock: () => 0,
    pause: async () => {}, lock: async () => () => {} });
  const opened = (await service.create({ name: '月课', seed: 'smoke-4', mods: [], start: 0, scenario: null }))!;
  return { service, db, opened };
}
function request({ world, branch }: Opened): PracticeRequest {
  return { key: branch.key, id: world.player.id!, revision: world.revision, budget: 0, risk: 0,
    command: { type: 'train', skill: 'taijutsu', intense: false, months: 1 } };
}

it('一月修习与手动安排、逐月推进完全相同，重放旧请求不能再次推进', async () => {
  const { service, opened } = await start();
  const req = request(opened);
  const content = buildContent([]).content;
  const manual = execute(opened.world, content, req.command);
  if (!manual.ok) throw Error(manual.code);
  const step = advanceMonth(manual.world, content, { choices: [], used: 0 });
  const result = await service.practice(req);
  expect(result.months).toBe(1);
  expect(result.world).toEqual(manual.world);
  expect(result.events).toEqual([...manual.events, ...step.events]);
  expect(result.reasons).toEqual(step.reasons);
  await expect(service.practice(req)).rejects.toThrow(/变了/);
  const reloaded = await service.open(req.key);
  expect(reloaded.world).toEqual(result.world);
  expect(reloaded.events).toEqual([...opened.events, ...result.events]);
});

it('分支、人物、预算、命令与工期在落盘前复核', async () => {
  const { service, opened } = await start();
  const req = request(opened);
  for (const patch of [{ id: req.id + 1 }, { key: req.key + '/x' }, { budget: NaN }, { risk: -1 },
    { command: { ...req.command, intense: true } }, { command: { type: 'rest', months: 2 } },
    { command: { type: 'retire', successor: null } }]) {
    await expect(service.practice({ ...req, ...patch } as PracticeRequest)).rejects.toThrow();
  }
  expect((await service.open(req.key)).world).toEqual(opened.world);
  expect(await service.points()).toHaveLength(0);
});

it('月结写入失败与中途暂停都不留下命令，重试只结算一次', async () => {
  const { service, db } = await start();
  const { world: chosen, events } = chosenStart('plan-0');
  player(chosen).energy = 0;
  let opened = await service.importWorld(await encodeWorld('回退点', chosen, events, [], false));
  for (let i = 0; i < 3; i++) {
    const step = request(opened);
    if (i === 0) step.command = { type: 'rest', months: 1 };
    await service.practice(step);
    opened = await service.open(step.key);
  }
  const req = request(opened);
  const run = db.run.bind(db);
  const points = await service.points();
  expect(points).toHaveLength(3);
  db.run = (mode, work) => run(mode, async tx => {
    const result = await work(tx);
    if (mode === 'readwrite') throw Error('磁盘已满');
    return result;
  });
  await expect(service.practice(req)).rejects.toThrow('磁盘已满');
  db.run = run;
  expect((await service.open(req.key)).world).toEqual(opened.world);
  expect(await service.points()).toEqual(points);
  const pending = service.practice(req);
  service.cancel();
  expect((await pending).cancelled).toBe(true);
  expect((await service.open(req.key)).world).toEqual(opened.world);
  expect(await service.points()).toEqual(points);
  const retry = await service.practice(req);
  expect(retry.events.filter(e => e.type === 'training_month')).toHaveLength(1);
  expect(retry.world.month).toBe(opened.world.month + 1);
  expect(await service.points()).toHaveLength(3);
  expect(await service.points()).not.toEqual(points);
});

it('过节的选择到来后，后续请求不能漏过待办或多走一个月', async () => {
  const { service } = await start();
  const { world: chosen, events } = chosenStart('plan-0');
  player(chosen).energy = 0;
  let opened = await service.importWorld(await encodeWorld('过节', chosen, events, [], false));
  for (let i = 0; i < 7; i++) {
    const step = request(opened);
    if (i === 0) step.command = { type: 'rest', months: 1 };
    const result = await service.practice(step);
    expect(result.months).toBe(1);
    if (i === 6) expect(result.reasons).toContain('choice');
    opened = await service.open(step.key);
  }
  const points = await service.points();
  await expect(service.practice(request(opened))).rejects.toThrow(/待办/);
  expect(await service.open(opened.branch.key)).toEqual(opened);
  expect(await service.points()).toEqual(points);
});

it('两个窗口无独占锁时，较旧的修习请求不能覆盖先写入的分支和回退点', async () => {
  const { service, db, opened } = await start();
  const other = new GameService(db, { newId: () => 'other', now: () => 800, clock: () => 0,
    pause: async () => {}, lock: async () => () => {} });
  const initial = await other.open(opened.branch.key);
  const first = await service.practice(request(opened));
  const points = await service.points();
  await expect(other.practice({ ...request(initial), command: { type: 'rest', months: 1 } })).rejects.toThrow(/另一处/);
  expect((await other.open(opened.branch.key)).world).toEqual(first.world);
  expect(await other.points()).toEqual(points);
});
