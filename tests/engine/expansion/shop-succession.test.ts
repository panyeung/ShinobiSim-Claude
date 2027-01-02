import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { advanceMonth } from '../../../src/engine/advance';
import { execute, type Command } from '../../../src/engine/commands';
import { netCoins, problems, totalCoins } from '../../../src/engine/invariants';
import { Sim } from '../../../src/engine/sim';
import { heirsOf, resolveDeaths } from '../../../src/engine/systems/death';
import { PROJECTS, handoverShop, resolveShop, resolveShopProblem, withProjectInstances } from '../../../src/engine/systems/projects';
import type { GameEvent, ProjectState, World } from '../../../src/engine/types';
import { createWorld } from '../../../src/engine/worldgen';
import { decodeWorld, encodeWorld } from '../../../src/store/portable';
import { danglingPeople, worldSchema } from '../../../src/store/schema';
import { upgrade } from '../../../src/store/upgrade';
import { content, run } from '../helpers';

const sound = (world: World): void => {
  expect(worldSchema.safeParse(world).success).toBe(true);
  expect(danglingPeople(world)).toBe(false);
  expect(problems(world, content)).toEqual([]);
};
const money = (world: World) => ({
  money: structuredClone(world.money),
  people: world.people.map((person) => person.coins),
  towns: world.settlements.map((town) => town.stock.coins),
});

/** 把一份世界的项目和引擎版本改写成 1.104.0 实际写下的旧结构。 */
function oldFormat(world: World): World {
  const old = structuredClone(world) as unknown as {
    engine: string;
    projects?: { running: Array<Record<string, unknown>>; shops: unknown[]; nets: unknown[]; moves: unknown[] };
  };
  old.engine = '1.104.0';
  if (old.projects !== undefined) {
    for (const item of old.projects.running) {
      for (const key of ['runId', 'owner', 'town', 'fee', 'revision', 'previous', 'pending', 'sealed']) delete item[key];
    }
    delete (old.projects as { pending?: unknown }).pending;
    delete (old.projects as { sealed?: unknown }).sealed;
  }
  return old as unknown as World;
}
const openOld = async (name: string, world: World, events: GameEvent[]) =>
  decodeWorld(await encodeWorld(name, world, events, [], false), new Map());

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

