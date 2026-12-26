import { describe, expect, it } from 'vitest';
import { check, execute, type Command } from '../../src/engine/commands';
import { problems } from '../../src/engine/invariants';
import { advanceMonth } from '../../src/engine/advance';
import { createContent } from '../../src/engine/registry';
import { MARRIAGE_AGE, present, Sim } from '../../src/engine/sim';
import { COURT, giftGain, partnerGap } from '../../src/engine/systems/courtship';
import { closeKin, partnerOf } from '../../src/engine/systems/family';
import { ENGINE_VERSION, type World } from '../../src/engine/types';
import { createWorld } from '../../src/engine/worldgen';
import { upgrade } from '../../src/store/upgrade';

const content = createContent();
const fresh = (seed = 'court'): World => createWorld(content, { seed, start: 0, scenario: null })!.world;
const me = (world: World) => world.people[world.player.id!];
const run = (world: World, command: Command): World => {
  const outcome = execute(world, content, command);
  if (!outcome.ok) throw new Error(outcome.code);
  return outcome.world;
};
/** 一个同省的成年人。 */
function companion(world: World): number {
  const sim = new Sim(world, content);
  const self = sim.person(world.player.id!);
  return sim.living.find((other) => other.id !== self.id && other.loc === self.loc && present(other) && sim.age(other) >= MARRIAGE_AGE)!.id;
}
const rel = (world: World, a: number, b: number) => new Sim(world, content).relation(a, b);

describe('送礼与结伴练功', () => {
  it('礼物花钱添好感，钱到对方手里，不长信任', () => {
    const world = fresh();
    const target = companion(world);
    me(world).coins += 20;
    const next = run(world, { type: 'giveGift', target });
    expect(me(next).coins).toBe(me(world).coins - COURT.giftCost);
    expect(next.people[target].coins).toBe(world.people[target].coins + COURT.giftCost);
    expect(rel(next, target, me(next).id).affection).toBeGreaterThan(rel(world, target, me(world).id).affection);
    expect(rel(next, target, me(next).id).trust).toBe(rel(world, target, me(world).id).trust);
    expect(check(next, content, { type: 'trainTogether', target })).toBe('ALREADY_ACTED');
    expect(check(next, content, { type: 'spendTime', target })).toBe('ALREADY_ACTED');
  });

  it('好感跑在信任前面越远，礼物越不顶用', () => {
    const world = fresh();
    const sim = new Sim(world, content);
    const target = companion(world);
    const at = (affection: number): number => {
      sim.w.relations[`${world.player.id}>${target}`] = { ...sim.relation(world.player.id!, target), affection, trust: 0 };
      return giftGain(sim, world.player.id!, target);
    };
    expect([at(0), at(1000), at(1500), at(5000)]).toEqual([300, 200, 100, 50]);
  });

  it('练功耗精力，长信任', () => {
    const world = fresh();
    const target = companion(world);
    const next = run(world, { type: 'trainTogether', target });
    expect(me(next).energy).toBe(me(world).energy - COURT.trainEnergy);
    expect(rel(next, target, me(next).id).trust).toBeGreaterThan(rel(world, target, me(world).id).trust);
    me(world).energy = 0;
    expect(check(world, content, { type: 'trainTogether', target })).toBe('INSUFFICIENT_ENERGY');
  });
});

describe('相看时的好感', () => {
  it('往来与练功对可结伴的人好感长得更快', () => {
    const world = fresh();
    const target = companion(world);
    const other = world.people[target];
    // 摆成单身成年、年龄相仿、性情相投、不沾亲。
    world.couples = world.couples.filter((item) => ![item.a, item.b].includes(me(world).id) && ![item.a, item.b].includes(target));
    other.born = me(world).born;
    other.temper = { ...me(world).temper };
    other.parents = [];
    other.guardians = [];
    me(world).parents = [];
    me(world).guardians = [];
    const gain = (command: Command): number => rel(run(world, command), target, me(world).id).affection - rel(world, target, me(world).id).affection;
    expect(gain({ type: 'spendTime', target })).toBe(175);
    expect(gain({ type: 'trainTogether', target })).toBe(175);
    other.born = me(world).born - COURT.ageSpan - 12;
    expect(gain({ type: 'spendTime', target })).toBe(100);
    expect(gain({ type: 'trainTogether', target })).toBe(100);
  });
});

