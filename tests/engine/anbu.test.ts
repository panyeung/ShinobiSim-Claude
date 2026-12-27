import { describe, expect, it } from 'vitest';
import { problems } from '../../src/engine/invariants';
import { runMonth } from '../../src/engine/month';
import { Sim } from '../../src/engine/sim';
import { ANBU, anbuMonth, memberOf, targets, unitOf } from '../../src/engine/systems/anbu';
import { ENGINE_VERSION, type Person, type World } from '../../src/engine/types';
import { worldSchema } from '../../src/store/schema';
import { codeOf, content, must, newWorld, player } from './helpers';

/** 受控角色是够格报名的中忍，某影不讨厌他。 */
function scene(seed: string): { world: World; me: Person; kage: Person } {
  const world = newWorld(seed);
  const me = player(world);
  const nation = world.nations.find((item) => item.id === me.nation)!;
  const kage = world.people.find((person) => person.died === null && person.id !== me.id && person.nation === me.nation)!;
  nation.ruler = kage.id;
  if (world.month - me.born < 300) me.born = world.month - 300;
  me.ninja = 2;
  me.activity = null;
  me.captive = null;
  me.energy = 1000;
  me.vitality = 1000;
  for (const office of world.offices) if (office.holder === me.id) office.holder = null;
  return { world, me, kage };
}

const trust = (world: World, from: number, to: number): number => new Sim(world, content).relation(from, to).trust;

describe('暗部', () => {
  it('报名进队，下忍不收', () => {
    const { world, me } = scene('anbu-apply');
    me.ninja = 1;
    expect(codeOf(world, { type: 'anbuApply' })).toBe('NINJA_RANK_TOO_LOW');
    me.ninja = 2;
    const after = must(world, { type: 'anbuApply' });
    expect(memberOf(new Sim(after, content), me.id)).toBeDefined();
    expect(codeOf(after, { type: 'anbuApply' })).toBe('ANBU_ALREADY');
    expect(worldSchema.safeParse(after).success).toBe(true);
    expect(problems(after, content)).toEqual([]);
  });

  it('推掉密令扣信任，三次逐出', () => {
    const { world, me, kage } = scene('anbu-refuse');
    let now = must(world, { type: 'anbuApply' });
    for (let i = 0; i < ANBU.refusals; i += 1) {
      const before = trust(now, kage.id, me.id);
      now.anbu!.order = { kind: 'guard', target: kage.id, person: me.id, expires: now.month + 3 };
      now = must(now, { type: 'anbuRefuse' });
      expect(trust(now, kage.id, me.id)).toBe(before - ANBU.refusalTrust);
    }
    expect(memberOf(new Sim(now, content), me.id)).toBeUndefined();
    expect(problems(now, content)).toEqual([]);
  });

  it('护卫要在某影身边，办成领钱', () => {
    const { world, me, kage } = scene('anbu-guard');
    const now = must(world, { type: 'anbuApply' });
    now.anbu!.order = { kind: 'guard', target: kage.id, person: me.id, expires: now.month + 3 };
    now.people[kage.id].loc = now.people[me.id].loc;
    now.people[kage.id].activity = null;
    const coins = now.people[me.id].coins;
    now.nations.find((item) => item.ruler === kage.id)!.purse.coins += 100;
    now.money.in += 100;
    const after = must(now, { type: 'anbuExecute', slot: -1 });
    expect(after.people[me.id].coins).toBe(coins + ANBU.pay.guard);
    expect(after.anbu!.order).toBeUndefined();
    expect(memberOf(new Sim(after, content), me.id)!.exposure).toBe(0);
  });

  it('暴露值满了身份公开，离队且不再收', () => {
    const { world, me } = scene('anbu-expose');
    let exposed = false;
    for (let i = 0; i < 20 && !exposed; i += 1) {
      const now = must(i === 0 ? world : world, { type: 'anbuApply' });
      const target = targets(new Sim(now, content), me.nation!, 'spy')[0];
      const member = now.anbu!.members.find((item) => item.person === me.id)!;
      member.exposure = 99;
      now.people[target.id].loc = now.people[me.id].loc;
      now.anbu!.order = { kind: 'spy', target: target.id, person: me.id, expires: now.month + 3 };
      const after = must(now, { type: 'anbuExecute', slot: -1 });
      exposed = after.anbu!.exposed.includes(me.id);
      if (exposed) {
        expect(memberOf(new Sim(after, content), me.id)).toBeUndefined();
        expect(codeOf(after, { type: 'anbuApply' })).toBe('ANBU_EXPOSED_PAST');
        expect(problems(after, content)).toEqual([]);
      }
    }
    expect(exposed).toBe(true);
  });

  it('某影招人、派任务；改为亲自下令后旁人不自己出动', () => {
    const { world, me } = scene('anbu-kage');
    world.nations.find((item) => item.id === me.nation)!.ruler = me.id;
    const other = world.people.find((person) => person.died === null && person.id !== me.id && person.nation === me.nation && person.captive === null)!;
    other.ninja = 2;
    other.born = world.month - 300;
    let now = must(world, { type: 'anbuDirect', on: true });
    now = must(now, { type: 'anbuRecruit', person: other.id });
    now = must(now, { type: 'anbuCaptain', person: other.id });
    anbuMonth(new Sim(now, content), () => 1);
    expect(unitOf(new Sim(now, content), me.nation!).map((item) => item.person)).toEqual([other.id]);
    now = must(now, { type: 'anbuDismiss', person: other.id });
    expect(unitOf(new Sim(now, content), me.nation!)).toEqual([]);
  });

  it('旁人的暗部逐月补人做事，不出坏状态', () => {
    const world = newWorld('anbu-months');
    for (let i = 0; i < 60; i += 1) runMonth(new Sim(world, content));
    expect(world.engine).toBe(ENGINE_VERSION);
    expect(world.anbu!.members.length).toBeGreaterThan(0);
    expect(worldSchema.safeParse(world).success).toBe(true);
    expect(problems(world, content)).toEqual([]);
  });
});
