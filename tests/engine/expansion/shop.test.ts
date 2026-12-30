import { describe, expect, it } from 'vitest';
import { player } from '../helpers';
import { hashOf } from '../../../src/engine/util';
import type { GameEvent } from '../../../src/engine/types';
import {
  advanceMonths,
  assertSoundWorld,
  cashOf,
  eventTypes,
  injectDueDeath,
  runCommand,
  runningOf,
  shopFixture,
  SHOP_SAMPLE,
  simulationSummary,
  type ExpansionFixture,
} from './fixtures';

const retireBranch = (fixture: ExpansionFixture) => {
  const retired = runCommand(structuredClone(fixture.world), { type: 'retire', successor: SHOP_SAMPLE.successor });
  const immediate = { world: structuredClone(retired.world), events: [...fixture.events, ...retired.events] };
  const afterWorld = structuredClone(retired.world);
  const nextEvents = advanceMonths(afterWorld, 1);
  const after = { world: afterWorld, events: [...fixture.events, ...retired.events, ...nextEvents] };
  return { retired, immediate, after, nextEvents };
};

const deathBranch = (fixture: ExpansionFixture, deathMonth: number) => {
  const world = structuredClone(fixture.world);
  advanceMonths(world, deathMonth - 1 - world.month);
  injectDueDeath(world);
  const beforeDeath = structuredClone(world);
  const deathEvents = advanceMonths(world, 1);
  const atDeath = structuredClone(world);
  const eventsAtDeath = [...fixture.events, ...deathEvents];
  const nextEvents = advanceMonths(world, 1);
  const eventsAfter = [...eventsAtDeath, ...nextEvents];
  return { beforeDeath, atDeath, world, deathEvents, eventsAtDeath, nextEvents, eventsAfter };
};

const relevantEvents = (events: readonly GameEvent[], person: number): readonly GameEvent[] =>
  events.filter((event) => event.who.includes(person) && /project|^death$|control_changed/.test(event.type));

