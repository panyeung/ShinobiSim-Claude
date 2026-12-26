import { describe, expect, it } from 'vitest';
import { Sim } from '../../src/engine/sim';
import { problems } from '../../src/engine/invariants';
import { abandonActivity, runCombat } from '../../src/engine/systems/combat';
import { combosOf, comboDef, comboNature, COMBO, teamsOf } from '../../src/engine/systems/combo';
import { resolveDeaths } from '../../src/engine/systems/death';
import type { Command } from '../../src/engine/commands';
import type { Order, Person, World } from '../../src/engine/types';
import { codeOf, content, idleAll, locals, must, newWorld, player, run } from './helpers';

/** 主角会流火，同地一人会掷镖，两人彼此信得过。 */
function scene(): { world: World; mate: number } {
  const start = newWorld('combo');
  const me = start.people.find((item) => item.died === null && new Sim(start, content).age(item) >= 240)!;
  const world = must(start, { type: 'selectStart', person: me.id });
  idleAll(world);
  const mate = locals(world)[0];
  for (const person of world.people) person.techniques = [];
  player(world).techniques = ['t05'];
  mate.techniques = ['t04'];
  mate.captive = null;
  world.relations = {};
  return { world, mate: mate.id };
}
const befriend = (world: World, a: number, b: number): void => {
  const sim = new Sim(world, content);
  sim.relate(a, b, { trust: COMBO.trust + 500 });
  sim.relate(b, a, { trust: COMBO.trust + 500 });
};
const drill = (mate: number): Command => ({ type: 'rehearse', combo: 'm01', partners: [mate] });

/** 练成合火雨的场面。 */
function trained(): { world: World; mate: number } {
  const { world, mate } = scene();
  befriend(world, world.player.id!, mate);
  const next = run(must(world, drill(mate)), COMBO.months);
  return { world: next, mate };
}

describe('组合忍术', () => {
  it('信任或招式不够时不能合练', () => {
    const { world, mate } = scene();
    expect(codeOf(world, drill(mate))).toBe('COMBO_TRUST');
    befriend(world, world.player.id!, mate);
    world.people[mate].techniques = [];
    expect(codeOf(world, drill(mate))).toBe('COMBO_TECHNIQUE_MISSING');
  });

  it('合练三个月结成一队，两人都记下这一招', () => {
    const { world, mate } = trained();
    expect(teamsOf(new Sim(world, content), world.player.id!)).toMatchObject([{ combo: 'm01', members: [world.player.id, mate] }]);
    expect(player(world).drilled).toEqual(['m01']);
    expect(world.people[mate].drilled).toEqual(['m01']);
    expect(problems(world, content)).toEqual([]);
  });

  it('一人中途放下，两人都停', () => {
    const { world, mate } = scene();
    befriend(world, world.player.id!, mate);
    const next = must(world, drill(mate));
    abandonActivity(new Sim(next, content), next.people[mate]);
    expect(player(next).activity).toBeNull();
    expect(next.teams).toBeUndefined();
  });

  it('队员去世队伍就散，找到新人一个月重新练成', () => {
    const { world, mate } = trained();
    const sim = new Sim(world, content);
    resolveDeaths(sim, [{ person: world.people[mate], cause: 'illness' }]);
    expect(world.teams).toEqual([]);
    const other = locals(world)[0];
    other.techniques = ['t04'];
    other.captive = null;
    other.activity = null;
    player(world).activity = null;
    befriend(world, world.player.id!, other.id);
    const next = must(world, drill(other.id));
    expect(player(next).activity).toMatchObject({ kind: 'rehearse', total: COMBO.again });
  });

  it('章法点名组合招：全队一回合一起出手，一场只放一次，收招后露出破绽', () => {
    const { world, mate } = trained();
    const me = player(world);
    const enemy = locals(world).find((item) => item.id !== mate)!;
    const fighters: Person[] = [me, world.people[mate], enemy];
    for (const person of fighters) Object.assign(person, { vitality: 1000, energy: 1000, chakra: 500, injuries: [] });
    enemy.attr.agi = 1;
    const orders: Order[] = [{ when: 'always', action: 'strike', threshold: 0, technique: 'm01' }, { when: 'always', action: 'guard', threshold: 0, technique: null }];
    const sim = new Sim(world, content);
    runCombat(sim, { mode: 'sparring', objective: 'defeat', sides: [[me.id, mate], [enemy.id]], orders: { [me.id]: orders } }, () => 0);
    const data = sim.events.find((item) => item.type === 'combat')!.data;
    const log = data.log as unknown as [number, number, string, number, string | null][];
    expect(data.combos).toEqual([['m01', [me.id, mate]]]);
    expect(log.filter((line) => line[4] === 'm01')).toHaveLength(1);
    expect(log.filter((line) => line[0] === 1 && line[1] === mate)).toEqual([]);
  });

  it('同伴手快也会按住，等你起手', () => {
    const { world, mate } = trained();
    const me = player(world);
    const enemy = locals(world).find((item) => item.id !== mate)!;
    for (const person of [me, world.people[mate], enemy]) Object.assign(person, { vitality: 1000, energy: 1000, chakra: 500, injuries: [] });
    world.people[mate].attr.agi = 900;
    me.attr.agi = 100;
    // 敌人最后动，免得先把受控角色佯攻出破绽。
    enemy.attr.agi = 1;
    const orders: Order[] = [{ when: 'always', action: 'strike', threshold: 0, technique: 'm01' }, { when: 'always', action: 'guard', threshold: 0, technique: null }];
    const sim = new Sim(world, content);
    runCombat(sim, { mode: 'sparring', objective: 'defeat', sides: [[me.id, mate], [enemy.id]], orders: { [me.id]: orders } }, () => 0);
    const data = sim.events.find((item) => item.type === 'combat')!.data;
    const log = data.log as unknown as [number, number, string, number, string | null][];
    expect(log.find((line) => line[1] !== enemy.id)).toContain('m01');
  });

  it('自带的四招所需招式都在', () => {
    const sim = new Sim(newWorld('combo'), content);
    expect(combosOf(sim).map((item) => item.id)).toEqual(['m01', 'm02', 'm03', 'm04']);
    expect(comboDef('m04')!.roles).toHaveLength(3);
  });
});

describe('组合招的属性', () => {
  it('地点、相克和本属性按忍术的系数算', () => {
    const world = newWorld('combo');
    const [a, b, target] = locals(world.player.id === null ? must(world, { type: 'selectStart', person: world.people.find((item) => item.died === null && new Sim(world, content).age(item) >= 240)!.id }) : world);
    Object.assign(a, { natures: ['fire'] });
    Object.assign(b, { natures: ['water'] });
    Object.assign(target, { natures: ['wind'] });
    expect(comboNature(comboDef('m01')!, [a, b], 'fire', target)).toBe(125);
    a.natures = ['earth'];
    expect(comboNature(comboDef('m01')!, [a, b], null, target)).toBe(100);
    expect(comboNature(comboDef('m02')!, [a, b], 'fire', target)).toBe(100);
  });
});
