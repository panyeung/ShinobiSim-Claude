import { describe, expect, it } from 'vitest';
import { check } from '../../src/engine/commands';
import { problems } from '../../src/engine/invariants';
import { Sim } from '../../src/engine/sim';
import { createContract, contractOf } from '../../src/engine/systems/contracts';
import { espionageMonth } from '../../src/engine/systems/espionage';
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
/** 受控角色当上某影后进了灵界，国都里有一个别国的间谍；guarded 时另有一个本国忍者守着。 */
function away(seed: string, guarded: boolean) {
  const world = newWorld(seed);
  const me = player(world);
  const nation = world.nations.find((item) => item.id === me.nation)!;
  const other = world.nations.find((item) => item.id !== me.nation)!;
  const town = world.settlements.find((item) => item.id === nation.capital)!;
  const [spy, guard] = world.people.filter((item) => item.died === null && item.id !== me.id && world.month - item.born >= 240 && !world.nations.some((entry) => entry.ruler === item.id));
  for (const person of world.people) person.ninja = 0;
  Object.assign(spy, { ninja: 1, nation: other.id, loc: town.province, activity: null });
  Object.assign(guard, { ninja: guarded ? 3 : 0, nation: nation.id, loc: town.province, activity: null, vitality: 1000 });
  nation.ruler = me.id;
  const realm = world.realms[0];
  realm.visitor = me.id;
  Object.assign(me, { ninja: 2, loc: realm.id, activity: null });
  world.spying = { plants: [{ person: spy.id, by: other.id, at: town.id, since: world.month }], cases: [], found: [] };
  return { world, me, spy, guard, realm: realm.id };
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

  it('某影身在灵界时，抓到的间谍由动手的人看着，没人动手就抓不到', () => {
    for (const guarded of [true, false]) {
      let caught = 0;
      for (let round = 0; round < 40; round += 1) {
        const { world, spy, guard, realm } = away(`spy-realm-${round}`, guarded);
        for (let i = 0; i < 12; i += 1) {
          world.month += 1;
          month(world);
          expect(problems(world, content)).toEqual([]);
        }
        expect(spy.loc).not.toBe(realm);
        if (spy.captive !== null) {
          caught += 1;
          expect(spy.captive.by).toBe(guard.id);
        }
      }
      if (guarded) expect(caught).toBeGreaterThan(0);
      else expect(caught).toBe(0);
    }
  });

  it('双面间谍身在灵界时不会被抓走', () => {
    for (let round = 0; round < 20; round += 1) {
      const { world, me, realm } = away(`turn-realm-${round}`, true);
      const home = world.nations.find((item) => item.id === me.nation)!;
      home.ruler = world.people.find((item) => item.died === null && item.id !== me.id && item.nation === home.id)!.id;
      const other = world.nations.find((item) => item.id !== me.nation)!;
      world.spying!.turned = { person: me.id, nation: other.id, handler: world.spying!.plants[0].person, since: world.month, exposure: 100 };
      for (let i = 0; i < 12; i += 1) {
        world.month += 1;
        month(world);
      }
      expect(me.captive).toBeNull();
      expect(me.loc).toBe(realm);
    }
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
