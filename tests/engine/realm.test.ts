import { describe, expect, it } from 'vitest';
import { problems } from '../../src/engine/invariants';
import { BIRTHPLACES } from '../../src/engine/realm';
import { createContent } from '../../src/engine/registry';
import { createWorld } from '../../src/engine/worldgen';
import { worldSchema } from '../../src/store/schema';

const content = createContent();
const make = (start = 0, birth?: string) => createWorld(content, { seed: 'realm', start, scenario: null, scale: 'small', map: 'five', birth })!.world;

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
