import { describe, expect, it } from 'vitest';
import { problems } from '../../src/engine/invariants';
import { Sim } from '../../src/engine/sim';
import { ransomPrice } from '../../src/engine/systems/captivity';
import { escapeChance } from '../../src/engine/systems/health';
import { startTravel } from '../../src/engine/systems/activity';
import { takeControl } from '../../src/engine/systems/death';
import type { Person, World } from '../../src/engine/types';
import { codeOf, content, idleAll, locals, must, newWorld, player, run } from './helpers';

/** 主角身边有一个成年人；返回世界、主角与对方。 */
function scene(): { world: World; me: Person; other: Person } {
  let found: World | null = null;
  for (const seed of ['cap-a', 'cap-b', 'cap-c', 'cap-d']) {
    const world = newWorld(seed);
    const me = world.people.find((person) => person.died === null && new Sim(world, content).age(person) >= 216 && !world.offices.some((office) => office.holder === person.id))!;
    Object.assign(world.player, { id: me.id, chosen: true });
    idleAll(world);
    if (locals(world).length > 0) { found = world; break; }
  }
  const world = found!;
  const me = player(world);
  Object.assign(me, { energy: 1000, vitality: 1000, injuries: [] });
  return { world, me, other: locals(world)[0] };
}
const hold = (world: World, captive: Person, by: Person, since = world.month): void => { captive.captive = { by: by.id, since }; captive.activity = null; };
/** 世界钱币总数不变。 */
const coins = (world: World): number => world.people.reduce((sum, person) => sum + person.coins, 0) + world.nations.reduce((sum, n) => sum + n.purse.coins, 0) - world.money.in + world.money.out;

describe('俘虏', () => {
  it('目的是俘获时，章法里没写制服也能拿住人', () => {
    const { world, me, other } = scene();
    Object.assign(me.skills, { taijutsu: 3000, ninjutsu: 3000 });
    Object.assign(me.attr, { str: 90000, agi: 90000, foc: 90000 });
    Object.assign(other, { vitality: 200, injuries: [] });
    const after = must(world, { type: 'fight', mode: 'hostile', objective: 'capture', allies: [], enemies: [other.id] });
    expect(after.people[other.id].captive?.by).toBe(me.id);
    expect(problems(after, content)).toEqual([]);
  });

  it('看守是玩家时逃脱率减半，俘虏跟着走', () => {
    const { world, me, other } = scene();
    expect(escapeChance(other, me, true)).toBe(Math.floor(escapeChance(other, me) / 2));
    hold(world, other, me);
    const sim = new Sim(world, content);
    startTravel(sim, me, content.provinces.find((item) => item.id !== me.loc)!.id);
    let now = world;
    for (let i = 0; i < 12 && now.people[me.id].activity !== null; i += 1) now = run(now, 1);
    if (now.people[other.id].captive?.by === me.id) expect(now.people[other.id].loc).toBe(now.people[me.id].loc);
  });

  it('索赎由对方和家里人出钱，钱只转移，三年内不能再索赎', () => {
    const { world, me, other } = scene();
    hold(world, other, me);
    const price = ransomPrice(new Sim(world, content), other);
    world.settlements[0].stock.coins += other.coins - price;
    other.coins = price;
    const total = coins(world);
    const after = must(world, { type: 'ransom', captive: other.id });
    expect(after.people[other.id].captive).toBeNull();
    expect(coins(after)).toBe(total);
    expect(problems(after, content)).toEqual([]);
    hold(after, after.people[other.id], after.people[me.id]);
    expect(codeOf(after, { type: 'ransom', captive: other.id })).toBe('RANSOMED_LATELY');
  });

  it('未满十六岁的俘虏只能放走', () => {
    const { world, me, other } = scene();
    other.born = world.month - 180;
    hold(world, other, me);
    expect(codeOf(world, { type: 'ransom', captive: other.id })).toBe('CAPTIVE_TOO_YOUNG');
    expect(codeOf(world, { type: 'persuade', captive: other.id })).toBe('CAPTIVE_TOO_YOUNG');
    expect(codeOf(world, { type: 'barter', captive: other.id, technique: 'x' })).toBe('CAPTIVE_TOO_YOUNG');
    expect(codeOf(world, { type: 'release', captive: other.id })).toBeNull();
  });

  it('劝降每月一次', () => {
    const { world, me, other } = scene();
    hold(world, other, me);
    const after = must(world, { type: 'persuade', captive: other.id });
    if (after.people[other.id].captive !== null) expect(codeOf(after, { type: 'persuade', captive: other.id })).toBe('ALREADY_ACTED');
    expect(problems(after, content)).toEqual([]);
  });

  it('以艺换身够不到 A 级与秘传，也要自己够修为', () => {
    const { world, me, other } = scene();
    hold(world, other, me);
    for (const technique of content.techniques.filter((item) => item.minXp >= 800 || item.clan !== null)) {
      other.techniques.push(technique.id);
      me.techniques = me.techniques.filter((id) => id !== technique.id);
      me.skills[technique.skill] = 5000;
      expect(codeOf(world, { type: 'barter', captive: other.id, technique: technique.id })).toBe('TECHNIQUE_NOT_TEACHABLE');
      other.techniques.pop();
    }
  });

  it('低头认输要关满一个月，深仇不收，名声下降', () => {
    const { world, me, other } = scene();
    hold(world, me, other);
    expect(codeOf(world, { type: 'surrender' })).toBe('YIELD_TOO_SOON');
    me.captive!.since = world.month - 1;
    const after = must(world, { type: 'surrender' });
    expect(after.people[me.id].captive).toBeNull();
    expect(after.people[me.id].renown).toBe(Math.max(-1000, me.renown - 60));
    world.relations[`${other.id}>${me.id}`] = { ...new Sim(world, content).relation(other.id, me.id), rivalry: 5000 };
    expect(codeOf(world, { type: 'surrender' })).toBe('GRUDGE_TOO_DEEP');
  });

  it('被俘时可以付钱给看守赎身', () => {
    const { world, me, other } = scene();
    hold(world, me, other);
    me.coins = ransomPrice(new Sim(world, content), me);
    const total = coins(world);
    const after = must(world, { type: 'buyFreedom' });
    expect(after.people[me.id].captive).toBeNull();
    expect(coins(after)).toBe(total);
  });

  it('换人掌控时，手里的俘虏放掉', () => {
    const { world, me, other } = scene();
    hold(world, other, me);
    takeControl(new Sim(world, content), null, 'retire');
    expect(other.captive).toBeNull();
  });
});
