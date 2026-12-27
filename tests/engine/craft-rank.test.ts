import { describe, expect, it } from 'vitest';
import { craftRank, GRAND_LIMIT, RANKS, RECIPES } from '../../src/engine/systems/crafting';
import { armorBlock, armorDrag, ARMOR_BLOCK, ARMOR_DRAG, MAKE, makePower, namedEdge } from '../../src/engine/systems/gear';
import { problems } from '../../src/engine/invariants';
import { Sim } from '../../src/engine/sim';
import type { World } from '../../src/engine/types';
import { codeOf, content, idleAll, must, newWorld, player, run } from './helpers';

function shop() {
  const world = newWorld('forge');
  idleAll(world);
  const me = player(world);
  me.born = Math.min(me.born, world.month - 240);
  me.gear = { worn: [], pouch: [], spare: {} };
  me.energy = 1000;
  me.skills.craft = 900;
  const town = new Sim(world, content).mainSettlement(me.loc)!;
  me.coins += 40;
  world.money.in += 40;
  town.stock.materials = 50;
  return { world, me };
}

describe('匠阶与做法', () => {
  it('匠阶看手艺和件数，宗匠全世界只有几位', () => {
    const { world, me } = shop();
    const sim = new Sim(world, content);
    expect(craftRank(sim, me)).toBe(0);
    me.works = RANKS[2].works;
    expect(craftRank(sim, me)).toBe(2);
    const many = sim.living.slice(0, GRAND_LIMIT + 2);
    for (const person of many) {
      person.skills.craft = RANKS[3].xp;
      person.works = RANKS[3].works;
    }
    expect(sim.living.filter((person) => craftRank(sim, person) === 3)).toHaveLength(GRAND_LIMIT);
  });

  it('开工选做法，成品带着得失', () => {
    const { world } = shop();
    const next = must(world, { type: 'forge', item: 'blade', make: { edge: 'keen' } });
    const done = run(next, RECIPES.blade.months);
    const sim = new Sim(done, content);
    const me = player(done);
    expect(me.gear.make).toEqual({ blade: { edge: 'keen' } });
    expect(me.works).toBe(1);
    expect(makePower(sim, me, 'blade')).toBe(MAKE.keen.power);
    expect(namedEdge(sim, me, 'blade')).toBe(MAKE.keen.hit);
    expect(problems(done, content)).toEqual([]);
  });

  it('护具结实更能挡也更重，轻便不拖身手；护具没有锋利', () => {
    const { world, me } = shop();
    const sim = new Sim(world, content);
    me.gear = { worn: ['mail'], pouch: [], spare: {}, make: { mail: { edge: 'sturdy' } } };
    expect(armorBlock(sim, me, 'torso')).toBe(ARMOR_BLOCK + MAKE.sturdy.block);
    expect(armorDrag(sim, me)).toBe(ARMOR_DRAG + MAKE.sturdy.drag);
    me.gear.make = { mail: { edge: 'light' } };
    expect(armorDrag(sim, me)).toBe(0);
    expect(codeOf(world, { type: 'forge', item: 'mail', make: { edge: 'keen' } })).toBe('INVALID_VALUE');
  });

  it('精品要名匠和一份玄铁', () => {
    const { world, me } = shop();
    const order: Parameters<typeof must>[1] = { type: 'forge', item: 'blade', make: { edge: 'keen', fine: true } };
    expect(codeOf(world, order)).toBe('CRAFT_RANK_LOW');
    me.works = RANKS[2].works;
    delete me.goods;
    expect(codeOf(world, order)).toBe('GOODS_NOT_HELD');
    me.goods = { iron: 1 };
    const next: World = must(world, order);
    expect(player(next).goods).toBeUndefined();
    const done = run(next, RECIPES.blade.months);
    expect(namedEdge(new Sim(done, content), player(done), 'blade')).toBeGreaterThanOrEqual(Math.trunc(MAKE.keen.hit / 2));
  });
});
