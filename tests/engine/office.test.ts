import { describe, expect, it } from 'vitest';
import { advanceMonth } from '../../src/engine/advance';
import { check, execute } from '../../src/engine/commands';
import { problems } from '../../src/engine/invariants';
import { ADULT, Sim } from '../../src/engine/sim';
import { bidsMonth, incumbentScore, OFFICE, officeScore, supportersOf } from '../../src/engine/systems/office';
import type { Person, World } from '../../src/engine/types';
import { worldSchema } from '../../src/store/schema';
import { upgrade } from '../../src/store/upgrade';
import { content, newWorld } from './helpers';

/** 第一个定居点、它的主事、同省一个没有职务的成年人（受控角色），和同省的另外几个成年人。 */
function town(): { world: World; settlement: string; holder: Person; me: Person; others: Person[] } {
  const world = newWorld('office');
  const sim = new Sim(world, content);
  const settlement = world.settlements[0];
  const holder = world.people[world.offices.find((item) => item.settlement === settlement.id)!.holder!];
  const locals = sim.living.filter((person) => person.loc === settlement.province && sim.age(person) >= ADULT && !world.offices.some((item) => item.holder === person.id));
  const [me, ...others] = locals;
  for (const person of world.people) person.temper.ambition = 0;
  world.player.id = me.id;
  return { world, settlement: settlement.id, holder, me, others };
}
function back(world: World, person: Person, others: Person[], count: number): void {
  const sim = new Sim(world, content);
  const friends = new Set(others.slice(0, count).map((other) => other.id));
  for (const other of world.people) sim.relate(other.id, person.id, { trust: friends.has(other.id) ? 20000 : -20000, affection: friends.has(other.id) ? 1000 : -20000 });
}
function able(person: Person, administration: number): void {
  person.skills.administration = administration;
  person.renown = OFFICE.renown;
}
const seat = (world: World, settlement: string) => world.offices.find((item) => item.settlement === settlement)!;

describe('自荐主事', () => {
  it('门槛缺一样就说缺什么', () => {
    const { world, settlement, me, others } = town();
    const command = { type: 'seekOffice', settlement } as const;
    able(me, OFFICE.skill - 1);
    back(world, me, others, OFFICE.supporters);
    expect(check(world, content, command)).toBe('SKILL_TOO_LOW');
    able(me, OFFICE.skill);
    me.renown = OFFICE.renown - 1;
    expect(check(world, content, command)).toBe('OFFICE_RENOWN');
    me.renown = OFFICE.renown;
    back(world, me, others, OFFICE.supporters - 1);
    expect(check(world, content, command)).toBe('OFFICE_SUPPORT');
    back(world, me, others, OFFICE.supporters);
    expect(check(world, content, command)).toBeNull();
    expect(supportersOf(new Sim(world, content), me, me.loc).length).toBeGreaterThanOrEqual(OFFICE.supporters);
  });

  it('评分高过现任就接任，现任十二个月内不能再争', () => {
    const { world, settlement, holder, me, others } = town();
    able(me, 5000);
    holder.skills.administration = 100;
    back(world, me, others, OFFICE.supporters);
    const outcome = execute(world, content, { type: 'seekOffice', settlement });
    if (!outcome.ok) throw new Error(outcome.code);
    expect(seat(outcome.world, settlement).holder).toBe(me.id);
    expect(outcome.events.map((event) => event.type)).toContain('office_taken');
    expect(outcome.world.bidCooldown[holder.id]).toBe(world.month + OFFICE.cooldown);
    expect(problems(outcome.world, content)).toEqual([]);
    worldSchema.parse(outcome.world);
  });

  it('不够分就落选，之后要等', () => {
    const { world, settlement, holder, me, others } = town();
    able(me, OFFICE.skill);
    holder.skills.administration = 9000;
    back(world, me, others, OFFICE.supporters);
    const outcome = execute(world, content, { type: 'seekOffice', settlement });
    if (!outcome.ok) throw new Error(outcome.code);
    expect(seat(outcome.world, settlement).holder).toBe(holder.id);
    expect(check(outcome.world, content, { type: 'seekOffice', settlement })).toBe('OFFICE_COOLDOWN');
  });
});

describe('旁人来争', () => {
  /** 受控角色当主事，一个有野心的旁人稳胜。 */
  function contested(): { world: World; settlement: string; me: Person; rival: Person } {
    const { world, settlement, holder, me, others } = town();
    seat(world, settlement).holder = me.id;
    holder.skills.administration = 0;
    const rival = others[0];
    rival.temper.ambition = 9000;
    able(rival, 8000);
    back(world, rival, [...others.slice(1), holder], OFFICE.supporters);
    return { world, settlement, me, rival };
  }

  it('先提醒，满六个月之前不会取代受控角色', () => {
    const { world, settlement, me, rival } = contested();
    for (let month = 0; month < OFFICE.warning; month += 1) {
      const sim = new Sim(world, content);
      for (let i = 0; i < 500; i += 1) bidsMonth(sim);
      expect(seat(world, settlement).holder).toBe(me.id);
      world.month += 1;
    }
    expect(seat(world, settlement).threat).toBe(world.month - OFFICE.warning);
    const sim = new Sim(world, content);
    for (let i = 0; i < 2000 && seat(world, settlement).holder === me.id; i += 1) bidsMonth(sim);
    expect(seat(world, settlement).holder).toBe(rival.id);
    expect(seat(world, settlement).threat).toBeUndefined();
    expect(world.bidCooldown[me.id]).toBe(world.month + OFFICE.cooldown);
  });

  it('提醒那个月推进会停下', () => {
    const { world } = contested();
    expect(advanceMonth(world, content).reasons).toContain('choice');
  });

  it('对方落后下去，提醒撤掉', () => {
    const { world, settlement, rival } = contested();
    bidsMonth(new Sim(world, content));
    expect(seat(world, settlement).threat).toBeDefined();
    rival.temper.ambition = 0;
    bidsMonth(new Sim(world, content));
    expect(seat(world, settlement).threat).toBeUndefined();
  });

  it('旁人之间按同样的规则', () => {
    const { world, settlement, holder, others } = town();
    const rival = others[0];
    rival.temper.ambition = 9000;
    able(rival, 8000);
    back(world, rival, others.slice(1), OFFICE.supporters);
    const sim = new Sim(world, content);
    expect(officeScore(sim, rival, settlement)).toBeGreaterThan(incumbentScore(sim, holder, settlement));
    for (let i = 0; i < 2000 && seat(world, settlement).holder === holder.id; i += 1) bidsMonth(sim);
    expect(seat(world, settlement).holder).toBe(rival.id);
  });
});

it('旧存档补上空的冷却表', () => {
  const world = newWorld('office-old');
  const old = { ...structuredClone(world), engine: '1.21.0' } as Partial<World>;
  delete old.bidCooldown;
  expect(upgrade(old as World).bidCooldown).toEqual({});
});
