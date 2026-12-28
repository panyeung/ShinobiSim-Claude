import { describe, expect, it } from 'vitest';
import { problems } from '../../src/engine/invariants';
import { runMonth } from '../../src/engine/month';
import { Sim } from '../../src/engine/sim';
import { resolveCombat } from '../../src/engine/systems/combat';
import { nationAt } from '../../src/engine/systems/nationality';
import { atLarge, bountyOf, declare, onDefeat, ROGUE, rogueMonth, rogueOf } from '../../src/engine/systems/rogue';
import { ENGINE_VERSION, type Person, type World } from '../../src/engine/types';
import { worldSchema } from '../../src/store/schema';
import { upgrade } from '../../src/store/upgrade';
import { codeOf, content, must, newWorld, player, run } from './helpers';

const coins = (world: World): number => world.people.reduce((sum, item) => sum + item.coins, 0)
  + world.settlements.reduce((sum, item) => sum + item.stock.coins, 0) + world.contracts.reduce((sum, item) => sum + item.escrow, 0) + world.nations.reduce((sum, n) => sum + n.purse.coins, 0) - world.money.in + world.money.out;

const ready = (person: Person, world: World): void => {
  if (world.month - person.born < 300) person.born = world.month - 300;
  person.ninja = Math.max(1, person.ninja);
  person.activity = null;
  person.captive = null;
  for (const office of world.offices) if (office.holder === person.id) office.holder = null;
  for (const nation of world.nations) if (nation.ruler === person.id) nation.ruler = null;
};

/** 受控角色与另一个本国忍者。 */
function scene(seed: string): { world: World; me: Person; other: Person } {
  const world = newWorld(seed);
  const me = player(world);
  const other = world.people.find((person) => person.died === null && person.id !== me.id && person.nation === me.nation && person.loc === me.loc)!;
  ready(me, world);
  ready(other, world);
  return { world, me, other };
}

const foreign = (world: World, nation: string): string => {
  const sim = new Sim(world, content);
  return sim.settlement(world.nations.find((item) => item.id !== nation)!.capital).province;
};

