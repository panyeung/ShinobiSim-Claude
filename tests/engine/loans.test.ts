import { describe, expect, it } from 'vitest';
import { netCoins, problems } from '../../src/engine/invariants';
import { Sim } from '../../src/engine/sim';
import { borrow, cover, loanProblem, loansMonth, loansOf, rateFor } from '../../src/engine/systems/loans';
import type { Account, World } from '../../src/engine/types';
import { codeOf, content, must, newWorld, player, run } from './helpers';

const quarters = (world: World, count: number): void => {
  for (let i = 0; i < count; i += 1) { world.month += 3 - (world.month % 3); loansMonth(new Sim(world, content)); }
};
const setup = (): { world: World; sim: Sim; home: Account; other: Account } => {
  const world = newWorld('loans');
  return { world, sim: new Sim(world, content), home: { kind: 'nation', id: world.nations[0].id }, other: { kind: 'nation', id: world.nations[1].id } };
};

describe('借贷', () => {
  it('向大名借的钱算进账，按季付息还本直到还清', () => {
    const { world, sim, home } = setup();
    const base = netCoins(world);
    borrow(sim, home, { kind: 'daimyo' }, 30);
    expect(world.nations[0].purse.coins).toBe(70);
    expect(netCoins(world)).toBe(base);
    quarters(world, 12);
    expect(loansOf(new Sim(world, content))).toEqual([]);
    expect(netCoins(world)).toBe(base);
    expect(problems(world, content)).toEqual([]);
  });

  it('打仗、旧账和赖账抬高利率，抵押压低利率', () => {
    const { world, sim, home } = setup();
    const plain = rateFor(sim, home, { kind: 'merchant' }, 10);
    expect(rateFor(sim, home, { kind: 'merchant' }, 10, 'favor')).toBeLessThan(plain);
    world.defaulters = [`nation:${home.id}`];
    expect(rateFor(sim, home, { kind: 'merchant' }, 10)).toBeGreaterThan(plain);
  });

  it('连着付不出利息算赖账，押给债主国的地被收走', () => {
    const { world, sim, home, other } = setup();
    world.nations[1].purse.coins = 100;
    const [from, to] = [world.nations[0], world.nations[1]];
    const size = from.members.length;
    expect(loanProblem(sim, home, other as never, 30, 'land')).toBeNull();
    borrow(sim, home, other as never, 30, 'land');
    const land = loansOf(sim)[0].land!;
    for (let i = 0; i < 4; i += 1) { from.purse.coins = 0; quarters(world, 1); }
    expect(from.members.length).toBe(size - 1);
    expect(to.members).toContain(land);
    expect(world.defaulters).toContain(`nation:${from.id}`);
    expect(loansOf(sim)).toEqual([]);
  });

  it('旁人管的库缺钱时自己找最便宜的债主', () => {
    const { world, sim, home } = setup();
    world.nations[0].purse.coins = 0;
    expect(cover(sim, home, 5)).toBe(true);
    expect(world.nations[0].purse.coins).toBeGreaterThan(0);
  });

  it('个人能借能放，别人的账动不了', () => {
    const world = newWorld('loans');
    const someone = world.people.find((person) => person.died === null && world.month - person.born > 240
      && world.nations.every((nation) => nation.ruler !== person.id) && world.offices.every((office) => office.holder !== person.id))!;
    let at = must(world, { type: 'selectStart', person: someone.id });
    const nation: Account = { kind: 'nation', id: at.nations[0].id };
    expect(codeOf(at, { type: 'borrow', account: nation, lender: { kind: 'daimyo' }, amount: 10 })).toBe('NO_AUTHORITY');
    at = must(at, { type: 'borrow', account: { kind: 'person', id: String(someone.id) }, lender: { kind: 'merchant' }, amount: 30 });
    expect(player(at).coins).toBeGreaterThanOrEqual(30);
    const loan = loansOf(new Sim(at, content))[0];
    at = must(at, { type: 'repay', loan: loan.id, amount: loan.owed });
    player(at).coins = 40;
    at.money.in += 40;
    at = must(at, { type: 'lend', account: nation, amount: 10 });
    expect(loansOf(new Sim(at, content))[0].lender).toEqual({ kind: 'person', id: String(someone.id) });
  });

  it('推演三十年，账目对得上，欠账不越积越多', () => {
    const world = run(newWorld('loans-long'), 360);
    expect(problems(world, content)).toEqual([]);
    expect((world.loans ?? []).length).toBeLessThan(32);
  });
});
