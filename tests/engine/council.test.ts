import { describe, expect, it } from 'vitest';
import { Sim } from '../../src/engine/sim';
import { advanceMonth } from '../../src/engine/advance';
import { problems } from '../../src/engine/invariants';
import { branchMonth, choices, COUNCIL, odds } from '../../src/engine/systems/branch';
import { politicsMonth } from '../../src/engine/systems/politics';
import type { Motion, World } from '../../src/engine/types';
import { upgrade } from '../../src/store/upgrade';
import { worldSchema } from '../../src/store/schema';
import { codeOf, content, must, newWorld, player } from './helpers';

const sim = (world: World): Sim => new Sim(world, content);
const sound = (world: World): void => {
  expect(problems(world, content)).toEqual([]);
  expect(worldSchema.safeParse(world).success).toBe(true);
};

/** 一直过到有族议摆到面前。 */
function waiting(kind: Motion['kind']): World {
  for (let seed = 0; seed < 80; seed += 1) {
    const world = newWorld(`council-${seed}`);
    for (let month = 0; month < 480 && world.player.id !== null; month += 1) {
      const { events, reasons } = advanceMonth(world, content);
      const { motion } = world.council;
      if (motion?.kind === kind && events.some((event) => event.type === 'branch_council')) {
        expect(reasons).toContain('choice');
        return world;
      }
    }
  }
  throw new Error(`没有找到 ${kind} 族议`);
}
const copy = (world: World): World => structuredClone(world);
const splitWorld = waiting('split');

describe('族议：分家动议', () => {
  it('停下来等受控角色表态，旁人四选一，局面合法', () => {
    const world = copy(splitWorld);
    sound(world);
    expect(choices(sim(world), world.council.motion!)).toEqual(['dissuade', 'vouch', 'follow', 'stay']);
    expect(world.branches.some((item) => item.founder === world.council.motion!.person)).toBe(false);
    expect(codeOf(world, { type: 'council', choice: 'agree' })).toBe('INVALID_VALUE');
  });

  it('跟着走就入了那一支，担保要花钱且钱不凭空增减', () => {
    const world = copy(splitWorld);
    const founder = world.council.motion!.person;
    const followed = must(world, { type: 'council', choice: 'follow' });
    sound(followed);
    expect(player(followed).branch).toBe(followed.branches.find((item) => item.founder === founder)!.id);
    expect(followed.council.motion).toBeNull();

    player(world).coins += COUNCIL.vouch;
    const had = player(world).coins;
    const vouched = must(world, { type: 'council', choice: 'vouch' });
    expect(player(vouched).coins).toBe(had - COUNCIL.vouch);
    expect(vouched.people[founder].coins).toBe(world.people[founder].coins + COUNCIL.vouch);
    expect(vouched.branches.some((item) => item.founder === founder)).toBe(true);
  });

  it('劝住就不分，几年内本族不再提；劝不住照样分', () => {
    const results = new Set<boolean>();
    for (let step = 0; step < 40 && results.size < 2; step += 1) {
      const world = copy(splitWorld);
      world.rng.branch = step;
      const motion = world.council.motion!;
      expect(odds(sim(world), motion, 'dissuade')).toBeGreaterThanOrEqual(1000);
      const next = must(world, { type: 'council', choice: 'dissuade' });
      const split = next.branches.some((item) => item.founder === motion.person);
      results.add(split);
      if (!split) expect(next.clans.find((item) => item.id === motion.clan)!.calm).toBe(next.month + COUNCIL.calm);
      sound(next);
    }
    expect(results.size).toBe(2);
  });

  it('到期不答复按不过问办：有时分出去，有时作罢', () => {
    const results = new Set<boolean>();
    for (let step = 0; step < 40 && results.size < 2; step += 1) {
      const world = copy(splitWorld);
      world.rng.branch = step;
      const motion = world.council.motion!;
      world.month = motion.expires;
      branchMonth(sim(world));
      expect(world.council.motion).toBeNull();
      results.add(world.branches.some((item) => item.founder === motion.person));
    }
    expect(results.size).toBe(2);
  });

  it('没满十六岁的受控角色不参加', () => {
    const world = copy(splitWorld);
    world.council = { motion: null, after: 0 };
    player(world).born = world.month - 180;
    for (let i = 0; i < 40; i += 1) {
      world.month += 12 - (world.month % 12);
      branchMonth(sim(world));
    }
    expect(world.council.motion).toBeNull();
  });

  it('旧存档补上空的族议', () => {
    const world = newWorld('old') as unknown as Record<string, unknown> & { clans: { calm?: number }[] };
    delete world.council;
    for (const clan of world.clans) delete clan.calm;
    world.engine = '1.21.0';
    sound(upgrade(world as unknown as World));
  });
});

