import { readFileSync } from 'node:fs';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { ruledNation } from '../../src/engine/commands';
import { hasSystem } from '../../src/engine/realm';
import { Sim } from '../../src/engine/sim';
import { civicsMonth, declareWar, warOf, warSupplyCost } from '../../src/engine/systems/civics';
import type { Nation, War, World } from '../../src/engine/types';
import { createWorld } from '../../src/engine/worldgen';
import { declareWarConfirm } from '../../src/ui/pages/nations';
import { content } from './helpers';

type Knowledge = 'unknown' | 'known' | 'refined';
type PostSide = 'none' | 'A' | 'D';
type Stock = { food: number; materials: number };

// 两种地图各取一份模板：平常地图两国都没有驿；五大国版图里 n1 握着风信驿（s1），n2 没有。
const plainTemplate = createWorld(content, { seed: 'war-supply', start: 0, scenario: null })!.world;
const postTemplate = createWorld(content, { seed: 'war-supply-five', start: 0, scenario: null, scale: 'small', map: 'five' })!.world;
const holderId = 'n1';
const otherId = 'n2';

const k07Deduction = (state: Knowledge): number => {
  const def = content.get('knowledge', 'k07');
  if (state === 'unknown') return 0;
  return state === 'refined' ? def.amount + Math.ceil(def.amount / 2) : def.amount;
};

function teach(world: World, state: Knowledge): void {
  const entry = world.knowledge.find((item) => item.id === 'k07')!;
  entry.status = state === 'unknown' ? 'unknown' : 'known';
  entry.carriers = state === 'unknown' ? [] : [world.people[0].id];
  if (state === 'refined') entry.refined = world.people[0].id;
  else delete entry.refined;
}

interface Staged {
  world: World;
  sim: Sim;
  a: Nation;
  d: Nation;
  byId: (id: string) => Nation;
}

/** 留下交战两国，清掉会动国都粮料的其它系统，按状态教好 k07。 */
function stage(postSide: PostSide, state: Knowledge): Staged {
  const world = structuredClone(postSide === 'none' ? plainTemplate : postTemplate);
  const first = world.nations.find((item) => item.id === holderId)!;
  const second = world.nations.find((item) => item.id === otherId)!;
  const [a, d] = postSide === 'D' ? [second, first] : [first, second];
  world.nations = [a, d];
  world.wars = [];
  world.truces = [];
  world.alliances = [];
  world.institutions = [];
  world.research = [];
  world.player.id = null;
  for (const office of world.offices) office.holder = null;
  for (const nation of world.nations) if (nation.ruler !== null) world.people[nation.ruler].temper.ambition = 0;
  teach(world, state);
  const sim = new Sim(world, content);
  return { world, sim, a, d, byId: (id) => world.nations.find((item) => item.id === id)! };
}

interface Field extends Staged { war: War }

function onFoot(postSide: PostSide, state: Knowledge, stocks: { a: Stock; d: Stock }): Field {
  const staged = stage(postSide, state);
  Object.assign(staged.sim.settlement(staged.a.capital).stock, stocks.a);
  Object.assign(staged.sim.settlement(staged.d.capital).stock, stocks.d);
  declareWar(staged.sim, staged.a, staged.d);
  const war = warOf(staged.sim, staged.a.id)!;
  return { ...staged, war };
}

const capitalStocks = (field: { sim: Sim; a: Nation; d: Nation }): { a: Stock; d: Stock } => ({
  a: { food: field.sim.settlement(field.a.capital).stock.food, materials: field.sim.settlement(field.a.capital).stock.materials },
  d: { food: field.sim.settlement(field.d.capital).stock.food, materials: field.sim.settlement(field.d.capital).stock.materials },
});

const warCounters = (war: War) => ({ foodA: war.foodA, foodD: war.foodD, materialsA: war.materialsA, materialsD: war.materialsD });

/** 只跑 civicsMonth，取本仗的方略与短缺记录；粮料另有围困与袭扰，用方略把这两项扣掉。 */
function spendMonth(field: Field): { plans: [string, string]; shortages: string[] } {
  const start = field.sim.events.length;
  civicsMonth(field.sim);
  const events = field.sim.events.slice(start);
  const campaign = events.find((event) => event.type === 'war_campaign');
  const plans = (campaign?.data.plans ?? []) as unknown as [string, string];
  const shortages = events.filter((event) => event.type === 'war_shortage').map((event) => String(event.data.name));
  return { plans, shortages };
}

