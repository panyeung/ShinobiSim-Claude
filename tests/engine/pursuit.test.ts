import { describe, expect, it } from 'vitest';
import { check, execute } from '../../src/engine/commands';
import { problems } from '../../src/engine/invariants';
import { createContent } from '../../src/engine/registry';
import { Sim } from '../../src/engine/sim';
import { pactProblem, pactsMonth } from '../../src/engine/systems/pacts';
import { awakeningsMonth, kindleBP, supernaturalMonth } from '../../src/engine/systems/supernatural';
import { createWorld } from '../../src/engine/worldgen';

const content = createContent();

/** 一个没有任何权限的受控角色，身边有一只没惹过的异兽和一处学院。 */
function ready() {
  const { world } = createWorld(content, { seed: 'pursuit', start: 0, scenario: null })!;
  const me = new Sim(world, content).living.find((item) => !world.offices.some((office) => office.holder === item.id) && new Sim(world, content).age(item) >= 216)!;
  Object.assign(world.player, { id: me.id, chosen: true });
  const town = new Sim(world, content).mainSettlement(me.loc)!;
  const creature = world.creatures[0];
  Object.assign(creature, { province: me.loc, goalUntil: world.month, memory: [] });
  town.stock.coins += me.coins - 30;
  Object.assign(me, { coins: 30, energy: 1000, stress: 0, activity: null });
  return { world, me, town, creature };
}

