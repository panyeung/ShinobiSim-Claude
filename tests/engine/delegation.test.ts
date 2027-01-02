import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { check, execute, type Command } from '../../src/engine/commands';
import { problems } from '../../src/engine/invariants';
import { ADULT, Sim } from '../../src/engine/sim';
import { resolveDeaths } from '../../src/engine/systems/death';
import { OFFICE } from '../../src/engine/systems/office';
import { politicsMonth } from '../../src/engine/systems/politics';
import type { Permission, Person, World } from '../../src/engine/types';
import { worldSchema } from '../../src/store/schema';
import { content, must, newWorld } from './helpers';

const ALL: Permission[] = ['spend', 'contract', 'command'];

const sound = (world: World): void => {
  expect(problems(world, content)).toEqual([]);
  expect(worldSchema.safeParse(world).success).toBe(true);
};

/** 第一位主事是受控角色，另找几位在世、成年、没有官职、可以行动的成年人。 */
function town(seed = 'delegation'): { world: World; settlement: string; actor: Person; others: Person[] } {
  const world = newWorld(seed);
  const sim = new Sim(world, content);
  const office = world.offices.find((item) => item.holder !== null && sim.person(item.holder).activity === null);
  if (office === undefined || office.holder === null) throw new Error('找不到合适的官职');
  const actor = world.people[office.holder];
  world.player.id = actor.id;
  for (const person of world.people) person.temper.ambition = 0;
  const others = world.people.filter((person) => person.died === null && person.id !== actor.id && person.captive === null && !person.loc.startsWith('e')
    && sim.age(person) >= ADULT && !world.offices.some((item) => item.holder === person.id));
  return { world, settlement: office.settlement, actor, others };
}

const grant = (world: World, settlement: string, to: number, permissions: Permission[], months: number) =>
  execute(world, content, { type: 'delegate', to, settlement, permissions, months });
type Delegate = Extract<Command, { type: 'delegate' }>;
const delegateCommand = (to: number, settlement: string, permissions: Permission[] = ['spend'], months = 6): Delegate =>
  ({ type: 'delegate', to, settlement, permissions, months });

