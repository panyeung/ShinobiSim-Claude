import { describe, expect, it } from 'vitest';
import { Sim } from '../../src/engine/sim';
import { squadMonth } from '../../src/engine/systems/squad-month';
import { addMedic, joinSquad, squadJoined, squadLedBy } from '../../src/engine/systems/squad';
import { finishWork, patrolForecast, patrolRisk } from '../../src/engine/systems/jobs';
import { completeContract, createContract } from '../../src/engine/systems/contracts';
import { upgrade } from '../../src/store/upgrade';
import type { Person, World } from '../../src/engine/types';
import { codeOf, content, idleAll, must, newWorld, player, run } from './helpers';

/** 主角当上中忍队长，同省配两名十五岁的下忍。 */
function setup(): { world: World; me: Person; youths: Person[] } {
  const world = newWorld('squad');
  idleAll(world);
  const me = player(world);
  me.ninja = 2;
  me.born = world.month - 300;
  const youths = world.people.filter((person) => person.died === null && person.id !== me.id).slice(0, 2);
  for (const person of youths) Object.assign(person, { loc: me.loc, born: world.month - 180, ninja: 1, captive: null });
  return { world, me, youths };
}

describe('小队与师徒', () => {
  it('中忍带两人，第三个收不下；队内授课免费', () => {
    const { world, youths } = setup();
    let next = must(world, { type: 'squadInvite', target: youths[0].id });
    next = must(next, { type: 'squadInvite', target: youths[1].id });
    expect(squadLedBy(new Sim(next, content), next.player.id!)!.members).toHaveLength(2);
    const third = next.people.find((person) => person.died === null && person.id !== next.player.id && !youths.some((item) => item.id === person.id))!;
    Object.assign(third, { loc: player(next).loc, born: next.month - 180, ninja: 1, captive: null, activity: null });
    expect(codeOf(next, { type: 'squadInvite', target: third.id })).toBe('SQUAD_FULL');
  });

  it('带队合练后信任上涨', () => {
    const { world, youths } = setup();
    const next = must(must(world, { type: 'squadInvite', target: youths[0].id }), { type: 'squadDrill', skill: 'taijutsu' });
    const me = next.player.id!;
    const before = next.relations[`${youths[0].id}>${me}`].trust;
    expect(next.people[youths[0].id].activity).toMatchObject({ kind: 'train', squad: true });
    run(next, 1);
    expect(next.relations[`${youths[0].id}>${me}`].trust).toBeGreaterThan(before);
  });

  it('升中忍即出师，留下师徒名分；满二十岁和气离队', () => {
    const { world, me, youths } = setup();
    const sim = new Sim(world, content);
    for (const person of youths) joinSquad(sim, me, person);
    youths[0].ninja = 2;
    youths[1].born = world.month - 240;
    const renown = me.renown;
    squadMonth(sim);
    expect(squadLedBy(sim, me.id)).toBeUndefined();
    expect(world.mentors).toContain(`${me.id}>${youths[0].id}`);
    expect(world.mentors).not.toContain(`${me.id}>${youths[1].id}`);
    expect(me.renown).toBe(renown + 5);
  });

  it('被俘保留名额，反目离队', () => {
    const { world, me, youths } = setup();
    const sim = new Sim(world, content);
    for (const person of youths) joinSquad(sim, me, person);
    youths[0].captive = { by: youths[1].id, since: world.month };
    sim.relate(youths[1].id, me.id, { trust: -5000 });
    squadMonth(sim);
    expect(squadJoined(sim, youths[0].id)).toBeDefined();
    expect(squadJoined(sim, youths[1].id)).toBeUndefined();
  });

  it('同去办合约：队长拿一半，队员均分并记实绩', () => {
    const { world, me, youths } = setup();
    const sim = new Sim(world, content);
    for (const person of youths) joinSquad(sim, me, person);
    const town = sim.mainSettlement(me.loc)!;
    sim.nationOf(town.id)!.customs.contracts = 'plain';
    town.stock.coins = 50;
    const contract = createContract(sim, town.id, { kind: 'patrol', province: me.loc }, 8, 6);
    contract.taker = me.id;
    const [coins, mine, deeds] = [youths[0].coins, me.coins, youths[0].deeds];
    completeContract(sim, contract);
    expect(youths[0].coins).toBe(coins + 2);
    expect(me.coins).toBe(mine + 4);
    expect(youths[0].deeds).toBe(deeds + 1);
  });

  it('旧存档能打开', () => {
    const old = structuredClone(newWorld()) as World;
    old.engine = '1.41.0';
    expect(upgrade(old).squads).toBeUndefined();
  });
});

