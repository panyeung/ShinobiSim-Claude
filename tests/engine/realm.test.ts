import { describe, expect, it } from 'vitest';
import { problems } from '../../src/engine/invariants';
import { BIRTHPLACES, hasSystem, SIGNATURES } from '../../src/engine/realm';
import { execute, type Command } from '../../src/engine/commands';
import type { World } from '../../src/engine/types';
import { Sim } from '../../src/engine/sim';
import { goodsValue } from '../../src/engine/systems/supply';
import { bufferOf, neutral, trample, VASSAL, vassalMonth } from '../../src/engine/systems/vassal';
import { createContent } from '../../src/engine/registry';
import { createWorld } from '../../src/engine/worldgen';
import { worldSchema } from '../../src/store/schema';

const content = createContent();
const make = (start = 0, birth?: string) => createWorld(content, { seed: 'realm', start, scenario: null, scale: 'small', map: 'five', birth })!.world;

const codeOf = (world: World, command: Command): string | null => {
  const result = execute(world, content, command);
  return result.ok ? null : result.code;
};
function must(world: World, command: Command): World {
  const result = execute(world, content, command);
  if (!result.ok) throw new Error(`${command.type} 被拒绝：${result.code}`);
  return result.world;
}

describe('五大国版图', () => {
  it('开局五大国与三小国都在，大国人多，各封一头尾兽', () => {
    const world = make();
    for (const item of BIRTHPLACES) {
      const nation = world.nations.find((entry) => entry.capital === item.town)!;
      expect(nation.name).toBe(item.name);
      const people = world.people.filter((person) => person.nation === nation.id).length;
      if (item.great) expect(people).toBeGreaterThan(15);
      else expect(people).toBeGreaterThan(5);
    }
    const hosts = world.beasts!.filter((beast) => beast.host !== null).map((beast) => world.people[beast.host!].nation);
    expect(new Set(hosts).size).toBe(5);
    expect(problems(world, content)).toEqual([]);
  });

  it.each(BIRTHPLACES.map((item) => item.town))('选了出生国 %s，默认主角就是那一国的人', (town) => {
    const world = make(0, town);
    expect(world.people[world.player.id!].nation).toBe(world.nations.find((nation) => nation.members.includes(town))!.id);
  });

  it('推演二十年仍然满足不变量', () => {
    expect(problems(make(240), content)).toEqual([]);
  }, 60_000);

  it('不开版图时还是原来的两国', () => {
    const world = createWorld(content, { seed: 'realm', start: 0, scenario: null })!.world;
    expect(world.provinces.some((id) => id.startsWith('pf'))).toBe(false);
    expect(world.nations.map((nation) => nation.capital).filter((id) => ['s1', 's4'].includes(id))).toHaveLength(2);
  });
});

describe('五大国版图的存档', () => {
  it.each([0, 240])('开局演变 %i 个月的世界能通过存档校验', (start) => {
    const world = createWorld(content, { seed: 'save', start, scenario: null, scale: 'mid', map: 'five' })!.world;
    expect(worldSchema.safeParse(world).error?.issues.slice(0, 3)).toBeUndefined();
  }, 60_000);
});

describe('五国招牌', () => {
  it('开局五个国都家族各带一种血继，本国人学得本国秘术，别国学不到', () => {
    const world = make();
    for (const item of SIGNATURES) {
      expect(world.people.some((person) => person.clan === item.clan && person.blood === item.blood && person.fused !== null)).toBe(true);
      const nation = world.nations.find((entry) => entry.members.includes(item.town))!.id;
      const skilled = world.people.filter((person) => person.techniques.includes(item.art));
      expect(skilled.every((person) => person.nation === nation)).toBe(true);
    }
  });

  it('特产只在版图上出产，两国世界里没有也不多抽随机', () => {
    const world = make();
    for (const item of SIGNATURES) expect(world.settlements.some((town) => (town.goods?.[item.good] ?? 0) > 0)).toBe(true);
    const old = createWorld(content, { seed: 'realm', start: 120, scenario: null })!.world;
    expect(old.settlements.some((town) => SIGNATURES.some((item) => (town.goods?.[item.good] ?? 0) > 0))).toBe(false);
    expect(old.people.some((person) => person.techniques.some((id) => SIGNATURES.some((item) => item.art === id)))).toBe(false);
  }, 60_000);

  it('谁占了国都谁拿到制度', () => {
    const world = make();
    const [wind, other] = [world.nations.find((n) => n.members.includes('s1'))!, world.nations.find((n) => n.members.includes('se1'))!];
    expect(hasSystem(world, wind.id, 'wall')).toBe(false);
    other.members = other.members.filter((id) => id !== 'se1');
    wind.members.push('se1');
    expect(hasSystem(world, wind.id, 'wall')).toBe(true);
  });
});

