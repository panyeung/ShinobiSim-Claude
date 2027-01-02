import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { execute, type Command } from '../../src/engine/commands';
import { advanceMonth } from '../../src/engine/advance';
import { netCoins, problems, totalCoins } from '../../src/engine/invariants';
import { Sim } from '../../src/engine/sim';
import { PROJECT, PROJECTS, handoverShop, openProblem, resolveShop, resolveShopProblem, SHOP_HANDOVER_ENABLED, startProblem, startProject, withProjectInstances } from '../../src/engine/systems/projects';
import { ENGINE_VERSION, PROJECT_IDS, type GameEvent, type Person, type ProjectId, type ProjectState, type World } from '../../src/engine/types';
import { createWorld } from '../../src/engine/worldgen';
import { hashOf } from '../../src/engine/util';
import { encodeWorld, decodeWorld } from '../../src/store/portable';
import { danglingPeople, worldSchema } from '../../src/store/schema';
import { upgrade } from '../../src/store/upgrade';
import { codeOf, content, idleAll, must, newWorld, player, run } from './helpers';

function ready(): World {
  const world = newWorld();
  const me = player(world);
  world.money.in += 500 - me.coins;
  me.coins = 500;
  me.clan ??= world.clans[0].id;
  me.summon = { family: 'toad', bond: 100, heir: 0 };
  idleAll(world);
  return world;
}
const name = (id: ProjectId): { name?: string } => (id === 'create' ? { name: '回风落叶' } : {});
/** 一直推到项目结束，途中的事一律冒险。 */
function through(world: World, id: ProjectId): World {
  for (let i = 0; i < 60 && world.projects!.running.some((item) => item.id === id); i += 1) {
    const me = player(world);
    me.injuries = [];
    me.captive = null;
    me.vitality = 1000;
    if (me.activity !== null && me.activity.kind !== 'project') me.activity = null;
    if (world.projects!.running[0]?.ask !== undefined) world = must(world, { type: 'answerProject', project: id, bold: true });
    run(world, 1);
  }
  return world;
}

const sound = (world: World): void => {
  expect(worldSchema.safeParse(world).success).toBe(true);
  expect(danglingPeople(world)).toBe(false);
  expect(problems(world, content)).toEqual([]);
};

function shopWorld(): World {
  return must(ready(), { type: 'startProject', project: 'shop' });
}

/** 给铺子找一位成年的在世接手人。 */
function adultFor(world: World, not: readonly number[] = []): Person {
  const sim = new Sim(world, content);
  const found = world.people.find((p) => p.died === null && !not.includes(p.id) && p.captive === null && sim.age(p) >= 192);
  if (found === undefined) throw new Error('找不到合适的接手人');
  return found;
}

/** 直接模拟 T07 启用后的换人时刻：先把受控人换成接手人，再调用唯一的交接入口。 */
function handOver(world: World, next: Person | null): string {
  const previous = world.player.id!;
  world.player.id = next?.id ?? null;
  return handoverShop(new Sim(world, content), previous, next);
}

/** 一条正在跑、已经到中段的铺子。 */
function midwayShop(): { world: World; previous: number; next: Person; runId: string } {
  const world = shopWorld();
  const previous = world.player.id!;
  const next = adultFor(world, [previous]);
  Object.assign(world.projects!.running[0], { done: 18, quality: 123, next: 20, asked: 3 });
  return { world, previous, next, runId: world.projects!.running[0].runId };
}

/** 把当前世界改写成 1.104.0 写下的旧项目形状：没有实例号、原主、原址、费用与交接序号。 */
function legacyProjectWorld(world: World, engine = '1.104.0'): World {
  const old = structuredClone(world) as unknown as {
    engine: string;
    projects?: { running: Record<string, unknown>[]; shops: unknown[]; nets: unknown[]; moves: unknown[]; pending?: unknown; sealed?: unknown };
  };
  old.engine = engine;
  if (old.projects !== undefined) {
    for (const run of old.projects.running) {
      for (const key of ['runId', 'owner', 'town', 'fee', 'revision', 'previous']) delete run[key];
    }
    delete old.projects.pending;
    delete old.projects.sealed;
  }
  return old as unknown as World;
}

/** 带完整历史的开铺档，能直接导出再导入。 */
function historyShop(): { world: World; events: GameEvent[] } {
  const made = createWorld(content, { seed: 'shop-export', start: 0, scenario: null })!;
  let world = made.world;
  const events = [...made.events];
  const me = player(world);
  world.money.in += 500 - me.coins;
  me.coins = 500;
  idleAll(world);
  const act = (command: Command): void => {
    const result = execute(world, content, command);
    if (!result.ok) throw new Error(result.code);
    world = result.world;
    events.push(...result.events);
  };
  act({ type: 'startProject', project: 'shop' });
  act({ type: 'startProject', project: 'garden' });
  for (let i = 0; i < 3; i += 1) events.push(...advanceMonth(world, content).events);
  return { world, events };
}

describe('长期项目', () => {
  it('十八个项目，每类六个', () => {
    expect(PROJECT_IDS).toHaveLength(18);
    for (const group of ['闭关修炼', '远游探险', '经营培育']) expect(Object.values(PROJECTS).filter((item) => item.group === group)).toHaveLength(6);
  });

  it.each(PROJECT_IDS)('%s 能从开工做到收获，世界保持完好', (id) => {
    let world = ready();
    world = must(world, { type: 'startProject', project: id, ...name(id) });
    expect(player(world).activity?.kind === 'project').toBe(PROJECTS[id].occupies);
    world = through(world, id);
    expect(world.projects!.running).toEqual([]);
    expect(player(world).died).toBeNull();
    expect(problems(world, content)).toEqual([]);
  });

  it('占人的只能做一个，后台的两个；放弃后空出来', () => {
    let world = must(ready(), { type: 'startProject', project: 'temper' });
    expect(codeOf(world, { type: 'startProject', project: 'mind' })).toBe('PROJECT_SLOT_FULL');
    world = must(world, { type: 'startProject', project: 'garden' });
    world = must(world, { type: 'startProject', project: 'shop' });
    expect(codeOf(world, { type: 'startProject', project: 'dojo' })).toBe('PROJECT_SLOT_FULL');
    world = must(world, { type: 'abandonProject', project: 'temper' });
    expect(player(world).activity).toBeNull();
    must(world, { type: 'startProject', project: 'mind' });
  });

  it('自创的招能记在身上，重名不行', () => {
    let world = ready();
    expect(codeOf(world, { type: 'startProject', project: 'create', name: 'a' })).toBe('PROJECT_NAME');
    world = through(must(world, { type: 'startProject', project: 'create', name: '回风落叶' }), 'create');
    const made = world.projects!.moves[0];
    expect(made.name).toBe('回风落叶');
    expect(player(world).techniques).toContain(made.id);
    expect(codeOf(world, { type: 'startProject', project: 'create', name: '回风落叶' })).toBe('PROJECT_NAME');
  });
});

