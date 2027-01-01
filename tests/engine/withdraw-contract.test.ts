import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { check, execute, type Command } from '../../src/engine/commands';
import { netCoins, problems } from '../../src/engine/invariants';
import { ADULT, Sim } from '../../src/engine/sim';
import { createContract } from '../../src/engine/systems/contracts';
import { accept, contractsMonth } from '../../src/engine/systems/jobs';
import type { Contract, ContractGoal, Person, World } from '../../src/engine/types';
import { content, idleAll, must, newWorld, player } from './helpers';

interface Scene {
  world: World;
  issuer: string;
  province: string;
  otherSettlement: string;
  otherProvince: string;
  me: Person;
  deputy: Person;
  stranger: Person;
  actors: Person[];
}

function scene(seed = 'withdraw'): Scene {
  const world = newWorld(seed);
  idleAll(world);
  world.contracts = [];
  world.delegations = [];
  const me = player(world);
  Object.assign(world.player, { id: me.id, chosen: true });
  for (const office of world.offices) if (office.holder === me.id) office.holder = null;
  const office = world.offices.find((item) => item.holder !== null && item.holder !== me.id && world.people[item.holder]?.died === null);
  if (office === undefined) throw new Error('找不到可以交给主角的官职');
  office.holder = me.id;
  const issuerTown = world.settlements.find((item) => item.id === office.settlement)!;
  const otherTown = world.settlements.find((item) => item.province !== issuerTown.province)!;
  world.money.in += 1000;
  issuerTown.stock.coins += 1000;
  issuerTown.stock.food += 100;
  issuerTown.stock.materials += 100;
  const sim = new Sim(world, content);
  const actors = world.people.filter((person) => person.died === null && person.id !== me.id && person.captive === null
    && person.loc.startsWith('p') && sim.age(person) >= ADULT
    && !world.offices.some((item) => item.holder === person.id));
  if (actors.length < 2) throw new Error('找不到足够的成年人');
  const [deputy, stranger] = actors;
  for (const person of [me, deputy, stranger]) {
    person.loc = issuerTown.province;
    person.activity = null;
    person.captive = null;
  }
  return {
    world,
    issuer: issuerTown.id,
    province: issuerTown.province,
    otherSettlement: otherTown.id,
    otherProvince: otherTown.province,
    me,
    deputy,
    stranger,
    actors,
  };
}

const withdraw = (contract: string): Command => ({ type: 'withdrawContract', contract });

function create(world: World, issuer: string, goal: ContractGoal, reward = 3, months = 12, by: number | null = null): Contract {
  return createContract(new Sim(world, content), issuer, goal, reward, months, by);
}

const simple = (base: Scene): ContractGoal => ({ kind: 'courier', province: base.otherProvince });

const asPlayer = (world: World, id: number): World => {
  const next = structuredClone(world);
  next.player.id = id;
  return next;
};

function expectRejected(world: World, command: Command, code: string): void {
  const before = structuredClone(world);
  expect(check(world, content, command)).toBe(code);
  const result = execute(world, content, command);
  expect(result).toEqual({ ok: false, code });
  expect('events' in result).toBe(false);
  expect(world).toEqual(before);
}

function expectWithdrawn(world: World, issuer: string, contractId: string): World {
  const before = structuredClone(world);
  const target = before.contracts.find((item) => item.id === contractId);
  if (target === undefined) throw new Error('找不到要撤回的合约');
  const stockBefore = before.settlements.find((item) => item.id === issuer)!.stock;
  const result = execute(world, content, withdraw(contractId));
  if (!result.ok) throw new Error(result.code);
  const after = result.world;
  expect(world).toEqual(before);
  expect(after.contracts.some((item) => item.id === contractId)).toBe(false);
  expect(after.contracts).toHaveLength(before.contracts.length - 1);
  const ended = result.events.filter((event) => event.type === 'contract_ended');
  expect(ended).toHaveLength(1);
  expect(ended[0].data).toMatchObject({ contract: contractId, issuer, reason: 'withdrawn' });
  const stockAfter = after.settlements.find((item) => item.id === issuer)!.stock;
  expect(stockAfter.coins).toBe(stockBefore.coins + target.escrow);
  if (target.goal.kind === 'escort') {
    expect(stockAfter[target.goal.resource]).toBe(stockBefore[target.goal.resource] + target.goal.quantity);
  }
  expect(netCoins(after)).toBe(netCoins(before));
  expect(after.money).toEqual(before.money);
  expect(problems(after, content)).toEqual([]);
  return after;
}

