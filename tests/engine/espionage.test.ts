import { describe, expect, it } from 'vitest';
import { check } from '../../src/engine/commands';
import { problems } from '../../src/engine/invariants';
import { Sim } from '../../src/engine/sim';
import { createContract, contractOf } from '../../src/engine/systems/contracts';
import { escort } from '../../src/engine/systems/captivity';
import { blown, espionageMonth, SPY } from '../../src/engine/systems/espionage';
import { nextStep } from '../../src/engine/systems/jobs';
import { power } from '../../src/engine/systems/supernatural';
import type { Person, World } from '../../src/engine/types';
import { upgrade } from '../../src/store/upgrade';
import { content, must, newWorld, player } from './helpers';

/** 受控角色站到一座别国镇子所在的省。 */
function abroad(seed = 'spy'): { world: World; town: string } {
  const made = newWorld(seed);
  const world = must(made, { type: 'selectStart', person: made.player.id! });
  const me = player(world);
  const nation = world.nations.find((item) => item.id !== me.nation)!;
  const town = world.settlements.find((item) => item.id === nation.capital)!;
  Object.assign(me, { ninja: 2, energy: 1000, vitality: 1000, coins: 50, loc: town.province, activity: null });
  world.money.in += 50;
  return { world, town: town.id };
}
const month = (world: World): Sim => {
  const sim = new Sim(world, content);
  espionageMonth(sim, (person: Person) => power(sim, person));
  return sim;
};
/** 每一步都办成。 */
function walk(start: World): World {
  let world = start;
  for (const approach of ['merchant', 'bribe', 'quiet', 'night'] as const) {
    for (let tries = 0; world.spying!.op !== undefined && tries < 20; tries += 1) {
      const me = player(world);
      me.energy = 1000;
      world.spying!.op.exposure = 0;
      const stage = world.spying!.op.stage;
      world = must(world, { type: 'spyStep', approach });
      if (world.spying!.op?.stage !== stage) break;
    }
  }
  return world;
}

describe('潜入任务', () => {
  it('四步走完，偷到情报回本国领赏，同一处短期内不能再去', () => {
    const at = abroad();
    let world = must(at.world, { type: 'spyStart', settlement: at.town, aim: 'intel' });
    expect(check(world, content, { type: 'spyStep', approach: 'quiet' })).toBe('SPY_NO_OP');
    world = walk(world);
    expect(world.spying!.op).toBeUndefined();
    expect(check(world, content, { type: 'spyStart', settlement: at.town, aim: 'intel' })).toBe('SPY_TOO_SOON');
    expect(problems(world, content)).toEqual([]);
  });

  it('潜入合约走同一套步骤，撤出来才算摸清底细', () => {
    const at = abroad();
    const me = player(at.world);
    const sim = new Sim(at.world, content);
    const issuer = at.world.nations.find((item) => item.id === me.nation)!.capital;
    const contract = createContract(sim, issuer, { kind: 'infiltrate', settlement: at.town, done: false }, 3, 24);
    contract.taker = me.id;
    expect(nextStep(sim, me, contract)).toBeNull();
    const world = walk(must(at.world, { type: 'spyStart', settlement: at.town, aim: 'intel' }));
    expect(contractOf(new Sim(world, content), me.id)!.goal).toMatchObject({ done: true });
  });

  it('国主在灵界且没有守卫时，投降按无人抓捕处理', () => {
    const at = abroad();
    const world = must(at.world, { type: 'spyStart', settlement: at.town, aim: 'intel' });
    const sim = new Sim(world, content);
    const nation = world.nations.find((item) => item.capital === at.town)!;
    const realm = world.realms[0];
    Object.assign(realm, { open: true, visitor: nation.ruler });
    sim.person(nation.ruler!).loc = realm.id;
    for (const person of sim.living) if (person.nation === nation.id && person.loc === player(world).loc) person.ninja = 0;
    world.spying!.op!.blown = true;
    blown(sim, player(world), 'yield', (person) => power(sim, person));
    expect(world.spying!.op).toBeUndefined();
    expect(world.spying!.cases).toEqual([]);
    expect(player(world).captive).toBeNull();
    expect(sim.events.map((event) => event.type)).toContain('spy_escaped');
    expect(problems(world, content)).toEqual([]);
  });

  it('暴露满了就败露，束手就擒会被关起来记一桩案子', () => {
    const at = abroad();
    let world = must(at.world, { type: 'spyStart', settlement: at.town, aim: 'sabotage' });
    world.spying!.op!.exposure = 100;
    world.spying!.op!.blown = true;
    expect(check(world, content, { type: 'spyStep', approach: 'merchant' })).toBe('SPY_BLOWN');
    world = must(world, { type: 'spyBlown', how: 'yield' });
    expect(world.spying!.op).toBeUndefined();
    expect(player(world).captive).not.toBeNull();
    expect(world.spying!.cases.map((item) => item.person)).toEqual([world.player.id]);
    expect(problems(world, content)).toEqual([]);
  });
});

