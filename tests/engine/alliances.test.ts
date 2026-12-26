import { describe, expect, it } from 'vitest';
import { createContent } from '../../src/engine/registry';
import { createWorld } from '../../src/engine/worldgen';
import { execute, type Command } from '../../src/engine/commands';
import { Sim } from '../../src/engine/sim';
import { problems } from '../../src/engine/invariants';
import { ALLIANCE, alliancesMonth, allyOf, formAlliance, reinforce } from '../../src/engine/systems/alliances';
import { adjacent, civicsMonth, declareWar, passage, warProblem } from '../../src/engine/systems/civics';
import { ENGINE_VERSION, type Nation, type War, type World } from '../../src/engine/types';
import { upgrade } from '../../src/store/upgrade';
import { worldSchema } from '../../src/store/schema';

// 自带的全部地方与家族，开局有三个国家。
const content = createContent();
const newWorld = (seed: string): World => createWorld(content, { seed, start: 0, scenario: null })!.world;
const codeOf = (world: World, command: Command): string | null => {
  const result = execute(world, content, command);
  return result.ok ? null : result.code;
};
function must(world: World, command: Command): World {
  const result = execute(world, content, command);
  if (!result.ok) throw new Error(`${command.type} 被拒绝：${result.code}`);
  return result.world;
}

/** 三个国家，第三个最强；每国国都存粮充足，国主没有野心。 */
function three(): { world: World; sim: Sim; a: Nation; b: Nation; strong: Nation } {
  const world = newWorld('alliance');
  const sim = new Sim(world, content);
  const [a, b, strong] = world.nations;
  for (const nation of world.nations) {
    const capital = sim.settlement(nation.capital);
    Object.assign(capital.stock, { food: 200, materials: 100 });
    for (const id of nation.members) sim.settlement(id).population = nation === strong ? 3000 : 800;
    world.people[nation.ruler!].temper.ambition = 0;
  }
  return { world, sim, a, b, strong };
}

describe('盟约', () => {
  it('只有受强国压着的两国结盟，一国最多一个盟友', () => {
    const { world, sim, a, b, strong } = three();
    world.player.id = a.ruler;
    expect(codeOf(world, { type: 'proposeAlliance', target: strong.id })).toBe('ALLIANCE_NO_THREAT');
    const next = must(world, { type: 'proposeAlliance', target: b.id });
    expect(next.alliances).toHaveLength(1);
    expect(codeOf(next, { type: 'proposeAlliance', target: strong.id })).toBe('ALLIANCE_TAKEN');
    expect(codeOf(next, { type: 'declareWar', target: b.id })).toBe('WAR_ALLIED');
    // 测试里改过人口，只核对盟约与战争那几项。
    expect(problems(next, content).filter((item) => !item.startsWith('人口'))).toEqual([]);
    expect(worldSchema.safeParse(next).success).toBe(true);
    expect(sim.w.alliances).toHaveLength(0);
  });

  it('撕毁盟约失人心，半年内不能开战', () => {
    const { world, a, b } = three();
    world.player.id = a.ruler;
    const allied = must(world, { type: 'proposeAlliance', target: b.id });
    const next = must(allied, { type: 'breakAlliance' });
    expect(next.alliances).toHaveLength(0);
    expect(next.nations[0].legitimacy).toBe(a.legitimacy + ALLIANCE.breakLegitimacy);
    expect(codeOf(next, { type: 'declareWar', target: b.id })).toBe('WAR_TRUCE_ACTIVE');
    expect(next.truces.find((item) => item.until === next.month + ALLIANCE.breakTruce)).toBeDefined();
  });

  it('盟国出粮助守，存粮见底就停，盟约还在', () => {
    const { world, sim, a, b, strong } = three();
    formAlliance(sim, a, b);
    declareWar(sim, strong, a);
    const war: War = world.wars[0];
    const capital = sim.settlement(b.capital);
    expect(reinforce(sim, war, strong, a)?.nation).toBe(b);
    expect(capital.stock.food).toBe(200 - content.rules.warFood);
    expect(war.aid).toBe(b.id);
    capital.stock.food = ALLIANCE.foodFloor + content.rules.warFood - 1;
    expect(reinforce(sim, war, strong, a)).toBeNull();
    expect(allyOf(sim, a.id)).toBe(b);
  });

  it('可以借盟国的道打隔着它的国家，盟约没了远征军撤回', () => {
    const { world, sim, a, b, strong } = three();
    // 三国各占一省，排成一线：a 与 strong 之间隔着 b。
    const line = content.routes.flatMap(({ a: x, b: y }) => [[x, y], [y, x]]).flatMap(([x, y]) => content.routes
      .flatMap((route) => (route.a === y ? [route.b] : route.b === y ? [route.a] : []))
      .filter((z) => z !== x && !content.routes.some((route) => (route.a === x && route.b === z) || (route.a === z && route.b === x)))
      .map((z) => [x, y, z]))[0];
    [a, b, strong].forEach((nation, index) => {
      for (const id of nation.members) sim.settlement(id).province = line[index];
    });
    expect(adjacent(sim, a, strong)).toBe(false);
    expect(warProblem(sim, a, strong)).toBe('NATIONS_NOT_ADJACENT');
    formAlliance(sim, a, b);
    expect(passage(sim, a, strong)).toBe(b);
    expect(warProblem(sim, a, strong)).toBeNull();
    declareWar(sim, a, strong);
    expect(world.wars[0].via).toBe(b.id);
    world.alliances.length = 0;
    civicsMonth(sim);
    expect(world.wars.filter((war) => war.via !== undefined)).toHaveLength(0);
  });

  it('到期时威胁还在就续约，威胁没了就作废；灭国的盟约随之消失', () => {
    const { world, sim, a, b, strong } = three();
    formAlliance(sim, a, b);
    world.month += ALLIANCE.months;
    alliancesMonth(sim);
    expect(world.alliances[0].until).toBe(world.month + ALLIANCE.months);
    for (const id of strong.members) sim.settlement(id).population = 100;
    world.month += ALLIANCE.months;
    alliancesMonth(sim);
    expect(world.alliances).toHaveLength(0);
    expect(sim.events.at(-1)?.data.reason).toBe('expired');
  });

  it('受控角色当某影时，别国不会替他订约', () => {
    const { world, sim, a, b, strong } = three();
    const months = (): void => {
      for (let i = 0; i < 600 && world.alliances.length === 0; i += 1) alliancesMonth(sim);
    };
    world.player.id = a.ruler;
    months();
    expect(world.alliances).toHaveLength(0);
    world.player.id = strong.ruler;
    months();
    expect(allyOf(sim, a.id)).toBe(b);
  });

  it('旧存档补上空的盟约', () => {
    const world = newWorld('alliance-old');
    const old = { ...structuredClone(world), engine: '1.16.0' } as Partial<World>;
    delete old.alliances;
    expect(upgrade(old as World)).toEqual({ ...world, engine: ENGINE_VERSION });
  });
});
