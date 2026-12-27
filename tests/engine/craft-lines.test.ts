import { describe, expect, it } from 'vitest';
import { craftRank, lineRank, lineStats, masterChance, RANKS, RECIPES } from '../../src/engine/systems/crafting';
import { armorBlock, movesOf, PUPPET_BLOCK, weaponOf } from '../../src/engine/systems/gear';
import { adjust, held } from '../../src/engine/systems/supply';
import { problems } from '../../src/engine/invariants';
import { Sim } from '../../src/engine/sim';
import { upgrade, OLD } from '../../src/store/upgrade';
import type { Arm } from '../../src/engine/types';
import { codeOf, content, idleAll, must, newWorld, player, run } from './helpers';

function shop() {
  const world = newWorld('lines');
  idleAll(world);
  const me = player(world);
  me.born = Math.min(me.born, world.month - 240);
  me.gear = { worn: [], pouch: [], spare: {} };
  me.energy = 1000;
  me.skills.craft = 300;
  const town = new Sim(world, content).mainSettlement(me.loc)!;
  me.coins += 80;
  world.money.in += 80;
  town.stock.materials = 50;
  return { world, me };
}

describe('四门手艺', () => {
  it('高阶成品要本门匠阶和本门稀有材料', () => {
    const { world, me } = shop();
    expect(codeOf(world, { type: 'forge', item: 'blast' })).toBe('CRAFT_RANK_LOW');
    me.lines = { trap: { xp: RANKS[1].xp, works: RANKS[1].works } };
    delete me.goods;
    expect(codeOf(world, { type: 'forge', item: 'blast' })).toBe('GOODS_NOT_HELD');
    adjust(me, 'powder', 1);
    const done = run(must(world, { type: 'forge', item: 'blast' }), RECIPES.blast.months);
    const after = player(done);
    expect(held(after, 'powder')).toBe(0);
    expect(after.gear.pouch).toContain('blast');
    expect(lineStats(after, 'trap').works).toBe(RANKS[1].works + 1);
    expect(lineStats(after, 'trap').xp).toBeGreaterThan(RANKS[1].xp);
    expect(after.works ?? 0).toBe(0);
    expect(problems(done, content)).toEqual([]);
  });

  it('傀儡占兵器栏，熟练单练；护身傀儡架得住伤', () => {
    const { world } = shop();
    const done = run(must(world, { type: 'forge', item: 'warder' }), RECIPES.warder.months);
    const sim = new Sim(done, content);
    const me = player(done);
    expect(me.gear.worn).toEqual(['warder']);
    expect(weaponOf(sim, me)).toBe('puppet');
    expect(movesOf(sim, me).map((item) => item.id)).toEqual(['w9']);
    expect(armorBlock(sim, me, 'torso')).toBe(PUPPET_BLOCK);
    const lines = lineStats(me, 'puppet');
    expect(lines.works).toBe(1);
    expect(craftRank(sim, me)).toBe(lineRank(sim, me, 'arms'));
    expect(masterChance(me, 'puppet')).toBe(0);
    expect(problems(done, content)).toEqual([]);
  });

  it('机关和傀儡铺子里不卖', () => {
    const { world } = shop();
    expect(codeOf(world, { type: 'buyGear', item: 'snare' })).toBe('GEAR_CRAFT_ONLY');
  });

  it('旧存档补上傀儡熟练', () => {
    const { world } = shop();
    const old = structuredClone(world) as { engine: string; people: { arms: Partial<Record<Arm, number>> }[] };
    old.engine = OLD.at(-1)!;
    for (const person of old.people) delete person.arms.puppet;
    const next = upgrade(old as never);
    expect(next.people.every((person) => person.arms.puppet === 0)).toBe(true);
  });
});