describe('间谍与处置', () => {
  it.each(['国主', '守卫', '无人'] as const)('查获间谍时由可接收的人关押，不能带进灵界，当前看守为%s', (keeper) => {
    const { world, town } = abroad();
    const sim = new Sim(world, content);
    const target = world.nations.find((item) => item.capital === town)!;
    const ruler = sim.person(target.ruler!);
    const spy = sim.living.find((person) => person.nation === player(world).nation && !sim.isPlayer(person) && !world.nations.some((nation) => nation.ruler === person.id))!;
    spy.loc = sim.settlement(town).province;
    const guards = sim.living.filter((person) => person.nation === target.id && person !== ruler && person.loc === spy.loc);
    const guard = guards.find((person) => sim.age(person) >= 216)!;
    for (const person of guards) person.ninja = 0;
    if (keeper !== '无人') guard.ninja = 1;
    const realm = world.realms[0];
    if (keeper !== '国主') {
      Object.assign(realm, { open: true, visitor: ruler.id });
      ruler.loc = realm.id;
    }
    world.spying = { plants: [{ person: spy.id, by: spy.nation!, at: town, since: world.month }], cases: [], found: [spy.id] };
    world.month += 1;
    // 本月不派新人，只让这位间谍暴露。
    sim.chance = (_stream, bp) => bp !== SPY.plantBP;
    espionageMonth(sim, (person) => power(sim, person));
    escort(sim);
    expect(problems(world, content)).toEqual([]);
    expect(realm.visitor).toBe(keeper === '国主' ? null : ruler.id);
    if (keeper === '无人') {
      expect(spy.captive).toBeNull();
      expect(world.spying.cases).toEqual([]);
      expect(world.spying.found).toEqual([spy.id]);
      expect(sim.events.some((event) => event.type === 'spy_caught')).toBe(false);
    } else {
      const expected = keeper === '国主' ? ruler : guard;
      expect(spy.captive?.by).toBe(expected.id);
      expect(spy.loc).toBe(expected.loc);
      expect(world.spying.cases.map((item) => item.person)).toEqual([spy.id]);
      expect(world.spying.plants).toEqual([]);
      expect(world.spying.found).toEqual([]);
      expect(sim.events.find((event) => event.type === 'spy_caught')?.who).toEqual([spy.id, expected.id]);
    }
  });

  it('几年下来各国派得出人、抓得到人，世界一直自洽', () => {
    const world = newWorld('spy-long');
    world.player.id = null;
    const seen = new Set<string>();
    for (let i = 0; i < 120; i += 1) {
      world.month += 1;
      for (const event of month(world).events) seen.add(event.type);
      expect(problems(world, content)).toEqual([]);
    }
    expect([...seen]).toContain('spy_caught');
  });

  it('旧存档补上空账本', () => {
    const world = newWorld('spy-old');
    delete world.spying;
    world.engine = '1.97.0';
    expect(upgrade(world).spying).toEqual({ plants: [], cases: [], found: [] });
  });

  it('被找上门可以应下、递情报、反水交人', () => {
    const made = newWorld('spy-turn');
    let world = must(made, { type: 'selectStart', person: made.player.id! });
    const me = player(world);
    const other = world.nations.find((item) => item.id !== me.nation)!;
    const agent = world.people.find((item) => item.nation === other.id && item.died === null && item.ninja >= 1)!;
    agent.loc = me.loc;
    const home = world.settlements.find((item) => item.province === me.loc)!;
    world.spying = { plants: [{ person: agent.id, by: other.id, at: home.id, since: world.month }], cases: [], found: [], offer: { person: agent.id, nation: other.id, expires: world.month + 1 } };
    world = must(world, { type: 'turnAnswer', accept: true });
    const before = player(world).coins;
    world = must(world, { type: 'turnPass' });
    expect(player(world).coins).toBeGreaterThanOrEqual(before);
    expect(world.spying!.turned!.exposure).toBe(15);
    world = must(world, { type: 'turnLeave', confess: true });
    expect(world.spying!.turned).toBeUndefined();
    expect(world.spying!.cases.map((item) => item.person)).toEqual([agent.id]);
    expect(problems(world, content)).toEqual([]);
  });
});
