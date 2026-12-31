/**
 * E0 / T02 基线测量：npm run expansion:baseline -- [--runs 3] [--months 24] [--sha f1b8fbe]
 * 分开输出确定性摘要、随机序列、钱、项目、行动、事件、耗时中位数、P95 与导出字节。
 * 同一夹具重复运行，任何确定性字段不一致都会抛出。原始日志可重定向到 .tmp/。
 */
import os from 'node:os';
import process from 'node:process';
import { advanceMonth } from '../src/engine/advance';
import { problems } from '../src/engine/invariants';
import { createContent } from '../src/engine/registry';
import { fiveMap } from '../src/engine/realm';
import { SCALES, Sim } from '../src/engine/sim';
import { runMonth } from '../src/engine/month';
import { hashOf } from '../src/engine/util';
import { createWorld } from '../src/engine/worldgen';
import type { GameEvent, Scale, World } from '../src/engine/types';
import { decodeWorld, encodeWorld } from '../src/store/portable';
import { danglingPeople, worldSchema } from '../src/store/schema';
import {
  advanceMonths,
  assertSoundWorld,
  cashOf,
  injectDueDeath,
  injectSeekMessage,
  roundTripFixture,
  runCommand,
  runningOf,
  seekDestination,
  seekFixture,
  SEEK_SAMPLE,
  SHOP_SAMPLE,
  shopFixture,
  simulationSummary,
} from '../tests/engine/expansion/fixtures';
import { content as legacyContent } from '../tests/engine/helpers';
import { beliefOf, learn } from '../src/engine/systems/beliefs';
import { choices, decisionsMonth } from '../src/engine/systems/decide';

const args = process.argv.slice(2);
const option = (name: string, fallback: string): string => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] ?? fallback : fallback;
};
const runs = Number(option('runs', '3'));
const months = Number(option('months', '24'));
const baselineSha = option('sha', 'f1b8fbe');
if (!Number.isInteger(runs) || runs < 2 || !Number.isInteger(months) || months < 1) throw new Error('--runs 至少 2，--months 至少 1');
const fullContent = createContent();
const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
};

function seekRuns() {
  const fixture = seekFixture();
  const variants = [null, SEEK_SAMPLE.strongConfidence, SEEK_SAMPLE.weakConfidence, SEEK_SAMPLE.relayedWeakConfidence];
  const outcomes = variants.map((confidence) => {
    const runsOut = [0, 1].map(() => {
      const world = structuredClone(fixture.world);
      const accepted = injectSeekMessage(world, confidence);
      const sim = new Sim(world, legacyContent);
      decisionsMonth(sim);
      assertSoundWorld(world);
      return { world, events: [...fixture.events, ...sim.events], accepted, destination: seekDestination(world) };
    });
    const [first, second] = runsOut;
    const summary = simulationSummary(first!.world, first!.events);
    if (JSON.stringify(summary) !== JSON.stringify(simulationSummary(second!.world, second!.events))) throw new Error('寻医两次运行不一致');
    return { confidence, accepted: first!.accepted, destination: first!.destination, ...summary };
  });

  const fullRuns = [0, 1].map(() => {
    const world = structuredClone(fixture.world);
    for (let index = 0; index < SEEK_SAMPLE.fullBeliefs; index += 1) {
      const person = fixture.world.people.filter((item) => item.id !== SEEK_SAMPLE.doctor && item.id !== SEEK_SAMPLE.patient)[index]!;
      learn(world.people[SEEK_SAMPLE.patient], {
        topic: 'alive', subject: String(person.id), value: 'yes', confidence: 10000, learned: world.month, source: 'witness',
      });
    }
    const accepted = learn(world.people[SEEK_SAMPLE.patient], {
      topic: 'location', subject: String(SEEK_SAMPLE.doctor), value: 'p3', confidence: SEEK_SAMPLE.strongConfidence,
      learned: world.month, source: SEEK_SAMPLE.sender,
    });
    const retained = !!beliefOf(world.people[SEEK_SAMPLE.patient], 'location', String(SEEK_SAMPLE.doctor));
    const probe = structuredClone(fixture.world);
    const probeSim = new Sim(probe, legacyContent);
    const before = { ...probe.rng };
    for (let index = 0; index < 10; index += 1) choices(probeSim, probe.people[SEEK_SAMPLE.patient]);
    const delta = Object.fromEntries(Object.keys(probe.rng).filter((key) => probe.rng[key] !== before[key]).map((key) => [key, probe.rng[key] - (before[key] ?? 0)]));
    return { accepted, retained, length: world.people[SEEK_SAMPLE.patient].beliefs.length, delta };
  });
  if (JSON.stringify(fullRuns[0]) !== JSON.stringify(fullRuns[1])) throw new Error('满容量信念两次运行不一致');

  const monthRuns = variants.map((confidence) => [0, 1].map(() => {
    const world = structuredClone(fixture.world);
    injectSeekMessage(world, confidence);
    const result = advanceMonth(world, legacyContent);
    assertSoundWorld(world);
    return { destination: seekDestination(world), summary: simulationSummary(world, [...fixture.events, ...result.events]) };
  })).map(([a, b]) => {
    if (a!.destination !== b!.destination || JSON.stringify(a!.summary) !== JSON.stringify(b!.summary)) throw new Error('完整月结两次运行不一致');
    return { destination: a!.destination, state: a!.summary.state, rng: a!.summary.rng, events: a!.summary.events };
  });

  return { seed: fixture.seed, map: fixture.map, scale: fixture.scale, destinations: outcomes.map((item) => item.destination), outcomes, beliefs: fullRuns[0], fullMonth: monthRuns };
}

