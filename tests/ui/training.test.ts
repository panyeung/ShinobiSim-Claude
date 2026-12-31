import { describe, expect, it } from 'vitest';
import { Sim } from '../../src/engine/sim';
import { advanceMonth } from '../../src/engine/advance';
import { SKILLS } from '../../src/engine/types';
import { realmOf, trainingText } from '../../src/ui/text';
import { trainingData, trainingEstimate, trainingReport, trainingTotals } from '../../src/ui/training';
import { content, must, newWorld, player } from '../engine/helpers';

describe('修行中的进度与回查', () => {
  it('以本境起点显示进度，化境不倒算月数，预估不修改经验', () => {
    const world = newWorld();
    const me = player(world);
    const sim = new Sim(world, content);
    const { from, next, progress } = realmOf(175);
    expect([from, next, progress]).toEqual([100, ['熟练', 250], 50]);
    const before = structuredClone(me);
    const estimate = trainingEstimate(sim, me, 'taijutsu', false, 75);
    expect(estimate.months).toBe(Math.ceil(75 / estimate.gain));
    expect(me).toEqual(before);
    me.skills.taijutsu = 1410;
    expect(realmOf(me.skills.taijutsu).next).toBeUndefined();
    expect(trainingEstimate(sim, me, 'taijutsu', true, 0).months).toBeNull();
    me.born = world.month - 120;
    for (const skill of SKILLS) me.skills[skill] = 0;
    me.skills.taijutsu = 219;
    expect(trainingEstimate(sim, me, 'taijutsu', true, 31)).toEqual({ gain: 1, limited: true, months: null });
  });

  it('代为打理自动续练时能看到刚完成的收支，手动重排和换人后不冒领', () => {
    const order = { type: 'train', skill: 'taijutsu', months: 1, intense: false } as const;
    const world = must(newWorld(), order);
    Object.assign(world.player.assist, { enabled: true, focus: 'taijutsu' });
    const { events } = advanceMonth(world, content);
    const last = events.find((event) => event.type === 'training_month')!;
    const report = { world, events, months: 1 };
    expect(player(world).activity).toMatchObject({ kind: 'train', left: 3, total: 3 });
    expect(trainingReport(world, last, report)).toEqual({ fresh: true, total: null });
    expect(trainingReport(must(world, order), last, report)).toBeNull();
    const changed = structuredClone(world);
    changed.player.id = world.player.id === 0 ? 1 : 0;
    expect(trainingReport(changed, last, report)).toBeNull();
  });

  it('月初能量超过受伤后的上限时，封顶不算成负恢复或修习消耗', () => {
    const world = must(newWorld(), { type: 'train', skill: 'taijutsu', months: 1, intense: false });
    const me = player(world);
    me.energy = 900;
    me.conditions.push({ kind: 'channel', severity: 1, since: world.month, until: 0, calm: 0 });
    const result = advanceMonth(world, content);
    const entry = result.events.find((event) => event.type === 'training_month')!;
    expect(trainingText(entry)).toContain('自然恢复 0，受上限影响降至 800');
    expect(trainingTotals(result.events, me.id)).toMatchObject({ months: 1, energy: 110 });
  });

  it('突破、完成和中断分开写，汇总排除别人的修习、同月其他消耗和不完整的旧记录', () => {
    const world = must(newWorld(), { type: 'train', skill: 'taijutsu', months: 2, intense: false });
    const me = player(world);
    me.skills.taijutsu = 99;
    const first = advanceMonth(world, content).events.find((event) => event.type === 'training_month')!;
    const last = advanceMonth(world, content).events.find((event) => event.type === 'training_month')!;
    const extra = { ...first, data: { ...first.data, energyEnd: 450 } };
    expect(trainingText(extra)).toContain('突破至入门');
    expect(trainingText(extra)).toContain('月末余 450');
    expect(trainingText(last)).toContain('修习完成');
    const old = { ...first, data: {} };
    const stop = { ...first, data: { ...first.data, stopped: 'energy', trained: 0, xpAfter: 99, energyBefore: 100, energyAfter: 100 } };
    expect(trainingData(old)).toBeNull();
    expect(trainingText(stop)).toContain('因能量不足中断');
    expect(trainingTotals([extra, { ...last, who: [me.id + 1] }, last, old, stop], me.id)).toEqual({
      months: 2, energy: 220, xp: Number(last.data.xpAfter) - 99, coins: 0,
    });
  });
});
