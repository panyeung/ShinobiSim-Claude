import { describe, expect, it } from 'vitest';
import { Sim } from '../../src/engine/sim';
import { squadMonth } from '../../src/engine/systems/squad-month';
import { joinSquad, squadJoined, squadLedBy } from '../../src/engine/systems/squad';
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
