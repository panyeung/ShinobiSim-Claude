import { describe, expect, it } from 'vitest';
import { advanceMonth } from '../../../src/engine/advance';
import { execute, type Command } from '../../../src/engine/commands';
import { netCoins, problems, totalCoins } from '../../../src/engine/invariants';
import { Sim } from '../../../src/engine/sim';
import { heirsOf, resolveDeaths } from '../../../src/engine/systems/death';
import { PROJECTS, handoverShop, resolveShop, resolveShopProblem } from '../../../src/engine/systems/projects';
import type { GameEvent, World } from '../../../src/engine/types';
import { createWorld } from '../../../src/engine/worldgen';
import { decodeWorld, encodeWorld } from '../../../src/store/portable';
import { danglingPeople, worldSchema } from '../../../src/store/schema';
import { upgrade } from '../../../src/store/upgrade';
import { content } from '../helpers';

const sound = (world: World): void => {
  expect(worldSchema.safeParse(world).success).toBe(true);
  expect(danglingPeople(world)).toBe(false);
  expect(problems(world, content)).toEqual([]);
};

/** #209 的固定开铺输入：legacy-0 推进到第 60 月，选 0，开铺，再推进十八个月。 */
function fixedShop(): { world: World; events: GameEvent[] } {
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

function legacyShape(world: World): World {
  const old = structuredClone(world) as unknown as {
    engine: string;
    projects?: { running: Array<Record<string, unknown>>; shops: unknown[]; nets: unknown[]; moves: unknown[]; pending?: unknown; sealed?: unknown };
  };
  old.engine = '1.104.0';
  if (old.projects !== undefined) {
    for (const item of old.projects.running) {
      for (const key of ['runId', 'owner', 'town', 'fee', 'revision', 'previous']) delete item[key];
    }
    delete old.projects.pending;
    delete old.projects.sealed;
  }
  return old as unknown as World;
}

describe('换人时保全未开张的铺子（#209 固定输入）', () => {
  it('固定输入到达第 78 月，进度 18、质量 100、下次 20、已问 3，并记下原址 s1 与十钱', () => {
    const { world } = fixedShop();
    expect(world.month).toBe(78);
    expect(world.projects!.running[0]).toMatchObject({
      id: 'shop', person: 0, owner: 0, town: 's1', fee: PROJECTS.shop.cost, revision: 0,
      done: 18, quality: 100, next: 20, asked: 3,
    });
    expect(world.projects!.running[0].runId).toMatch(/^run\d+$/);
    expect(world.projects!.pending).toEqual([]);
    expect(world.projects!.sealed).toEqual([]);
    sound(world);
  });

  it('合法退隐保留十八个月进度并交给实际接手人', () => {
    const { world: base, events } = fixedShop();
    const retired = execute(structuredClone(base), content, { type: 'retire', successor: 12 });
    if (!retired.ok) throw new Error(retired.code);
    const world = retired.world;
    const log = [...events, ...retired.events];
    expect(log.some((event) => event.type === 'retired')).toBe(true);
    expect(world.player.id).toBe(12);
    // T06 未启用正式换人交接：此刻项目仍在运行列表，由独立交接入口接管。
    expect(world.projects!.running[0]).toMatchObject({ id: 'shop', person: 0, done: 18 });
    expect(world.projects!.pending).toEqual([]);
    const before = { total: totalCoins(world), net: netCoins(world), coins: world.people[12].coins };
    expect(handoverShop(new Sim(world, content), 0, world.people[12])).toBe('handed');
    expect(world.projects!.running).toEqual([]);
    expect(world.projects!.pending).toHaveLength(1);
    expect(world.projects!.pending[0]).toMatchObject({
      id: 'shop', owner: 0, previous: 0, person: 12, town: 's1', fee: PROJECTS.shop.cost, revision: 1,
      done: 18, quality: 100, next: 20, asked: 3,
    });
    expect(world.projects!.sealed).toEqual([]);
    expect(world.pending).toEqual([]);
    expect(totalCoins(world)).toBe(before.total);
    expect(netCoins(world)).toBe(before.net);
    expect(world.people[12].coins).toBe(before.coins);
    sound(world);
  });

  it('受控人物身故：当月先推进到十九再交接，进度保留十九', () => {
    const { world } = fixedShop();
    const dying = structuredClone(world);
    dying.people[0].conditions.push({ kind: 'bane', severity: 3, since: dying.month, until: dying.month + 1, calm: 0 });
    advanceMonth(dying, content);
    expect(dying.month).toBe(79);
    expect(dying.people[0].died).toBe(79);
    const heirId = dying.player.id!;
    expect(heirId).not.toBe(0);
    expect(dying.projects!.running[0]).toMatchObject({ id: 'shop', person: 0, done: 19, quality: 100, next: 20, asked: 3 });
    expect(dying.projects!.running[0].runId).toBe(world.projects!.running[0].runId);
    const before = { total: totalCoins(dying), net: netCoins(dying), coins: dying.people[heirId].coins };
    expect(handoverShop(new Sim(dying, content), 0, dying.people[heirId])).toBe('handed');
    expect(dying.projects!.running.find((item) => item.id === 'shop')).toBeUndefined();
    expect(dying.projects!.pending[0]).toMatchObject({
      id: 'shop', owner: 0, previous: 0, person: heirId, town: 's1', fee: PROJECTS.shop.cost, revision: 1, done: 19, quality: 100,
    });
    expect(totalCoins(dying)).toBe(before.total);
    expect(netCoins(dying)).toBe(before.net);
    expect(dying.people[heirId].coins).toBe(before.coins);
    sound(dying);
  });

  it('同批亡者不入选：死去的第一继承人不会被登记为接手人', () => {
    const { world: world } = fixedShop();
    const dying = structuredClone(world);
    const sim = new Sim(dying, content);
    const heirs = heirsOf(sim, 0);
    expect(heirs.length).toBeGreaterThanOrEqual(2);
    const first = heirs[0];
    resolveDeaths(sim, [{ person: dying.people[0], cause: 'age' }, { person: dying.people[first.id], cause: 'age' }]);
    expect(dying.people[first.id].died).toBe(78);
    expect(dying.player.id).toBe(heirs[1].id);
    expect(dying.player.id).not.toBe(first.id);
    const chosen = dying.people[dying.player.id!];
    expect(chosen.died).toBeNull();
    expect(handoverShop(sim, 0, chosen)).toBe('handed');
    expect(dying.projects!.pending).toHaveLength(1);
    expect(dying.projects!.pending[0]).toMatchObject({ person: chosen.id, previous: 0, owner: 0, done: 18, revision: 1, town: 's1' });
    expect(dying.projects!.pending.some((item) => item.person === first.id)).toBe(false);
    sound(dying);

    // 直接给已经死去的人也算没有合法接手人，只能封存。
    const sealedCase = structuredClone(world);
    const sim2 = new Sim(sealedCase, content);
    const dead = heirsOf(sim2, 0)[0];
    resolveDeaths(sim2, [{ person: sealedCase.people[0], cause: 'age' }, { person: sealedCase.people[dead.id], cause: 'age' }]);
    expect(handoverShop(sim2, 0, sealedCase.people[dead.id])).toBe('sealed');
    expect(sealedCase.projects!.pending).toEqual([]);
    expect(sealedCase.projects!.sealed).toHaveLength(1);
    expect(sealedCase.projects!.sealed[0]).toMatchObject({ owner: 0, previous: 0, revision: 1, done: 18 });
  });

  it('同月完工又恰逢季度：先开铺并只发一次收入，此后不再生成待接手项目', () => {
    const { world: base, events } = fixedShop();
    const world = structuredClone(base);
    const log: GameEvent[] = [...events];
    while (world.month < 95) log.push(...advanceMonth(world, content).events);
    expect(world.month).toBe(95);
    expect(world.projects!.running[0].done).toBe(35);
    world.people[0].conditions.push({ kind: 'bane', severity: 3, since: world.month, until: world.month + 1, calm: 0 });
    const step = advanceMonth(world, content);
    log.push(...step.events);
    expect(world.month).toBe(96);
    expect(world.people[0].died).toBe(96);
    const order = step.events.filter((event) => event.who.includes(0) && /project_done|project_income|^death$|control_changed/.test(event.type));
    expect(order.map((event) => event.type)).toEqual(['project_done', 'project_income', 'death', 'control_changed']);
    expect(order[1].data).toEqual({ coins: 2 });
    expect(world.projects!.shops).toEqual([{ owner: 0, town: 's1', income: 2 }]);
    expect(world.projects!.running.filter((item) => item.id === 'shop')).toEqual([]);
    const heirId = world.player.id!;
    expect(handoverShop(new Sim(world, content), 0, world.people[heirId])).toBe('none');
    expect(world.projects!.pending).toEqual([]);
    expect(world.projects!.sealed).toEqual([]);
    expect(world.projects!.shops).toHaveLength(1);
    expect(log.filter((event) => event.type === 'project_income' && event.month === 96)).toHaveLength(1);
    sound(world);
    const after = advanceMonth(world, content);
    log.push(...after.events);
    expect(world.projects!.shops).toEqual([]);
    expect(world.projects!.running).toEqual([]);
    expect(world.projects!.pending).toEqual([]);
    expect(world.projects!.sealed).toEqual([]);
    expect(after.events.some((event) => event.type === 'project_done' || event.type === 'project_income')).toBe(false);
    sound(world);
  });

  it('无继承人时封存，不留给旁观者或后来的人认领', () => {
    const { world: base } = fixedShop();
    const world = structuredClone(base);
    const sim = new Sim(world, content);
    const heirs = heirsOf(sim, 0);
    resolveDeaths(sim, [{ person: world.people[0], cause: 'age' }, ...heirs.map((person) => ({ person: world.people[person.id], cause: 'age' as const }))]);
    expect(world.player.id).toBeNull();
    expect(world.projects!.running.find((item) => item.id === 'shop')).toBeDefined();
    expect(handoverShop(sim, 0, null)).toBe('sealed');
    expect(world.projects!.running.find((item) => item.id === 'shop')).toBeUndefined();
    expect(world.projects!.pending).toEqual([]);
    expect(world.projects!.sealed).toHaveLength(1);
    const sealed = world.projects!.sealed[0];
    expect(sealed).toMatchObject({ id: 'shop', owner: 0, previous: 0, town: 's1', fee: PROJECTS.shop.cost, revision: 1, done: 18, quality: 100 });
    expect('person' in sealed).toBe(false);
    sound(world);
    const bystander = world.people.find((person) => person.died === null)!;
    expect(resolveShopProblem(sim, bystander, sealed.runId, sealed.revision, 'claim')).toBe('PROJECT_HANDOVER_GONE');
  });

  it('未领取又换人：同一实例改绑新的实际接手人，交接序号递增、不分裂', () => {
    const { world: base } = fixedShop();
    const world = structuredClone(base);
    world.player.id = 12;
    expect(handoverShop(new Sim(world, content), 0, world.people[12])).toBe('handed');
    const first = world.projects!.pending[0];
    expect(first).toMatchObject({ person: 12, previous: 0, owner: 0, revision: 1, done: 18, town: 's1' });
    const sim = new Sim(world, content);
    resolveDeaths(sim, [{ person: world.people[12], cause: 'age' }]);
    const nextId = world.player.id!;
    expect(nextId).not.toBe(12);
    expect(nextId).not.toBe(0);
    expect(handoverShop(sim, 12, world.people[nextId])).toBe('handed');
    expect(world.projects!.pending).toHaveLength(1);
    expect(world.projects!.pending[0]).toMatchObject({
      runId: first.runId, person: nextId, previous: 12, owner: 0, town: 's1', fee: PROJECTS.shop.cost, revision: 2, done: 18, quality: 100,
    });
    expect(world.projects!.running).toEqual([]);
    expect(world.projects!.sealed).toEqual([]);
    const all = [...world.projects!.running, ...world.projects!.pending, ...world.projects!.sealed];
    expect(all.filter((item) => item.runId === first.runId)).toHaveLength(1);
    const coins = world.people[nextId].coins;
    const before = { total: totalCoins(world), town: world.settlements.find((town) => town.id === 's1')!.stock.coins };
    resolveShop(sim, world.people[nextId], first.runId, 2, 'claim');
    expect(world.projects!.pending).toEqual([]);
    expect(world.projects!.running).toHaveLength(1);
    expect(world.projects!.running[0]).toMatchObject({ runId: first.runId, person: nextId, previous: 12, owner: 0, revision: 2, done: 18, quality: 100, town: 's1' });
    expect(world.people[nextId].coins).toBe(coins);
    expect(totalCoins(world)).toBe(before.total);
    expect(world.settlements.find((town) => town.id === 's1')!.stock.coins).toBe(before.town);
    sound(world);
  });

  it('连续交接同一项目始终只有一份记录，最后接手仍能按原址恢复', () => {
    const { world: base } = fixedShop();
    const world = structuredClone(base);
    const chain = [12, 7, 2, 16];
    let previous = 0;
    for (const [index, id] of chain.entries()) {
      world.player.id = id;
      expect(handoverShop(new Sim(world, content), previous, world.people[id])).toBe('handed');
      const all = [...world.projects!.running, ...world.projects!.pending, ...world.projects!.sealed];
      expect(all.filter((item) => item.runId === base.projects!.running[0].runId)).toHaveLength(1);
      expect(world.projects!.pending[0]).toMatchObject({ person: id, previous, owner: 0, revision: index + 1, done: 18, town: 's1' });
      expect(world.projects!.pending).toHaveLength(1);
      expect(world.projects!.running).toEqual([]);
      expect(world.projects!.sealed).toEqual([]);
      sound(world);
      previous = id;
    }
    const sim = new Sim(world, content);
    const last = world.people[previous];
    resolveShop(sim, last, base.projects!.running[0].runId, chain.length, 'claim');
    expect(world.projects!.running).toHaveLength(1);
    expect(world.projects!.running[0]).toMatchObject({ owner: 0, person: last.id, revision: chain.length, done: 18, quality: 100, town: 's1' });
    sound(world);
  });

  it('换人后立刻导出再导入，进度、资金与待接手记录不变', async () => {
    const { world: base, events } = fixedShop();
    const world = structuredClone(base);
    world.player.id = 12;
    expect(handoverShop(new Sim(world, content), 0, world.people[12])).toBe('handed');
    const before = {
      projects: structuredClone(world.projects), month: world.month, revision: world.revision,
      coins: world.people.map((person) => person.coins), towns: world.settlements.map((town) => town.stock.coins),
    };
    const bytes = await encodeWorld('换人后', world, events, [], false);
    const loaded = await decodeWorld(bytes, new Map());
    expect(loaded.world.month).toBe(before.month);
    expect(loaded.world.revision).toBe(before.revision);
    expect(loaded.world.projects).toEqual(before.projects);
    expect(loaded.world.people.map((person) => person.coins)).toEqual(before.coins);
    expect(loaded.world.settlements.map((town) => town.stock.coins)).toEqual(before.towns);
    sound(loaded.world);
    const pending = loaded.world.projects!.pending[0];
    const next = loaded.world.people[12];
    const sim = new Sim(loaded.world, content);
    expect(resolveShopProblem(sim, next, pending.runId, pending.revision, 'claim')).toBeNull();
    resolveShop(sim, next, pending.runId, pending.revision, 'claim');
    expect(loaded.world.projects!.running[0]).toMatchObject({ id: 'shop', owner: 0, person: 12, done: 18, quality: 100, town: 's1', fee: PROJECTS.shop.cost, revision: 1 });
    expect(next.coins).toBe(before.coins[12]);
    sound(loaded.world);
  });

  it('旧档缺址保留空值待合法接手人补选；损坏店址与损坏人物引用分开拒绝', async () => {
    const { world: base, events } = fixedShop();
    const old = legacyShape(base);
    expect(worldSchema.safeParse(old).success).toBe(false);
    const upgraded = upgrade(old);
    expect(upgraded.engine).toBe('1.105.0');
    expect(upgraded.projects!.running[0]).toMatchObject({ id: 'shop', person: 0, owner: 0, town: null, fee: PROJECTS.shop.cost, revision: 0, done: 18, quality: 100, next: 20, asked: 3 });
    expect(upgraded.projects!.running[0].runId).toBe('r1');
    expect(upgraded.projects!.pending).toEqual([]);
    expect(upgraded.projects!.sealed).toEqual([]);
    sound(upgraded);

    const bytes = await encodeWorld('旧档迁移', upgraded, events, [], false);
    const loaded = await decodeWorld(bytes, new Map());
    expect(loaded.world.projects!.running[0]).toMatchObject({ done: 18, quality: 100, town: null, fee: PROJECTS.shop.cost, revision: 0 });
    expect(loaded.world.people.map((person) => person.coins)).toEqual(upgraded.people.map((person) => person.coins));
    expect(loaded.world.settlements.map((town) => town.stock.coins)).toEqual(upgraded.settlements.map((town) => town.stock.coins));
    sound(loaded.world);

    loaded.world.player.id = 12;
    const sim = new Sim(loaded.world, content);
    expect(handoverShop(sim, 0, loaded.world.people[12])).toBe('handed');
    const pending = loaded.world.projects!.pending[0];
    expect(pending.town).toBeNull();
    expect(resolveShopProblem(sim, loaded.world.people[12], pending.runId, pending.revision, 'claim')).toBe('PROJECT_TOWN_NEEDED');
    expect(resolveShopProblem(sim, loaded.world.people[12], pending.runId, pending.revision, 'claim', 'nowhere')).toBe('PROJECT_TOWN_INVALID');
    expect(loaded.world.projects!.pending).toHaveLength(1);
    expect(resolveShopProblem(sim, loaded.world.people[12], pending.runId, pending.revision, 'claim', 's1')).toBeNull();
    resolveShop(sim, loaded.world.people[12], pending.runId, pending.revision, 'claim', 's1');
    expect(loaded.world.projects!.running[0]).toMatchObject({ town: 's1', done: 18, fee: PROJECTS.shop.cost, revision: 1 });
    sound(loaded.world);

    // 损坏店址：结构能过 schema，但引用检查与导入都会拒绝，也不给补选。
    const corruptTown = structuredClone(loaded.world);
    corruptTown.projects!.running[0].town = 'ghost-town';
    expect(worldSchema.safeParse(corruptTown).success).toBe(true);
    expect(problems(corruptTown, content).length).toBeGreaterThan(0);
    const townBytes = await encodeWorld('坏店址', corruptTown, events, [], false);
    await expect(decodeWorld(townBytes, new Map())).rejects.toMatchObject({ code: 'CORRUPT' });
    await expect(worldSchema.safeParseAsync(legacyShape(base))).resolves.toMatchObject({ success: false });

    // 损坏人物引用由 danglingPeople 与导入拦下。
    const corruptPerson = structuredClone(loaded.world);
    corruptPerson.projects!.running[0].owner = 99999;
    expect(danglingPeople(corruptPerson)).toBe(true);
    const personBytes = await encodeWorld('坏人物', corruptPerson, events, [], false);
    await expect(decodeWorld(personBytes, new Map())).rejects.toMatchObject({ code: 'CORRUPT' });
  });
});
