import { describe, expect, it } from 'vitest';
import { advanceMonth } from '../../../src/engine/advance';
import { problems } from '../../../src/engine/invariants';
import { Sim, rankOf } from '../../../src/engine/sim';
import { beliefOf, beliefsMonth, learn, MAX_BELIEFS } from '../../../src/engine/systems/beliefs';
import { choices, decisionsMonth } from '../../../src/engine/systems/decide';
import { healersMonth } from '../../../src/engine/systems/health';
import { fameTier } from '../../../src/engine/systems/medicine';
import { hashOf } from '../../../src/engine/util';
import type { GameEvent, World } from '../../../src/engine/types';
import { content, player } from '../helpers';
import {
  assertSoundWorld,
  counterForChance,
  injectSeekMessage,
  seekDestination,
  seekFixture,
  SEEK_SAMPLE,
  simulationSummary,
  type ExpansionFixture,
} from './fixtures';

const runSeek = (fixture: ExpansionFixture, confidence: number | null): { world: World; events: readonly GameEvent[]; accepted: boolean } => {
  const world = structuredClone(fixture.world);
  const accepted = injectSeekMessage(world, confidence);
  const sim = new Sim(world, content);
  decisionsMonth(sim);
  return { world, events: [...sim.events], accepted };
};

describe('寻医基线（t01-seek-01）', () => {
  it('固定输入保留旧地图与未指定规模，旧闻与真实地点分离', () => {
    const fixture = seekFixture();
    expect([fixture.seed, fixture.map, fixture.scale, fixture.start]).toEqual(['t01-seek-01', 'legacy', null, 0]);
    expect(fixture.world.scale).toBeUndefined();
    expect(fixture.world.provinces).toHaveLength(8);
    expect(fixture.events.length).toBeGreaterThan(0);
    expect(fixture.eventIndex.size).toBe(fixture.events.length);
    expect(fixture.eventIndex.get(0)?.type).toBe('world_created');
    expect(fixture.inputs.map((input) => input.step)).toContain('setup:old-rumor');

    const sender = player(fixture.world);
    const patient = fixture.world.people[SEEK_SAMPLE.patient];
    const doctor = fixture.world.people[SEEK_SAMPLE.doctor];
    expect([sender.id, sender.loc, patient.id, patient.loc, doctor.id, doctor.loc]).toEqual([32, 'p2', 17, 'p2', 24, 'p3']);
    expect(rankOf(doctor, 'healer')).toBe(1);
    expect(rankOf(patient, 'healer')).toBe(0);
    expect(fixture.world.people.filter((person) => person.loc === patient.loc && rankOf(person, 'healer') > 0)).toEqual([]);
    expect(fixture.world.contracts).toEqual([]);
    expect(fameTier(doctor)).toBe(0);
    expect(patient.activity).toBeNull();
    expect(patient.injuries).toEqual([{ area: 'arm', level: 3, months: 6 }]);
    expect([patient.temper.caution, patient.skills.taijutsu]).toEqual([10000, 350]);

    expect(beliefOf(patient, 'location', String(doctor.id))).toEqual({
      topic: 'location', subject: '24', value: 'p1', confidence: 6000, source: sender.id, learned: -1,
    });
    expect(beliefOf(sender, 'location', String(doctor.id))).toEqual({
      topic: 'location', subject: '24', value: 'p3', confidence: 10000, source: 'witness', learned: 0,
    });
    assertSoundWorld(fixture.world);
  });

  it('同一输入运行两遍，世界、事件、随机状态、行动与钱一致', () => {
    const first = seekFixture();
    const second = seekFixture();
    expect(hashOf(first.world)).toBe(hashOf(second.world));
    expect(hashOf(first.events)).toBe(hashOf(second.events));
    for (const confidence of [null, SEEK_SAMPLE.strongConfidence, SEEK_SAMPLE.weakConfidence, SEEK_SAMPLE.relayedWeakConfidence]) {
      const a = runSeek(first, confidence);
      const b = runSeek(second, confidence);
      expect(seekDestination(a.world)).toBe(seekDestination(b.world));
      expect(simulationSummary(a.world, a.events)).toEqual(simulationSummary(b.world, b.events));
    }
  });

  it('不传、强消息、弱消息与转述弱消息分别到 p1、p3、p1、p1', () => {
    const fixture = seekFixture();
    const cases: [string, number | null, string, boolean?][] = [
      ['旧闻不补充', null, 'p1'],
      ['目击转述 8000', SEEK_SAMPLE.strongConfidence, 'p3', true],
      ['弱消息 4000', SEEK_SAMPLE.weakConfidence, 'p1', false],
      ['正式转述 5000', SEEK_SAMPLE.relayedWeakConfidence, 'p1', false],
    ];
    for (const [label, confidence, expected, accepted] of cases) {
      const world = structuredClone(fixture.world);
      const result = confidence === null ? false : injectSeekMessage(world, confidence);
      const sim = new Sim(world, content);
      decisionsMonth(sim);
      expect(seekDestination(world), label).toBe(expected);
      expect(result, label).toBe(accepted ?? false);
      expect(problems(world, content), label).toEqual([]);
      assertSoundWorld(world);
    }
  });

  it('完整月结在隔离召诊、合约、自动流言与在场医师后仍按旧闻去 p1', () => {
    const fixture = seekFixture();
    const run = (confidence: number | null) => {
      const world = structuredClone(fixture.world);
      injectSeekMessage(world, confidence);
      const result = advanceMonth(world, content);
      return { world, events: [...fixture.events, ...result.events] };
    };
    const a = run(null);
    const b = run(null);
    expect(seekDestination(a.world)).toBe('p1');
    expect(simulationSummary(a.world, a.events)).toEqual(simulationSummary(b.world, b.events));
    expect(a.events.filter((event) => event.type === 'patient_coming')).toEqual([]);
    expect(beliefOf(a.world.people[SEEK_SAMPLE.patient], 'location', '24')?.value).toBe('p1');
    assertSoundWorld(a.world);
    expect(seekDestination(run(SEEK_SAMPLE.strongConfidence).world)).toBe('p3');
    expect(seekDestination(run(SEEK_SAMPLE.weakConfidence).world)).toBe('p1');
  });

  it('十六条满容量信念时 learn 返回真但新消息被淘汰', () => {
    const fixture = seekFixture();
    const patient = structuredClone(fixture.world.people[SEEK_SAMPLE.patient]);
    patient.beliefs = [];
    for (const person of fixture.world.people.filter((item) => item.id !== SEEK_SAMPLE.doctor && item.id !== SEEK_SAMPLE.patient).slice(0, SEEK_SAMPLE.fullBeliefs)) {
      learn(patient, { topic: 'alive', subject: String(person.id), value: 'yes', confidence: 10000, learned: fixture.world.month, source: 'witness' });
    }
    expect(patient.beliefs).toHaveLength(MAX_BELIEFS);
    const accepted = learn(patient, {
      topic: 'location', subject: String(SEEK_SAMPLE.doctor), value: 'p3', confidence: SEEK_SAMPLE.strongConfidence,
      learned: fixture.world.month, source: SEEK_SAMPLE.sender,
    });
    expect([accepted, !!beliefOf(patient, 'location', String(SEEK_SAMPLE.doctor)), patient.beliefs.length]).toEqual([true, false, 16]);
  });

  it('重复评分十次只让 decide、pass、combo 三条随机流各前进十次', () => {
    const fixture = seekFixture();
    const probe = structuredClone(fixture.world);
    const sim = new Sim(probe, content);
    const before = { ...probe.rng };
    for (let index = 0; index < 10; index += 1) choices(sim, probe.people[SEEK_SAMPLE.patient]);
    const delta = Object.fromEntries(
      Object.keys(probe.rng).filter((key) => probe.rng[key] !== before[key]).map((key) => [key, probe.rng[key] - (before[key] ?? 0)]),
    );
    expect(delta).toEqual({ decide: 10, pass: 10, combo: 10 });
    expect(probe.people[SEEK_SAMPLE.patient]).toEqual(fixture.world.people[SEEK_SAMPLE.patient]);
    assertSoundWorld(probe);
  });

  it('独立对照：在场医师、合约、自动流言或名医召诊各自改变结果，基线样本已隔离', () => {
    const fixture = seekFixture();
    const baseChoices = choices(new Sim(structuredClone(fixture.world), content), fixture.world.people[SEEK_SAMPLE.patient]);
    expect(baseChoices.filter((choice) => choice.kind === 'seek')).toEqual([{ kind: 'seek', to: 'p1', score: 10500 }]);

    // 在场医师：choices 不再给出寻医候选。
    const localWorld = structuredClone(fixture.world);
    const local = localWorld.people.find((person) => person.id !== SEEK_SAMPLE.patient && person.loc === SEEK_SAMPLE.patientLoc && person.died === null)!;
    local.careers.push({ career: 'healer', rank: 1, since: localWorld.month, issuer: localWorld.settlements[0].id });
    expect(choices(new Sim(localWorld, content), localWorld.people[SEEK_SAMPLE.patient]).filter((choice) => choice.kind === 'seek')).toEqual([]);
    assertSoundWorld(localWorld);

    // 合约：决策循环先办合约，去合约指定的 p4，不按旧闻寻医。
    const contractWorld = structuredClone(fixture.world);
    const issuer = contractWorld.settlements.find((settlement) => settlement.id === 's2')!;
    const contract = {
      id: 'c-seek', issuer: issuer.id, goal: { kind: 'courier' as const, province: 'p4' }, reward: 1, escrow: 1,
      created: contractWorld.month, deadline: contractWorld.month + 12, taker: SEEK_SAMPLE.patient,
    };
    issuer.stock.coins -= contract.escrow;
    contractWorld.contracts.push(contract);
    assertSoundWorld(contractWorld);
    decisionsMonth(new Sim(contractWorld, content));
    expect(seekDestination(contractWorld)).toBe('p4');

    // 自动流言：让发送人成为伤者最信得过的同地人，月底转述把旧闻改成 8000 的转述来源。
    const rumorWorld = structuredClone(fixture.world);
    for (const person of rumorWorld.people) {
      if (person.loc !== SEEK_SAMPLE.patientLoc || person.id === SEEK_SAMPLE.sender || person.id === SEEK_SAMPLE.patient) continue;
      rumorWorld.relations[`${person.id}>${SEEK_SAMPLE.sender}`] = { trust: 0, affection: 0, fear: 0, obligation: 0, rivalry: 0 };
    }
    const rumorSim = new Sim(rumorWorld, content);
    beliefsMonth(rumorSim);
    expect(beliefOf(rumorWorld.people[SEEK_SAMPLE.patient], 'location', String(SEEK_SAMPLE.doctor))).toMatchObject({
      value: 'p3', confidence: 8000, source: SEEK_SAMPLE.sender, learned: 0,
    });
    decisionsMonth(rumorSim);
    expect(seekDestination(rumorWorld)).toBe('p3');
    assertSoundWorld(rumorWorld);

    // 名医召诊：把医名拉到神医并清掉其他医师，医疗流命中后病人被召去 p3。
    const summonWorld = structuredClone(fixture.world);
    for (const person of summonWorld.people) if (person.id !== SEEK_SAMPLE.doctor) person.careers = person.careers.filter((job) => job.career !== 'healer');
    const doctor = summonWorld.people[SEEK_SAMPLE.doctor];
    doctor.doctor = { arts: [], cases: {}, fame: 1000 };
    doctor.skills.medicine = 0;
    summonWorld.rng.medical = counterForChance(summonWorld.seed, 'medical', 800);
    expect(fameTier(doctor)).toBe(3);
    const summonSim = new Sim(summonWorld, content);
    healersMonth(summonSim);
    expect(summonSim.events.map((event) => event.type)).toContain('patient_coming');
    expect(seekDestination(summonWorld)).toBe('p3');
    assertSoundWorld(summonWorld);
  });
});