describe('开铺基线（legacy-0）', () => {
  it('固定输入保留旧地图与未指定规模，开工费十钱进 s1 镇库，第 78 月进度 18/36', () => {
    const fixture = shopFixture();
    expect([fixture.seed, fixture.map, fixture.scale, fixture.start]).toEqual(['legacy-0', 'legacy', null, 60]);
    expect(fixture.world.scale).toBeUndefined();
    expect(fixture.world.provinces).toHaveLength(8);
    expect(fixture.events.length).toBeGreaterThan(0);
    expect(fixture.eventIndex.size).toBe(fixture.events.length);
    expect(fixture.inputs[0]?.step).toBe('createWorld');
    expect(fixture.inputs.filter((input) => input.command?.type === 'startProject')).toHaveLength(1);

    expect(cashOf(fixture.checkpoints.selected)).toEqual({ player: SHOP_SAMPLE.playerBefore, town: SHOP_SAMPLE.townBefore });
    expect(cashOf(fixture.checkpoints.opened)).toEqual({ player: SHOP_SAMPLE.playerBefore - SHOP_SAMPLE.fee, town: SHOP_SAMPLE.townBefore + SHOP_SAMPLE.fee });
    expect(runningOf(fixture.checkpoints.opened)).toEqual([{ id: 'shop', person: 0, done: 0, quality: 100, next: 4, asked: 0 }]);

    expect([fixture.world.month, fixture.world.player.id]).toEqual([78, 0]);
    expect(runningOf(fixture.world)).toEqual([{ id: 'shop', person: 0, done: 18, quality: 100, next: 20, asked: 3 }]);
    expect(runningOf(fixture.world)[0]).toMatchObject({ done: 18, quality: 100, next: 20, asked: 3 });
    for (const checkpoint of Object.values(fixture.checkpoints)) assertSoundWorld(checkpoint);
    assertSoundWorld(fixture.world);
  });

  it('同一输入与同一分支运行两遍，世界、事件、随机状态、行动与钱一致', () => {
    const a = shopFixture();
    const b = shopFixture();
    expect(hashOf(a.world)).toBe(hashOf(b.world));
    expect(hashOf(a.events)).toBe(hashOf(b.events));
    expect(simulationSummary(a.world, a.events)).toEqual(simulationSummary(b.world, b.events));

    for (let pass = 0; pass < 2; pass += 1) {
      const first = retireBranch(a);
      const second = retireBranch(b);
      expect(simulationSummary(first.immediate.world, first.immediate.events))
        .toEqual(simulationSummary(second.immediate.world, second.immediate.events));
      expect(simulationSummary(first.after.world, first.after.events))
        .toEqual(simulationSummary(second.after.world, second.after.events));
    }

    const earlyA = deathBranch(a, 79);
    const earlyB = deathBranch(b, 79);
    expect(simulationSummary(earlyA.atDeath, earlyA.eventsAtDeath))
      .toEqual(simulationSummary(earlyB.atDeath, earlyB.eventsAtDeath));
    expect(simulationSummary(earlyA.world, earlyA.eventsAfter))
      .toEqual(simulationSummary(earlyB.world, earlyB.eventsAfter));
    const doneA = deathBranch(a, 96);
    const doneB = deathBranch(b, 96);
    expect(simulationSummary(doneA.atDeath, doneA.eventsAtDeath))
      .toEqual(simulationSummary(doneB.atDeath, doneB.eventsAtDeath));
    expect(simulationSummary(doneA.world, doneA.eventsAfter))
      .toEqual(simulationSummary(doneB.world, doneB.eventsAfter));
  });

  it('基线：真实退隐给 12 后，项目仍留在 0 名下，下一月被移除（交接任务改为保留）', () => {
    const fixture = shopFixture();
    const branch = retireBranch(fixture);
    expect([branch.retired.world.month, player(branch.retired.world).id, branch.retired.world.player.retired]).toEqual([78, 12, 78]);
    expect(eventTypes(branch.retired.events)).toEqual(['retired', 'control_changed']);
    expect(branch.retired.world.people[0].conditions).toEqual([]);
    // 已知现状：退隐当刻仍记在 0 名下，下一月推进时被丢弃。后续换人交接卡应改成保留进度。
    expect(runningOf(branch.immediate.world)).toEqual([{ id: 'shop', person: 0, done: 18, quality: 100, next: 20, asked: 3 }]);
    assertSoundWorld(branch.immediate.world);
    expect(branch.after.world.month).toBe(79);
    expect(runningOf(branch.after.world)).toEqual([]);
    expect(branch.nextEvents.filter((event) => /project/.test(event.type))).toEqual([]);
    assertSoundWorld(branch.after.world);
  });

  it('基线：未完工者在第 79 月身上身故，当月先记进度 19 再换人，第 80 月项目消失', () => {
    const fixture = shopFixture();
    const early = deathBranch(fixture, 79);
    // 已知现状：项目仍留在亡者 0 名下并在下一月丢弃；后续交接卡应改为把进度 19 交给合法接手人。
    expect(early.atDeath.month).toBe(79);
    expect(early.atDeath.people[0].died).toBe(79);
    expect(early.atDeath.people[0].cause).toBe('illness');
    expect(early.atDeath.player.id).toBe(SHOP_SAMPLE.successor);
    expect(early.beforeDeath.people[0].conditions.some((condition) => condition.kind === 'bane')).toBe(true);
    expect(early.atDeath.people[0].conditions).toEqual([]);
    expect(runningOf(early.atDeath)).toEqual([{ id: 'shop', person: 0, done: 19, quality: 100, next: 20, asked: 3 }]);
    expect(eventTypes(relevantEvents(early.deathEvents, 0))).toEqual(['death', 'control_changed']);
    assertSoundWorld(early.atDeath);
    expect(early.world.month).toBe(80);
    expect(runningOf(early.world)).toEqual([]);
    assertSoundWorld(early.world);
  });

  it('第 96 月完工同月身故：先开张、只入账 2 钱、再身故换人，下一月清理亡者成铺', () => {
    const fixture = shopFixture();
    const done = deathBranch(fixture, 96);
    expect([done.atDeath.month, done.atDeath.people[0].died, done.atDeath.player.id]).toEqual([96, 96, SHOP_SAMPLE.successor]);
    const ordered = relevantEvents(done.deathEvents, 0);
    expect(ordered.map((event) => event.type)).toEqual(['project_done', 'project_income', 'death', 'control_changed']);
    const incomes = done.deathEvents.filter((event) => event.type === 'project_income');
    expect(incomes.map((event) => event.data)).toEqual([{ coins: SHOP_SAMPLE.income }]);
    expect(done.atDeath.projects).toMatchObject({ running: [], shops: [{ owner: 0, town: SHOP_SAMPLE.town, income: SHOP_SAMPLE.income }] });
    assertSoundWorld(done.atDeath);

    // 下一月按既有规则清理亡者的铺子；不再出现第二笔收入或虚构的在建项目。
    expect(done.nextEvents.filter((event) => event.type === 'project_income')).toEqual([]);
    expect(done.deathEvents.filter((event) => event.type === 'project_income')).toHaveLength(1);
    expect(done.world.month).toBe(97);
    expect(done.world.projects).toEqual({ running: [], shops: [], nets: [], moves: [] });
    assertSoundWorld(done.world);
  });
});
