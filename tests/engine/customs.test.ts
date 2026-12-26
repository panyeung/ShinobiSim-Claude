import { describe, expect, it } from 'vitest';
import { problems } from '../../src/engine/invariants';
import { Sim } from '../../src/engine/sim';
import { acceptProblem, completeContract, createContract } from '../../src/engine/systems/contracts';
import { naturalize, naturalizeProblem } from '../../src/engine/systems/nationality';
import { allianceProblem } from '../../src/engine/systems/alliances';
import { CUSTOMS, offendedBy, payTerms, sway, treatment } from '../../src/engine/systems/customs';
import { ENGINE_VERSION, type World } from '../../src/engine/types';
import { worldSchema } from '../../src/store/schema';
import { upgrade } from '../../src/store/upgrade';
import { codeOf, content, must, newWorld, player } from './helpers';

const coins = (world: World): number => world.people.reduce((sum, item) => sum + item.coins, 0)
  + world.settlements.reduce((sum, item) => sum + item.stock.coins, 0) + world.contracts.reduce((sum, item) => sum + item.escrow, 0) + world.nations.reduce((sum, n) => sum + n.purse.coins, 0) - world.money.in + world.money.out;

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
    const taker = sim.living.find((person) => person.nation === world.nations[0].id)!;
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

  it.each([['open', 'native', null, 8], ['tax', 'tax', null, 7], ['closed', 'closed', 'OUTSIDER_SHUT', 7]] as const)('对外来人%s：合约、报酬与入籍', (rule, _how, refused, take) => {
    const world = newWorld('customs-outsider');
    const sim = new Sim(world, content);
    const [home, away] = world.nations;
    const town = sim.settlement(away.capital);
    Object.assign(away.customs, { outsiders: rule, contracts: 'plain' });
    const me = player(world);
    me.nation = home.id;
    me.loc = town.province;
    me.coins = 0;
    town.stock.coins = 50;
    expect(treatment(sim, away, me)).toBe(rule);
    const contract = createContract(sim, town.id, { kind: 'patrol', province: town.province }, 8, 6);
    const problem = acceptProblem(sim, me, contract);
    expect(problem === 'OUTSIDER_SHUT').toBe(refused !== null);
    expect(8 - payTerms(sim, town.id, 8, me).cut).toBe(rule === 'open' ? 8 : take);
    expect(naturalizeProblem(sim, me)).toBe(rule === 'closed' ? 'OUTSIDER_SHUT' : rule === 'tax' ? 'INSUFFICIENT_COINS' : null);
    if (rule !== 'closed') {
      me.coins = CUSTOMS.entryFee;
      const total = coins(world);
      naturalize(sim, me);
      expect(me.nation).toBe(away.id);
      expect(me.coins).toBe(rule === 'tax' ? 0 : CUSTOMS.entryFee);
      expect(coins(world)).toBe(total);
    }
  });

  it('交战国的人再严一档', () => {
    const world = newWorld('customs-enemy');
    const sim = new Sim(world, content);
    const [home, away] = world.nations;
    const me = player(world);
    me.nation = home.id;
    world.wars.push({ id: 'w1', aggressor: home.id, defender: away.id, declared: 0, score: 0, foodA: 0, foodD: 0, materialsA: 0, materialsD: 0, casualtiesA: 0, casualtiesD: 0, vacantA: 0, vacantD: 0 });
    for (const [rule, how] of [['open', 'tax'], ['tax', 'closed'], ['closed', 'enemy']] as const) {
      away.customs.outsiders = rule;
      expect(treatment(sim, away, me)).toBe(how);
    }
  });

  it('1.47.0 的存档只补对外来人这一条', () => {
    const world = newWorld('customs-147');
    const old = { ...world, engine: '1.47.0', nations: world.nations.map((nation) => {
      const { outsiders: _gone, ...customs } = nation.customs;
      return { ...nation, customs: { ...customs, succession: 'plain' as const } };
    }) };
    const upgraded = upgrade(old as unknown as World);
    expect(upgraded.nations.map((item) => item.customs.outsiders)).toEqual(world.nations.map((item) => item.customs.outsiders));
    expect(upgraded.nations.every((item) => item.customs.succession === 'plain')).toBe(true);
    worldSchema.parse(upgraded);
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

  it('1.43.0 的存档按国都地形补上规矩', () => {
    const world = newWorld('customs-old');
    const old = { ...world, engine: '1.43.0', nations: world.nations.map(({ customs: _gone, ...nation }) => nation) };
    const upgraded = upgrade(old as unknown as World);
    expect(upgraded.engine).toBe(ENGINE_VERSION);
    expect(upgraded.nations.map((item) => item.customs)).toEqual(world.nations.map((item) => ({ ...item.customs, peace: world.month })));
    worldSchema.parse(upgraded);
  });
});
