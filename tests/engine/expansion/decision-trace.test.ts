import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { advanceMonth } from '../../../src/engine/advance';
import { execute } from '../../../src/engine/commands';
import { Sim } from '../../../src/engine/sim';
import { startTravel } from '../../../src/engine/systems/activity';
import { beliefOf } from '../../../src/engine/systems/beliefs';
import { createContract } from '../../../src/engine/systems/contracts';
import { decisionsMonth } from '../../../src/engine/systems/decide';
import { accept } from '../../../src/engine/systems/jobs';
import type { DecisionTrace, DecisionTraceSink } from '../../../src/engine/trace';
import type { World } from '../../../src/engine/types';
import { hashOf } from '../../../src/engine/util';
import { content, player } from '../helpers';
import { makeSeek } from './fixtures';

function sink(person: number, out: DecisionTrace[] = []): { sink: DecisionTraceSink; out: DecisionTrace[] } {
  return { sink: { person, push: (trace) => out.push(trace) }, out };
}

function decide(person: number, world: World = makeSeek().world) {
  const sim = new Sim(world, content);
  const captured = sink(person);
  sim.trace = captured.sink;
  decisionsMonth(sim);
  return { world, sim, traces: captured.out };
}

function relay(world: World, mode: 'strong' | 'weak'): World {
  const sender = player(world);
  const original = beliefOf(sender, 'location', '24')!;
  sender.beliefs = [{ ...original, confidence: mode === 'strong' ? 10000 : 5000 }];
  const result = execute(world, content, {
    type: 'relayHealerLocation',
    recipientId: 17,
    healerId: 24,
    expectedEvidence: { value: original.value, source: original.source, learned: original.learned },
  });
  if (!result.ok) throw new Error(result.code);
  return result.world;
}