describe('未开张铺子的交接', () => {
  it('新项目记下实例号、开工镇、已付费用与原主', () => {
    const world = shopWorld();
    const me = player(world);
    const town = new Sim(world, content).mainSettlement(me.loc)!;
    const run = world.projects!.running[0];
    expect(run).toMatchObject({ id: 'shop', person: me.id, owner: me.id, town: town.id, fee: PROJECTS.shop.cost, revision: 0 });
    expect(run.runId).toMatch(/^run\d+$/);
    expect('previous' in run).toBe(false);
    expect(world.projects!.pending).toEqual([]);
    expect(world.projects!.sealed).toEqual([]);
    expect(SHOP_HANDOVER_ENABLED).toBe(false);
    sound(world);
  });

  it('铺子做完在开工镇开张，不随完工时所在的地方改址', () => {
    let world = shopWorld();
    const startTown = world.projects!.running[0].town!;
    const startProvince = world.settlements.find((town) => town.id === startTown)!.province;
    // 搬去另一个省：若按完工时所在地选址就会换地方。
    const elsewhere = world.settlements.find((item) => item.province !== startProvince)!;
    player(world).loc = elsewhere.province;
    for (let i = 0; i < 40 && world.projects!.running.some((item) => item.id === 'shop'); i += 1) {
      const me = player(world);
      me.vitality = 1000;
      me.captive = null;
      if (world.projects!.running[0]?.ask !== undefined) world = must(world, { type: 'answerProject', project: 'shop', bold: false });
      world = run(world, 1);
    }
    expect(world.projects!.shops).toEqual([{ owner: world.player.id, town: startTown, income: PROJECT.shopIncome }]);
    sound(world);
  });

  it('退隐或身故时把未完工铺子移出运行列表，交给实际接手人；进度、钱和其它项目不动', () => {
    const base = midwayShop();
    const withGarden = must(base.world, { type: 'startProject', project: 'garden' });
    const world = withGarden;
    const next = world.people[base.next.id];
    const garden = world.projects!.running.find((item) => item.id === 'garden')!;
    garden.done = 4;
    const shop = world.projects!.running.find((item) => item.id === 'shop')!;
    shop.ask = { event: 0, month: world.month };
    const before = {
      skills: structuredClone(next.skills),
      memories: structuredClone(next.memories),
      techniques: [...next.techniques],
      relations: structuredClone(world.relations),
      rng: { ...world.rng },
      coins: next.coins,
      town: new Sim(world, content).settlement(shop.town!).stock.coins,
      total: totalCoins(world),
      net: netCoins(world),
    };
    const outcome = handOver(world, next);
    expect(outcome).toBe('handed');
    expect(world.projects!.running.map((item) => item.id)).toEqual(['garden']);
    expect(world.projects!.running[0].done).toBe(4);
    expect(world.projects!.pending).toHaveLength(1);
    const pending = world.projects!.pending[0];
    expect(pending).toMatchObject({
      runId: shop.runId, id: 'shop', person: next.id, owner: base.previous, previous: base.previous,
      town: shop.town, fee: PROJECTS.shop.cost, revision: 1, done: 18, quality: 123, next: 20, asked: 3,
    });
    expect('ask' in pending).toBe(false);
    expect(world.projects!.sealed).toEqual([]);
    expect(world.pending).toEqual([]);
    expect(world.rng).toEqual(before.rng);
    expect(next.coins).toBe(before.coins);
    expect(new Sim(world, content).settlement(shop.town!).stock.coins).toBe(before.town);
    expect(totalCoins(world)).toBe(before.total);
    expect(netCoins(world)).toBe(before.net);
    expect(next.skills).toEqual(before.skills);
    expect(next.memories).toEqual(before.memories);
    expect(next.techniques).toEqual(before.techniques);
    expect(world.relations).toEqual(before.relations);
    sound(world);
  });

  it('没有合法接手人时封存；死人和当场换来的无关人物都不能接手', () => {
    const base = midwayShop();
    const world = base.world;
    world.player.id = null;
    const dead = world.people[base.next.id];
    const sim = new Sim(world, content);
    expect(handoverShop(sim, base.previous, null)).toBe('sealed');
    expect(world.projects!.running).toEqual([]);
    expect(world.projects!.pending).toEqual([]);
    expect(world.projects!.sealed).toHaveLength(1);
    const sealed = world.projects!.sealed[0];
    expect(sealed).toMatchObject({ runId: base.runId, id: 'shop', owner: base.previous, previous: base.previous, revision: 1, done: 18, fee: PROJECTS.shop.cost });
    expect('person' in sealed).toBe(false);
    sound(world);

    // 给已经死去的所谓接手人，也只会封存。
    const deadCase = midwayShop();
    deadCase.world.player.id = deadCase.next.id;
    deadCase.world.people[deadCase.next.id].died = deadCase.world.month;
    const sealedByDead = deadCase.world;
    const deadSim = new Sim(sealedByDead, content);
    // 玩家已故的状态本身不合法，只验证交接入口不会把铺子交给死者。
    expect(handoverShop(deadSim, deadCase.previous, deadCase.world.people[deadCase.next.id])).toBe('sealed');
    expect(sealedByDead.projects!.pending).toEqual([]);
    expect(sealedByDead.projects!.sealed).toHaveLength(1);

    // 待接手的记录只有记录上的当前人能认领；旁观与不相干的人领不走。
    const claimCase = midwayShop();
    expect(handOver(claimCase.world, claimCase.next)).toBe('handed');
    const pending = claimCase.world.projects!.pending[0];
    const sim2 = new Sim(claimCase.world, content);
    const outsider = adultFor(claimCase.world, [claimCase.previous, claimCase.next.id]);
    expect(resolveShopProblem(sim2, outsider, pending.runId, pending.revision, 'claim')).toBe('PROJECT_NOT_YOURS');
    expect(resolveShopProblem(sim2, claimCase.next, pending.runId, pending.revision + 1, 'claim')).toBe('PROJECT_HANDOVER_STALE');
    claimCase.world.player.id = null;
    expect(resolveShopProblem(sim2, claimCase.next, pending.runId, pending.revision, 'claim')).toBe('PROJECT_NOT_YOURS');
    expect(resolveShopProblem(sim2, claimCase.next, pending.runId, pending.revision, 'abandon')).toBe('PROJECT_NOT_YOURS');
    expect(claimCase.world.projects!.pending).toHaveLength(1);
    expect(resolveShopProblem(new Sim(world, content), dead, sealed.runId, sealed.revision, 'claim')).toBe('PROJECT_HANDOVER_GONE');
  });

  it('接手沿用进度、质量和原址，不扣开工费；重复提交与改动已定店址无效', () => {
    const base = midwayShop();
    const world = base.world;
    const next = base.next;
    expect(handOver(world, next)).toBe('handed');
    const pending = world.projects!.pending[0];
    const sim = new Sim(world, content);
    const coins = next.coins;
    const town = world.settlements.find((item) => item.id === pending.town)!.stock.coins;
    expect(resolveShopProblem(sim, next, pending.runId, pending.revision, 'claim', pending.town!)).toBe('PROJECT_TOWN_SET');
    expect(resolveShopProblem(sim, next, pending.runId, pending.revision, 'claim')).toBeNull();
    resolveShop(sim, next, pending.runId, pending.revision, 'claim');
    expect(world.projects!.pending).toEqual([]);
    expect(world.projects!.running).toHaveLength(1);
    expect(world.projects!.running[0]).toMatchObject({
      runId: base.runId, id: 'shop', person: next.id, owner: base.previous, previous: base.previous,
      town: pending.town, fee: PROJECTS.shop.cost, revision: 1, done: 18, quality: 123, next: 20, asked: 3,
    });
    expect(next.coins).toBe(coins);
    expect(world.settlements.find((item) => item.id === pending.town)!.stock.coins).toBe(town);
    sound(world);
    expect(resolveShopProblem(sim, next, pending.runId, pending.revision, 'claim')).toBe('PROJECT_HANDOVER_GONE');
    expect(resolveShopProblem(sim, next, pending.runId, pending.revision, 'abandon')).toBe('PROJECT_HANDOVER_GONE');

    // 再换一人后，旧店址仍然固定，不能改名下的另一个镇。
    const next2 = adultFor(world, [next.id]);
    const before = {
      coins: next2.coins,
      total: totalCoins(world),
      town: world.settlements.find((item) => item.id === pending.town)!.stock.coins,
    };
    expect(handOver(world, next2)).toBe('handed');
    const pending2 = world.projects!.pending[0];
    const otherTown = world.settlements.find((item) => item.id !== pending2.town)!.id;
    const sim2 = new Sim(world, content);
    expect(resolveShopProblem(sim2, next2, pending2.runId, pending2.revision, 'claim', otherTown)).toBe('PROJECT_TOWN_SET');
    expect(resolveShopProblem(sim2, next2, pending2.runId, pending2.revision, 'claim')).toBeNull();
    resolveShop(sim2, next2, pending2.runId, pending2.revision, 'claim');
    expect(world.projects!.running[0].town).toBe(pending.town);
    expect(next2.coins).toBe(before.coins);
    expect(totalCoins(world)).toBe(before.total);
    expect(world.settlements.find((item) => item.id === pending.town)!.stock.coins).toBe(before.town);
    sound(world);
  });

  it('旧档缺址保留空值，由合法接手人补选一次有效镇；损坏店址与损坏引用分开拒绝', () => {
    const base = midwayShop();
    const world = base.world;
    world.projects!.running[0].town = null;
    const next = base.next;
    expect(handOver(world, next)).toBe('handed');
    const pending = world.projects!.pending[0];
    expect(pending.town).toBeNull();
    const sim = new Sim(world, content);
    const snapshot = structuredClone(world);
    expect(resolveShopProblem(sim, next, pending.runId, pending.revision, 'claim')).toBe('PROJECT_TOWN_NEEDED');
    expect(world).toEqual(snapshot);
    expect(resolveShopProblem(sim, next, pending.runId, pending.revision, 'claim', 'nowhere')).toBe('PROJECT_TOWN_INVALID');
    expect(world).toEqual(snapshot);
    const chosen = world.settlements[0].id;
    expect(resolveShopProblem(sim, next, pending.runId, pending.revision, 'claim', chosen)).toBeNull();
    resolveShop(sim, next, pending.runId, pending.revision, 'claim', chosen);
    const resumed = world.projects!.running[0];
    expect(resumed).toMatchObject({ town: chosen, done: 18, quality: 123, fee: PROJECTS.shop.cost, revision: 1 });
    sound(world);
    // 店址一旦补选便固定，后来的接手人不能另换一处。
    const next2 = adultFor(world, [next.id]);
    expect(handOver(world, next2)).toBe('handed');
    const pending2 = world.projects!.pending[0];
    const other = world.settlements.find((item) => item.id !== chosen)!.id;
    expect(resolveShopProblem(new Sim(world, content), next2, pending2.runId, pending2.revision, 'claim', other)).toBe('PROJECT_TOWN_SET');

    // 损坏的店址引用：非空却不在世界里，不猜测、不开张、也不给补选。
    const broken = structuredClone(world);
    broken.projects!.pending[0].town = 'missing-town';
    expect(worldSchema.safeParse(broken).success).toBe(true);
    expect(problems(broken, content).some((line) => line.includes('长期项目') || line.includes('项目'))).toBe(true);
    const brokenSim = new Sim(broken, content);
    expect(resolveShopProblem(brokenSim, next2, pending2.runId, pending2.revision, 'claim')).toBe('PROJECT_TOWN_INVALID');
    expect(resolveShopProblem(brokenSim, next2, pending2.runId, pending2.revision, 'claim', chosen)).toBe('PROJECT_TOWN_INVALID');
    expect(broken.projects!.pending).toHaveLength(1);

    // 损坏的人物引用由 danglingPeople 拦下，与缺址分开。
    const dangling = structuredClone(world);
    dangling.projects!.pending[0].owner = 99999;
    expect(danglingPeople(dangling)).toBe(true);
    expect(danglingPeople(world)).toBe(false);
  });

  it('放弃待接手铺子沿用未完工结清一次：不开店、不退款、重发无副作用', () => {
    const base = midwayShop();
    const world = base.world;
    world.projects!.running[0].town = null;
    expect(handOver(world, base.next)).toBe('handed');
    const pending = world.projects!.pending[0];
    const sim = new Sim(world, content);
    const coins = base.next.coins;
    const shops = structuredClone(world.projects!.shops);
    expect(resolveShopProblem(sim, base.next, pending.runId, pending.revision, 'abandon')).toBeNull();
    resolveShop(sim, base.next, pending.runId, pending.revision, 'abandon');
    expect(world.projects!.pending).toEqual([]);
    expect(world.projects!.running).toEqual([]);
    expect(world.projects!.sealed).toEqual([]);
    expect(world.projects!.shops).toEqual(shops);
    expect(base.next.coins).toBe(coins);
    expect(sim.events.filter((event) => event.type === 'project_abandoned')).toMatchObject([{ who: [base.next.id], data: { project: 'shop', gain: '铺子没有开成。' } }]);
    const seen = sim.events.length;
    expect(resolveShopProblem(sim, base.next, pending.runId, pending.revision, 'abandon')).toBe('PROJECT_HANDOVER_GONE');
    expect(sim.events.length).toBe(seen);
    sound(world);

    // 进度不到四分之一时，什么收益也没有；一样不开店、不退款。
    const early = midwayShop();
    Object.assign(early.world.projects!.running[0], { done: 2, quality: 100 });
    expect(handOver(early.world, early.next)).toBe('handed');
    const earlyPending = early.world.projects!.pending[0];
    const earlySim = new Sim(early.world, content);
    resolveShop(earlySim, early.next, earlyPending.runId, earlyPending.revision, 'abandon');
    expect(earlySim.events.at(-1)).toMatchObject({ type: 'project_abandoned', data: { project: 'shop', gain: '时日太短，没有什么收获。' } });
    expect(early.world.projects!.shops).toEqual([]);
    sound(early.world);
  });

  it('待接时再次换人只改绑同一实例；连续交接不分裂，无接手人再封存', () => {
    const base = midwayShop();
    const world = base.world;
    const chain = [base.next, adultFor(world, [base.previous, base.next.id])];
    chain.push(adultFor(world, [base.previous, ...chain.map((p) => p.id)]));
    let previous = base.previous;
    for (const [index, person] of chain.entries()) {
      expect(handOver(world, person)).toBe('handed');
      const all = [...world.projects!.running, ...world.projects!.pending, ...world.projects!.sealed];
      expect(all.filter((item) => item.runId === base.runId)).toHaveLength(1);
      const pending = world.projects!.pending[0];
      expect(pending).toMatchObject({ runId: base.runId, person: person.id, owner: base.previous, previous, revision: index + 1, done: 18, quality: 123 });
      expect(world.projects!.running).toEqual([]);
      expect(world.projects!.sealed).toEqual([]);
      expect(world.player.id).toBe(person.id);
      sound(world);
      previous = person.id;
    }
    world.player.id = null;
    expect(handoverShop(new Sim(world, content), previous, null)).toBe('sealed');
    expect(world.projects!.pending).toEqual([]);
    expect(world.projects!.sealed).toHaveLength(1);
    expect(world.projects!.sealed[0]).toMatchObject({ runId: base.runId, owner: base.previous, previous, revision: chain.length + 1, done: 18, quality: 123 });
    sound(world);
  });

  it('交接不给无关的人转手，也不接管其它项目、工坊或已开成的铺子', () => {
    const base = midwayShop();
    const world = base.world;
    world.projects!.shops.push({ owner: base.previous, town: world.projects!.running[0].town!, income: 2 });
    world.workshops = [{ owner: base.previous, town: world.projects!.running[0].town!, since: 0, apprentices: [] }];
    const withNetwork = must(world, { type: 'startProject', project: 'network' });
    const network = must(withNetwork, { type: 'startProject', project: 'seclusion' });
    // 铺子、情报网与闭关项目同时在手；换人只移铺子，其余与工坊、已开成的铺子原样保留。
    const before = {
      shops: structuredClone(network.projects!.shops),
      workshops: structuredClone(network.workshops),
      activity: structuredClone(player(network).activity),
    };
    const next = adultFor(network, [base.previous]);
    expect(handOver(network, next)).toBe('handed');
    expect(network.projects!.running.map((item) => item.id).sort()).toEqual(['network', 'seclusion']);
    expect(network.projects!.shops).toEqual(before.shops);
    expect(network.workshops).toEqual(before.workshops);
    expect(network.people[base.previous].activity).toEqual(before.activity);
    expect(network.projects!.pending).toHaveLength(1);
    expect(network.projects!.sealed).toEqual([]);
    sound(network);
  });

  it('旧档项目按固定顺序补实例号，缺址留空，严格结构拒绝旧格式；迁移后导出再导入不改进度与资金', async () => {
    const started = historyShop();
    const old = legacyProjectWorld(started.world);
    expect(worldSchema.safeParse(old).success).toBe(false);
    const fresh = upgrade(old);
    expect(fresh.engine).toBe(ENGINE_VERSION);
    const runs = fresh.projects!.running;
    expect(runs.map((item) => item.id)).toEqual(['shop', 'garden']);
    expect(runs.map((item) => item.runId)).toEqual(['r1', 'r2']);
    for (const item of runs) {
      expect(item).toMatchObject({ owner: item.person, town: null, fee: PROJECTS[item.id].cost, revision: 0 });
      expect('previous' in item).toBe(false);
    }
    expect(fresh.projects!.pending).toEqual([]);
    expect(fresh.projects!.sealed).toEqual([]);
    sound(fresh);
    // 同一份旧档升级两次结果一致；已升级的再补一遍不变。
    expect(upgrade(structuredClone(old)).projects).toEqual(fresh.projects);
    expect(withProjectInstances(structuredClone(fresh.projects!))).toEqual(fresh.projects);

    const progress = runs.map((item) => [item.id, item.done, item.quality, item.town, item.fee]);
    const coins = fresh.people.map((item) => item.coins);
    const towns = fresh.settlements.map((item) => item.stock.coins);
    // 把迁移后的世界导出再导入，验证进度、资金与存储一致。
    const bytes = await encodeWorld('迁移', fresh, started.events, [], false);
    const loaded = await decodeWorld(bytes, new Map());
    expect(loaded.world.projects!.running.map((item) => [item.id, item.done, item.quality, item.town, item.fee])).toEqual(progress);
    expect(loaded.world.people.map((item) => item.coins)).toEqual(coins);
    expect(loaded.world.settlements.map((item) => item.stock.coins)).toEqual(towns);
    expect(loaded.world.projects!.pending).toEqual([]);
    sound(loaded.world);
  });

  it('不变量拦住实例号重复、进度越界、店址缺失与状态错位', () => {
    const base = midwayShop();
    const world = base.world;
    expect(handOver(world, base.next)).toBe('handed');
    const pending = world.projects!.pending[0];
    const bad = (mutate: (copy: World) => void): string[] => {
      const copy = structuredClone(world);
      mutate(copy);
      return problems(copy, content);
    };
    expect(bad((copy) => { copy.projects!.sealed.push({ ...copy.projects!.pending[0], previous: copy.projects!.pending[0].previous }); })).toContain('项目实例编号重复或为空');
    expect(bad((copy) => { copy.projects!.pending[0].done = PROJECTS.shop.months; })).toContain('项目实例进度或品质越界');
    expect(bad((copy) => { copy.projects!.pending[0].quality = 221; })).toContain('项目实例进度或品质越界');
    expect(bad((copy) => { copy.projects!.pending[0].town = 'missing-town'; })).toContain('项目店址无效');
    expect(bad((copy) => { copy.projects!.pending[0].person = base.previous; })).toContain('待接手的项目记录无效');
    expect(bad((copy) => { copy.projects!.pending[0].person = 99999; })).toContain('待接手的项目记录无效');
    // 待接手转回运行后，没有原址不能继续做；交接序号与前任必须成对。
    const resumed = structuredClone(world);
    const copy = resumed.projects!.pending[0];
    resumed.projects!.pending = [];
    resumed.projects!.running.push({ ...copy, person: base.next.id, town: null });
    expect(problems(resumed, content)).toContain('接手后的铺子缺少店址');
    const noPrev = structuredClone(world);
    noPrev.projects!.pending = [];
    noPrev.projects!.running.push({ ...copy, person: base.next.id, revision: 0 });
    expect(problems(noPrev, content)).toContain('运行中的项目实例记录无效');
    expect(pending.revision).toBe(1);
    sound(world);
  });

  it('属性：任意进度与交接次数下，同一实例始终只有一处记录且进度、资金、店址不变', () => {
    fc.assert(fc.property(
      fc.integer({ min: 0, max: 35 }), fc.integer({ min: 40, max: 220 }), fc.integer({ min: 1, max: 3 }), fc.boolean(),
      (done, quality, times, asked) => {
        const world = shopWorld();
        const first = world.player.id!;
        const others = world.people.filter((p, index) => p.died === null && p.id !== first && new Sim(world, content).age(p) >= 192 && p.captive === null && index > 0);
        fc.pre(others.length >= times);
        const shop = world.projects!.running[0];
        Object.assign(shop, { done, quality, next: Math.min(36, done + 2), asked: 3, ...(asked ? { ask: { event: 0, month: world.month } } : {}) });
        const before = {
          total: totalCoins(world), net: netCoins(world),
          town: new Sim(world, content).settlement(shop.town!).stock.coins, rng: { ...world.rng },
        };
        let previous = first;
        for (let i = 0; i < times; i += 1) {
          const next = others[i];
          expect(handOver(world, next)).toBe('handed');
          const all = [...world.projects!.running, ...world.projects!.pending, ...world.projects!.sealed];
          expect(all.filter((item) => item.runId === shop.runId)).toHaveLength(1);
          const pending = world.projects!.pending[0];
          expect(pending).toMatchObject({ runId: shop.runId, owner: first, previous, person: next.id, revision: i + 1, done, quality, next: Math.min(36, done + 2), asked: 3 });
          expect(pending.town).toBe(shop.town);
          expect('ask' in pending).toBe(false);
          expect(world.rng).toEqual(before.rng);
          previous = next.id;
          sound(world);
        }
        const sim = new Sim(world, content);
        const last = world.people[previous];
        const pending = world.projects!.pending[0];
        const lastCoins = last.coins;
        expect(resolveShopProblem(sim, last, pending.runId, pending.revision, 'claim')).toBeNull();
        resolveShop(sim, last, pending.runId, pending.revision, 'claim');
        expect(world.projects!.pending).toEqual([]);
        expect(world.projects!.running).toHaveLength(1);
        expect(world.projects!.running[0]).toMatchObject({ runId: shop.runId, person: last.id, owner: first, revision: times, done, quality, town: shop.town });
        expect(last.coins).toBe(lastCoins);
        expect(totalCoins(world)).toBe(before.total);
        expect(netCoins(world)).toBe(before.net);
        expect(new Sim(world, content).settlement(shop.town!).stock.coins).toBe(before.town);
        sound(world);
      },
    ), { numRuns: 40 });
  });

  it('属性：任意旧项目列表补齐的实例号唯一且再次补齐不变', () => {
    const kind = fc.constantFrom(...PROJECT_IDS);
    const oldProject = fc.record({ id: kind, person: fc.integer({ min: 0, max: 3 }), done: fc.integer({ min: 0, max: 35 }), quality: fc.integer({ min: 40, max: 220 }), next: fc.integer({ min: 0, max: 35 }), asked: fc.integer({ min: 0, max: 9 }) });
    fc.assert(fc.property(fc.array(oldProject, { minLength: 1, maxLength: 3 }), (running) => {
      const old = { running, shops: [], nets: [], moves: [] } as unknown as ProjectState;
      const filled = withProjectInstances(old);
      const ids = filled.running.map((item) => item.runId);
      expect(ids.every((id) => id.length > 0)).toBe(true);
      expect(new Set(ids).size).toBe(ids.length);
      expect(filled.running.every((item, index) => item.owner === running[index].person && item.town === null && item.revision === 0)).toBe(true);
      expect(withProjectInstances(structuredClone(filled))).toEqual(filled);
    }), { numRuns: 40 });
  });

  it('不变量拦住非 shop 交接记录、同人多条运行铺、重复成铺与运行成铺并存', () => {
    const base = midwayShop();
    const world = base.world;
    expect(handOver(world, base.next)).toBe('handed');
    const pending = world.projects!.pending[0];
    const badPending = structuredClone(world);
    (badPending.projects!.pending[0] as unknown as { id: string }).id = 'dojo';
    expect(problems(badPending, content)).toContain('待接手的项目记录无效');
    expect(worldSchema.safeParse(badPending).success).toBe(false);
    const badSim = new Sim(badPending, content);
    const badSnapshot = structuredClone(badPending);
    expect(resolveShopProblem(badSim, base.next, pending.runId, pending.revision, 'claim')).toBe('PROJECT_HANDOVER_GONE');
    expect(resolveShop(badSim, base.next, pending.runId, pending.revision, 'claim')).toBe('PROJECT_HANDOVER_GONE');
    expect(badPending).toEqual(badSnapshot);

    const badSealed = structuredClone(world);
    badSealed.projects!.pending = [];
    badSealed.projects!.sealed.push({ ...pending, id: 'dojo' } as unknown as NonNullable<World['projects']>['sealed'][number]);
    expect(problems(badSealed, content)).toContain('封存的项目记录无效');
    expect(worldSchema.safeParse(badSealed).success).toBe(false);

    const shop = shopWorld();
    const run = shop.projects!.running[0];
    const doubleRun = structuredClone(shop);
    doubleRun.projects!.running.push({ ...run, runId: 'r-extra', done: 1 });
    expect(problems(doubleRun, content)).toContain('同一个人同时经营多家铺子');

    const own = player(shop).id!;
    const town = run.town!;
    const dupShops = structuredClone(shop);
    dupShops.projects!.running = [];
    player(dupShops).activity = null;
    dupShops.projects!.shops = [{ owner: own, town, income: 2 }, { owner: own, town, income: 2 }];
    expect(problems(dupShops, content)).toContain('同一个人有多家已开成的铺子');

    const coexist = structuredClone(shop);
    coexist.projects!.shops.push({ owner: own, town, income: 2 });
    expect(problems(coexist, content)).toContain('在建铺子与已开成的铺子同时存在');
  });

  it('已有在建铺的人收到待接不拒绝，冲突认领零写入，解决冲突后可领取', () => {
    const base = midwayShop();
    const world = base.world;
    const next = base.next;
    const previousRun = world.projects!.running[0];
    world.projects!.running.push({
      ...previousRun, runId: 'r-next', person: next.id, owner: next.id,
      town: previousRun.town, fee: 0, revision: 0, done: 0, quality: 100, next: 4, asked: 0,
    });
    sound(world);
    expect(handOver(world, next)).toBe('handed');
    const pending = world.projects!.pending[0];
    expect(world.projects!.running.map((item) => item.runId)).toEqual(['r-next']);
    sound(world);
    const sim = new Sim(world, content);
    const snapshot = structuredClone(world);
    expect(resolveShopProblem(sim, next, pending.runId, pending.revision, 'claim')).toBe('PROJECT_RUNNING');
    expect(resolveShop(sim, next, pending.runId, pending.revision, 'claim')).toBe('PROJECT_RUNNING');
    expect(world).toEqual(snapshot);
    expect(sim.events).toEqual([]);
    expect(resolveShopProblem(sim, next, pending.runId, pending.revision, 'abandon')).toBeNull();

    const abandoned = execute(world, content, { type: 'abandonProject', project: 'shop' });
    if (!abandoned.ok) throw new Error(abandoned.code);
    expect(abandoned.world.projects!.running).toEqual([]);
    expect(abandoned.world.projects!.pending).toHaveLength(1);
    const nextWorld = abandoned.world;
    const sim2 = new Sim(nextWorld, content);
    const actor = nextWorld.people[next.id];
    expect(resolveShopProblem(sim2, actor, pending.runId, pending.revision, 'claim')).toBeNull();
    expect(resolveShop(sim2, actor, pending.runId, pending.revision, 'claim')).toBeNull();
    expect(nextWorld.projects!.running).toMatchObject([{
      runId: base.runId, id: 'shop', person: next.id, owner: base.previous, previous: base.previous,
      revision: 1, town: previousRun.town, done: 18, quality: 123,
    }]);
    sound(nextWorld);
  });

  it('已有成铺的人收到待接可放弃，但认领冲突被拒且零写入', () => {
    const base = midwayShop();
    const world = base.world;
    const next = base.next;
    const town = world.projects!.running[0].town!;
    world.projects!.shops.push({ owner: next.id, town, income: 2 });
    sound(world);
    expect(handOver(world, next)).toBe('handed');
    const pending = world.projects!.pending[0];
    sound(world);
    const sim = new Sim(world, content);
    const snapshot = structuredClone(world);
    expect(resolveShopProblem(sim, next, pending.runId, pending.revision, 'claim')).toBe('PROJECT_OWNED');
    expect(resolveShop(sim, next, pending.runId, pending.revision, 'claim')).toBe('PROJECT_OWNED');
    expect(world).toEqual(snapshot);
    expect(sim.events).toEqual([]);
    expect(world.projects!.shops).toHaveLength(1);
    expect(resolveShopProblem(sim, next, pending.runId, pending.revision, 'abandon')).toBeNull();
    expect(resolveShop(sim, next, pending.runId, pending.revision, 'abandon')).toBeNull();
    expect(world.projects!.pending).toEqual([]);
    expect(world.projects!.shops).toHaveLength(1);
    expect(world.projects!.shops[0].owner).toBe(next.id);
    sound(world);
  });

  it('同人两件待接铺子不能重复领取；完工只开一间店，另一件仍可放弃且无二次结算', () => {
    const base = midwayShop();
    const world = base.world;
    const next = base.next;
    expect(handOver(world, next)).toBe('handed');
    const first = world.projects!.pending[0];
    world.projects!.pending.push({ ...first, runId: 'r-second' });
    sound(world);
    const sim = new Sim(world, content);
    expect(resolveShop(sim, next, first.runId, first.revision, 'claim')).toBeNull();
    expect(world.projects!.running).toHaveLength(1);
    expect(world.projects!.pending).toHaveLength(1);
    const second = world.projects!.pending[0];
    const snapshot = structuredClone(world);
    expect(resolveShopProblem(sim, next, second.runId, second.revision, 'claim')).toBe('PROJECT_RUNNING');
    expect(resolveShop(sim, next, second.runId, second.revision, 'claim')).toBe('PROJECT_RUNNING');
    expect(world).toEqual(snapshot);
    expect(sim.events).toEqual([]);
    sound(world);

    Object.assign(world.projects!.running[0], { done: 35, next: 36, asked: 0 });
    const me = world.people[next.id];
    me.vitality = 1000;
    me.injuries = [];
    me.captive = null;
    run(world, 1);
    expect(world.projects!.running).toEqual([]);
    expect(world.projects!.shops).toEqual([{ owner: next.id, town: first.town, income: PROJECT.shopIncome }]);
    expect(world.projects!.pending).toHaveLength(1);
    const sim2 = new Sim(world, content);
    const coins = me.coins;
    expect(resolveShopProblem(sim2, me, second.runId, second.revision, 'claim')).toBe('PROJECT_OWNED');
    expect(resolveShop(sim2, me, second.runId, second.revision, 'claim')).toBe('PROJECT_OWNED');
    expect(world.projects!.pending).toHaveLength(1);
    expect(resolveShop(sim2, me, second.runId, second.revision, 'abandon')).toBeNull();
    expect(world.projects!.pending).toEqual([]);
    expect(world.projects!.shops).toHaveLength(1);
    expect(me.coins).toBe(coins);
    sound(world);
  });

  it('resolveShop 写前复核：缺号、旧序号、错人与不可操作都不改款项、事件、状态与存档', async () => {
    const base = midwayShop();
    const world = base.world;
    const next = base.next;
    expect(handOver(world, next)).toBe('handed');
    const pending = world.projects!.pending[0];
    const sim = new Sim(world, content);
    const beforeHash = hashOf(world);
    const beforeBytes = await encodeWorld('复核', world, [], [], false);
    const outsider = world.people.find((person) => person.died === null && person.id !== next.id && person.id !== base.previous)!;
    expect(resolveShop(sim, next, 'r-missing', pending.revision, 'claim')).toBe('PROJECT_HANDOVER_GONE');
    expect(resolveShop(sim, outsider, pending.runId, pending.revision, 'claim')).toBe('PROJECT_NOT_YOURS');
    expect(resolveShop(sim, next, pending.runId, pending.revision + 1, 'claim')).toBe('PROJECT_HANDOVER_STALE');
    expect(resolveShop(sim, next, pending.runId, pending.revision - 1, 'abandon')).toBe('PROJECT_HANDOVER_STALE');
    expect(hashOf(world)).toBe(beforeHash);

    for (const [code, mutate] of [
      ['TOO_YOUNG', (copy: World) => { copy.people[next.id].born = copy.month - 72; }],
      ['CHARACTER_UNAVAILABLE', (copy: World) => { copy.people[next.id].captive = { by: base.previous, since: copy.month }; }],
    ] as const) {
      const blocked = structuredClone(world);
      mutate(blocked);
      const blockedSim = new Sim(blocked, content);
      const blockedSnapshot = structuredClone(blocked);
      expect(resolveShop(blockedSim, blocked.people[next.id], pending.runId, pending.revision, 'claim')).toBe(code);
      expect(blocked).toEqual(blockedSnapshot);
      expect(blockedSim.events).toEqual([]);
    }
    expect(hashOf(world)).toBe(beforeHash);
    expect(await encodeWorld('复核', world, [], [], false)).toEqual(beforeBytes);
    expect(sim.events).toEqual([]);
    expect(world.projects!.pending).toHaveLength(1);
    expect(world.pending).toEqual([]);

    const noTownWorld = structuredClone(world);
    noTownWorld.projects!.pending[0].town = null;
    const noTownSim = new Sim(noTownWorld, content);
    const noTownSnapshot = structuredClone(noTownWorld);
    expect(resolveShop(noTownSim, next, pending.runId, pending.revision, 'claim')).toBe('PROJECT_TOWN_NEEDED');
    expect(noTownWorld).toEqual(noTownSnapshot);
    expect(noTownSim.events).toEqual([]);
    expect(resolveShop(noTownSim, next, pending.runId, pending.revision, 'claim', 'nowhere')).toBe('PROJECT_TOWN_INVALID');
    expect(noTownWorld).toEqual(noTownSnapshot);

    const bare = ready();
    const bareSim = new Sim(bare, content);
    const bareHash = hashOf(bare);
    expect(resolveShop(bareSim, player(bare), 'r1', 0, 'claim')).toBe('PROJECT_HANDOVER_GONE');
    expect(bare.projects).toBeUndefined();
    expect(hashOf(bare)).toBe(bareHash);
    expect(bareSim.events).toEqual([]);
  });

  it('属性：既有编号预占下一个流水号时，实际开工仍分配不碰撞的实例号', () => {
    fc.assert(fc.property(
      fc.integer({ min: 0, max: 5000 }),
      fc.uniqueArray(fc.integer({ min: 1, max: 40 }), { minLength: 1, maxLength: 4 }),
      (serial, offsets) => {
        const world = ready();
        const me = player(world);
        world.serial = serial;
        const sim = new Sim(world, content);
        const others = world.people.filter((person) => person.died === null && person.id !== me.id && person.captive === null && sim.age(person) >= 192).slice(0, offsets.length);
        fc.pre(others.length === offsets.length);
        const home = sim.mainSettlement(me.loc)?.id ?? world.settlements[0].id;
        const projects: ProjectState = { running: [], pending: [], sealed: [], shops: [], nets: [], moves: [] };
        offsets.forEach((offset, index) => {
          const runId = `run${serial + offset}`;
          const other = others[index];
          const kind = index % 3;
          if (kind === 0) projects.running.push({
            runId, id: index % 2 === 0 ? 'scrolls' : 'mind', person: other.id, owner: other.id,
            town: null, fee: 0, revision: 0, done: 0, quality: 100, next: 3, asked: 0,
          } as unknown as ProjectState['running'][number]);
          else if (kind === 1) projects.pending.push({
            runId, id: 'shop', person: me.id, owner: other.id, previous: other.id,
            town: home, fee: PROJECTS.shop.cost, revision: 1, done: 0, quality: 100, next: 0, asked: 0,
          } as unknown as ProjectState['pending'][number]);
          else projects.sealed.push({
            runId, id: 'shop', owner: other.id, previous: other.id,
            town: home, fee: PROJECTS.shop.cost, revision: 1, done: 0, quality: 100, next: 0, asked: 0,
          } as unknown as ProjectState['sealed'][number]);
        });
        world.projects = projects;
        const before = new Set(offsets.map((offset) => `run${serial + offset}`));
        const started = must(world, { type: 'startProject', project: 'garden' });
        const added = started.projects!.running.filter((item) => item.id === 'garden');
        expect(added).toHaveLength(1);
        expect(before.has(added[0].runId)).toBe(false);
        const all = [...started.projects!.running, ...started.projects!.pending, ...started.projects!.sealed];
        expect(new Set(all.map((item) => item.runId)).size).toBe(all.length);
        expect(problems(started, content)).toEqual([]);
        expect(worldSchema.safeParse(started).success).toBe(true);
      },
    ), { numRuns: 25 });
  });

  it('属性：旧必填 person、done、asked 缺失、null 或异型时升级后仍被严格拒收', () => {
    const base = legacyProjectWorld(shopWorld());
    const kinds = ['missing', 'null', 'string', 'float', 'bool'] as const;
    fc.assert(fc.property(fc.constantFrom('person', 'done', 'asked'), fc.constantFrom(...kinds), (key, kind) => {
      const old = structuredClone(base);
      const item = old.projects!.running[0] as unknown as Record<string, unknown>;
      if (kind === 'missing') delete item[key];
      else if (kind === 'null') item[key] = null;
      else if (kind === 'string') item[key] = '0';
      else if (kind === 'float') item[key] = 1.5;
      else item[key] = true;
      expect(worldSchema.safeParse(upgrade(old)).success).toBe(false);
    }), { numRuns: 30 });
  });

  it('普通预占与三表连续预占后，实际开工仍按下一个空号分配且不碰撞', () => {
    // 只预占下一个流水号：serial 500、run501 在运行表，开工取 run502。
    const world = ready();
    const me = player(world);
    const sim = new Sim(world, content);
    const other = world.people.find((person) => person.died === null && person.id !== me.id && person.captive === null && sim.age(person) >= 192)!;
    world.serial = 500;
    world.projects = {
      running: [{ runId: 'run501', id: 'mind', person: other.id, owner: other.id, town: null, fee: 0, revision: 0, done: 0, quality: 100, next: 3, asked: 0 }],
      pending: [], sealed: [], shops: [], nets: [], moves: [],
    };
    sound(world);
    const started = must(world, { type: 'startProject', project: 'garden' });
    expect(started.projects!.running.find((item) => item.id === 'garden')!.runId).toBe('run502');
    expect(started.serial).toBe(502);
    sound(started);

    // running run502、pending run503、sealed run504 三表连续占号，开工取 run505。
    const triple = ready();
    const owner = player(triple);
    const tsim = new Sim(triple, content);
    const holder = triple.people.find((person) => person.died === null && person.id !== owner.id && person.captive === null && tsim.age(person) >= 192)!;
    const home = tsim.mainSettlement(owner.loc)!.id;
    triple.serial = 501;
    triple.projects = {
      running: [{ runId: 'run502', id: 'mind', person: holder.id, owner: holder.id, town: null, fee: 0, revision: 0, done: 0, quality: 100, next: 3, asked: 0 }],
      pending: [{ runId: 'run503', id: 'shop', person: owner.id, owner: holder.id, previous: holder.id, town: home, fee: PROJECTS.shop.cost, revision: 1, done: 0, quality: 100, next: 0, asked: 0 }],
      sealed: [{ runId: 'run504', id: 'shop', owner: holder.id, previous: holder.id, town: home, fee: PROJECTS.shop.cost, revision: 1, done: 0, quality: 100, next: 0, asked: 0 }],
      shops: [], nets: [], moves: [],
    };
    sound(triple);
    expect(startProblem(new Sim(triple, content), owner, 'garden')).toBeNull();
    const afterTriple = must(triple, { type: 'startProject', project: 'garden' });
    expect(afterTriple.projects!.running.find((item) => item.id === 'garden')!.runId).toBe('run505');
    expect(afterTriple.serial).toBe(505);
    sound(afterTriple);
  });

  it('安全整数上界编号耗尽时预检拒绝，开工不扣款也不写状态', async () => {
    const world = ready();
    const me = player(world);
    const sim = new Sim(world, content);
    const other = world.people.find((person) => person.died === null && person.id !== me.id && person.captive === null && sim.age(person) >= 192)!;
    world.serial = Number.MAX_SAFE_INTEGER;
    world.projects = {
      running: [{ runId: `run${Number.MAX_SAFE_INTEGER + 1}`, id: 'mind', person: other.id, owner: other.id, town: null, fee: 0, revision: 0, done: 0, quality: 100, next: 3, asked: 0 }],
      pending: [], sealed: [], shops: [], nets: [], moves: [],
    };
    sound(world);
    const probe = new Sim(world, content);
    expect(openProblem(probe, player(world), 'garden')).toBe('PROJECT_NO_RUN_ID');
    expect(startProblem(probe, player(world), 'garden')).toBe('PROJECT_NO_RUN_ID');
    expect(codeOf(world, { type: 'startProject', project: 'garden' })).toBe('PROJECT_NO_RUN_ID');

    // 直接调用开工也必须在扣款与写入任何状态之前退出，世界、款项、事件与导出字节不变。
    const snapshot = structuredClone(world);
    const coins = world.people[me.id].coins;
    const beforeHash = hashOf(world);
    const beforeBytes = await encodeWorld('编号耗尽', world, [], [], false);
    const direct = new Sim(world, content);
    startProject(direct, world.people[me.id], 'garden');
    expect(direct.events).toEqual([]);
    expect(world).toEqual(snapshot);
    expect(world.people[me.id].coins).toBe(coins);
    expect(hashOf(world)).toBe(beforeHash);
    expect(await encodeWorld('编号耗尽', world, [], [], false)).toEqual(beforeBytes);
  });
});