describe('族议：归宗与争宗家', () => {
  /** 在分家动议上接着摆局面：先让那一支分出去。 */
  const branched = (): World => {
    const world = must(copy(splitWorld), { type: 'council', choice: 'follow' });
    world.council = { motion: null, after: 0 };
    return world;
  };

  it('单薄的老支系想归宗，受控角色可以赞成或劝留', () => {
    const world = branched();
    const branch = world.branches[world.branches.length - 1];
    world.month += COUNCIL.returnAge + 12 - (world.month % 12);
    branch.founded = world.month - COUNCIL.returnAge;
    // 让那一支只剩下家督一个人。
    for (const person of world.people) if (person.branch === branch.id && person.id !== branch.head) person.branch = null;
    const asked = (): World => {
      for (let step = 0; step < 200; step += 1) {
        const next = copy(world);
        next.rng.branch = step;
        branchMonth(sim(next));
        if (next.council.motion?.kind === 'return') return next;
      }
      throw new Error('没有人提归宗');
    };
    const gone = must(asked(), { type: 'council', choice: 'agree' });
    expect(gone.branches.some((item) => item.id === branch.id)).toBe(false);
    sound(gone);
  });

  /** 族长位子空出来，支系家督名声高出一截。 */
  const contested = (): World => {
    const world = branched();
    const branch = world.branches[world.branches.length - 1];
    const clan = world.clans.find((item) => item.id === branch.clan)!;
    world.people[clan.leader!].died = world.month;
    clan.leader = null;
    world.people[branch.head].renown += 500;
    politicsMonth(sim(world));
    return world;
  };

  it('先由宗家继承人代行族长，拥继承人抬高门槛', () => {
    const world = contested();
    const motion = world.council.motion!;
    expect(motion.kind).toBe('claim');
    const leader = world.clans.find((item) => item.id === motion.clan)!.leader!;
    expect(leader).not.toBeNull();
    if (leader === motion.player) {
      const yielded = must(world, { type: 'council', choice: 'yield' });
      expect(yielded.clans.find((item) => item.id === motion.clan)!.leader).toBe(motion.person);
      return;
    }
    world.people[motion.person].renown = world.people[leader].renown + 110;
    for (const [stand, winner] of [['backHeir', leader], ['backHead', motion.person], ['neutral', motion.person]] as const) {
      const next = must(copy(world), { type: 'council', choice: stand });
      expect(codeOf(next, { type: 'council', choice: stand })).toBe('INVALID_VALUE');
      next.month = motion.expires;
      branchMonth(sim(next));
      expect(next.clans.find((item) => item.id === motion.clan)!.leader).toBe(winner);
      expect(next.council.motion).toBeNull();
    }
  });

  it('继承人不应声，到期照旧被取代', () => {
    const world = contested();
    const motion = world.council.motion!;
    const clan = world.clans.find((item) => item.id === motion.clan)!;
    clan.leader = motion.player;
    world.month = motion.expires;
    branchMonth(sim(world));
    expect(world.clans.find((item) => item.id === motion.clan)!.leader).toBe(motion.person);
  });
});
