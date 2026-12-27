import { describe, expect, it } from 'vitest';
import { netCoins, problems } from '../../src/engine/invariants';
import { Sim } from '../../src/engine/sim';
import { membersOf } from '../../src/engine/systems/clan';
import { shift, tieOf } from '../../src/engine/systems/estate';
import { borrow, clanAsk, lenders, loanProblem, loansMonth, loansOf } from '../../src/engine/systems/loans';
import type { Account } from '../../src/engine/types';
import { content, newWorld } from './helpers';

const setup = () => {
  const world = newWorld('clan-loans');
  const sim = new Sim(world, content);
  const [a, b] = world.clans;
  a.purse!.coins = 0;
  b.purse!.coins = 50;
  world.money.in += 50;
  const member = membersOf(sim, b.id).find((person) => person.id !== b.leader)!;
  const self: Account = { kind: 'person', id: String(member.id) };
  return { world, sim, a, b, member, self };
};

describe('族库借贷', () => {
  it('族人经族长点头从本家族库借，钱只是换手', () => {
    const { world, sim, b, self } = setup();
    const base = netCoins(world);
    expect(lenders(sim, self, 10)).toContainEqual({ kind: 'clan', id: b.id });
    expect(loanProblem(sim, self, { kind: 'clan', id: b.id }, 10)).toBeNull();
    borrow(sim, self, { kind: 'clan', id: b.id }, 10);
    expect(b.purse!.coins).toBe(40);
    expect(netCoins(world)).toBe(base);
    expect(problems(world, content)).toEqual([]);
  });

  it('族库只向交好的家族借，赖账伤两家交情', () => {
    const { world, sim, a, b } = setup();
    const own: Account = { kind: 'clan', id: a.id };
    expect(lenders(sim, own, 10)).toEqual([]);
    expect(loanProblem(sim, own, { kind: 'merchant' }, 10)).toBe('INVALID_VALUE');
    shift(sim, a.id, b.id, 40);
    borrow(sim, own, { kind: 'clan', id: b.id }, 10);
    const before = tieOf(sim, a.id, b.id);
    for (let i = 0; i < 4; i += 1) { a.purse!.coins = 0; world.month += 3 - (world.month % 3); loansMonth(new Sim(world, content)); }
    expect(tieOf(sim, a.id, b.id)).toBeLessThan(before);
  });

  it('受控角色当族长时，族人开口要等本人批', () => {
    const { world, sim, b, member, self } = setup();
    world.player.id = b.leader;
    member.coins = 0;
    expect(loanProblem(sim, self, { kind: 'clan', id: b.id }, 10)).toBe('CLAN_LOAN_REFUSED');
    world.month = 18;
    loansMonth(sim);
    expect(loansOf(sim)).toEqual([]);
    expect(clanAsk(sim, sim.person(b.leader!))).not.toBeNull();
  });
});