describe('1.104.0 换人窗口与损坏旧档的迁移', () => {
  it('退隐给 12 后立刻存的旧档：迁移封存旧铺、清未决项、保留进度与款项，往返再推月不丢', async () => {
    const { world: base, events } = fixedShop();
    const retired = execute(structuredClone(base), content, { type: 'retire', successor: 12 });
    if (!retired.ok) throw new Error(retired.code);
    const old = oldFormat(retired.world);
    const item = old.projects!.running[0];
    item.ask = { event: 1, month: old.month };
    expect(item.person).toBe(0);
    expect(old.player.id).toBe(12);
    const before = money(old);
    const loaded = await openOld('退隐旧档', old, [...events, ...retired.events]);
    const world = loaded.world;
    expect(world.month).toBe(78);
    expect(world.player.id).toBe(12);
    expect(world.projects!.running).toEqual([]);
    expect(world.projects!.pending).toEqual([]);
    expect(world.projects!.sealed).toHaveLength(1);
    const sealed = world.projects!.sealed[0];
    expect(sealed).toMatchObject({
      runId: 'r1', id: 'shop', owner: 0, previous: 0, town: null, fee: PROJECTS.shop.cost,
      revision: 1, done: 18, quality: 100, next: 20, asked: 3,
    });
    expect('ask' in sealed).toBe(false);
    expect('person' in sealed).toBe(false);
    expect(money(world)).toEqual(before);
    sound(world);

    const again = await openOld('再导出', world, loaded.events);
    expect(again.world.projects).toEqual(world.projects);
    expect(money(again.world)).toEqual(before);
    sound(again.world);
    const step = advanceMonth(again.world, content);
    expect(again.world.month).toBe(79);
    expect(again.world.projects!.running).toEqual([]);
    expect(again.world.projects!.pending).toEqual([]);
    expect(again.world.projects!.sealed).toEqual(world.projects!.sealed);
    expect(step.events.some((event) => event.type.startsWith('project_') && event.who.includes(0))).toBe(false);
    sound(again.world);
  });

  it('第 79 月先推进到十九再身故的旧档：迁移封存十九个月进度，再推月不丢', async () => {
    const fixed = fixedShop();
    const dying = structuredClone(fixed.world);
    dying.people[0].conditions.push({ kind: 'bane', severity: 3, since: dying.month, until: dying.month + 1, calm: 0 });
    const step = advanceMonth(dying, content);
    expect(dying.month).toBe(79);
    expect(dying.people[0].died).toBe(79);
    expect(dying.projects!.running[0]).toMatchObject({ id: 'shop', person: 0, done: 19 });
    const heirId = dying.player.id!;
    expect(heirId).not.toBe(0);
    const old = oldFormat(dying);
    const before = money(old);
    const loaded = await openOld('身故旧档', old, [...fixed.events, ...step.events]);
    expect(loaded.world.player.id).toBe(heirId);
    expect(loaded.world.projects!.running).toEqual([]);
    expect(loaded.world.projects!.pending).toEqual([]);
    expect(loaded.world.projects!.sealed).toHaveLength(1);
    expect(loaded.world.projects!.sealed[0]).toMatchObject({
      runId: 'r1', id: 'shop', owner: 0, previous: 0, town: null, fee: PROJECTS.shop.cost,
      revision: 1, done: 19, quality: 100, asked: 3,
    });
    expect(money(loaded.world)).toEqual(before);
    sound(loaded.world);
    const next = advanceMonth(loaded.world, content);
    expect(loaded.world.month).toBe(80);
    expect(loaded.world.projects!.sealed).toHaveLength(1);
    expect(loaded.world.projects!.pending).toEqual([]);
    expect(next.events.some((event) => event.type === 'project_done' || event.type === 'project_income')).toBe(false);
    sound(loaded.world);
  });

  it('退隐无人继任与无继承人身故的旧档都封存孤铺，不造待办，继续推进仍在', async () => {
    const { world: base, events } = fixedShop();
    const retired = execute(structuredClone(base), content, { type: 'retire', successor: null });
    if (!retired.ok) throw new Error(retired.code);
    expect(retired.world.player.id).toBeNull();
    const old = oldFormat(retired.world);
    const before = money(old);
    const loaded = await openOld('无人继任旧档', old, [...events, ...retired.events]);
    expect(loaded.world.player.id).toBeNull();
    expect(loaded.world.projects!.running).toEqual([]);
    expect(loaded.world.projects!.pending).toEqual([]);
    expect(loaded.world.projects!.sealed).toHaveLength(1);
    expect(loaded.world.projects!.sealed[0]).toMatchObject({ owner: 0, previous: 0, revision: 1, done: 18 });
    expect(money(loaded.world)).toEqual(before);
    sound(loaded.world);
    advanceMonth(loaded.world, content);
    expect(loaded.world.projects!.sealed).toHaveLength(1);
    expect(loaded.world.projects!.pending).toEqual([]);
    sound(loaded.world);

    const dying = structuredClone(base);
    const sim = new Sim(dying, content);
    const heirs = heirsOf(sim, 0);
    resolveDeaths(sim, [{ person: dying.people[0], cause: 'age' }, ...heirs.map((person) => ({ person: dying.people[person.id], cause: 'age' as const }))]);
    expect(dying.player.id).toBeNull();
    expect(dying.projects!.running[0]).toMatchObject({ id: 'shop', person: 0, done: 18 });
    const deadOld = oldFormat(dying);
    const log = [...events, ...sim.events];
    const deadLoaded = await openOld('无继承人身故旧档', deadOld, log);
    expect(deadLoaded.world.player.id).toBeNull();
    expect(deadLoaded.world.projects!.running).toEqual([]);
    expect(deadLoaded.world.projects!.pending).toEqual([]);
    expect(deadLoaded.world.projects!.sealed).toHaveLength(1);
    expect(deadLoaded.world.projects!.sealed[0]).toMatchObject({ owner: 0, previous: 0, revision: 1, done: 18 });
    sound(deadLoaded.world);
  });

  it('已经消失的旧铺迁移后不复生，缺少项目字段的旧档也不会凭空生成项目', async () => {
    const { world: base, events } = fixedShop();
    const old = oldFormat(base);
    old.projects!.running = [];
    const loaded = await openOld('已消失旧铺', old, events);
    expect(loaded.world.projects!.running).toEqual([]);
    expect(loaded.world.projects!.pending).toEqual([]);
    expect(loaded.world.projects!.sealed).toEqual([]);
    for (let i = 0; i < 6; i += 1) advanceMonth(loaded.world, content);
    expect(loaded.world.projects!.running).toEqual([]);
    expect(loaded.world.projects!.pending).toEqual([]);
    expect(loaded.world.projects!.sealed).toEqual([]);
    expect(loaded.world.projects!.shops).toEqual([]);
    sound(loaded.world);

    const blank = oldFormat(base) as unknown as { projects?: unknown };
    delete blank.projects;
    const blankLoaded = await openOld('无项目旧档', blank as unknown as World, events);
    expect(blankLoaded.world.projects).toBeUndefined();
    for (let i = 0; i < 6; i += 1) advanceMonth(blankLoaded.world, content);
    expect(blankLoaded.world.projects).toBeUndefined();
    sound(blankLoaded.world);
  });

  it('未交接旧铺保留原完工选址规则：迁移后完工仍按完工时所在镇开张', async () => {
    const { world: base, events } = fixedShop();
    const old = oldFormat(base);
    const loaded = await openOld('旧铺完工选址', old, events);
    const world = loaded.world;
    expect(world.projects!.running[0]).toMatchObject({ town: null, revision: 0, done: 18 });
    sound(world);
    const me = world.people[world.player.id!];
    const startTown = world.settlements.find((town) => town.id === 's1')!;
    const elsewhere = world.settlements.find((town) => town.province !== startTown.province)!;
    me.loc = elsewhere.province;
    const expectedTown = new Sim(world, content).mainSettlement(me.loc)!.id;
    expect(expectedTown).not.toBe('s1');
    for (let i = 0; i < 25 && world.projects!.running.some((item) => item.id === 'shop'); i += 1) {
      me.vitality = 1000;
      me.injuries = [];
      me.captive = null;
      run(world, 1);
    }
    expect(world.projects!.running.filter((item) => item.id === 'shop')).toEqual([]);
    expect(world.projects!.shops).toEqual([{ owner: me.id, town: expectedTown, income: 2 }]);
    sound(world);
  });

  it('旧必填 person、done、asked 缺失、null 或异型时严格拒收，person=0 仍有效', async () => {
    const { world: base, events } = fixedShop();
    const corruptions: Array<[string, (item: Record<string, unknown>) => void]> = [];
    for (const key of ['person', 'done', 'asked']) {
      corruptions.push([`缺 ${key}`, (item) => { delete item[key]; }]);
      corruptions.push([`${key} 为 null`, (item) => { item[key] = null; }]);
      corruptions.push([`${key} 异型`, (item) => { item[key] = key === 'person' ? '0' : '18'; }]);
    }
    for (const [label, mutate] of corruptions) {
      const old = oldFormat(base);
      mutate(old.projects!.running[0] as unknown as Record<string, unknown>);
      expect(worldSchema.safeParse(old).success, label).toBe(false);
      await expect(openOld(label, old, events), label).rejects.toMatchObject({ code: 'FILE_INVALID' });
      expect(worldSchema.safeParse(upgrade(structuredClone(old))).success, label).toBe(false);
    }
    const valid = await openOld('person 为零', oldFormat(base), events);
    expect(valid.world.projects!.running[0]).toMatchObject({ id: 'shop', person: 0, owner: 0, revision: 0 });
    sound(valid.world);
  });

  it('旧版多出交接数组或未知字段时拒收', async () => {
    const { world: base, events } = fixedShop();
    for (const key of ['pending', 'sealed']) {
      const old = oldFormat(base) as unknown as { projects: Record<string, unknown> };
      old.projects[key] = [];
      await expect(openOld(`旧版多出 ${key}`, old as unknown as World, events)).rejects.toMatchObject({ code: 'FILE_INVALID' });
    }
    const unknown = oldFormat(base);
    (unknown.projects!.running[0] as unknown as Record<string, unknown>).extra = 1;
    await expect(openOld('旧版未知字段', unknown, events)).rejects.toMatchObject({ code: 'FILE_INVALID' });
  });

  it('属性：任意进度的 1.104.0 孤铺迁移后封存，进度与原主保留、未决项清空且再次迁移不变', () => {
    fc.assert(fc.property(
      fc.integer({ min: 0, max: 35 }), fc.integer({ min: 40, max: 220 }), fc.integer({ min: 0, max: 9 }),
      fc.integer({ min: 1, max: 35 }), fc.boolean(), fc.integer({ min: 0, max: 3 }),
      (done, quality, asked, next, hasAsk, event) => {
        const run = { id: 'shop', person: 0, done, quality, next, asked, ...(hasAsk ? { ask: { event, month: 78 } } : {}) };
        const old = { running: [run], shops: [], nets: [], moves: [] } as unknown as ProjectState;
        const filled = withProjectInstances(old, 12);
        expect(filled.running).toEqual([]);
        expect(filled.pending).toEqual([]);
        expect(filled.sealed).toHaveLength(1);
        const sealed = filled.sealed[0];
        expect(sealed).toMatchObject({
          runId: 'r1', id: 'shop', owner: 0, previous: 0, town: null, fee: PROJECTS.shop.cost,
          revision: 1, done, quality, next, asked,
        });
        expect('person' in sealed).toBe(false);
        expect('ask' in sealed).toBe(false);
        expect(withProjectInstances(structuredClone(filled as unknown as ProjectState), 12)).toEqual(filled);
      },
    ), { numRuns: 40 });
  });

  it('真实换人时继承者已有另一间在建铺：交接合法、冲突认领零写入，放弃旧铺后可按规则领取且只开一间店', () => {
    const initial = createWorld(content, { seed: 'legacy-0', start: 60, scenario: null })!;
    let setup: { world: World; a: number; b: number } | null = null;
    outer: for (const b of initial.world.people) {
      if (b.died !== null || b.coins < 10) continue;
      for (const a of heirsOf(new Sim(initial.world, content), b.id)) {
        let world = initial.world;
        const act = (command: Command): boolean => {
          const result = execute(world, content, command);
          if (!result.ok) return false;
          world = result.world;
          return problems(world, content).length === 0;
        };
        const commands: Command[] = [
          { type: 'selectStart', person: a.id },
          { type: 'startProject', project: 'shop' },
          { type: 'observe' },
          { type: 'selectStart', person: b.id },
          { type: 'startProject', project: 'shop' },
          { type: 'retire', successor: a.id },
        ];
        if (!commands.every(act)) continue;
        setup = { world, a: a.id, b: b.id };
        break outer;
      }
    }
    if (setup === null) throw new Error('找不到真实开两间铺子的输入');
    const base = setup.world;
    const a = base.people[setup.a];
    const bId = setup.b;
    expect(base.player.id).toBe(a.id);
    expect(base.projects!.running.filter((item) => item.id === 'shop').map((item) => item.person).sort((x, y) => x - y)).toEqual([a.id, bId].sort((x, y) => x - y));
    const sim = new Sim(base, content);
    expect(handoverShop(sim, bId, a)).toBe('handed');
    expect(base.projects!.running.filter((item) => item.id === 'shop')).toMatchObject([{ person: a.id }]);
    expect(base.projects!.pending).toHaveLength(1);
    const pending = base.projects!.pending[0];
    expect(pending).toMatchObject({ person: a.id, previous: bId, owner: bId, revision: 1 });
    sound(base);
    const snapshot = structuredClone(base);
    expect(resolveShopProblem(sim, a, pending.runId, pending.revision, 'claim')).toBe('PROJECT_RUNNING');
    expect(resolveShop(sim, a, pending.runId, pending.revision, 'claim')).toBe('PROJECT_RUNNING');
    expect(base).toEqual(snapshot);
    expect(sim.events).toEqual([]);
    expect(resolveShopProblem(sim, a, pending.runId, pending.revision, 'abandon')).toBeNull();

    const abandoned = execute(base, content, { type: 'abandonProject', project: 'shop' });
    if (!abandoned.ok) throw new Error(abandoned.code);
    const world = abandoned.world;
    expect(world.projects!.running.filter((item) => item.id === 'shop')).toEqual([]);
    expect(world.projects!.pending).toHaveLength(1);
    const sim2 = new Sim(world, content);
    const actor = world.people[a.id];
    expect(resolveShopProblem(sim2, actor, pending.runId, pending.revision, 'claim')).toBeNull();
    expect(resolveShop(sim2, actor, pending.runId, pending.revision, 'claim')).toBeNull();
    expect(world.projects!.running).toMatchObject([{ runId: pending.runId, person: a.id, owner: bId, previous: bId, revision: 1 }]);
    sound(world);

    Object.assign(world.projects!.running[0], { done: 35, next: 36, asked: 0 });
    actor.vitality = 1000;
    actor.injuries = [];
    actor.captive = null;
    run(world, 1);
    expect(world.projects!.running).toEqual([]);
    expect(world.projects!.shops).toHaveLength(1);
    expect(world.projects!.shops[0]).toMatchObject({ owner: a.id, town: pending.town });
    sound(world);
  });
});

