import { describe, expect, it } from 'vitest';
import { Sim } from '../../src/engine/sim';
import { hospitalMonth, medicalCorps, publicAt } from '../../src/engine/systems/hospital';
import { codeOf, content, idleAll, must, newWorld, player } from './helpers';

describe('医院', () => {
  it('开局国都有公立医院，会医术的能应聘，月俸从村库出，并编进本国医疗班', () => {
    const world = newWorld('hospital');
    idleAll(world);
    const me = player(world);
    const nation = world.nations[0];
    const town = world.settlements.find((item) => item.id === nation.capital)!;
    Object.assign(me, { loc: town.province, captive: null, careers: [{ career: 'healer', rank: 1, since: 0, issuer: '' }] });
    town.stock.coins = 20;
    const next = must(world, { type: 'hospitalApply', settlement: town.id, owner: null });
    const sim = new Sim(next, content);
    expect(publicAt(sim, town.id)?.staff).toContain(me.id);
    const coins = player(sim.w).coins;
    hospitalMonth(sim);
    expect(player(sim.w).coins).toBeGreaterThan(coins);
    expect(medicalCorps(sim, sim.w.nations[0]).map((person) => person.id)).not.toContain(me.id);
  });

  it('开医馆要是名医', () => {
    const world = newWorld('hospital');
    idleAll(world);
    const me = player(world);
    Object.assign(me, { coins: 50, careers: [{ career: 'healer', rank: 1, since: 0, issuer: '' }] });
    expect(codeOf(world, { type: 'hospitalOpen' })).toBe('HOSPITAL_FAME');
    me.doctor = { arts: [], cases: {}, fame: 100 };
    expect(codeOf(world, { type: 'hospitalOpen' })).toBe(null);
  });
});
