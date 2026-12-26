import { describe, expect, it } from 'vitest';
import { check, execute } from '../../src/engine/commands';
import { problems } from '../../src/engine/invariants';
import { createContent } from '../../src/engine/registry';
import { Sim } from '../../src/engine/sim';
import { pactProblem, pactsMonth } from '../../src/engine/systems/pacts';
import { supernaturalMonth } from '../../src/engine/systems/supernatural';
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
  it('异兽肯来找身在当地的人，无权的人自己每月出 1 文，付不起算失约', () => {
    const { world, me, town, creature } = ready();
    supernaturalMonth(new Sim(world, content));
    expect(creature.goal).toBe('seek_pact');
    const offer = { type: 'offerPact', kind: 'beast_bond', patron: creature.id, settlement: town.id } as const;
    const done = execute(world, content, offer);
    expect(done.ok).toBe(true);
    if (!done.ok) return;
    const after = done.world;
    expect(after.pacts.find((item) => item.partner === me.id)).toMatchObject({ own: true });
    const food = after.settlements.find((item) => item.id === town.id)!.stock.food;
    pactsMonth(new Sim(after, content));
    expect(after.people[me.id].coins).toBe(29);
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
