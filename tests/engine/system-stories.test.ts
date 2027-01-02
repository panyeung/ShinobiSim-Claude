import { describe, expect, it } from 'vitest';
import { PROJECTS } from '../../src/engine/systems/projects';
import { EYE, EYES } from '../../src/engine/systems/eyes';
import { applyEffects } from '../../src/engine/systems/life';
import { holds } from '../../src/engine/systems/rules';
import { Sim } from '../../src/engine/sim';
import type { EyeKind } from '../../src/engine/types';
import { content, player, newWorld } from './helpers';

describe('八个系统的人生事件后果', () => {
  it('改通灵交情、视力、熟练度、暴露度、疑心、驯服度、项目进度、身份暴露与公账，并守住各自的范围', () => {
    const world = newWorld('system-stories');
    const sim = new Sim(world, content);
    const me = player(world);
    const other = sim.living.find((person) => person.id !== me.id)!;

    me.summon = { family: 'x1', bond: 500, heir: 0 };
    applyEffects(sim, { kin: 60 }, me, null);
    expect(me.summon.bond).toBe(560);
    applyEffects(sim, { kin: 10000 }, me, null);
    expect(me.summon.bond).toBe(1000);
    applyEffects(sim, { kin: -10000 }, me, null);
    expect(me.summon.bond).toBe(0);

    me.eye = { kind: Object.keys(EYES)[0] as EyeKind, stage: 2, wear: 50, fights: 0 };
    applyEffects(sim, { sight: 20 }, me, null);
    expect(me.eye.wear).toBe(70);
    applyEffects(sim, { sight: 100 }, me, null);
    expect(me.eye.wear).toBe(EYE.blind);
    applyEffects(sim, { sight: -1000 }, me, null);
    expect(me.eye.wear).toBe(0);

    me.way = { kind: 'puppet', xp: 150 };
    applyEffects(sim, { mastery: 100 }, me, null);
    expect(me.way.xp).toBe(250);
    applyEffects(sim, { mastery: 10000 }, me, null);
    expect(me.way.xp).toBe(1200);
    applyEffects(sim, { mastery: -10000 }, me, null);
    expect(me.way.xp).toBe(0);

    world.spying = { plants: [], cases: [], found: [], op: { person: me.id, settlement: world.settlements[0].id, aim: 'intel', stage: 1, exposure: 50 } };
    const op = world.spying.op!;
    applyEffects(sim, { heat: -20 }, me, null);
    expect(op.exposure).toBe(30);
    applyEffects(sim, { heat: 100 }, me, null);
    expect(op.exposure).toBe(100);
    expect(op.blown).toBe(true);
    world.spying.turned = { person: me.id, nation: world.nations[0].id, handler: other.id, since: 0, exposure: 40 };
    applyEffects(sim, { suspicion: 20 }, me, null);
    expect(world.spying.turned.exposure).toBe(60);
    applyEffects(sim, { suspicion: -1000 }, me, null);
    expect(world.spying.turned.exposure).toBe(0);

    world.beasts = [{ id: 1, host: me.id, province: null, tame: 500, since: 0 }];
    applyEffects(sim, { tame: 60 }, me, null);
    expect(world.beasts[0].tame).toBe(560);
    applyEffects(sim, { tame: 10000 }, me, null);
    expect(world.beasts[0].tame).toBe(1000);
    applyEffects(sim, { tame: -10000 }, me, null);
    expect(world.beasts[0].tame).toBe(0);

    world.projects = { running: [{ runId: 'story-1', id: 'shop', person: me.id, owner: me.id, town: world.settlements[0].id, fee: PROJECTS.shop.cost, revision: 0, done: 2, quality: 100, next: 0, asked: 0 }], pending: [], sealed: [], shops: [], nets: [], moves: [] };
    applyEffects(sim, { progress: 2 }, me, null);
    expect(world.projects.running[0].done).toBe(4);
    applyEffects(sim, { progress: 10000 }, me, null);
    expect(world.projects.running[0].done).toBe(PROJECTS.shop.months - 1);
    applyEffects(sim, { progress: -10000 }, me, null);
    expect(world.projects.running[0].done).toBe(0);

    world.anbu = { members: [{ person: me.id, nation: world.nations[0].id, since: 0, exposure: 30, refusals: [] }], exposed: [], captains: {} };
    applyEffects(sim, { cover: 10 }, me, null);
    expect(world.anbu.members[0].exposure).toBe(40);
    applyEffects(sim, { cover: -1000 }, me, null);
    expect(world.anbu.members[0].exposure).toBe(0);
    world.roots = [{ nation: world.nations[0].id, leader: me.id, aim: 'guard', members: [me.id], since: 0, exposure: 20 }];
    applyEffects(sim, { cover: 10 }, me, null);
    expect(world.roots[0].exposure).toBe(30);
    applyEffects(sim, { cover: -1000 }, me, null);
    expect(world.roots[0].exposure).toBe(0);

    me.coins = 500;
    world.underground = { gangs: [{ id: 1, name: '赤蝎帮', leader: me.id, members: [me.id], base: me.loc, founded: 0, coins: 100 }], markets: [], orders: [] };
    applyEffects(sim, { fund: 40 }, me, null);
    expect(world.underground.gangs[0].coins).toBe(140);
    expect(me.coins).toBe(460);
    applyEffects(sim, { fund: -40 }, me, null);
    expect(world.underground.gangs[0].coins).toBe(100);
    expect(me.coins).toBe(500);
  });

  it('没有对应系统状态的后果略过，不凭空生出东西', () => {
    const world = newWorld('system-stories-empty');
    const sim = new Sim(world, content);
    const me = player(world);
    const before = JSON.stringify(me);
    applyEffects(sim, { kin: 10, sight: 10, mastery: 10, heat: 10, suspicion: 10, tame: 10, progress: 10, cover: 10, fund: 10 }, me, null);
    expect(JSON.stringify(me)).toBe(before);
  });

  it('八个系统的条件在 holds 里读得懂', () => {
    const world = newWorld('system-condition');
    const sim = new Sim(world, content);
    const me = player(world);
    const other = sim.living.find((person) => person.id !== me.id)!;
    me.summon = { family: 'x1', bond: 0, heir: 0, sage: 0 };
    me.eye = { kind: Object.keys(EYES)[0] as EyeKind, stage: 1, wear: 0, fights: 0 };
    me.way = { kind: 'puppet', xp: 0 };
    world.blades = { nation: world.nations[0].id, swords: [{ holder: me.id, member: true }] };
    world.spying = {
      plants: [], cases: [], found: [],
      op: { person: me.id, settlement: world.settlements[0].id, aim: 'intel', stage: 1, exposure: 0 },
      turned: { person: me.id, nation: world.nations[0].id, handler: other.id, since: 0, exposure: 0 },
    };
    world.beasts = [{ id: 1, host: me.id, province: null, tame: 0, since: 0 }];
    world.projects = { running: [{ runId: 'story-2', id: 'shop', person: me.id, owner: me.id, town: world.settlements[0].id, fee: PROJECTS.shop.cost, revision: 0, done: 0, quality: 100, next: 0, asked: 0 }], pending: [], sealed: [], shops: [], nets: [], moves: [] };
    world.anbu = { members: [{ person: me.id, nation: world.nations[0].id, since: 0, exposure: 0, refusals: [] }], exposed: [], captains: {} };
    world.roots = [{ nation: world.nations[0].id, leader: me.id, aim: 'guard', members: [me.id], since: 0, exposure: 0 }];
    world.underground = { gangs: [{ id: 1, name: '赤蝎帮', leader: me.id, members: [me.id], base: me.loc, founded: 0, coins: 0 }], markets: [], orders: [] };

    expect(holds(sim, { has_summon: {} }, me)).toBe(true);
    expect(holds(sim, { is_sage: {} }, me)).toBe(true);
    expect(holds(sim, { has_eye: {} }, me)).toBe(true);
    expect(holds(sim, { has_way: {} }, me)).toBe(true);
    expect(holds(sim, { has_blade: {} }, me)).toBe(true);
    expect(holds(sim, { on_op: {} }, me)).toBe(true);
    expect(holds(sim, { is_turned: {} }, me)).toBe(true);
    expect(holds(sim, { is_host: {} }, me)).toBe(true);
    expect(holds(sim, { has_project: {} }, me)).toBe(true);
    expect(holds(sim, { has_project: { project: 'shop' } }, me)).toBe(true);
    expect(holds(sim, { has_project: { project: 'dojo' } }, me)).toBe(false);
    expect(holds(sim, { in_anbu: {} }, me)).toBe(true);
    expect(holds(sim, { in_root: {} }, me)).toBe(true);
    expect(holds(sim, { in_gang: {} }, me)).toBe(true);
    expect(holds(sim, { is_gang_head: {} }, me)).toBe(true);

    me.eye.wear = EYE.blind;
    expect(holds(sim, { has_eye: {} }, me)).toBe(false);
    world.underground.gangs[0].leader = other.id;
    expect(holds(sim, { is_gang_head: {} }, me)).toBe(false);
    expect(holds(sim, { in_gang: {} }, me)).toBe(true);
  });
});