const expectedStock = (before: Stock, cost: { food: number; materials: number }, foePlan: string | undefined): Stock => {
  const short = before.food < cost.food || before.materials < cost.materials;
  return {
    food: Math.max(0, before.food - (short ? 0 : cost.food) - (foePlan === 'siege' ? 2 : 0)),
    materials: Math.max(0, before.materials - (short ? 0 : cost.materials) - (foePlan === 'harass' ? 1 : 0)),
  };
};

describe('宣战月耗（warSupplyCost 与 warMonth 同源）', () => {
  const k07 = fc.constantFrom<Knowledge>('unknown', 'known', 'refined');
  const post = fc.constantFrom<PostSide>('none', 'A', 'D');

  it('属性一：任意知识与驿组合下，helper 等于本月实际扣库与记账，粮食下限 1，材料等于规则', () => {
    fc.assert(fc.property(k07, post, fc.integer({ min: 10, max: 200 }), fc.integer({ min: 5, max: 100 }), (state, postSide, food, materials) => {
      const field = onFoot(postSide, state, { a: { food, materials }, d: { food, materials } });
      const { world, sim, a, d, war } = field;
      const before = capitalStocks(field);
      const beforeCounters = warCounters(war);
      const costA = warSupplyCost(sim, a);
      const costD = warSupplyCost(sim, d);
      // 纯查询：不动世界，也不动账面。
      expect(capitalStocks(field)).toEqual(before);
      expect(warCounters(war)).toEqual(beforeCounters);
      for (const [nation, cost] of [[a, costA], [d, costD]] as const) {
        expect(cost.food).toBeGreaterThanOrEqual(1);
        expect(cost.materials).toBe(content.rules.warMaterials);
        expect(cost.food).toBe(Math.max(1, content.rules.warFood - k07Deduction(state) - (hasSystem(world, nation.id, 'post') ? 1 : 0)));
      }
      const { plans, shortages } = spendMonth(field);
      expect(shortages).toEqual([]);
      expect(warCounters(war)).toEqual({
        foodA: beforeCounters.foodA + costA.food,
        foodD: beforeCounters.foodD + costD.food,
        materialsA: beforeCounters.materialsA + costA.materials,
        materialsD: beforeCounters.materialsD + costD.materials,
      });
      expect(capitalStocks(field)).toEqual({
        a: expectedStock(before.a, costA, plans[1]),
        d: expectedStock(before.d, costD, plans[0]),
      });
    }), { numRuns: 48, seed: 20261231 });
  });

  it('属性二：库存不足的一侧不扣库、不记增量，但记 war_shortage', () => {
    const sideStock = fc.record({ food: fc.integer({ min: 0, max: 8 }), materials: fc.integer({ min: 0, max: 4 }) });
    const given = fc.record({ a: sideStock, d: sideStock });
    fc.assert(fc.property(k07, post, given, (state, postSide, stocks) => {
      const field = onFoot(postSide, state, stocks);
      const { sim, a, d, war } = field;
      const before = capitalStocks(field);
      const beforeCounters = warCounters(war);
      const costs = { a: warSupplyCost(sim, a), d: warSupplyCost(sim, d) };
      const { plans, shortages } = spendMonth(field);
      const after = capitalStocks(field);
      const counters = warCounters(war);
      const verify = (side: 'a' | 'd'): void => {
        const nation = side === 'a' ? a : d;
        const cost = costs[side];
        const start = before[side];
        const short = start.food < cost.food || start.materials < cost.materials;
        const delta = side === 'a'
          ? { food: counters.foodA - beforeCounters.foodA, materials: counters.materialsA - beforeCounters.materialsA }
          : { food: counters.foodD - beforeCounters.foodD, materials: counters.materialsD - beforeCounters.materialsD };
        expect(delta).toEqual(short ? { food: 0, materials: 0 } : { food: cost.food, materials: cost.materials });
        expect(shortages.filter((name) => name === nation.name)).toHaveLength(short ? 1 : 0);
        expect(after[side]).toEqual(expectedStock(start, cost, side === 'a' ? plans[1] : plans[0]));
      };
      verify('a');
      verify('d');
    }), { numRuns: 48, seed: 20261231 });
  });

  it('属性三：两方驿状态不同则成本不同；知识不同也改变成本', () => {
    fc.assert(fc.property(k07, (state) => {
      const staged = stage('A', state);
      expect(hasSystem(staged.world, staged.a.id, 'post')).toBe(true);
      expect(hasSystem(staged.world, staged.d.id, 'post')).toBe(false);
      const withPost = warSupplyCost(staged.sim, staged.a);
      const without = warSupplyCost(staged.sim, staged.d);
      expect(withPost.food).toBe(without.food - 1);
      expect(withPost.food).not.toBe(without.food);
      expect(withPost.materials).toBe(without.materials);
    }), { numRuns: 24, seed: 20261231 });

    const twoStates = fc.uniqueArray(fc.constantFrom<Knowledge>('unknown', 'known', 'refined'), { minLength: 2, maxLength: 2 });
    fc.assert(fc.property(twoStates, ([left, right]) => {
      const first = stage('none', left);
      const second = stage('none', right);
      expect(warSupplyCost(first.sim, first.a).food).not.toBe(warSupplyCost(second.sim, second.a).food);
    }), { numRuns: 24, seed: 20261231 });
  });

  it('显式对照：无驿与有驿、知识已知与未知、精研，以及低于下限时按 1 计', () => {
    const rules = content.rules;
    const def = content.get('knowledge', 'k07');
    const refined = def.amount + Math.ceil(def.amount / 2);

    const plain = stage('none', 'unknown');
    expect(hasSystem(plain.world, plain.a.id, 'post')).toBe(false);
    expect(warSupplyCost(plain.sim, plain.a)).toEqual({ food: rules.warFood, materials: rules.warMaterials });

    const post = stage('A', 'unknown');
    expect(hasSystem(post.world, post.a.id, 'post')).toBe(true);
    expect(hasSystem(post.world, post.d.id, 'post')).toBe(false);
    expect(warSupplyCost(post.sim, post.a)).toEqual({ food: rules.warFood - 1, materials: rules.warMaterials });
    expect(warSupplyCost(post.sim, post.d)).toEqual({ food: rules.warFood, materials: rules.warMaterials });

    const known = stage('none', 'known');
    expect(warSupplyCost(known.sim, known.a).food).toBe(rules.warFood - def.amount);

    const hard = stage('none', 'refined');
    expect(warSupplyCost(hard.sim, hard.a).food).toBe(Math.max(1, rules.warFood - refined));

    // 精研加驿已到下限；再把 warFood 压到 1，验证结果仍是 1，不掉到 0 或负数。
    const floor = stage('A', 'refined');
    expect(warSupplyCost(floor.sim, floor.a)).toEqual({ food: 1, materials: rules.warMaterials });
    const low = Object.create(floor.sim) as Sim;
    low.c = { ...floor.sim.c, rules: { ...rules, warFood: 1 } };
    expect(warSupplyCost(low, floor.a).food).toBe(1);
  });

  it('同源展示：二次确认写出目标国与本国国都每月粮料，数值取本方而非目标国', () => {
    const source = readFileSync('src/ui/pages/nations.tsx', 'utf8');
    expect(source).toContain('declareWarConfirm(sim, mine, nation)');
    expect(source).not.toMatch(/warFood|warMaterials/);
    const worlds = fc.constantFrom<'plain' | 'five'>('plain', 'five');
    const mineIds = fc.constantFrom(holderId, otherId);
    fc.assert(fc.property(worlds, mineIds, k07, (kind, mineId, state) => {
      const staged = stage(kind === 'five' ? 'A' : 'none', state);
      const mine = staged.byId(mineId);
      const foe = staged.world.nations.find((item) => item.id !== mine.id)!;
      staged.world.player.id = mine.ruler!;
      const ruled = ruledNation(staged.sim, staged.sim.person(staged.world.player.id!))!;
      expect(ruled.id).toBe(mine.id);
      const expected = warSupplyCost(staged.sim, ruled);
      const text = declareWarConfirm(staged.sim, ruled, foe);
      expect(text).toContain(foe.name);
      expect(text).toContain(`粮食 ${expected.food}`);
      expect(text).toContain(`材料 ${expected.materials}`);
      expect(text).toBe(`向${foe.name}宣战？每月国都要耗粮食 ${expected.food}、材料 ${expected.materials}。`);
      if (kind === 'five') {
        const foeCost = warSupplyCost(staged.sim, foe);
        expect(expected.food).not.toBe(foeCost.food);
        expect(text).not.toContain(`粮食 ${foeCost.food}`);
      }
    }), { numRuns: 36, seed: 20261231 });
  });

  it('二次确认只读世界；确定宣战只建一仗，四个耗量从零起算', () => {
    const staged = stage('A', 'known');
    const mine = staged.byId(holderId);
    const foe = staged.byId(otherId);
    const before = structuredClone(staged.world);
    const text = declareWarConfirm(staged.sim, mine, foe);
    expect(text).toContain(foe.name);
    expect(staged.world).toEqual(before);

    declareWar(staged.sim, mine, foe);
    expect(staged.world.wars).toHaveLength(1);
    expect(warCounters(warOf(staged.sim, mine.id)!)).toEqual({ foodA: 0, foodD: 0, materialsA: 0, materialsD: 0 });
  });
});
