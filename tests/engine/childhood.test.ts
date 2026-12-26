import { describe, expect, it } from 'vitest';
import { check } from '../../src/engine/commands';
import { problems } from '../../src/engine/invariants';
import { lifeDef, LIFE } from '../../src/engine/life';
import { resolveDeaths } from '../../src/engine/systems/death';
import { childhoodMonth, CHILD_GAP, takeIn } from '../../src/engine/systems/life';
import { ADULT, ageOf, CHILD_SKILL, CHILD_TOTAL, Sim } from '../../src/engine/sim';
import { SKILLS, type World } from '../../src/engine/types';
import { codeOf, content, must, newWorld, player, run } from './helpers';

const childStart = (seed = 'kid'): World => must(newWorld(seed), { type: 'createProtagonist', protagonist: { mode: 'child', couple: null } });
const skillSum = (world: World): number => SKILLS.reduce((sum, skill) => sum + player(world).skills[skill], 0);

/** 一路过到指定年纪，眼前的人生抉择当月就选第一个做得成的；返回每件事发生时的年纪。 */
function grow(start: World, until: number): { world: World; met: { event: string; age: number }[] } {
  let world = start;
  const met: { event: string; age: number }[] = [];
  while (world.player.id === start.player.id && ageOf(world, player(world)) < until) {
    for (const road of world.crossroads.filter((item) => item.person === world.player.id)) {
      met.push({ event: road.event, age: ageOf(world, player(world)) });
      const option = lifeDef(content, road.event)!.options.find((item) => check(world, content, { type: 'lifeChoice', choice: road.id, option: item.id }) === null)!;
      world = must(world, { type: 'lifeChoice', choice: road.id, option: option.id });
    }
    world = run(world, 1);
  }
  return { world, met };
}

describe('从童年开局', () => {
  it('六岁起步，认父母与兄弟姐妹，开局当月就有一件事', () => {
    const world = childStart();
    const me = player(world);
    expect(ageOf(world, me)).toBe(72);
    expect(me.parents).toHaveLength(2);
    for (const other of world.people) {
      if (other.id !== me.id && other.parents.some((id) => me.parents.includes(id))) expect(world.relations[`${me.id}>${other.id}`]?.affection).toBeGreaterThan(0);
    }
    expect(world.crossroads.filter((road) => road.person === me.id).map((road) => lifeDef(content, road.event)!.kind)).toEqual(['childhood']);
    expect(problems(world, content)).toEqual([]);
  });

  it('童年事件不重复、空档不超过半年，十六岁行一次成年礼，之后不再有', () => {
    for (const seed of ['kid', 'kid-2', 'kid-3', 'kid-4']) {
      const { world, met } = grow(childStart(seed), 240);
      const mine = met.filter((item) => lifeDef(content, item.event)!.kind === 'childhood');
      expect(new Set(mine.map((item) => item.event)).size).toBe(mine.length);
      expect(mine.filter((item) => item.event === 'coming-of-age')).toHaveLength(1);
      expect(mine.at(-1)!.event).toBe('coming-of-age');
      const ages = mine.map((item) => item.age);
      for (let i = 1; i < ages.length - 1; i += 1) expect(ages[i] - ages[i - 1]).toBeLessThanOrEqual(CHILD_GAP + 2);
      expect(mine.length).toBeGreaterThanOrEqual(18);
      expect(problems(world, content)).toEqual([]);
    }
  });

  it('童年的本领有上限，长大后不再限制', () => {
    let world = childStart();
    const sim = new Sim(world, content);
    for (const skill of SKILLS) sim.addXp(player(world), skill, 5000);
    expect(skillSum(world)).toBe(CHILD_TOTAL);
    expect(Math.max(...SKILLS.map((skill) => player(world).skills[skill]))).toBe(CHILD_SKILL);
    world = { ...world, month: ADULT - 72 };
    new Sim(world, content).addXp(player(world), 'craft', 500);
    expect(player(world).skills.craft).toBeGreaterThanOrEqual(500);
  });

  it('未成年时不出远门、不探遗迹、只接差事', () => {
    const world = childStart();
    const me = player(world);
    const away = content.provinces.find((item) => item.id !== me.loc)!.id;
    expect(codeOf(world, { type: 'travel', to: away })).toBe('TOO_YOUNG');
    for (const contract of world.contracts.filter((item) => item.goal.kind !== 'errand')) {
      expect(codeOf(world, { type: 'acceptContract', contract: contract.id })).not.toBeNull();
    }
    for (const ruin of world.ruins) expect(codeOf(world, { type: 'explore', ruin: ruin.id, bold: false })).not.toBeNull();
  });

  it('十八岁前没有送礼、结伴练功与说媒，童年里没有供奉、研读与族议', () => {
    let world = childStart();
    const me = player(world);
    const other = world.people.find((person) => person.id !== me.id && person.died === null && person.loc === me.loc && ageOf(world, person) >= 216)!;
    for (const type of ['giveGift', 'trainTogether'] as const) expect(codeOf(world, { type, target: other.id })).toBe('COMPANY_AGE');
    expect(codeOf(world, { type: 'matchmake' })).toBe('PARTNERSHIP_AGE');
    expect(codeOf(world, { type: 'studyScroll' })).toBe('TOO_YOUNG');
    expect(codeOf(world, { type: 'offering', patron: world.creatures[0].id })).toBe('TOO_YOUNG');
    const { coins } = me;
    ({ world } = grow(world, 190));
    expect(world.council.motion?.player).not.toBe(me.id);
    expect(world.pacts.filter((pact) => pact.partner === me.id)).toEqual([]);
    expect(player(world).coins).toBeGreaterThanOrEqual(coins);
  });

  it('父母都不在了，孩子由亲属接走', () => {
    const world = childStart();
    const sim = new Sim(world, content);
    const me = player(world);
    resolveDeaths(sim, me.parents.map((id) => ({ person: sim.person(id), cause: 'illness' as const })));
    takeIn(sim, me);
    expect(me.guardians).toHaveLength(1);
    const keeper = sim.person(me.guardians[0]);
    expect(keeper.died).toBeNull();
    expect(me.loc).toBe(keeper.loc);
    expect(sim.events.some((event) => event.type === 'taken_in')).toBe(true);
    takeIn(sim, me);
    expect(me.guardians).toHaveLength(1);
    expect(problems(world, content)).toEqual([]);
  });

  it('成年开局不会遇到童年事件', () => {
    const world = newWorld('grown');
    const adult = world.people.find((person) => person.died === null && ageOf(world, person) >= 216)!;
    const sim = new Sim(must(world, { type: 'selectStart', person: adult.id }), content);
    childhoodMonth(sim, sim.person(adult.id));
    expect(sim.w.crossroads.filter((road) => road.person === adult.id)).toEqual([]);
    expect(LIFE.filter((def) => def.kind === 'childhood').length).toBeGreaterThanOrEqual(24);
  });
});