describe('小队巡逻', () => {
  it('按实际随行人数逐次取整，随行医忍也计入，预估不改世界或随机流', () => {
    const { world, me, youths } = setup();
    const sim = new Sim(world, content);
    Object.assign(me.skills, { ninjutsu: 900, taijutsu: 402, genjutsu: 0 });
    expect(patrolRisk(me)).toBe(869);
    expect(patrolForecast(sim, me)).toEqual({ count: 0, risk: 869, retreat: false });
    joinSquad(sim, me, youths[0]);
    expect(patrolForecast(sim, me)).toEqual({ count: 1, risk: 695, retreat: false });
    joinSquad(sim, me, youths[1]);
    expect(patrolForecast(sim, me)).toEqual({ count: 2, risk: 521, retreat: false });
    const medic = sim.living.find(p => p !== me && !youths.includes(p))!;
    Object.assign(medic, { loc: me.loc, captive: null, vitality: 1000 });
    addMedic(sim, me, medic);
    const before = structuredClone(world);
    expect(patrolForecast(sim, me)).toEqual({ count: 3, risk: 347, retreat: false });
    expect(world).toEqual(before);
    medic.vitality = 499;
    expect(patrolForecast(sim, me).risk).toBe(521);
  });

  it('按结算时资格随行，次月到场算入，缺席、被俘、应试或生命不足时不能先撤', () => {
    const { world, me, youths: [member] } = setup();
    const sim = new Sim(world, content);
    joinSquad(sim, me, member);
    squadLedBy(sim, me.id)!.cautious = true;
    const forecast = () => patrolForecast(sim, me);
    const solo = { count: 0, risk: patrolRisk(me), retreat: false };
    member.loc = 'away';
    expect(forecast()).toEqual(solo);
    member.activity = { kind: 'travel', path: ['away', me.loc], leg: 0, legLeft: 2, left: 2, total: 2, contract: null };
    expect(forecast()).toEqual(solo);
    member.activity.left = 1;
    expect(forecast()).toMatchObject({ count: 1, retreat: true });
    member.activity.path = ['away', 'elsewhere'];
    expect(forecast()).toEqual(solo);
    member.loc = me.loc;
    member.activity = { kind: 'exam', left: 1, total: 1 };
    expect(forecast()).toEqual(solo);
    member.activity = null;
    member.captive = { by: me.id, since: world.month };
    expect(forecast()).toEqual(solo);
    member.captive = null;
    member.injuries.push({ area: 'arm', level: 1, months: 2 });
    member.vitality = 499;
    expect(forecast()).toEqual(solo);
    member.vitality = 500;
    expect(forecast()).toMatchObject({ count: 1, retreat: true });
    member.died = world.month;
    expect(forecast()).toEqual(solo);
  });

  it.each([
    { cautious: true, together: true, danger: true, withdraw: true },
    { cautious: true, together: true, danger: false, withdraw: false },
    { cautious: true, together: false, danger: true, withdraw: false },
    { cautious: false, together: true, danger: true, withdraw: false },
  ])('遇险、受伤和交差分别结算，先撤 $cautious，随行 $together，遇险 $danger', ({ cautious, together, danger, withdraw }) => {
    const { world, me, youths: [member] } = setup();
    const sim = new Sim(world, content);
    joinSquad(sim, me, member);
    squadLedBy(sim, me.id)!.cautious = cautious;
    if (!together) member.vitality = 499;
    const contract = createContract(sim, sim.mainSettlement(me.loc)!.id, { kind: 'patrol', province: me.loc }, 2, 6);
    contract.taker = me.id;
    const risks: number[] = [];
    const real = sim.chance.bind(sim);
    sim.chance = (name, bp) => {
      if (name !== 'patrol') return real(name, bp);
      risks.push(bp);
      return danger;
    };
    const forecast = patrolForecast(sim, me);
    finishWork(sim, me, contract);
    expect(risks).toEqual([forecast.risk]);
    const events = sim.events.map(event => event.type);
    expect(events.includes('patrol_injury')).toBe(danger && !withdraw);
    expect(events.includes('squad_retreat')).toBe(withdraw);
    expect(events.includes('contract_completed')).toBe(!withdraw);
    expect(events.includes('contract_ended')).toBe(withdraw);
    if (withdraw) expect(events).not.toContain('squad_hurt');
  });
});
