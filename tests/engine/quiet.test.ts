import { describe, expect, it } from 'vitest';
import { advanceMonth } from '../../src/engine/advance';
import { allErrands } from '../../src/engine/errand';
import { problems } from '../../src/engine/invariants';
import { Sim } from '../../src/engine/sim';
import { acceptProblem } from '../../src/engine/systems/contracts';
import { contractsMonth, LONG_WAIT, POSTING_FLOOR } from '../../src/engine/systems/jobs';
import { ENGINE_VERSION, type Person, type World } from '../../src/engine/types';
import { worldSchema } from '../../src/store/schema';
import { upgrade } from '../../src/store/upgrade';
import { content, newWorld } from './helpers';

/** 没有任何合约、主角闲着站在自己镇上的世界。 */
function idleWorld(seed: string): { world: World; me: Person } {
  const world = newWorld(seed);
  clear(world);
  const me = world.people[world.player.id!];
  me.activity = null;
  return { world, me };
}

/** 撤掉所有合约，托管的钱还给各地。 */
const clear = (world: World): void => {
  for (const item of world.contracts) world.settlements.find((town) => town.id === item.issuer)!.stock.coins += item.escrow;
  world.contracts = [];
};

/** 只跑合约这一步，直到有人找上门；返回过了几个月和那件事。 */
function waitForKnock(world: World, limit = 48) {
  for (let months = 1; months <= limit; months += 1) {
    clear(world);
    world.month += 1;
    const sim = new Sim(world, content);
    contractsMonth(sim);
    const knock = sim.events.find((event) => event.type === 'work_offered');
    if (knock !== undefined) return { months, knock };
  }
  throw new Error('一直没有人找上门');
}

/** 镇库空着时只有找上门这一条路；自然发布的合约会让空等清零。 */
const starve = (world: World): void => {
  for (const item of world.settlements) item.stock.coins = POSTING_FLOOR - 1;
};

describe('找上门的差事', () => {
  it('主角接得下，旁人三个月内不接，存档照样合格', () => {
    const { world, me } = idleWorld('quiet-1');
    const { knock } = waitForKnock(world);
    expect(knock.who).toEqual([me.id]);
    const contract = world.contracts.find((item) => item.id === knock.data.contract)!;
    expect(acceptProblem(new Sim(world, content), me, contract)).toBeNull();
    for (let i = 0; i < 2; i += 1) {
      world.month += 1;
      contractsMonth(new Sim(world, content));
      expect(contract.taker).toBeNull();
    }
    expect(problems(world, content)).toEqual([]);
    expect(worldSchema.safeParse(world).success).toBe(true);
  });

  it('空等满半年才标记为需要提醒', () => {
    const seen = new Set<boolean>();
    for (let seed = 0; seed < 40 && seen.size < 2; seed += 1) {
      const { world } = idleWorld(`quiet-long-${seed}`);
      starve(world);
      const { months, knock } = waitForKnock(world);
      expect(knock.data.long).toBe(months >= LONG_WAIT);
      seen.add(knock.data.long as boolean);
    }
    expect(seen.size).toBe(2);
  });

  it('被俘、重伤时没有人上门', () => {
    for (const harm of [(me: Person) => void (me.captive = { by: 0, since: 0 }), (me: Person) => void (me.vitality = 100)]) {
      const { world, me } = idleWorld('quiet-2');
      harm(me);
      expect(() => waitForKnock(world, 24)).toThrow();
      expect(world.counters.quiet).toBeUndefined();
    }
  });

  it('没有差事可办时巡逻和送信轮着来，巡逻最多连着两回', () => {
    const { world, me } = idleWorld('quiet-3');
    me.skills.taijutsu = 500;
    const other = world.people.find((person) => person.died === null && person.id !== me.id)!;
    const town = world.settlements[0].id;
    // 每件差事都已被别人接走，只剩兜底的两种。
    const taken = allErrands(content).map((def, index) => ({
      id: `o${9000 + index}`, issuer: town, goal: { kind: 'errand' as const, errand: def.id, province: me.loc },
      reward: 0, escrow: 0, created: 0, deadline: 9999, taker: other.id,
    }));
    const kinds: string[] = [];
    for (let month = 0; month < 120; month += 1) {
      clear(world);
      world.contracts.push(...taken);
      world.month += 1;
      const sim = new Sim(world, content);
      contractsMonth(sim);
      for (const event of sim.events) if (event.type === 'work_offered') kinds.push(String(event.data.kind));
    }
    expect(kinds).toContain('patrol');
    expect(kinds).toContain('courier');
    expect(kinds.join(',')).not.toContain('patrol,patrol,patrol');
  });

  it('连着推进时，空等很久后的上门会让推进停下', () => {
    let paused = 0;
    for (let seed = 0; seed < 12; seed += 1) {
      const world = newWorld(`quiet-pause-${seed}`);
      for (let m = 0; m < 120; m += 1) {
        const { events, reasons } = advanceMonth(world, content);
        const long = events.some((event) => event.type === 'work_offered' && event.data.long === true && event.who[0] === world.player.id);
        if (long) {
          expect(reasons).toContain('choice');
          paused += 1;
        }
      }
    }
    expect(paused).toBeGreaterThan(0);
  });

  it('1.16.0 的存档升级后照常打开', () => {
    const world = newWorld('quiet-old');
    const old = { ...structuredClone(world), engine: '1.16.0' } as World;
    expect(upgrade(old)).toEqual({ ...world, engine: ENGINE_VERSION });
  });
});