describe('1.104.0 旧孤铺迁移前按旧形状严格校验', () => {
  function legacyOrphan(): { template: World; log: GameEvent[] } {
    const { world, events } = fixedShop();
    const retired = execute(structuredClone(world), content, { type: 'retire', successor: 12 });
    if (!retired.ok) throw new Error(retired.code);
    return { template: oldFormat(retired.world), log: [...events, ...retired.events] };
  }

  it('合法 ask 照旧封存；ask 多键、缺 month、null、旧格式多出字段与坏列表均在迁移前拒收', async () => {
    const { template, log } = legacyOrphan();
    const runOf = (world: World): Record<string, unknown> => world.projects!.running[0] as unknown as Record<string, unknown>;
    const projectsOf = (world: World): Record<string, unknown> => world.projects as unknown as Record<string, unknown>;

    const legal = structuredClone(template);
    runOf(legal).ask = { event: 1, month: 78 };
    expect(worldSchema.safeParse(legal).success).toBe(false);
    const loaded = await openOld('合法 ask', legal, log);
    expect(loaded.world.projects!.running).toEqual([]);
    expect(loaded.world.projects!.pending).toEqual([]);
    expect(loaded.world.projects!.sealed).toHaveLength(1);
    const sealed = loaded.world.projects!.sealed[0];
    expect(sealed).toMatchObject({
      runId: 'r1', id: 'shop', owner: 0, previous: 0, town: null, fee: PROJECTS.shop.cost,
      revision: 1, done: 18, quality: 100, next: 20, asked: 3,
    });
    expect('ask' in sealed).toBe(false);
    expect('person' in sealed).toBe(false);

    const bad: Array<[string, (world: World) => void]> = [
      ['ask 多出键', (world) => { runOf(world).ask = { event: 1, month: 78, extra: 1 }; }],
      ['ask 缺 month', (world) => { runOf(world).ask = { event: 1 }; }],
      ['ask 缺 event', (world) => { runOf(world).ask = { month: 78 }; }],
      ['ask 为 null', (world) => { runOf(world).ask = null; }],
      ['ask event 为负', (world) => { runOf(world).ask = { event: -1, month: 78 }; }],
      ['ask event 异型', (world) => { runOf(world).ask = { event: '0', month: 78 }; }],
      ['旧格式带 town', (world) => { runOf(world).town = 's2'; }],
      ['旧格式带 fee', (world) => { runOf(world).fee = 99999; }],
      ['越界引用并伪造归属', (world) => { Object.assign(runOf(world), { person: 999999, owner: 0, previous: 0 }); }],
      ['未知 id', (world) => { runOf(world).id = 'bogus'; }],
      ['name 异型', (world) => { runOf(world).name = 5; }],
      ['running 非数组', (world) => { projectsOf(world).running = 'oops'; }],
      ['running 元素为 null', (world) => { projectsOf(world).running = [null]; }],
      ['running 元素非对象', (world) => { projectsOf(world).running = [1]; }],
      ['running 元素为数组', (world) => { projectsOf(world).running = [[]]; }],
      ['projects 非对象', (world) => { (world as unknown as Record<string, unknown>).projects = 'oops'; }],
    ];
    for (const [label, mutate] of bad) {
      const world = structuredClone(template);
      mutate(world);
      expect(worldSchema.safeParse(world).success, label).toBe(false);
      expect(worldSchema.safeParse(upgrade(structuredClone(world))).success, label).toBe(false);
      await expect(openOld(label, world, log), label).rejects.toMatchObject({ code: 'FILE_INVALID' });
    }
    // 非安全整数在规范 JSON 编码时就被拦下，单独核对升级后结构同样被拒收。
    const floatAsk = structuredClone(template);
    runOf(floatAsk).ask = { event: 0, month: 78.5 };
    expect(worldSchema.safeParse(upgrade(floatAsk)).success).toBe(false);
  });

  it('属性：旧字段与嵌套 ask 的生成组合里，合法旧孤铺封存不变，任一坏形状升级后仍被拒收', () => {
    const { template } = legacyOrphan();
    const fields = fc.record({
      person: fc.integer({ min: 0, max: 3 }),
      done: fc.integer({ min: 0, max: 35 }),
      quality: fc.integer({ min: 40, max: 220 }),
      next: fc.integer({ min: 0, max: 35 }),
      asked: fc.integer({ min: 0, max: 9 }),
      name: fc.oneof(fc.constant(undefined), fc.string({ minLength: 1, maxLength: 12 })),
      hasAsk: fc.boolean(),
      event: fc.integer({ min: 0, max: 2 }),
      month: fc.integer({ min: 0, max: 120 }),
    });
    const withProjects = (projects: unknown): World => {
      const old = structuredClone(template) as unknown as Record<string, unknown>;
      old.projects = projects;
      return old as unknown as World;
    };
    fc.assert(fc.property(fields, (sample) => {
      const ask = { event: sample.event, month: sample.month };
      const valid = {
        id: 'shop', person: sample.person, done: sample.done, quality: sample.quality, next: sample.next, asked: sample.asked,
        ...(sample.name === undefined ? {} : { name: sample.name }),
        ...(sample.hasAsk ? { ask } : {}),
      };
      const good = withProjects({ running: [valid], shops: [], nets: [], moves: [] });
      expect(worldSchema.safeParse(good).success).toBe(false);
      const upgraded = upgrade(structuredClone(good));
      expect(worldSchema.safeParse(upgraded).success).toBe(true);
      expect(danglingPeople(upgraded)).toBe(false);
      expect(problems(upgraded, content)).toEqual([]);
      expect(upgraded.projects!.running).toEqual([]);
      expect(upgraded.projects!.pending).toEqual([]);
      expect(upgraded.projects!.sealed).toHaveLength(1);
      const sealed = upgraded.projects!.sealed[0];
      expect(sealed).toMatchObject({
        runId: 'r1', id: 'shop', owner: sample.person, previous: sample.person, town: null,
        fee: PROJECTS.shop.cost, revision: 1, done: sample.done, quality: sample.quality, next: sample.next, asked: sample.asked,
      });
      expect('ask' in sealed).toBe(false);
      expect('person' in sealed).toBe(false);

      const { person: _person, ...noPerson } = valid;
      const badRuns: unknown[] = [
        { ...valid, ask: { ...ask, extra: 1 } },
        { ...valid, ask: { event: sample.event } },
        { ...valid, ask: { month: sample.month } },
        { ...valid, ask: null },
        { ...valid, ask: { ...ask, event: -1 } },
        { ...valid, ask: { ...ask, month: sample.month + 0.5 } },
        { ...valid, ask: { event: String(sample.event), month: sample.month } },
        { ...valid, town: 's2' },
        { ...valid, fee: 99999 },
        { ...valid, owner: 0, previous: 0 },
        { ...valid, person: 999999, owner: 0, previous: 0 },
        { ...valid, extra: 1 },
        { ...valid, id: 'bogus' },
        { ...valid, name: 5 },
        { ...valid, person: null },
        { ...valid, person: '0' },
        { ...valid, done: -1 },
        { ...valid, quality: -1 },
        { ...valid, asked: 1.5 },
        noPerson,
      ];
      for (const run of badRuns) {
        const rejected = withProjects({ running: [run], shops: [], nets: [], moves: [] });
        expect(worldSchema.safeParse(upgrade(structuredClone(rejected))).success).toBe(false);
      }
      for (const running of [null, 1, 'oops', {}, [null], [1], [[]]] as unknown[]) {
        const rejected = withProjects({ running, shops: [], nets: [], moves: [] });
        expect(worldSchema.safeParse(upgrade(structuredClone(rejected))).success).toBe(false);
      }
    }), { numRuns: 25 });
  });
});