describe('发布方撤回未接合约', () => {
  it('发布地现任主事可撤回：托管退回、旁单仍在、只有一条 contract_ended', () => {
    const base = scene();
    const target = create(base.world, base.issuer, simple(base));
    const sibling = create(base.world, base.issuer, simple(base));
    const after = expectWithdrawn(base.world, base.issuer, target.id);
    expect(after.contracts.some((item) => item.id === sibling.id)).toBe(true);
    expect(problems(base.world, content)).toEqual([]);
  });

  it('该地持有合约权限的有效受托者可撤回', () => {
    const base = scene();
    const target = create(base.world, base.issuer, simple(base));
    const delegated = must(base.world, { type: 'delegate', to: base.deputy.id, settlement: base.issuer, permissions: ['contract'], months: 6 });
    const asDeputy = asPlayer(delegated, base.deputy.id);
    expectWithdrawn(asDeputy, base.issuer, target.id);
  });

  it('错地的主事与别处授权都不能撤回，给 NO_AUTHORITY', () => {
    const base = scene();
    const otherGoal: ContractGoal = { kind: 'courier', province: base.province };
    const otherContract = create(base.world, base.otherSettlement, otherGoal);
    expectRejected(base.world, withdraw(otherContract.id), 'NO_AUTHORITY');

    const target = create(base.world, base.issuer, simple(base));
    const otherOffice = base.world.offices.find((item) => item.settlement !== base.issuer && item.holder !== null && item.holder !== base.me.id);
    if (otherOffice === undefined || otherOffice.holder === null) throw new Error('找不到别地的主事');
    const elsewhere = asPlayer(base.world, otherOffice.holder);
    const delegated = must(elsewhere, { type: 'delegate', to: base.stranger.id, settlement: otherOffice.settlement, permissions: ['contract'], months: 6 });
    const asStranger = asPlayer(delegated, base.stranger.id);
    expectRejected(asStranger, withdraw(target.id), 'NO_AUTHORITY');
  });

  it('只有调拨或看管权限的受托者不能撤回，给 NO_AUTHORITY', () => {
    const base = scene();
    const target = create(base.world, base.issuer, simple(base));
    const spend = must(base.world, { type: 'delegate', to: base.deputy.id, settlement: base.issuer, permissions: ['spend'], months: 6 });
    const both = must(spend, { type: 'delegate', to: base.stranger.id, settlement: base.issuer, permissions: ['command'], months: 6 });
    expectRejected(asPlayer(both, base.deputy.id), withdraw(target.id), 'NO_AUTHORITY');
    expectRejected(asPlayer(both, base.stranger.id), withdraw(target.id), 'NO_AUTHORITY');
  });

  it('撤权后与曾经发布的人都不能撤回，给 NO_AUTHORITY', () => {
    const revokedScene = scene();
    const revokedTarget = create(revokedScene.world, revokedScene.issuer, simple(revokedScene));
    const delegated = must(revokedScene.world, { type: 'delegate', to: revokedScene.deputy.id, settlement: revokedScene.issuer, permissions: ['contract'], months: 6 });
    const entry = delegated.delegations.find((item) => item.to === revokedScene.deputy.id && item.settlement === revokedScene.issuer)!;
    const revoked = must(delegated, { type: 'revoke', delegation: entry.id });
    expectRejected(asPlayer(revoked, revokedScene.deputy.id), withdraw(revokedTarget.id), 'NO_AUTHORITY');

    const formerScene = scene();
    const formerTarget = create(formerScene.world, formerScene.issuer, simple(formerScene), 3, 12, formerScene.me.id);
    const office = formerScene.world.offices.find((item) => item.settlement === formerScene.issuer)!;
    office.holder = formerScene.deputy.id;
    expectRejected(formerScene.world, withdraw(formerTarget.id), 'NO_AUTHORITY');
  });

  it('过期清理后与不存在的编号都给 CONTRACT_GONE，重放同样给 CONTRACT_GONE', () => {
    const expiredScene = scene();
    const expired = create(expiredScene.world, expiredScene.issuer, simple(expiredScene));
    const expiredEntry = expiredScene.world.contracts.find((item) => item.id === expired.id)!;
    expiredEntry.deadline = expiredScene.world.month - 1;
    contractsMonth(new Sim(expiredScene.world, content));
    expect(expiredScene.world.contracts.some((item) => item.id === expired.id)).toBe(false);
    expectRejected(expiredScene.world, withdraw(expired.id), 'CONTRACT_GONE');
    expectRejected(expiredScene.world, withdraw('o999999'), 'CONTRACT_GONE');

    const replayScene = scene();
    const target = create(replayScene.world, replayScene.issuer, simple(replayScene));
    const first = execute(replayScene.world, content, withdraw(target.id));
    if (!first.ok) throw new Error(first.code);
    expectRejected(first.world, withdraw(target.id), 'CONTRACT_GONE');
  });

  it('他人接走后撤回被拒，给 CONTRACT_TAKEN 且无副作用', () => {
    const base = scene();
    const target = create(base.world, base.issuer, simple(base));
    const taken = structuredClone(base.world);
    const entry = taken.contracts.find((item) => item.id === target.id)!;
    accept(new Sim(taken, content), taken.people[base.deputy.id], entry);
    expect(entry.taker).toBe(base.deputy.id);
    expectRejected(taken, withdraw(target.id), 'CONTRACT_TAKEN');
  });

  it('自己接下的合约不能撤回，给 CONTRACT_TAKEN', () => {
    const base = scene();
    const target = create(base.world, base.issuer, simple(base));
    const accepted = must(base.world, { type: 'acceptContract', contract: target.id });
    expect(accepted.contracts.find((item) => item.id === target.id)?.taker).toBe(base.me.id);
    expectRejected(accepted, withdraw(target.id), 'CONTRACT_TAKEN');
  });

  it('确认期间被他人接走，确认前的检查通过而确认时被拒，给 CONTRACT_TAKEN', () => {
    const base = scene();
    const target = create(base.world, base.issuer, simple(base));
    const command = withdraw(target.id);
    expect(check(base.world, content, command)).toBeNull();
    const taken = structuredClone(base.world);
    const entry = taken.contracts.find((item) => item.id === target.id)!;
    accept(new Sim(taken, content), taken.people[base.stranger.id], entry);
    expectRejected(taken, command, 'CONTRACT_TAKEN');
  });
});

