import { describe, expect, it } from 'vitest';
import { problems } from '../../src/engine/invariants';
import { Sim } from '../../src/engine/sim';
import { beastHuntMonth, HUNT } from '../../src/engine/systems/beast-hunt';
import { power } from '../../src/engine/systems/supernatural';
import { SEAL_ART } from '../../src/engine/systems/tailed';
import type { Gang, Person, World } from '../../src/engine/types';
import { createWorld } from '../../src/engine/worldgen';
import { worldSchema } from '../../src/store/schema';
import { codeOf, content, must, newWorld, player, run } from './helpers';

/** 受控角色带着三个好手结成的组织，站在一尾出没的省。 */
function scene(seed: string): { world: World; me: Person; gang: Gang; mates: Person[] } {
  const world = run(newWorld(seed), 1);
  const me = player(world);
  if (world.month - me.born < 300) me.born = world.month - 300;
  const busy = new Set([me.id, ...world.offices.map((item) => item.holder), ...world.nations.map((item) => item.ruler), ...(world.anbu?.members.map((item) => item.person) ?? []), ...world.beasts!.map((item) => item.host)]);
  const mates = world.people.filter((person) => person.died === null && !busy.has(person.id) && world.month - person.born >= 240).slice(0, 3);
  const beast = world.beasts!.find((item) => item.host === null && item.province !== null)!;
  for (const person of [me, ...mates]) {
    Object.assign(person, { loc: beast.province, activity: null, captive: null, vitality: 1000, energy: 1000, ninja: 3, injuries: [] });
    for (const skill of Object.keys(person.skills) as (keyof typeof person.skills)[]) person.skills[skill] = 100000;
  }
  world.offices = world.offices.filter((item) => item.holder !== me.id);
  for (const nation of world.nations) if (nation.ruler === me.id) nation.ruler = null;
  const gang: Gang = { id: 90, name: '赤蝎组', leader: me.id, members: [me.id, ...mates.map((item) => item.id)], base: beast.province!, founded: world.month, coins: 100 };
  world.money.in += 100;
  world.underground!.gangs = [gang];
  return { world, me, gang, mates };
}

/** 把运气试到打赢为止。 */
function win(world: World, keep: number | null): World {
  const beast = world.beasts!.find((item) => item.host === null && item.province !== null)!;
  for (let i = 0; i < 40; i += 1) {
    const trial = structuredClone(world);
    trial.rng = { ...trial.rng, underground: i + 1, tailed: i * 7919 + 1 };
    const after = must(trial, { type: 'gangHunt', beast: beast.id, keep });
    const now = after.beasts!.find((item) => item.id === beast.id)!;
    if (now.host !== null || after.underground!.sale !== undefined || after.underground!.gangs[0]?.coins > 100 - HUNT.scroll) return after;
  }
  throw new Error('一直打不赢');
}

describe('地下组织猎尾兽', () => {
  it('打赢后卖给国家，国库的钱进公账', () => {
    const { world } = scene('hunt-sell');
    for (const nation of world.nations) {
      world.money.in += 500 - nation.purse.coins;
      nation.purse.coins = 500;
    }
    const after = win(world, null);
    const gang = after.underground!.gangs[0];
    expect(gang.coins).toBeGreaterThan(100);
    expect(after.people.some((person) => person.techniques.includes(SEAL_ART) && gang.members.includes(person.id))).toBe(true);
    expect(problems(after, content)).toEqual([]);
    expect(worldSchema.safeParse(after).success).toBe(true);
  });

  it('同伙正在练功也能带去，动手时放下功课', () => {
    const { world, mates } = scene('hunt-busy');
    for (const person of mates) person.activity = { kind: 'train', skill: 'taijutsu', left: 3, total: 6, intense: false };
    const beast = world.beasts!.find((item) => item.host === null && item.province !== null)!;
    const after = must(world, { type: 'gangHunt', beast: beast.id, keep: null });
    for (const person of mates) expect(after.people[person.id].activity).toBeNull();
    expect(problems(after, content)).toEqual([]);
  });

  it('头目可以把尾兽封给自己人', () => {
    const { world, mates } = scene('hunt-keep');
    const after = win(world, mates[0].id);
    expect(after.beasts!.some((item) => item.host === mates[0].id)).toBe(true);
    expect(problems(after, content)).toEqual([]);
  });

  it('旁人当头目时会起意、赶去、下手', { timeout: 60_000 }, () => {
    const { world, me, gang, mates } = scene('hunt-npc');
    gang.members = mates.map((item) => item.id);
    gang.leader = mates[0].id;
    mates[0].temper.ambition = 10000;
    me.loc = world.provinces.find((id) => id !== me.loc)!;
    const extra = world.people.find((person) => person.died === null && person.id !== me.id && !gang.members.includes(person.id) && world.month - person.born >= 240 && !world.offices.some((item) => item.holder === person.id))!;
    Object.assign(extra, { loc: gang.base, activity: null, captive: null, vitality: 1000 });
    gang.members.push(extra.id);
    const sim = new Sim(world, content);
    for (let i = 0; i < 2000 && gang.hunt === undefined && gang.huntAfter === undefined; i += 1) beastHuntMonth(sim, (person) => power(sim, person));
    expect(sim.events.map((event) => event.type)).toContain('gang_hunt');
    beastHuntMonth(sim, (person) => power(sim, person));
    expect(sim.events.map((event) => event.type)).toContain('beast_fought');
    expect(problems(world, content)).toEqual([]);
  });

  it('五大国版图上长年运转，钱和名册不出错', { timeout: 120_000 }, () => {
    const world = createWorld(content, { seed: 'hunt-five', start: 0, scenario: null, scale: 'small', map: 'five' })!.world;
    run(world, 240);
    expect(problems(world, content)).toEqual([]);
    expect(worldSchema.safeParse(world).success).toBe(true);
  });

  it('某影收到开价，可以买下', () => {
    const { world, me, gang, mates } = scene('hunt-offer');
    gang.members = mates.map((item) => item.id);
    gang.leader = mates[0].id;
    const nation = world.nations[0];
    nation.ruler = me.id;
    world.money.in += 500 - nation.purse.coins;
    nation.purse.coins = 500;
    const beast = world.beasts!.find((item) => item.host === null && item.province !== null)!;
    beast.province = null;
    beast.back = world.month + 5;
    world.underground!.sale = { beast: beast.id, gang: 90, nation: nation.id, price: 100, expires: world.month + 3 };
    expect(problems(world, content)).toEqual([]);
    const after = must(world, { type: 'gangBuyBeast', accept: true });
    expect(after.underground!.sale).toBeUndefined();
    expect(after.nations[0].purse.coins).toBe(400);
    expect(after.beasts!.find((item) => item.id === beast.id)!.host).not.toBeNull();
    expect(problems(after, content)).toEqual([]);
    expect(codeOf(after, { type: 'gangBuyBeast', accept: true })).toBe('NOTHING_TO_CHANGE');
  });
});