describe('说媒', () => {
  /** 找一个开局时本地没有对象、请得到人的世界。 */
  function lonely(): World {
    for (let i = 0; i < 30; i += 1) {
      const world = fresh(`match-${i}`);
      me(world).coins += 100;
      // 从各镇匀出来，不能让哪个镇库变成负数。
      let left = 100;
      for (const { stock } of world.settlements) {
        const taken = Math.min(left, stock.coins);
        stock.coins -= taken;
        left -= taken;
      }
      if (check(world, content, { type: 'matchmake' }) === null) return world;
    }
    throw new Error('没有合适的种子');
  }

  it('从外省请来一位单身成年人，一年内不能再请', () => {
    const world = lonely();
    const next = run(world, { type: 'matchmake' });
    const guest = next.people[next.player.match!.person!];
    expect(guest.loc).toBe(me(next).loc);
    expect(world.people[guest.id].loc).toBe(next.player.match!.home);
    expect(next.people.length).toBe(world.people.length);
    const sim = new Sim(next, content);
    expect(sim.age(guest)).toBeGreaterThanOrEqual(MARRIAGE_AGE);
    expect(partnerOf(sim, guest.id)).toBeNull();
    expect(closeKin(sim, me(next), guest)).toBe(false);
    expect(check(next, content, { type: 'matchmake' })).toBe('MATCH_TOO_SOON');
    expect(partnerGap(sim, me(next).id, guest.id)).toEqual({ affection: 2500, trust: 1500 });
  });

  it('钱不够时欠媒人情：不收钱，来人生分，下回要多等一年', () => {
    const paid = lonely();
    const world = structuredClone(paid);
    world.settlements[0].stock.coins += me(world).coins - (COURT.matchCost - 1);
    me(world).coins = COURT.matchCost - 1;
    const next = run(world, { type: 'matchmake' });
    const guest = next.player.match!.person!;
    expect(me(next).coins).toBe(COURT.matchCost - 1);
    expect(next.player.match!.credit).toBe(true);
    expect(partnerGap(new Sim(next, content), me(next).id, guest)).toEqual({ affection: 3000 - COURT.creditWarmth, trust: 2000 - COURT.creditWarmth });
    const later = (months: number) => check({ ...next, month: next.month + months }, content, { type: 'matchmake' });
    expect(later(COURT.creditCooldown - 1)).toBe('MATCH_TOO_SOON');
    expect(later(COURT.creditCooldown)).not.toBe('MATCH_TOO_SOON');
    expect(run(paid, { type: 'matchmake' }).player.match!.credit).toBeUndefined();
    expect(problems(next, content)).toEqual([]);
  });

  it('久不来往的人回原籍', () => {
    const world = run(lonely(), { type: 'matchmake' });
    const { person, home } = world.player.match!;
    for (let month = 0; month < 36 && world.player.match!.person !== null; month += 1) advanceMonth(world, content);
    expect(world.player.match!.person).toBeNull();
    const guest = world.people[person!];
    if (guest.died === null && partnerOf(new Sim(world, content), person!) === null) expect(guest.loc).toBe(home);
    expect(problems(world, content)).toEqual([]);
  });

  it('送礼与练功加上往来，一年半左右能结为伴侣', () => {
    let world = run(lonely(), { type: 'matchmake' });
    const target = world.player.match!.person!;
    let month = 0;
    for (; month < 48 && check(world, content, { type: 'proposePartner', target }) !== null; month += 1) {
      const gap = partnerGap(new Sim(world, content), me(world).id, target);
      const plan: Command[] = [gap.trust > 0 ? { type: 'trainTogether', target } : { type: 'giveGift', target }, { type: 'spendTime', target }];
      const command = plan.find((item) => check(world, content, item) === null);
      if (command !== undefined) world = run(world, command);
      advanceMonth(world, content);
    }
    expect(month).toBeLessThan(36);
  });

  it('旧存档补上空的说媒记录', () => {
    const world = fresh();
    const old = structuredClone(world) as unknown as { engine: string; player: { match?: unknown } };
    old.engine = '1.21.0';
    delete old.player.match;
    expect(upgrade(old as unknown as World)).toEqual({ ...world, engine: ENGINE_VERSION });
  });
});
