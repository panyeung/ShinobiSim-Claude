import { describe, expect, it } from 'vitest';
import { createWorld } from '../../src/engine/worldgen';
import { Sim } from '../../src/engine/sim';
import { mortalityRisk, treat, treatmentProblem } from '../../src/engine/systems/health';
import { held, originsOf, stockOf } from '../../src/engine/systems/supply';
import { GOOD_IDS } from '../../src/engine/types';
import { codeOf, content, idleAll, must, newWorld, player } from './helpers';

const HERBS = GOOD_IDS.filter((id) => id.startsWith('herb'));

/** 受控角色和一个身边的医师、一个病人。 */
function setup() {
  const world = newWorld('apothecary');
  idleAll(world);
  const me = player(world);
  const town = world.settlements[0];
  Object.assign(me, { loc: town.province, captive: null, energy: 1000, coins: 100 });
  const other = world.people.find((item) => item.id !== me.id && item.died === null)!;
  Object.assign(other, { loc: town.province, captive: null, activity: null });
  return { world, me, other, town };
}

describe('药与毒', () => {
  it('开局各地都存着四种药材，新旧两张地图都有产地', () => {
    for (const world of [newWorld('herbs'), createWorld(content, { seed: 'herbs', start: 0, scenario: null, scale: 'small', map: 'five' })!.world]) {
      const sim = new Sim(world, content);
      for (const herb of HERBS) {
        expect(world.settlements.every((town) => stockOf(town, herb) > 0)).toBe(true);
        expect(originsOf(sim, herb).length).toBeGreaterThan(0);
      }
    }
  });

  it('照方子配药要有医术和药材，配出的药能给别人用', () => {
    const { world, me, other } = setup();
    expect(codeOf(world, { type: 'brew', potion: 'salve' })).toBe('POTION_RECIPE');
    me.doctor = { arts: ['surgery1'], cases: {}, fame: 0 };
    expect(codeOf(world, { type: 'brew', potion: 'salve' })).toBe('GOODS_NOT_HELD');
    me.goods = { herbWound: 1 };
    other.injuries = [{ area: 'arm', level: 2, months: 5 }];
    const brewed = must(world, { type: 'brew', potion: 'salve' });
    expect(player(brewed).potions?.salve).toBe(1);
    expect(held(player(brewed), 'herbWound')).toBe(0);
    const used = must(brewed, { type: 'usePotion', potion: 'salve', target: other.id });
    expect(used.people[other.id].injuries[0].months).toBe(3);
    expect(player(used).potions).toBeUndefined();
  });

  it('重病缺药治不了，有药用掉一份', () => {
    const { world, me, other, town } = setup();
    me.careers = [{ career: 'healer', rank: 2, since: 0, issuer: '' }];
    other.conditions = [{ kind: 'fever', severity: 3, since: 0, until: 99, calm: 0 }];
    town.stock.materials = 5;
    for (const item of world.settlements) delete item.goods;
    const sim = new Sim(world, content);
    expect(treatmentProblem(sim, me, other, 'fever')).toBe('HERB_MISSING');
    me.goods = { herbFever: 1 };
    expect(treatmentProblem(sim, me, other, 'fever')).toBeNull();
    treat(sim, me, other, 'fever');
    expect(held(me, 'herbFever')).toBe(0);
  });

  it('奇毒要抽毒术才解得了，过期送命', () => {
    const { world, me, other, town } = setup();
    me.careers = [{ career: 'healer', rank: 2, since: 0, issuer: '' }];
    me.control = 10000;
    town.stock.materials = 5;
    town.goods = { herbAntidote: 2 };
    other.conditions = [{ kind: 'bane', severity: 3, since: 0, until: world.month, calm: 0 }];
    const sim = new Sim(world, content);
    expect(mortalityRisk(sim, other).illness).toBe(10000);
    expect(treatmentProblem(sim, me, other, 'bane')).toBe('BANE_REQUIREMENTS');
    me.doctor = { arts: ['antidote1', 'antidote2'], cases: {}, fame: 0 };
    expect(treatmentProblem(sim, me, other, 'bane')).toBeNull();
  });

  it('下奇毒要么得手要么被当场发觉', () => {
    const { world, me, other } = setup();
    me.potions = { bane: 1 };
    const next = must(world, { type: 'usePotion', potion: 'bane', target: other.id });
    const poisoned = next.people[other.id].conditions.some((item) => item.kind === 'bane');
    const caught = next.people[other.id].conditions.length === other.conditions.length;
    expect(poisoned !== caught).toBe(true);
    expect(player(next).potions).toBeUndefined();
  });
});
