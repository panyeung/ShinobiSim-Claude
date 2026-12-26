import { describe, expect, it } from 'vitest';
import { monthlyXp } from '../../src/engine/systems/activity';
import { bornNatures, nationEdge, natureDamage, natureTraining, needXp, provinceNature, techniqueNature } from '../../src/engine/systems/nature';
import { gradeOf } from '../../src/engine/systems/grade';
import { Sim } from '../../src/engine/sim';
import { ENGINE_VERSION, NATURES, type Nature, type World } from '../../src/engine/types';
import { upgrade } from '../../src/store/upgrade';
import { content, newWorld } from './helpers';

const technique = (id: string) => content.techniques.find((item) => item.id === id)!;
const who = (...natures: Nature[]) => ({ natures });

/** 抹掉属性，当作 1.28.0 写下的世界。 */
const older = (world: World): World => {
  const copy = structuredClone(world) as unknown as Record<string, unknown> & { people: Record<string, unknown>[] };
  copy.engine = '1.28.0';
  for (const person of copy.people) delete person.natures;
  return copy as unknown as World;
};

describe('查克拉属性', () => {
  it('五种属性从 D 到 S 级都有招', () => {
    for (const nature of NATURES) {
      const grades = new Set(content.techniques.filter((item) => item.clan === null && techniqueNature(item) === nature).map(gradeOf));
      // 火的 D、A 级是流火与泼灯，风的 S 级是千羽。
      expect([nature, ...['D', 'C', 'B', 'A', 'S'].filter((grade) => !grades.has(grade as 'D'))]).toEqual([nature]);
    }
  });

  it('每个人天生一种或两种属性', () => {
    const world = newWorld();
    for (const person of world.people) expect([1, 2]).toContain(new Set(person.natures).size);
  });

  it('没有父母时多半随出生地', () => {
    const rolls = [10, 99];
    expect(bornNatures(() => rolls.shift()!, [], 'water')).toEqual(['water']);
  });

  it('不合自身属性的招式要多五成经验，家族秘传不受限', () => {
    expect(needXp(who('fire'), technique('t05'))).toBe(150);
    expect(needXp(who('water'), technique('t05'))).toBe(225);
    expect(needXp(who('water'), technique('t12'))).toBe(technique('t12').minXp);
  });

  it('地点、相克与是否本属性一起决定伤害', () => {
    const fire = technique('t05');
    expect(natureDamage(who('fire'), fire, null)).toBe(100);
    expect(natureDamage(who('fire'), fire, 'fire')).toBe(110);
    expect(natureDamage(who('fire'), fire, 'water')).toBe(90);
    expect(natureDamage(who('fire'), fire, null, who('wind'))).toBe(115);
    expect(natureDamage(who('fire'), fire, null, who('water'))).toBe(85);
    expect(natureDamage(who('earth'), fire, null)).toBe(85);
    // 没有属性的招式不受影响。
    expect(natureDamage(who('earth'), technique('t01'), 'water', who('wind'))).toBe(100);
  });

  it('在利于自身属性的地方修忍术更快，别的本领不变', () => {
    expect(natureTraining(who('water'), 'water')).toBe(120);
    expect(natureTraining(who('fire'), 'water')).toBe(90);
    expect(natureTraining(who('earth'), 'water')).toBe(100);
    const sim = new Sim(newWorld(), content);
    const person = { ...sim.person(0), stress: 0, conditions: [], careers: [], bloodline: null };
    const place = provinceNature(sim.c, person.loc)!;
    const other = NATURES.find((item) => item !== place && !['fire', 'water'].includes(item))!;
    expect(monthlyXp(sim, { ...person, natures: [place] }, 'ninjutsu')).toBeGreaterThan(monthlyXp(sim, { ...person, natures: [other] }, 'ninjutsu'));
    expect(monthlyXp(sim, { ...person, natures: [place] }, 'taijutsu')).toBe(monthlyXp(sim, { ...person, natures: [other] }, 'taijutsu'));
  });

  it('风国进攻抢着打占便宜，守土吃亏；水国反过来', () => {
    expect(nationEdge('wind', { attacking: true, plan: 'assault', months: 0 })).toBe(1);
    expect(nationEdge('wind', { attacking: false, plan: 'hold', months: 0 })).toBe(-1);
    expect(nationEdge('water', { attacking: false, plan: 'hold', months: 0 })).toBe(1);
    expect(nationEdge('water', { attacking: true, plan: 'siege', months: 0 })).toBe(-1);
    expect(nationEdge('wind', { attacking: false, plan: 'harass', months: 0 })).toBe(0);
    expect(nationEdge(null, { attacking: true, plan: 'assault', months: 0 })).toBe(0);
  });

  it('旧存档补上属性，每次补出来一样', () => {
    const once = upgrade(older(newWorld()));
    expect(once.engine).toBe(ENGINE_VERSION);
    expect(once.people.every((person) => person.natures.length > 0)).toBe(true);
    expect(upgrade(older(newWorld())).people.map((person) => person.natures)).toEqual(once.people.map((person) => person.natures));
  });
});
