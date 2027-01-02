import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { advanceMonth } from '../../src/engine/advance';
import { execute, type Command } from '../../src/engine/commands';
import { Sim } from '../../src/engine/sim';
import { handoverShop } from '../../src/engine/systems/projects';
import type { GameEvent, World } from '../../src/engine/types';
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

/** #209 的固定开铺输入推进到第 78 月，再把铺子交到 12 名下。 */
function handedShop(): { world: World; events: GameEvent[] } {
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
  world.player.id = 12;
  expect(handoverShop(new Sim(world, content), 0, world.people[12])).toBe('handed');
  return { world, events };
}

async function opened(bytes: Uint8Array) {
  const db = await Database.open(new IDBFactory());
  const service = new GameService(db, hooks);
  const imported = await service.importWorld(bytes);
  return { db, service, key: imported.branch.key, imported };
}

describe('铺子交接的存档', () => {
  it('换人后立刻导出再导入，待接手记录、进度与资金不变', async () => {
    const { world, events } = handedShop();
    const before = {
      projects: structuredClone(world.projects), coins: world.people.map((person) => person.coins),
      towns: world.settlements.map((town) => town.stock.coins), month: world.month,
    };
    const bytes = await encodeWorld('换人后', world, events, [], false);
    const { service, imported } = await opened(bytes);
    expect(imported.world.month).toBe(before.month);
    expect(imported.world.projects).toEqual(before.projects);
    expect(imported.world.projects!.pending[0]).toMatchObject({ person: 12, previous: 0, done: 18, quality: 100, revision: 1, town: 's1' });
    expect(imported.world.people.map((person) => person.coins)).toEqual(before.coins);
    expect(imported.world.settlements.map((town) => town.stock.coins)).toEqual(before.towns);
    const exported = await service.exportWorld(false);
    const again = await decodeWorld(exported, new Map());
    expect(again.world.projects).toEqual(before.projects);
    expect(again.world.people.map((person) => person.coins)).toEqual(before.coins);
    expect(again.world.settlements.map((town) => town.stock.coins)).toEqual(before.towns);
  });

  it('写盘失败不污染内存，重试后待接手铺子与进度仍在', async () => {
    const { world, events } = handedShop();
    const bytes = await encodeWorld('写盘失败', world, events, [], false);
    const { db, service, key } = await opened(bytes);
    await service.open(key);
    const pending = structuredClone(world.projects!.pending);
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
    expect(afterFailure.world.projects!.pending).toEqual(pending);
    expect(afterFailure.world.people.map((person) => person.coins)).toEqual(coins);

    const retry = await service.advance({ months: 1, interrupts: [], expectedBranch: key });
    expect(retry.months).toBe(1);
    const afterRetry = await decodeWorld(await service.exportWorld(false), new Map());
    expect(afterRetry.world.month).toBe(world.month + 1);
    expect(afterRetry.world.projects!.pending).toHaveLength(1);
    expect(afterRetry.world.projects!.pending[0]).toMatchObject({ runId: pending[0].runId, person: 12, previous: 0, done: 18, quality: 100, revision: 1, town: 's1' });
    expect(afterRetry.world.projects!.running).toEqual([]);
  });
});