describe('小国玩法', () => {
  const nationAt = (world: ReturnType<typeof make>, town: string) => world.nations.find((nation) => nation.members.includes(town))!;
  const ruling = (town: string) => {
    const world = make();
    const own = nationAt(world, town);
    own.ruler = world.player.id;
    return { world, own };
  };

  it('开局定下名分，两国版图上没有', () => {
    const world = make();
    expect(world.nations.filter((item) => item.rank === 'great')).toHaveLength(5);
    expect(world.nations.filter((item) => item.rank === 'small').length).toBeGreaterThanOrEqual(3);
    const old = createWorld(content, { seed: 'realm', start: 0, scenario: null, scale: 'small' })!.world;
    expect(old.nations.some((item) => item.rank !== undefined)).toBe(false);
  });

  it('大国招小国为附庸：对方不能自行宣战，贡钱转给宗主，并吞要等五年', () => {
    const { world, own } = ruling('s1');
    const small = nationAt(world, 'ss1');
    small.legitimacy = 3000;
    const next = must(world, { type: 'proposeVassal', target: small.id });
    expect(next.nations.find((item) => item.id === small.id)!.overlord).toBe(own.id);
    expect(codeOf(next, { type: 'declareWar', target: small.id })).toBe('WAR_OWN_VASSAL');
    expect(codeOf(next, { type: 'annexVassal', target: small.id })).toBe('VASSAL_TOO_NEW');
    expect(problems(next, content)).toEqual([]);
    expect(worldSchema.safeParse(next).success).toBe(true);
    next.nations.find((item) => item.id === small.id)!.bound = -60;
    next.nations.find((item) => item.id === own.id)!.legitimacy = 8000;
    const after = must(next, { type: 'annexVassal', target: small.id });
    expect(after.nations.some((item) => item.id === small.id)).toBe(false);
    expect(after.nations.find((item) => item.id === own.id)!.members).toContain('ss1');
    expect(problems(after, content)).toEqual([]);
  });

  it('小国称臣与脱离', () => {
    const { world } = ruling('ss1');
    const lord = nationAt(world, 's1');
    const next = must(world, { type: 'seekProtector', target: lord.id });
    expect(codeOf(next, { type: 'declareWar', target: nationAt(next, 'ss2').id })).toBe('WAR_VASSAL');
    const free = must(next, { type: 'breakVassal' });
    expect(nationAt(free, 'ss1').overlord).toBeUndefined();
  });

  it('推进几年世界仍然成立', () => {
    const world = make(240);
    expect(problems(world, content)).toEqual([]);
    expect(worldSchema.safeParse(world).success).toBe(true);
  }, 60_000);
});

describe('缓冲与中立', () => {
  it('仗打到夹在中间的小国地界上，它的口粮和合法性受损；借道的附庸同样', () => {
    const world = make();
    const sim = new Sim(world, createContent());
    const at = (town: string) => world.nations.find((nation) => nation.members.includes(town))!;
    const [a, d, small] = [at('s1'), at('sf1'), at('ss1')];
    const war = { id: 'w1', aggressor: a.id, defender: d.id, declared: 0, score: 0, foodA: 0, foodD: 0, materialsA: 0, materialsD: 0, casualtiesA: 0, casualtiesD: 0, vacantA: 0, vacantD: 0, via: small.id };
    const food = sim.settlement(small.capital).stock.food;
    const before = small.legitimacy;
    trample(sim, war);
    expect(sim.settlement(small.capital).stock.food).toBe(food - VASSAL.trampleFood);
    expect(small.legitimacy).toBe(before + VASSAL.trampleLegitimacy);
    expect(sim.events.filter((item) => item.type === 'war_trampled')).toHaveLength(bufferOf(sim, war).length);
  });

  it('中立地：过关税交给荻关之主，市集出特产；一旦附庸就停办', () => {
    const world = make();
    const sim = new Sim(world, createContent());
    const pass = sim.nationOf('ss2')!;
    const before = pass.purse.coins;
    for (let i = 0; i < 3; i += 1) vassalMonth(sim);
    expect(pass.purse.coins).toBeGreaterThan(before);
    expect(goodsValue(sim.settlement('ss1').goods)).toBeGreaterThan(0);
    pass.overlord = sim.nationOf('s1')!.id;
    expect(neutral(sim, pass)).toBe(false);
  });
});
