import { describe, expect, it } from 'vitest';
import { netCoins, problems } from '../../src/engine/invariants';
import { Sim } from '../../src/engine/sim';
import { arrearsAt, TREASURY, treasuryMonth } from '../../src/engine/systems/treasury';
import { foundProblem } from '../../src/engine/systems/school';
import { upgrade } from '../../src/store/upgrade';
import { codeOf, content, must, newWorld, player, run } from './helpers';

const quarter = (world: ReturnType<typeof newWorld>): void => {
  for (let i = 0; i < 3; i += 1) { world.month += 1; treasuryMonth(new Sim(world, content)); }
};

describe('村库与国库', () => {
  it('开局国库有钱，进账记在总账上', () => {
    const world = newWorld('treasury');
    expect(world.nations.every((nation) => nation.purse.coins === TREASURY.seed && nation.tax === 'mid')).toBe(true);
    expect(world.money.in).toBe(TREASURY.seed * world.nations.length);
    expect(problems(world, content)).toEqual([]);
  });

  it('一季下来各村有收支记录，账目对得上', () => {
    const world = newWorld('treasury');
    const base = netCoins(world);
    quarter(world);
    expect(netCoins(world)).toBe(base);
    for (const town of world.settlements) expect(town.books).toBeDefined();
    expect(world.settlements.some((town) => town.books!.industry > 0)).toBe(true);
    expect(world.settlements.some((town) => town.books!.remit > 0)).toBe(true);
  });

  it('超过上限的钱会花掉，不会越攒越多', () => {
    const world = newWorld('treasury');
    const base = netCoins(world);
    world.settlements[0].stock.coins += 1000;
    for (let i = 0; i < 40; i += 1) quarter(world);
    expect(world.settlements[0].stock.coins).toBeLessThan(TREASURY.villageFull + 30);
    expect(netCoins(world)).toBe(base + 1000);
  });

  it('推演三十年，村库与国库既不爆也不空', () => {
    for (const seed of ['treasury-a', 'treasury-b']) {
      const world = run(newWorld(seed), 360);
      expect(problems(world, content)).toEqual([]);
      // 亡国那个月国库并进镇库，会冲高一阵；一年里要花得下去。
      for (let i = 0; i < 12 && world.settlements.some((town) => town.stock.coins >= 300); i += 1) run(world, 1);
      for (const town of world.settlements) expect(town.stock.coins).toBeLessThan(300);
      // 看全部国库之和：一国并了另一国，单个国库会高过 500，但仍收支相抵。
      expect(world.nations.reduce((sum, nation) => sum + nation.purse.coins, 0)).toBeLessThan(1000);
      expect(world.settlements.reduce((sum, town) => sum + town.stock.coins, 0)).toBeGreaterThan(world.settlements.length * 8);
    }
  });

  it('只有某影能定税', () => {
    const world = newWorld('treasury');
    const someone = world.people.find((person) => person.died === null && world.month - person.born > 240 && world.nations.every((nation) => nation.ruler !== person.id))!;
    let at = must(world, { type: 'selectStart', person: someone.id });
    expect(codeOf(at, { type: 'setTax', rate: 'high' })).toBe('NOT_RULER');
    at.nations[0].ruler = player(at).id;
    at = must(at, { type: 'setTax', rate: 'high' });
    expect(at.nations[0].tax).toBe('high');
  });

  it('旧存档补上国库，读档账目对得上', () => {
    const world = newWorld('treasury');
    const old = structuredClone(world) as unknown as Record<string, unknown> & { nations: Record<string, unknown>[] };
    old.engine = '1.52.0';
    for (const nation of old.nations) {
      old.money = undefined;
      delete nation.purse;
      delete nation.tax;
    }
    const next = upgrade(old as never);
    expect(next.money).toEqual({ in: TREASURY.seed * next.nations.length, out: 0 });
    expect(problems(next, content)).toEqual([]);
  });

  it('付不出钱就记欠账，一级一级坏下去，有钱了勾销', () => {
    const world = newWorld('treasury-short');
    const nation = world.nations[0];
    const town = world.settlements.find((item) => item.id === nation.capital)!;
    const sim = new Sim(world, content);
    // 一场打不完的仗，加上年年见底的库房。
    world.wars.push({ id: 'w1', aggressor: nation.id, defender: world.nations[1].id } as never);
    for (let i = 0; i < 8; i += 1) {
      nation.purse.coins = 0;
      for (const item of world.settlements) item.stock.coins = 0;
      quarter(world);
    }
    expect(nation.arrears).toBeGreaterThanOrEqual(6);
    expect(arrearsAt(new Sim(world, content), town.id)).toBeGreaterThanOrEqual(6);
    expect(foundProblem(sim, town.id) === null).toBe(false);
    world.wars = [];
    nation.purse.coins = 140;
    quarter(world);
    expect(nation.arrears).toBeUndefined();
  });
});
