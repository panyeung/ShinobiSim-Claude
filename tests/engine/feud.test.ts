import { describe, expect, it } from 'vitest';
import { Sim } from '../../src/engine/sim';
import { problems } from '../../src/engine/invariants';
import { duelsMonth, estimate, FEUD, gather, liveChallenge, myCandidates, outmatched } from '../../src/engine/systems/feud';
import { backing, RECKON } from '../../src/engine/systems/civics';
import { execute } from '../../src/engine/commands';
import type { Person, War, World } from '../../src/engine/types';
import { worldSchema } from '../../src/store/schema';
import { codeOf, content, newWorld, player } from './helpers';

const sim = (world: World): Sim => new Sim(world, content);
const coins = (world: World): number => world.people.reduce((sum, p) => sum + p.coins, 0) + world.settlements.reduce((sum, s) => sum + s.stock.coins, 0) + world.contracts.reduce((sum, c) => sum + c.escrow, 0) + world.nations.reduce((sum, n) => sum + n.purse.coins, 0) - world.money.in + world.money.out;
const power = (): number => 0;

/** 同省的几个成年人，彼此不认识、无师承无仇怨。xp 是忍术经验。 */
function crowd(world: World, xp: number[]): Person[] {
  const me = player(world);
  const people = world.people.filter((p) => p.died === null && p.id !== me.id && world.month - p.born >= 216).slice(0, xp.length);
  world.relations = {};
  world.mentors = [];
  delete world.teams;
  for (const other of world.people) if (other.loc === 'p1') other.loc = 'p2';
  people.forEach((p, i) => Object.assign(p, {
    loc: 'p1', vitality: 1000, activity: null, captive: null, clan: null, ninja: 0, deeds: 0, renown: 0, coins: 0, injuries: [], conditions: [],
    skills: { ...p.skills, ninjutsu: xp[i], taijutsu: 0, genjutsu: 0 },
  }));
  return people;
}
const bond = (world: World, from: Person, to: Person, trust: number): void => void (world.relations[`${from.id}>${to.id}`] = { trust, affection: 0, fear: 0, obligation: 0, rivalry: 0 });

describe('决斗之前的盘算', () => {
  it('不熟的人只能看名声和等级，打过交道的看得准', () => {
    const world = newWorld('feud');
    const [a, b] = crowd(world, [100, 3000]);
    const guess = estimate(sim(world), a, b);
    b.renown = 400;
    expect(estimate(sim(world), a, b)).toBeGreaterThan(guess);
    b.renown = 0;
    b.clan = a.clan = content.clans[0].id;
    expect(estimate(sim(world), a, b)).toBe(7500);
  });

  it('打不过时先叫有交情的，不够再花钱雇，没钱就凑不齐', () => {
    const world = newWorld('feud');
    const [a, foe, friend, hand] = crowd(world, [100, 3000, 1500, 1500]);
    foe.renown = 900;
    foe.ninja = 3;
    bond(world, friend, a, FEUD.friend);
    expect(outmatched(sim(world), a, [a], [foe])).toBe(true);
    const poor = gather(sim(world), a, [foe]);
    expect(poor.helpers).toEqual([friend.id]);
    expect(poor.weak).toBe(true);
    a.coins = FEUD.price;
    const rich = gather(sim(world), a, [foe]);
    expect(rich.helpers).toEqual([friend.id, hand.id]);
    expect(rich.hired).toEqual([hand.id]);
  });

  it('打不过又没帮手就避开，仇还记着', () => {
    const world = newWorld('feud');
    const [a, b] = crowd(world, [100, 3000]);
    b.renown = 900;
    b.ninja = 3;
    a.temper.empathy = 4500;
    world.relations[`${a.id}>${b.id}`] = { trust: 0, affection: 0, fear: 0, obligation: 0, rivalry: 5000 };
    for (let month = 0; month < 200; month += 1) {
      world.month += 1;
      const run = sim(world);
      duelsMonth(run, power);
      expect(run.events).toEqual([]);
    }
    expect(world.relations[`${a.id}>${b.id}`].rivalry).toBe(5000);
  });

  it('找上受控角色时先问一声，可以叫帮手，也可以避开', () => {
    const world = newWorld('feud');
    const [a, friend] = crowd(world, [3000, 2000]);
    const me = player(world);
    Object.assign(me, { loc: 'p1', vitality: 1000, activity: null, captive: null, clan: null, coins: 0 });
    bond(world, friend, me, FEUD.friend);
    world.challenge = { from: a.id, to: me.id, player: me.id, side: 1, mode: 'hostile', ours: [], theirs: [], hired: [], expires: world.month + 1 };
    expect(liveChallenge(sim(world))).not.toBeNull();
    expect(myCandidates(sim(world)).map((item) => [item.person.id, item.paid])[0]).toEqual([friend.id, false]);
    expect(problems(world, content)).toEqual([]);
    expect(worldSchema.safeParse(world).success).toBe(true);
    expect(codeOf(world, { type: 'answerChallenge', accept: true, helpers: [a.id] })).toBe('PARTNER_UNAVAILABLE');
    const before = coins(world);
    const fought = execute(world, content, { type: 'answerChallenge', accept: true, helpers: [friend.id] });
    if (!fought.ok) throw new Error(fought.code);
    expect(fought.world.challenge).toBeUndefined();
    const combat = fought.events.find((event) => event.type === 'combat')!;
    expect(combat.data.sides).toEqual([[a.id], [me.id, friend.id]]);
    expect(coins(fought.world)).toBe(before);
    const avoided = execute(world, content, { type: 'answerChallenge', accept: false, helpers: [] });
    if (!avoided.ok) throw new Error(avoided.code);
    expect(avoided.events.map((event) => event.type)).toEqual(['duel_avoided']);
  });

  it('进攻方借到的力量来自盟国和雇来的人', () => {
    const world = newWorld('feud');
    const [home, foe] = world.nations;
    const [hand] = crowd(world, [500]);
    const war = { aggressor: home.id, defender: foe.id, mercs: [hand.id] } as War;
    expect(backing(sim(world), war)).toBe(RECKON.mercenary);
  });

  it('主动动手时，生人要花钱雇，切磋雇不到', () => {
    const world = newWorld('feud');
    const [foe, hand] = crowd(world, [3000, 1500]);
    const me = player(world);
    Object.assign(me, { loc: 'p1', vitality: 1000, activity: null, captive: null, clan: null, coins: 0, renown: 0 });
    const attack = { type: 'fight' as const, mode: 'hostile' as const, objective: 'defeat' as const, allies: [hand.id], enemies: [foe.id] };
    expect(codeOf(world, attack)).toBe('INSUFFICIENT_COINS');
    expect(codeOf(world, { ...attack, mode: 'sparring' })).toBe('ALLY_UNWILLING');
    me.coins = FEUD.price;
    const before = coins(world);
    const done = execute(world, content, attack);
    if (!done.ok) throw new Error(done.code);
    expect((done.events.find((event) => event.type === 'combat')!.data.sides as number[][])[0]).toEqual([me.id, hand.id]);
    expect(coins(done.world)).toBe(before);
  });
});