describe('委托官职权限', () => {
  it('主事委托在世成年人：落库排序去重，到期为当月加月数', () => {
    const { world, settlement, actor, others } = town();
    const deputy = others[0];
    const result = grant(world, settlement, deputy.id, ['spend', 'contract'], 12);
    if (!result.ok) throw new Error(result.code);
    expect(result.world.delegations).toEqual([
      { id: expect.stringMatching(/^d\d+$/), settlement, from: actor.id, to: deputy.id, permissions: ['contract', 'spend'], until: world.month + 12 },
    ]);
    expect(result.events.map((event) => event.type)).toContain('delegated');
    sound(result.world);
  });

  it('落库时权限排序并去重，事件同源，不动调用方传入的数组', () => {
    const sorted = town();
    const orderInput: Permission[] = ['spend', 'command', 'contract'];
    const order = grant(sorted.world, sorted.settlement, sorted.others[0].id, orderInput, 6);
    if (!order.ok) throw new Error(order.code);
    expect(order.world.delegations[0].permissions).toEqual(['command', 'contract', 'spend']);
    expect(order.events.filter((event) => event.type === 'delegated').at(-1)?.data.permissions).toEqual(['command', 'contract', 'spend']);
    expect(orderInput).toEqual(['spend', 'command', 'contract']);

    const repeated = town();
    const duplicateInput: Permission[] = ['spend', 'spend'];
    const duplicate = grant(repeated.world, repeated.settlement, repeated.others[0].id, duplicateInput, 6);
    if (!duplicate.ok) throw new Error(duplicate.code);
    expect(duplicate.world.delegations[0].permissions).toEqual(['spend']);
    expect(duplicate.events.filter((event) => event.type === 'delegated').at(-1)?.data.permissions).toEqual(['spend']);
    expect(duplicateInput).toEqual(['spend', 'spend']);
  });

  it('只有该定居点现任主事能委托，其他人给 NO_AUTHORITY', () => {
    const { world, settlement, actor, others } = town();
    const otherSettlement = world.settlements.find((item) => item.id !== settlement)!.id;
    const command = delegateCommand(others[0].id, settlement);
    const stranger = structuredClone(world);
    stranger.player.id = others[0].id;
    expect(check(stranger, content, command)).toBe('NO_AUTHORITY');
    expect(check(world, content, { ...command, settlement: otherSettlement })).toBe('NO_AUTHORITY');
    expect(check(world, content, command)).toBeNull();
    expect(actor.id).toBe(world.player.id);
  });

  it('受托人必须是另一名在世成年人', () => {
    const { world, settlement, actor, others } = town();
    const deputy = others[0];
    const command = delegateCommand(deputy.id, settlement);
    expect(check(world, content, { ...command, to: actor.id })).toBe('CHARACTER_UNAVAILABLE');
    expect(check(world, content, { ...command, to: 999_999 })).toBe('CHARACTER_UNAVAILABLE');
    const dead = structuredClone(world);
    dead.people[deputy.id].died = dead.month;
    expect(check(dead, content, command)).toBe('CHARACTER_UNAVAILABLE');
    const child = structuredClone(world);
    child.people[deputy.id].born = child.month - ADULT + 1;
    expect(check(child, content, command)).toBe('CHARACTER_UNAVAILABLE');
    expect(check(world, content, command)).toBeNull();
  });

  it('权限不能为空，月数只收 1 到 60 的整数', () => {
    const { world, settlement, others } = town();
    const command = delegateCommand(others[0].id, settlement, ['spend'], 12);
    expect(check(world, content, { ...command, permissions: [] })).toBe('INVALID_VALUE');
    expect(check(world, content, { ...command, months: 0 })).toBe('INVALID_VALUE');
    expect(check(world, content, { ...command, months: 61 })).toBe('INVALID_VALUE');
    expect(check(world, content, { ...command, months: 1.5 })).toBe('INVALID_VALUE');
    expect(check(world, content, { ...command, months: 1 })).toBeNull();
    expect(check(world, content, { ...command, months: 60 })).toBeNull();
  });

  it('同一受托人同一定居点只允许一条，不同受托人各有一条', () => {
    const { world, settlement, others } = town();
    const first = grant(world, settlement, others[0].id, ['spend'], 6);
    if (!first.ok) throw new Error(first.code);
    expect(check(first.world, content, { type: 'delegate', to: others[0].id, settlement, permissions: ['contract'], months: 3 })).toBe('DELEGATION_EXISTS');
    const second = grant(first.world, settlement, others[1].id, ['contract'], 3);
    if (!second.ok) throw new Error(second.code);
    expect(second.world.delegations).toHaveLength(2);
  });

  it('全局最多 32 条委托', () => {
    const { world, settlement, actor, others } = town();
    const otherSettlement = world.settlements.find((item) => item.id !== settlement)!.id;
    const target = others[0];
    const statement = (id: string, at: string, to: number) => ({ id, settlement: at, from: actor.id, to, permissions: ['spend'] as Permission[], until: world.month + 12 });
    const seeded = structuredClone(world);
    seeded.delegations = others.slice(1, 32).map((person) => statement(`d-seed-${person.id}`, settlement, person.id));
    expect(seeded.delegations).toHaveLength(31);
    expect(check(seeded, content, { type: 'delegate', to: target.id, settlement, permissions: ['spend'], months: 6 })).toBeNull();
    const full = structuredClone(seeded);
    full.delegations.push(statement('d-extra', otherSettlement, others[1].id));
    expect(full.delegations).toHaveLength(32);
    expect(check(full, content, { type: 'delegate', to: target.id, settlement, permissions: ['spend'], months: 6 })).toBe('DELEGATION_EXISTS');
    const allowed = grant(seeded, settlement, target.id, ['spend'], 6);
    if (!allowed.ok) throw new Error(allowed.code);
    expect(allowed.world.delegations).toHaveLength(32);
  });

  it('can() 只认官职与委托表，check() 无权给 NO_AUTHORITY', () => {
    const { world, settlement, actor, others } = town();
    const [deputy, stranger, commander] = others;
    const otherSettlement = world.settlements.find((item) => item.id !== settlement)!.id;
    const province = world.settlements.find((item) => item.id === settlement)!.province;
    const otherProvince = world.settlements.find((item) => item.id === otherSettlement)!.province;
    const granted = grant(world, settlement, deputy.id, ['spend'], 6);
    if (!granted.ok) throw new Error(granted.code);
    const armed = grant(granted.world, settlement, commander.id, ['command'], 6);
    if (!armed.ok) throw new Error(armed.code);
    const sim = new Sim(armed.world, content);
    for (const permission of ALL) {
      expect(sim.can(actor, permission, settlement)).toBe(true);
      expect(sim.can(actor, permission, otherSettlement)).toBe(false);
      expect(sim.can(stranger, permission, settlement)).toBe(false);
    }
    expect(sim.can(deputy, 'spend', settlement)).toBe(true);
    expect(sim.can(deputy, 'contract', settlement)).toBe(false);
    expect(sim.can(deputy, 'command', settlement)).toBe(false);
    expect(sim.can(deputy, 'spend', otherSettlement)).toBe(false);
    expect(sim.canCommand(deputy, province)).toBe(false);
    expect(sim.can(commander, 'command', settlement)).toBe(true);
    expect(sim.can(commander, 'spend', settlement)).toBe(false);
    expect(sim.canCommand(commander, province)).toBe(true);

    const asDeputy = structuredClone(armed.world);
    asDeputy.player.id = deputy.id;
    expect(check(asDeputy, content, { type: 'transfer', from: settlement, to: otherSettlement, resource: 'coins', amount: 1 })).not.toBe('NO_AUTHORITY');
    expect(check(asDeputy, content, { type: 'createContract', settlement, goal: { kind: 'courier', province: otherProvince }, reward: 1, months: 1 })).toBe('NO_AUTHORITY');
    const asStranger = structuredClone(armed.world);
    asStranger.player.id = stranger.id;
    expect(check(asStranger, content, { type: 'transfer', from: settlement, to: otherSettlement, resource: 'coins', amount: 1 })).toBe('NO_AUTHORITY');
    expect(check(asStranger, content, { type: 'createContract', settlement, goal: { kind: 'courier', province: otherProvince }, reward: 1, months: 1 })).toBe('NO_AUTHORITY');
  });

  it('委托人可以收回，其他人不能收回', () => {
    const { world, settlement, others } = town();
    const [deputy] = others;
    const granted = grant(world, settlement, deputy.id, ['spend'], 6);
    if (!granted.ok) throw new Error(granted.code);
    const [entry] = granted.world.delegations;
    const asDeputy = structuredClone(granted.world);
    asDeputy.player.id = deputy.id;
    expect(check(asDeputy, content, { type: 'revoke', delegation: entry.id })).toBe('NO_AUTHORITY');
    expect(check(granted.world, content, { type: 'revoke', delegation: 'd-missing' })).toBe('NO_AUTHORITY');
    const revoked = execute(granted.world, content, { type: 'revoke', delegation: entry.id });
    if (!revoked.ok) throw new Error(revoked.code);
    expect(revoked.world.delegations).toEqual([]);
    expect(new Sim(revoked.world, content).can(deputy, 'spend', settlement)).toBe(false);
    expect(check(revoked.world, content, { type: 'revoke', delegation: entry.id })).toBe('NO_AUTHORITY');
    sound(revoked.world);
  });

  it('到期月仍有效，次月政务时消除', () => {
    const { world, settlement, others } = town();
    const [deputy] = others;
    const granted = grant(world, settlement, deputy.id, ['spend'], 3);
    if (!granted.ok) throw new Error(granted.code);
    const next = granted.world;
    const start = next.month;
    const until = start + 3;
    for (let month = start + 1; month <= until; month += 1) {
      next.month = month;
      politicsMonth(new Sim(next, content));
      expect(next.delegations).toHaveLength(1);
      expect(next.delegations[0].until).toBe(until);
      expect(new Sim(next, content).can(deputy, 'spend', settlement)).toBe(true);
    }
    next.month = until + 1;
    politicsMonth(new Sim(next, content));
    expect(next.delegations).toEqual([]);
    expect(new Sim(next, content).can(deputy, 'spend', settlement)).toBe(false);
  });

  it('主事辞职后委托随手清除', () => {
    const { world, settlement, others } = town();
    const granted = grant(world, settlement, others[0].id, ['spend'], 12);
    if (!granted.ok) throw new Error(granted.code);
    const resigned = must(granted.world, { type: 'resign' });
    expect(resigned.delegations).toEqual([]);
    expect(resigned.offices.find((item) => item.settlement === settlement)!.holder).toBeNull();
    sound(resigned);
  });

  it('主事被取代后其委托清除', () => {
    const { world, settlement, actor, others } = town();
    const deputy = others[0];
    const granted = grant(world, settlement, deputy.id, ['spend'], 12);
    if (!granted.ok) throw new Error(granted.code);
    const sim = new Sim(granted.world, content);
    const province = granted.world.settlements.find((item) => item.id === settlement)!.province;
    const rival = others.find((person) => person.id !== deputy.id && person.loc === province && person.captive === null && sim.age(person) >= ADULT)!;
    const target = granted.world.people[rival.id];
    const holder = granted.world.people[actor.id];
    target.skills.administration = 9000;
    target.renown = 1000;
    holder.skills.administration = 0;
    holder.renown = 0;
    for (const other of granted.world.people) {
      const friend = other.id !== target.id && other.loc === province && other.died === null && sim.age(other) >= ADULT;
      sim.relate(other.id, target.id, { trust: friend ? 20000 : -20000, affection: friend ? 1000 : -20000 });
    }
    expect(target.skills.administration).toBeGreaterThanOrEqual(OFFICE.skill);
    granted.world.player.id = target.id;
    const taken = must(granted.world, { type: 'seekOffice', settlement });
    expect(taken.offices.find((item) => item.settlement === settlement)!.holder).toBe(target.id);
    expect(taken.delegations).toEqual([]);
    sound(taken);
  });

  it('主事身故或受托人身故，委托立即删除', () => {
    const first = town();
    const one = grant(first.world, first.settlement, first.others[0].id, ['spend'], 12);
    if (!one.ok) throw new Error(one.code);
    resolveDeaths(new Sim(one.world, content), [{ person: one.world.people[first.actor.id], cause: 'age' }]);
    expect(one.world.delegations).toEqual([]);
    expect(one.world.offices.find((item) => item.settlement === first.settlement)!.holder).toBeNull();
    sound(one.world);

    const second = town();
    const deputy = second.others[0];
    const two = grant(second.world, second.settlement, deputy.id, ['spend'], 12);
    if (!two.ok) throw new Error(two.code);
    resolveDeaths(new Sim(two.world, content), [{ person: two.world.people[deputy.id], cause: 'age' }]);
    expect(two.world.delegations).toEqual([]);
    expect(two.world.offices.find((item) => item.settlement === second.settlement)!.holder).toBe(second.actor.id);
    sound(two.world);
  });
});