describe('撤回未接合约的属性（fast-check）', () => {
  const base = scene('withdraw-prop');
  const actorA = base.actors[0];
  const actorB = base.actors[1];
  const otherTowns = base.world.settlements.filter((town) => town.id !== base.issuer);
  const pay = fc.integer({ min: 1, max: 20 });
  const months = fc.integer({ min: 1, max: 24 });
  const quantity = fc.integer({ min: 1, max: 50 });
  const resource = fc.constantFrom<'food' | 'materials'>('food', 'materials');
  const caseGen = fc.record({
    kind: fc.constantFrom('courier', 'patrol', 'deliver', 'escort', 'search', 'mediate', 'capture', 'infiltrate'),
    reward: pay,
    months,
    quantity,
    resource,
    pick: fc.integer({ min: 0, max: 5 }),
  });

  it('任一未接合约撤回后：托管全额退回、钱账不变、只记一条 contract_ended、旁单仍在且不变量成立', () => {
    fc.assert(fc.property(caseGen, ({ kind, reward, months: term, quantity: count, resource: good, pick }) => {
      const world = structuredClone(base.world);
      const sim = new Sim(world, content);
      const otherTown = otherTowns[pick % otherTowns.length];
      const goal: ContractGoal = kind === 'courier' ? { kind, province: otherTown.province }
        : kind === 'patrol' ? { kind, province: base.province }
        : kind === 'deliver' ? { kind, resource: good, quantity: count, from: otherTown.id, price: Math.max(1, Math.ceil(count / 6)), loaded: false }
        : kind === 'escort' ? { kind, to: otherTown.id, resource: good, quantity: count }
        : kind === 'search' ? { kind, person: actorA.id, by: actorB.id, seen: otherTown.province, found: false }
        : kind === 'mediate' ? { kind, a: actorA.id, b: actorB.id }
        : kind === 'capture' ? { kind, person: actorA.id, seen: otherTown.province }
        : { kind, settlement: otherTown.id, done: false };
      const target = createContract(sim, base.issuer, goal, reward, term);
      const sibling = createContract(sim, base.issuer, structuredClone(goal), reward, term);
      const targetEscrow = target.escrow;
      const siblingBefore = structuredClone(sibling);
      const before = structuredClone(world);
      const stockBefore = before.settlements.find((item) => item.id === base.issuer)!.stock;
      const result = execute(world, content, withdraw(target.id));
      if (!result.ok) throw new Error(result.code);
      const after = result.world;
      const stockAfter = after.settlements.find((item) => item.id === base.issuer)!.stock;

      expect(after.contracts.some((item) => item.id === target.id)).toBe(false);
      const remaining = after.contracts.find((item) => item.id === sibling.id);
      expect(remaining).toEqual(siblingBefore);
      expect(after.contracts).toHaveLength(before.contracts.length - 1);
      expect(stockAfter.coins).toBe(stockBefore.coins + targetEscrow);
      if (kind === 'deliver') expect(targetEscrow).toBe(reward + Math.max(1, Math.ceil(count / 6)));
      if (kind === 'escort') {
        expect(stockAfter[good]).toBe(stockBefore[good] + count);
        const other = good === 'food' ? 'materials' : 'food';
        expect(stockAfter[other]).toBe(stockBefore[other]);
      } else {
        expect(stockAfter.food).toBe(stockBefore.food);
        expect(stockAfter.materials).toBe(stockBefore.materials);
      }
      expect(netCoins(after)).toBe(netCoins(before));
      expect(after.money).toEqual(before.money);
      const ended = result.events.filter((event) => event.type === 'contract_ended');
      expect(ended).toHaveLength(1);
      expect(ended[0].data).toMatchObject({ contract: target.id, issuer: base.issuer, reason: 'withdrawn' });
      expect(ended[0].who).toEqual([]);
      expect(problems(after, content)).toEqual([]);
    }), { numRuns: 80, seed: 20270101 });
  });
});