describe('决策记录', () => {
  it('在原评分处记录候选、分数、随机门、证据、计划与复查时间，不改世界也不多调用随机', () => {
    const base = makeSeek().world;
    const plainWorld = structuredClone(base);
    const tracedWorld = structuredClone(base);
    const plainSim = new Sim(plainWorld, content);
    decisionsMonth(plainSim);
    const { sim, traces } = decide(17, tracedWorld);
    expect(traces).toHaveLength(1);
    const trace = traces[0];
    expect(trace).toMatchObject({ month: 0, person: 17, stop: null });
    expect(trace.action).toEqual({ kind: 'seek', to: 'p1', doctor: 24 });
    expect(trace.plan).toMatchObject({ phase: 'travel', lead: { doctor: 24, place: 'p1' }, review: trace.review });
    expect(trace.review).toBeGreaterThan(0);
    expect(trace.previousPlan).toBeNull();
    expect(trace.choices[0]).toMatchObject({ chosen: true, action: { kind: 'seek', to: 'p1' } });
    expect(trace.choices.every((choice) => typeof choice.score === 'number')).toBe(true);
    expect(trace.choices.map((choice) => choice.score)).toEqual([...trace.choices.map((choice) => choice.score)].sort((a, b) => b - a));
    expect(trace.choices.filter((choice) => choice.chosen)).toHaveLength(1);
    expect(trace.evidence).toContainEqual({ doctor: 24, place: 'p1', source: 32, learned: -1, confidence: 6000, status: 'chosen' });
    expect(trace.gates.map((gate) => gate.kind)).toEqual(expect.arrayContaining(['pass']));
    expect(trace.gates.find((gate) => gate.kind === 'decide')).toMatchObject({ bound: 1500 });
    expect(JSON.parse(JSON.stringify(trace))).toEqual(trace);
    expect(hashOf(tracedWorld)).toBe(hashOf(plainWorld));
    expect(tracedWorld.rng).toEqual(plainWorld.rng);
    expect(sim.events).toEqual(plainSim.events);
  });

  it('只跟踪指定人物，其他人物照常决定不落记录', () => {
    const world = makeSeek().world;
    const other = sink(24);
    const sim = new Sim(world, content);
    sim.trace = other.sink;
    decisionsMonth(sim);
    expect(other.out).toHaveLength(1);
    expect(other.out[0].person).toBe(24);
  });

  it.each(['none', 'strong', 'weak'] as const)('不传、传强、传弱的三路都留下依据，%s', (mode) => {
    const base = makeSeek().world;
    const world = mode === 'none' ? base : relay(base, mode);
    const { traces } = decide(17, world);
    expect(traces).toHaveLength(1);
    const trace = traces[0];
    const destination = mode === 'strong' ? 'p3' : 'p1';
    expect(trace.action).toEqual({ kind: 'seek', to: destination, doctor: 24 });
    expect(trace.evidence.find((note) => note.status === 'chosen')).toMatchObject({ doctor: 24, place: destination });
    if (mode !== 'none') {
      const expected = mode === 'strong' ? { place: 'p3', confidence: 8000 } : { place: 'p1', confidence: 6000 };
      expect(trace.evidence.find((note) => note.status === 'chosen')).toMatchObject({ doctor: 24, source: 32, ...expected });
    } else {
      expect(trace.evidence.find((note) => note.status === 'chosen')).toMatchObject({ doctor: 24, place: 'p1', confidence: 6000, source: 32 });
    }
    expect(trace.choices[0].action).toEqual({ kind: 'seek', to: destination, doctor: 24 });
    expect(trace.evidence.length).toBeGreaterThan(0);
  });

  it('三路单次决策后的世界摘要固定（前 12 位）', () => {
    const expected: Record<'none' | 'strong' | 'weak', string> = {
      none: '951d4fd9ff61',
      strong: '85209d24245d',
      weak: '99a65b96a676',
    };
    for (const mode of ['none', 'strong', 'weak'] as const) {
      const base = makeSeek().world;
      const world = mode === 'none' ? base : relay(base, mode);
      const { traces } = decide(17, world);
      expect(traces).toHaveLength(1);
      expect(hashOf(world).slice(0, 12)).toBe(expected[mode]);
    }
  });

  it('合约、热病、忙碌、未获授权和低于休养线都在提前返回时说明原因', () => {
    {
      const { world } = makeSeek();
      const p = world.people[17];
      const s = new Sim(world, content);
      accept(s, p, createContract(s, s.mainSettlement(p.loc)!.id, { kind: 'courier', province: 'p3' }, 3, 12));
      const out = sink(17);
      s.trace = out.sink;
      decisionsMonth(s);
      expect(out.out[0].stop).toEqual({ kind: 'contract', detail: 'travel' });
      expect(out.out[0].action).toMatchObject({ kind: 'travel', to: 'p3' });
      expect(out.out[0].plan).toMatchObject({ phase: 'deferred', reason: 'contract' });
    }
    {
      const { world } = makeSeek();
      const p = world.people[17];
      p.vitality = 300;
      p.conditions.push({ kind: 'fever', severity: 2, since: 0, until: 3, calm: 0 });
      const { traces } = decide(17, world);
      expect(traces[0].stop).toEqual({ kind: 'fever', detail: null });
      expect(traces[0].action).toEqual({ kind: 'rest', reason: 'fever' });
      expect(traces[0].plan).toMatchObject({ phase: 'deferred', reason: 'fever' });
    }
    {
      const { world } = makeSeek();
      const p = world.people[17];
      const sim = new Sim(world, content);
      startTravel(sim, p, 'p3');
      const out = sink(17);
      sim.trace = out.sink;
      decisionsMonth(sim);
      expect(out.out[0].stop).toMatchObject({ kind: 'busy' });
      expect(out.out[0].action).toBeNull();
      expect(out.out[0].previousStep.activity).toBe('travel');
    }
    {
      const { world } = makeSeek();
      const p = world.people[17];
      world.player.id = p.id;
      world.player.assist.enabled = false;
      const { traces } = decide(17, world);
      expect(traces[0].stop).toEqual({ kind: 'assist-off', detail: null });
      expect(traces[0].action).toBeNull();
      expect(traces[0].plan).toBeNull();
    }
    {
      const { world } = makeSeek();
      const p = world.people[17];
      world.player.id = p.id;
      world.player.assist.enabled = true;
      p.vitality = 100;
      p.energy = 1000;
      world.player.assist.restBelow = 500;
      const { traces } = decide(17, world);
      expect(traces[0].stop).toEqual({ kind: 'rest-below', detail: null });
      expect(traces[0].action).toEqual({ kind: 'rest', reason: 'policy' });
    }
    {
      const { world } = makeSeek();
      const p = world.people[17];
      p.born = world.month - 12;
      const { traces } = decide(17, world);
      expect(traces[0].stop).toEqual({ kind: 'young', detail: null });
      expect(traces[0].choices).toEqual([]);
    }
  });

  it('没有进入候选的行动记下不可用原因：精力、方针、职务、无路、无学生和随机门', () => {
    const { world } = makeSeek();
    const p = world.people[17];
    p.conditions = [];
    p.injuries = [];
    world.player.id = p.id;
    world.player.assist.enabled = true;
    world.player.assist.focus = 'taijutsu';
    world.player.assist.restBelow = 0;
    p.energy = 0;
    world.offices[0].holder = p.id;
    const { traces } = decide(17, world);
    const reasons = traces[0].blocked.map((item) => `${item.kind}:${item.reason}`);
    expect(reasons).toEqual(expect.arrayContaining(['seek:no-need', 'train:energy', 'teach:policy-focus', 'rehearse:player']));
    const healthy = makeSeek();
    const q = healthy.world.people[17];
    healthy.world.player.id = q.id;
    healthy.world.player.assist.enabled = true;
    q.conditions = [];
    q.injuries = [];
    q.skills = { ninjutsu: 0, taijutsu: 0, genjutsu: 0, medicine: 0, craft: 0, administration: 0, scholarship: 0 };
    const out = decide(17, healthy.world);
    const blocked = out.traces[0].blocked.map((item) => `${item.kind}:${item.reason}`);
    expect(blocked).toEqual(expect.arrayContaining(['teach:skill-low', 'rehearse:player']));
  });

  it('开不开观察得到相同的世界、事件、随机流和下一月结果（属性测试）', () => {
    let captured = 0;
    fc.assert(fc.property(
      fc.integer({ min: 1, max: 4 }),
      fc.constantFrom(17, 24, 32, 0),
      fc.integer({ min: 1, max: 4 }),
      (months, person, listenAt) => {
        const listen = ((listenAt - 1) % months) + 1;
        const left = makeSeek().world;
        const right = structuredClone(left);
        const traces: DecisionTrace[] = [];
        for (let month = 1; month <= months; month += 1) {
          const trace = month === listen ? sink(person, traces).sink : undefined;
          const a = advanceMonth(left, content);
          const b = advanceMonth(right, content, undefined, null, trace);
          expect(b.events).toEqual(a.events);
          expect(b.reasons).toEqual(a.reasons);
          expect(hashOf(right)).toBe(hashOf(left));
          expect(right.rng).toEqual(left.rng);
        }
        if (traces[0] !== undefined) {
          captured += 1;
          expect(traces[0].person).toBe(person);
          expect(traces[0].month).toBe(listen);
          expect(traces[0].stop !== null || traces[0].action !== null).toBe(true);
        }
        expect(traces.length).toBeLessThanOrEqual(1);
        return true;
      },
    ), { numRuns: 14, seed: 20270108 });
    expect(captured).toBeGreaterThan(0);
  });
});