function roundTripRuns() {
  const fixture = roundTripFixture();
  const simulate = () => {
    const world = structuredClone(fixture.world);
    const events = [...fixture.events];
    for (let month = 0; month < 10; month += 1) events.push(...advanceMonth(world, legacyContent).events);
    assertSoundWorld(world);
    const starts: string[] = [];
    const replay = structuredClone(fixture.world);
    for (let month = 0; month < 10; month += 1) {
      const before = replay.people[17].seekPlan;
      advanceMonth(replay, legacyContent);
      const plan = replay.people[17].seekPlan;
      if (plan?.phase === 'travel' && plan !== before) starts.push(plan.lead.place);
    }
    return {
      world,
      events,
      starts,
      summary: simulationSummary(world, events),
      plan: world.people[17].seekPlan ?? null,
    };
  };
  const first = simulate();
  const second = simulate();
  if (JSON.stringify(first.summary) !== JSON.stringify(second.summary)
    || JSON.stringify(first.starts) !== JSON.stringify(second.starts)
    || JSON.stringify(first.plan) !== JSON.stringify(second.plan)) {
    throw new Error('两条旧闻往返两次运行不一致');
  }
  return {
    seed: fixture.seed,
    map: fixture.map,
    scale: fixture.scale,
    starts: first.starts,
    seekPlan: first.plan,
    summary: first.summary,
  };
}

function shopRuns() {
  const fixture = shopFixture();
  const base = {
    seed: fixture.seed, map: fixture.map, scale: fixture.scale,
    payment: { selected: cashOf(fixture.checkpoints.selected!), opened: cashOf(fixture.checkpoints.opened!) },
    halfway: structuredClone(runningOf(fixture.world)),
  };
  const retire = [0, 1].map(() => {
    const retired = runCommand(structuredClone(fixture.world), { type: 'retire', successor: SHOP_SAMPLE.successor });
    const immediate = { world: structuredClone(retired.world), events: [...fixture.events, ...retired.events] };
    const afterWorld = structuredClone(retired.world);
    const nextEvents = advanceMonths(afterWorld, 1);
    const after = { world: afterWorld, events: [...fixture.events, ...retired.events, ...nextEvents] };
    return {
      immediate: simulationSummary(immediate.world, immediate.events),
      after: simulationSummary(after.world, after.events),
      runningImmediate: runningOf(immediate.world), runningAfter: runningOf(after.world),
    };
  });
  if (JSON.stringify(retire[0]) !== JSON.stringify(retire[1])) throw new Error('退隐两次运行不一致');

  const death = (deathMonth: number) => [0, 1].map(() => {
    const world = structuredClone(fixture.world);
    advanceMonths(world, deathMonth - 1 - world.month);
    injectDueDeath(world);
    const events = advanceMonths(world, 1);
    const atDeath = { world: structuredClone(world), events: [...fixture.events, ...events] };
    const nextEvents = advanceMonths(world, 1);
    const after = { world, events: [...atDeath.events, ...nextEvents] };
    const relevant = events.filter((event) => event.who.includes(SHOP_SAMPLE.player) && /project|^death$|control_changed/.test(event.type));
    return {
      atDeath: simulationSummary(atDeath.world, atDeath.events),
      after: simulationSummary(after.world, after.events),
      progressAtDeath: runningOf(atDeath.world)[0]?.done ?? null,
      events: relevant.map((event) => ({ type: event.type, data: event.data })),
      runningAfter: runningOf(after.world),
    };
  });
  const early = death(79);
  if (JSON.stringify(early[0]) !== JSON.stringify(early[1])) throw new Error('未完工身故两次运行不一致');
  const completed = death(96);
  if (JSON.stringify(completed[0]) !== JSON.stringify(completed[1])) throw new Error('完工同月身故两次运行不一致');
  return { ...base, retire: retire[0], earlyDeath: early[0], completedDeath: completed[0] };
}

type SimulationSummary = ReturnType<typeof simulationSummary>;

interface MatrixRunResult {
  scale: Scale;
  startPeople: number;
  peopleAt24: number;
  eventCount: number;
  sample: [number, string];
  state: string;
  rng: string;
  actions: string;
  money: SimulationSummary['money'];
  projects: SimulationSummary['projects'];
  events: string;
  nextState: string;
  nextEvents: string;
  exportBytes: number;
  generateMs: number;
  simulationMs: number;
  p95Ms: number;
  totalMs: number;
}

