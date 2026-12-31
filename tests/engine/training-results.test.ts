import { describe, expect, it } from 'vitest';
import { advanceMonth } from '../../src/engine/advance';
import { Sim } from '../../src/engine/sim';
import { startTraining } from '../../src/engine/systems/activity';
import { SKILLS } from '../../src/engine/types';
import { codeOf, content, must, newWorld, player } from './helpers';

const order = { type: 'train', skill: 'taijutsu', months: 6, intense: false } as const;

describe('个人修习月结', () => {
  it.each([
    [false, 0, 1, 'INSUFFICIENT_ENERGY'], [false, 109, 1, 'INSUFFICIENT_ENERGY'], [false, 110, 0, null],
    [true, 199, 1, 'INSUFFICIENT_ENERGY'], [true, 200, 0, 'INSUFFICIENT_COINS'], [true, 200, 1, null],
  ] as const)('下令时检查苦修 %s，能量 %i，钱币 %i', (intense, energy, coins, reason) => {
    const world = newWorld();
    Object.assign(player(world), { energy, coins });
    const command = { ...order, intense };
    expect(codeOf(world, command)).toBe(reason);
    if (reason === null) {
      const me = player(must(world, command));
      expect(me).toMatchObject({ coins, energy, skills: player(world).skills, activity: { left: 6 } });
    }
  });

  it.each([false, true])('正好练到零，下月能量不足时停练，不收第二次费用。苦修 %s', (intense) => {
    const before = newWorld();
    player(before).coins = 2;
    const world = must(before, { ...order, intense });
    const me = player(world);
    me.energy = intense ? 100 : 10;
    const xp = me.skills.taijutsu;
    const first = advanceMonth(world, content);
    const bills = first.events.filter((item) => item.type === 'training_month');
    expect(bills).toHaveLength(1);
    expect(bills[0]).toMatchObject({ weight: 1, who: [me.id], data: {
      trained: 1, total: 6, recovered: 100, energyBefore: intense ? 200 : 110, energyAfter: 0,
      spent: intense ? 1 : 0, xpBefore: xp, xpAfter: me.skills.taijutsu, stopped: null,
    } });
    expect(me.skills.taijutsu).toBeGreaterThan(xp);
    expect(me.activity?.left).toBe(5);
    const next = advanceMonth(world, content);
    expect(next.reasons).toContain('done');
    expect(next.events.find((item) => item.type === 'training_month')?.data).toMatchObject({
      stopped: 'energy', trained: 1, energyBefore: 100, energyAfter: 100, spent: 0,
      xpBefore: bills[0].data.xpAfter, xpAfter: bills[0].data.xpAfter,
    });
    expect(me.activity).toBeNull();
  });

  it('苦修月结时缺钱只记实际恢复，停止与小队操练不报个人成果', () => {
    const before = newWorld();
    player(before).coins = 2;
    const world = must(before, { ...order, intense: true });
    const me = player(world);
    Object.assign(me, { coins: 0, energy: 970 });
    const step = advanceMonth(world, content);
    expect(step.events.find((item) => item.type === 'training_month')?.data).toMatchObject({
      stopped: 'coins', trained: 0, recovered: 30, energyBefore: 1000, energyAfter: 1000, spent: 0,
    });
    const stopped = must(must(world, order), { type: 'cancelActivity' });
    expect(advanceMonth(stopped, content).events.some((item) => item.type === 'training_month')).toBe(false);
    startTraining(me, 'taijutsu', 1, false, true);
    expect(advanceMonth(world, content).events.some((item) => item.type === 'training_month')).toBe(false);
  });

  it.each([219, 139])('受童年单项或总计限制，月结只计实际经验，初值 %i', (initial) => {
    const world = must(newWorld(), { ...order, months: 1 });
    const me = player(world);
    me.born = world.month - 120;
    for (const skill of SKILLS) me.skills[skill] = 0;
    me.skills.taijutsu = initial;
    me.skills.medicine = initial === 139 ? 220 : 0;
    const sim = new Sim(world, content);
    expect(sim.allowedXp(me, 'taijutsu', 10)).toBe(1);
    const result = advanceMonth(world, content);
    expect(result.reasons).toContain('done');
    expect(result.events.find((item) => item.type === 'training_month')?.data).toMatchObject({
      trained: 1, total: 1, xpBefore: initial, xpAfter: initial + 1,
    });
  });
});