describe('委托不变式（属性测试）', () => {
  const base = town('delegation-prop');
  const [deputy, second, third, stranger] = base.others;
  const otherSettlement = base.world.settlements.find((item) => item.id !== base.settlement)!.id;

  const expiryCase = fc.record({
    months: fc.integer({ min: 1, max: 60 }),
    kind: fc.constantFrom('before' as const, 'at' as const, 'after' as const, 'any' as const),
    k: fc.integer({ min: 0, max: 62 }),
  }).map(({ months, kind, k }) => ({
    months,
    k: kind === 'before' ? Math.max(0, months - 1) : kind === 'at' ? months : kind === 'after' ? months + 1 : k,
  }));

  it('任意月数与推进月数下，条目只在 until 之后的下一个月消失', () => {
    fc.assert(fc.property(expiryCase, ({ months, k }) => {
      const world = structuredClone(base.world);
      const start = world.month;
      const granted = grant(world, base.settlement, deputy.id, ['spend'], months);
      if (!granted.ok) throw new Error(granted.code);
      const next = granted.world;
      for (let step = 1; step <= k; step += 1) {
        next.month = start + step;
        politicsMonth(new Sim(next, content));
      }
      const sim = new Sim(next, content);
      const live = () => sim.can(next.people[deputy.id], 'spend', base.settlement);
      if (k <= months) {
        expect(next.delegations).toHaveLength(1);
        expect(next.delegations[0]).toMatchObject({ from: base.actor.id, to: deputy.id, settlement: base.settlement, permissions: ['spend'], until: start + months });
        expect(live()).toBe(true);
      } else {
        expect(next.delegations).toEqual([]);
        expect(live()).toBe(false);
      }
    }), { numRuns: 100, seed: 20261231 });
  });

  const permissionSubset = fc.array(fc.constantFrom<Permission>(...ALL), { minLength: 1, maxLength: 5 });
  const grantOps = fc.uniqueArray(fc.integer({ min: 0, max: 2 }), { minLength: 1, maxLength: 3 }).chain((targets) =>
    fc.array(fc.record({ permissions: permissionSubset, months: fc.integer({ min: 1, max: 60 }) }), { minLength: targets.length, maxLength: targets.length })
      .map((items) => targets.map((to, index) => ({ to, permissions: items[index].permissions, months: items[index].months }))));

  it('任意权限子集序列下 can() 与委托表一致，不会越权', () => {
    fc.assert(fc.property(grantOps, (ops) => {
      const people = [base.actor, deputy, second, third, stranger];
      let state = structuredClone(base.world);
      for (const op of ops) {
        const to = [deputy, second, third][op.to];
        const input = [...op.permissions];
        const granted = grant(state, base.settlement, to.id, op.permissions, op.months);
        if (!granted.ok) throw new Error(granted.code);
        expect(op.permissions).toEqual(input);
        state = granted.world;
        const sim = new Sim(state, content);
        for (const person of people) {
          for (const settlement of [base.settlement, otherSettlement]) {
            for (const permission of ALL) {
              const holds = state.offices.some((item) => item.settlement === settlement && item.holder === person.id);
              const delegated = state.delegations.some((item) => item.to === person.id && item.settlement === settlement && item.permissions.includes(permission));
              expect(sim.can(person, permission, settlement), `${permission}@${settlement}/${person.id}`).toBe(holds || delegated);
            }
          }
        }
        const entry = state.delegations.find((item) => item.to === to.id && item.settlement === base.settlement)!;
        const expected = [...new Set(op.permissions)].sort();
        expect(entry.permissions).toEqual(expected);
        expect(granted.events.filter((event) => event.type === 'delegated').at(-1)?.data.permissions).toEqual(expected);
        expect(entry.until).toBe(state.month + op.months);
      }
    }), { numRuns: 100, seed: 20261231 });
  });
});