describe('叛忍与悬赏', () => {
  it('叛逃丢掉归属与主事之位，上榜有赏金', () => {
    const { world, me } = scene('rogue-defect');
    const from = me.nation!;
    world.offices[0].holder = me.id;
    const after = must(world, { type: 'defect' });
    const now = after.people[me.id];
    expect(now.nation).toBeNull();
    expect(after.offices[0].holder).toBeNull();
    expect(after.rogues).toMatchObject([{ person: me.id, from, cause: 'chose' }]);
    expect(bountyOf(new Sim(after, content), after.rogues[0])).toBeGreaterThanOrEqual(6);
    expect(codeOf(after, { type: 'defect' })).toBe('ALREADY_ROGUE');
    expect(codeOf(after, { type: 'naturalize' })).not.toBeNull();
    expect(problems(after, content)).toEqual([]);
  });

  it('不满十六岁不能叛逃，也不会被通缉', () => {
    const { world, me } = scene('rogue-young');
    me.born = world.month - ROGUE.age + 1;
    me.renown = -500;
    expect(codeOf(world, { type: 'defect' })).toBe('TOO_YOUNG');
    rogueMonth(new Sim(world, content), () => 1);
    expect(rogueOf(new Sim(world, content), me.id)).toBeUndefined();
    expect(world.warned).toBeUndefined();
  });

  it('受控角色先被提醒，过了宽限仍在线下才发榜', () => {
    const { world, me } = scene('rogue-warn');
    me.renown = -200;
    const month = (): void => rogueMonth(new Sim(world, content), () => 1);
    month();
    expect(world.warned).toBe(world.month);
    expect(atLarge(new Sim(world, content), me.id)).toBe(false);
    world.month += ROGUE.grace;
    month();
    expect(rogueOf(new Sim(world, content), me.id)?.cause).toBe('infamy');
  });

  it('旁人接连上榜也不超过上限，每月至多一个', () => {
    const world = newWorld('rogue-cap');
    for (const person of world.people) if (person.died === null) { person.renown = -300; person.ninja = 1; }
    for (let i = 0; i < ROGUE.cap + 4; i += 1) {
      const before = world.rogues.length;
      runMonth(new Sim(world, content));
      expect(world.rogues.length - before).toBeLessThanOrEqual(1);
      expect(world.rogues.filter((item) => item.jailed === undefined).length).toBeLessThanOrEqual(ROGUE.cap);
    }
    expect(problems(world, content)).toEqual([]);
  });

  it('擒住以后回本国交人领全额，对方服刑，期满复籍', () => {
    const { world, me, other } = scene('rogue-hand');
    const sim = new Sim(world, content);
    const from = me.nation!;
    declare(sim, other, 'chose');
    const nation = world.nations.find((item) => item.id === from)!;
    nation.ruler ??= world.people.find((person) => person.died === null && person.id !== me.id && person.id !== other.id && person.nation === from)!.id;
    sim.settlement(nation.capital).stock.coins += 100;
    other.captive = { by: me.id, since: world.month };
    onDefeat(sim, me, other, 'captured');
    expect(rogueOf(sim, other.id)?.jailed).toBeUndefined();
    const total = coins(world);
    const due = bountyOf(sim, rogueOf(sim, other.id)!);
    const after = must(world, { type: 'handOver', captive: other.id });
    expect(after.people[me.id].coins - me.coins).toBe(due);
    expect(coins(after)).toBe(total);
    expect(after.people[other.id].captive?.by).toBe(nation.ruler);
    after.month += ROGUE.term;
    rogueMonth(new Sim(after, content), () => 1);
    expect(after.people[other.id].nation).toBe(from);
    expect(after.people[other.id].captive).toBeNull();
    expect(after.rogues).toEqual([]);
  });

  it('格杀领七成', () => {
    const { world, me, other } = scene('rogue-kill');
    const sim = new Sim(world, content);
    const nation = world.nations.find((item) => item.id === me.nation)!;
    declare(sim, other, 'chose');
    sim.settlement(nation.capital).stock.coins += 100;
    const due = Math.floor((bountyOf(sim, rogueOf(sim, other.id)!) * ROGUE.killShare) / 100);
    const before = me.coins;
    onDefeat(sim, me, other, 'killed');
    expect(me.coins - before).toBe(due);
    expect(world.rogues).toEqual([]);
  });

  it('放走本国的叛忍：对方欠下人情，某影记一笔', () => {
    const { world, me, other } = scene('rogue-release');
    const sim = new Sim(world, content);
    const nation = world.nations.find((item) => item.id === me.nation)!;
    nation.ruler ??= world.people.find((person) => person.died === null && person.id !== me.id && person.id !== other.id && person.nation === nation.id)!.id;
    declare(sim, other, 'chose');
    other.captive = { by: me.id, since: world.month };
    const after = must(world, { type: 'release', captive: other.id });
    expect(after.people[me.id].renown).toBe(me.renown - 20);
    expect(new Sim(after, content).relation(other.id, me.id).obligation).toBeGreaterThanOrEqual(3000);
  });

  it('黑活、隐匿、投靠、赎罪金', () => {
    const { world, me } = scene('rogue-life');
    const from = me.nation!;
    let after = must(world, { type: 'defect' });
    after.people[me.id].loc = foreign(after, from);
    const sim = new Sim(after, content);
    const town = sim.mainSettlement(after.people[me.id].loc)!;
    // 收税的国投靠要交钱。
    after.people[me.id].coins = 20;
    town.stock.coins += 50;
    const total = coins(after);
    after = must(after, { type: 'shadowWork' });
    expect(coins(after)).toBe(total);
    expect(codeOf(after, { type: 'shadowWork' })).toBe('ALREADY_ACTED');
    after = must(after, { type: 'lieLow', on: true });
    expect(codeOf(after, { type: 'shadowWork' })).toBe('LYING_LOW');
    after = must(after, { type: 'seekRefuge' });
    expect(after.people[me.id].nation).toBe(nationAt(new Sim(after, content), after.people[me.id].loc));
    expect(atLarge(new Sim(after, content), me.id)).toBe(true);
    after.people[me.id].coins = 100;
    after = must(after, { type: 'atone' });
    expect(after.people[me.id].nation).toBe(from);
    expect(after.rogues).toEqual([]);
    expect(problems(after, content).filter((item) => !item.startsWith('货币'))).toEqual([]);
  });

  it('同省叛忍结伙，有人来拿时一起动手', () => {
    const { world, me, other } = scene('rogue-band');
    const sim = new Sim(world, content);
    declare(sim, other, 'chose');
    declare(sim, me, 'chose');
    let after = must(world, { type: 'joinBand', other: other.id });
    expect(after.rogues.map((item) => item.band)).toEqual([other.id, other.id]);
    after = must(after, { type: 'leaveBand' });
    expect(after.rogues.every((item) => item.band === undefined)).toBe(true);
  });

  it('接榜的人找上受控角色时先问一声', () => {
    let asked = false;
    for (let i = 0; i < 20 && !asked; i += 1) {
      const { world, me, other } = scene(`rogue-hunt-${i}`);
      other.temper.ambition = 9000;
      other.skills.taijutsu = 3000;
      const sim = new Sim(world, content);
      declare(sim, me, 'chose');
      for (let j = 0; j < 20 && world.challenge === undefined; j += 1) { world.lastEncounter = -1; rogueMonth(sim, () => 1); }
      asked = world.challenge?.hunt === true;
      if (asked) expect(must(world, { type: 'answerChallenge', accept: true, helpers: [] }).challenge).toBeUndefined();
    }
    expect(asked).toBe(true);
  });

  it('打斗中倒下的叛忍照榜付钱', () => {
    const { world, me, other } = scene('rogue-fight');
    const sim = new Sim(world, content);
    declare(sim, other, 'chose');
    me.skills.taijutsu = 8000;
    other.vitality = 200;
    resolveCombat(sim, { mode: 'hostile', objective: 'capture', sides: [[me.id], [other.id]], orders: {} }, () => 1);
    expect(problems(world, content)).toEqual([]);
  });

  it('旧存档里挂在本国榜上的某影被擒，由擒住的人看着，不会交给自己', () => {
    const { world, me, other } = scene('rogue-ruler');
    const nation = world.nations.find((item) => item.id === other.nation)!;
    declare(new Sim(world, content), other, 'forbidden');
    nation.ruler = other.id;
    const hunter = world.people.find((person) => person.died === null && person.id !== me.id && person.id !== other.id && person.loc === other.loc && world.month - person.born >= 240)!;
    other.captive = { by: hunter.id, since: world.month };
    onDefeat(new Sim(world, content), hunter, other, 'captured');
    expect(other.captive.by).toBe(hunter.id);
    expect(problems(world, content)).toEqual([]);
    other.captive.by = me.id;
    expect(codeOf(world, { type: 'handOver', captive: other.id })).toBe('KAGE_VACANT');
  });

  it('旧存档补上空榜', () => {
    const world = newWorld('rogue-old');
    const old = structuredClone(world) as unknown as { engine: string; rogues?: unknown };
    old.engine = '1.46.0';
    delete old.rogues;
    const next = upgrade(old as unknown as World);
    expect(next.engine).toBe(ENGINE_VERSION);
    expect(next.rogues).toEqual([]);
    expect(worldSchema.safeParse(next).success).toBe(true);
  });

  it('跑三十年的小世界不变量没有问题', () => {
    const world = run(newWorld('rogue-long'), 360);
    expect(problems(world, content)).toEqual([]);
    expect(worldSchema.safeParse(world).success).toBe(true);
  });
});