describe('受控角色追求契约', () => {
  it('连着供奉三个月异兽才肯来，无权的人自己每月出 1 文，付不起算失约', () => {
    const { world, me, town, creature } = ready();
    const bid = { type: 'offerPact', kind: 'beast_bond', patron: creature.id, settlement: town.id } as const;
    creature.goal = 'seek_pact';
    expect(check(world, content, bid)).toBe('PACT_UNPREPARED');
    creature.goal = 'wander';
    let now = world;
    for (let i = 0; i < 3; i += 1) {
      if (i > 0) now.month += 1;
      const given = execute(now, content, { type: 'offering', patron: creature.id });
      expect(given.ok).toBe(true);
      if (!given.ok) return;
      now = given.world;
      expect(check(now, content, { type: 'offering', patron: creature.id })).toBe('ALREADY_ACTED');
    }
    expect(now.creatures.find((item) => item.id === creature.id)!.goal).toBe('seek_pact');
    expect(now.people[me.id].coins).toBe(27);
    const done = execute(now, content, bid);
    expect(done.ok).toBe(true);
    if (!done.ok) return;
    const after = done.world;
    expect(after.pacts.find((item) => item.partner === me.id)).toMatchObject({ own: true });
    const food = after.settlements.find((item) => item.id === town.id)!.stock.food;
    pactsMonth(new Sim(after, content));
    expect(after.people[me.id].coins).toBe(26);
    expect(after.settlements.find((item) => item.id === town.id)!.stock.food).toBeLessThanOrEqual(food);
    expect(problems(after, content)).toEqual([]);
    after.settlements.find((item) => item.id === town.id)!.stock.coins += after.people[me.id].coins;
    after.people[me.id].coins = 0;
    for (let i = 0; i < 3; i += 1) pactsMonth(new Sim(after, content));
    expect(after.pacts.some((item) => item.partner === me.id)).toBe(false);
    expect(problems(after, content)).toEqual([]);
  });

  it('伤过它的人，它不来；旁人无权立约', () => {
    const { world, me, town, creature } = ready();
    creature.memory.push({ month: 0, kind: 'attacked', person: me.id });
    creature.goalUntil = world.month + 3;
    const other = new Sim(world, content).living.find((item) => item.id !== me.id && !world.offices.some((office) => office.holder === item.id))!;
    other.loc = creature.province;
    creature.goal = 'seek_pact';
    expect(pactProblem(new Sim(world, content), other, 'beast_bond', creature.id, town.id)).toBe('NO_AUTHORITY');
  });

  it('研读禁卷：付钱、添压力，传承人满员时顶替一人', () => {
    const { world, me, town } = ready();
    const scroll = world.knowledge.find((item) => item.id === 'k12')!;
    const others = new Sim(world, content).living.filter((item) => item.id !== me.id).slice(0, 8).map((item) => item.id);
    Object.assign(scroll, { status: 'known', invented: 0, inventor: others[0], carriers: [...others] });
    expect(check(world, content, { type: 'studyScroll' })).toBe('NO_ACADEMY');
    world.institutions.push({ id: 'i900', blueprint: 'academy', settlement: town.id, status: 'active', founded: 0, roles: [null, null], unpaid: 0, vacant: 0, declining: 0 });
    me.skills.scholarship = 100;
    expect(check(world, content, { type: 'studyScroll' })).toBe('SKILL_TOO_LOW');
    me.skills.scholarship = 200;
    const done = execute(world, content, { type: 'studyScroll' });
    expect(done.ok).toBe(true);
    if (!done.ok) return;
    const after = done.world.knowledge.find((item) => item.id === 'k12')!;
    expect(after.carriers).toHaveLength(8);
    expect(after.carriers).toContain(me.id);
    expect(done.world.people[me.id]).toMatchObject({ coins: 22, stress: 400 });
    expect(done.events.find((event) => event.type === 'scroll_studied')!.who).toHaveLength(2);
    expect(check(done.world, content, { type: 'studyScroll' })).toBe('SCROLL_READ');
  });

  it('兽契守得越久越近，记满必觉醒；断了慢慢回落', () => {
    const { world, me, town, creature } = ready();
    world.pacts.push({ id: 't901', kind: 'beast_bond', patron: creature.id, partner: me.id, settlement: town.id, started: 0, until: 9999, breaches: 0, own: true });
    const month = (): void => awakeningsMonth(new Sim(world, content));
    const mine = () => world.kindling?.find((item) => item.path === 'beast')?.months ?? 0;
    expect(kindleBP(1, 72)).toBeLessThan(kindleBP(36, 72));
    expect(kindleBP(72, 72)).toBe(10000);
    month();
    expect(mine()).toBe(1);
    me.coins = 0;
    month();
    expect(mine()).toBe(0);
    me.coins = 30;
    for (let i = 0; i < 72 && !world.awakenings.some((item) => item.person === me.id); i += 1) month();
    expect(world.awakenings.find((item) => item.person === me.id)).toMatchObject({ path: 'beast', own: true });
  });

  it('禁卷守到头不是觉醒就是反噬，反噬过的此生再读不进', () => {
    const outcomes = new Set<string>();
    for (let i = 0; i < 12; i += 1) {
      const { world, me, town } = ready();
      world.rng.calling = i * 1000;
      const scroll = world.knowledge.find((item) => item.id === 'k12')!;
      Object.assign(scroll, { status: 'known', invented: 0, inventor: me.id, carriers: [me.id] });
      world.institutions.push({ id: 'i900', blueprint: 'academy', settlement: town.id, status: 'active', founded: 0, roles: [null, null], unpaid: 0, vacant: 0, declining: 0 });
      for (let m = 0; m < 120 && scroll.carriers.includes(me.id) && !world.awakenings.some((item) => item.person === me.id); m += 1) awakeningsMonth(new Sim(world, content));
      if (world.awakenings.some((item) => item.person === me.id)) outcomes.add('awake');
      else {
        outcomes.add('backlash');
        expect(check(world, content, { type: 'studyScroll' })).toBe('SCROLL_SPENT');
      }
    }
    expect([...outcomes].sort()).toEqual(['awake', 'backlash']);
  });

  it('苗头每人每条路只记一次', () => {
    const { world, me } = ready();
    let seen = 0;
    for (let i = 0; i < 200; i += 1) {
      world.creatures[0].province = world.people[me.id].loc;
      const sim = new Sim(world, content);
      supernaturalMonth(sim);
      seen += sim.events.filter((event) => event.type === 'omen' && event.data.path === 'beast').length;
    }
    expect(seen).toBe(1);
  });
});
