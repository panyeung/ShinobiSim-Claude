import { describe, expect, it } from 'vitest';
import { problems } from '../../src/engine/invariants';
import { Sim } from '../../src/engine/sim';
import { completeContract, createContract } from '../../src/engine/systems/contracts';
import { allianceProblem } from '../../src/engine/systems/alliances';
import { CUSTOMS, offendedBy, sway } from '../../src/engine/systems/customs';
import { ENGINE_VERSION, type World } from '../../src/engine/types';
import { worldSchema } from '../../src/store/schema';
import { upgrade } from '../../src/store/upgrade';
import { codeOf, content, must, newWorld, player } from './helpers';

const coins = (world: World): number => world.people.reduce((sum, item) => sum + item.coins, 0)
  + world.settlements.reduce((sum, item) => sum + item.stock.coins, 0) + world.contracts.reduce((sum, item) => sum + item.escrow, 0);

describe('各国的规矩', () => {
  it('开局两国按地形各有两条特色', () => {
    for (const nation of newWorld('customs').nations) {
      const { succession, captives, contracts } = nation.customs;
      expect([succession, captives, contracts].filter((value) => value !== 'plain')).toHaveLength(2);
    }
  });

  it.each([['levy', 100, -1], ['generous', 100, 1], ['generous', CUSTOMS.bonusFloor, 0]] as const)('%s，镇库 %i 文时到手差 %i', (rule, stock, extra) => {
    const world = newWorld('customs-pay');
    const sim = new Sim(world, content);
    const town = sim.settlement(world.nations[0].members[0]);
    world.nations[0].customs.contracts = rule;
    town.stock.coins = stock + 4;
    const contract = createContract(sim, town.id, { kind: 'patrol', province: town.province }, 4, 6);
    const taker = sim.living[0];
    contract.taker = taker.id;
    const [before, total] = [taker.coins, coins(world)];
    completeContract(sim, contract);
    expect(taker.coins - before).toBe(4 + extra);
    expect(coins(world)).toBe(total);
  });

  it('经历改变规矩，十年内同一类不再变', () => {
    const world = newWorld('customs-sway');
    const sim = new Sim(world, content);
    const nation = world.nations[0];
    nation.customs.contracts = 'plain';
    sway(sim, nation, 'contracts', 'levy', 'defeat');
    sway(sim, nation, 'contracts', 'generous', 'peace');
    expect(nation.customs.contracts).toBe('levy');
    world.month += CUSTOMS.settle;
    sway(sim, nation, 'contracts', 'generous', 'peace');
    expect(nation.customs.contracts).toBe('generous');
  });

  it('不留活口的国结不成盟', () => {
    const world = newWorld('customs-ally');
    const [a, b] = world.nations;
    a.customs.captives = 'noquarter';
    expect(allianceProblem(new Sim(world, content), b, a)).toBe('ALLIANCE_CUSTOM');
  });

  it('某影改制扣合法性、得罪人、两年一次', () => {
    const world = newWorld('customs-decree');
    const nation = world.nations[0];
    nation.customs.succession = 'plain';
    world.player.id = nation.ruler;
    const sim = new Sim(world, content);
    const angry = offendedBy(sim, nation, 'succession', 'heir');
    expect(angry.length).toBeGreaterThan(0);
    const after = must(world, { type: 'decreeCustom', kind: 'succession', to: 'heir' });
    const changed = after.nations[0];
    expect(changed.customs.succession).toBe('heir');
    expect(changed.legitimacy).toBe(nation.legitimacy - CUSTOMS.decreeCost);
    expect(new Sim(after, content).relation(angry[0].id, player(after).id).trust).toBeLessThan(sim.relation(angry[0].id, nation.ruler!).trust);
    expect(codeOf(after, { type: 'decreeCustom', kind: 'succession', to: 'merit' })).toBe('CUSTOM_RECENT');
    expect(problems(after, content)).toEqual([]);
  });

  it('1.34.0 的存档按国都地形补上规矩', () => {
    const world = newWorld('customs-old');
    const old = { ...world, engine: '1.34.0', nations: world.nations.map(({ customs: _gone, ...nation }) => nation) };
    const upgraded = upgrade(old as unknown as World);
    expect(upgraded.engine).toBe(ENGINE_VERSION);
    expect(upgraded.nations.map((item) => item.customs)).toEqual(world.nations.map((item) => ({ ...item.customs, peace: world.month })));
    worldSchema.parse(upgraded);
  });
});