async function matrix(scale: Scale) {
  const results: MatrixRunResult[] = [];
  for (let run = 0; run < runs; run += 1) {
    const begin = performance.now();
    const created = createWorld(fullContent, { seed: 't01-five-01', map: 'five', scale, start: 0, scenario: null })!;
    const world = created.world;
    const events: GameEvent[] = [...created.events];
    const generateMs = performance.now() - begin;
    if (!fiveMap(world) || world.scale !== scale) throw new Error('五国地图或规模不符');
    if (problems(world, fullContent).length > 0) throw new Error('初始世界不变量失败');
    const times: number[] = [];
    for (let month = 0; month < months; month += 1) {
      const start = performance.now();
      const sim = new Sim(world, fullContent);
      runMonth(sim);
      times.push(performance.now() - start);
      events.push(...sim.events);
      if (problems(world, fullContent).length > 0) throw new Error(`第 ${world.month} 月不变量失败`);
    }
    const simulationMs = times.reduce((a, b) => a + b, 0);
    const deterministic = simulationSummary(world, events);
    const person = world.people.find((item) => item.died === null && world.provinces.includes(item.loc))!;
    const bytes = await encodeWorld('expansion-five', world, events, [], false);
    const loaded = await decodeWorld(bytes, new Map());
    if (hashOf(loaded.world) !== hashOf(world) || hashOf(loaded.events) !== hashOf(events)) throw new Error('导出再导入不一致');
    if (!worldSchema.safeParse(loaded.world).success || danglingPeople(loaded.world) || problems(loaded.world, fullContent).length > 0) throw new Error('导入世界检查失败');
    if (hashOf(loaded.world.rng) !== deterministic.rng) throw new Error('随机状态不一致');
    const nextA = structuredClone(world);
    const nextB = structuredClone(loaded.world);
    const nextEventsA = runMonthFrom(nextA);
    const nextEventsB = runMonthFrom(nextB);
    if (JSON.stringify(nextEventsA) !== JSON.stringify(nextEventsB) || hashOf(nextA) !== hashOf(nextB)) throw new Error('续推不一致');
    const sorted = [...times].sort((a, b) => a - b);
    const p95Ms = sorted[Math.ceil(sorted.length * 0.95) - 1] ?? 0;
    results.push({
      scale, startPeople: SCALES[scale].start, peopleAt24: deterministic.living, eventCount: deterministic.eventCount,
      sample: [person.id, person.loc],
      state: deterministic.state, rng: deterministic.rng, actions: deterministic.actions, money: deterministic.money, projects: deterministic.projects,
      events: deterministic.events, nextState: hashOf(nextA), nextEvents: hashOf(nextEventsA),
      exportBytes: bytes.length, generateMs: +generateMs.toFixed(2), simulationMs: +simulationMs.toFixed(2), p95Ms: +p95Ms.toFixed(2),
      totalMs: +(performance.now() - begin).toFixed(2),
    });
  }
  const strip = (item: MatrixRunResult) => {
    const { generateMs: _generateMs, simulationMs: _simulationMs, p95Ms: _p95Ms, totalMs: _totalMs, ...rest } = item;
    return rest;
  };
  const first = strip(results[0]!);
  for (const item of results.slice(1)) if (JSON.stringify(strip(item)) !== JSON.stringify(first)) throw new Error(`${scale} 重复运行确定性字段不一致`);
  return {
    runs,
    scale,
    deterministic: first,
    timing: {
      p95MedianMs: +median(results.map((item) => item.p95Ms)).toFixed(2),
      p95AllMs: results.map((item) => item.p95Ms),
      simulationMsMedian: +median(results.map((item) => item.simulationMs)).toFixed(2),
      generateMsMedian: +median(results.map((item) => item.generateMs)).toFixed(2),
      totalMsMedian: +median(results.map((item) => item.totalMs)).toFixed(2),
    },
    exportBytes: results[0]!.exportBytes,
  };
}

// 旧地图不指定 scale；矩阵的下一月继续推演。
function runMonthFrom(world: World): readonly GameEvent[] {
  const sim = new Sim(world, fullContent);
  runMonth(sim);
  return sim.events;
}

const report = {
  generatedAt: new Date().toISOString(),
  node: process.version,
  device: {
    platform: `${os.type()} ${os.release()} ${os.arch()}`,
    cpu: os.cpus()[0]?.model ?? 'unknown',
    cores: os.cpus().length,
    memoryGB: +(os.totalmem() / 1024 ** 3).toFixed(1),
  },
  baselineSha,
  seed: 't01-five-01',
  months,
  seek: seekRuns(),
  roundTrip: roundTripRuns(),
  shop: shopRuns(),
  matrix: await Promise.all((['small', 'mid', 'large'] as const).map((scale) => matrix(scale))),
  contentHash: fullContent.hash,
  legacyContentHash: legacyContent.hash,
};

process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
