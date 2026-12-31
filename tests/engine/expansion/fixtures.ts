/**
 * E0 / T02 基线夹具：固定寻医、两条旧闻往返与开铺换代的受控测试世界。
 * 记录种子、地图、规模、输入序列、事件索引与检查点；只复现当前引擎行为，不改运行规则。
 * 分支一律用 structuredClone 派生。
 */
import assert from 'node:assert/strict';
import { advanceMonth } from '../../../src/engine/advance';
import { execute, type Command } from '../../../src/engine/commands';
import { problems, totalCoins } from '../../../src/engine/invariants';
import { draw } from '../../../src/engine/rng';
import { Sim } from '../../../src/engine/sim';
import { startTraining } from '../../../src/engine/systems/activity';
import { learn } from '../../../src/engine/systems/beliefs';
import { mint } from '../../../src/engine/systems/treasury';
import { hashOf } from '../../../src/engine/util';
import { createWorld } from '../../../src/engine/worldgen';
import type { Content } from '../../../src/engine/registry';
import type { GameEvent, ProjectRun, Scale, World } from '../../../src/engine/types';
import { danglingPeople, worldSchema } from '../../../src/store/schema';
import { content, player } from '../helpers';

export type BaselineMap = 'legacy' | 'five';

export interface FixtureInput {
  readonly step: string;
  readonly command?: Command;
  readonly note?: string;
}

export interface ExpansionFixture {
  readonly seed: string;
  /** 旧地图的工厂不传 map，这里记为 legacy，表示沿用 helpers 的默认版图。 */
  readonly map: BaselineMap;
  /** null 表示创建世界时没有传 scale，保留旧地图未指定规模的语义。 */
  readonly scale: Scale | null;
  readonly start: number;
  readonly inputs: readonly FixtureInput[];
  /** 建好后的世界副本；调用方再用 structuredClone 派生对照分支。 */
  readonly world: World;
  readonly events: readonly GameEvent[];
  readonly eventIndex: ReadonlyMap<number, GameEvent>;
  readonly checkpoints: Readonly<Record<string, World>>;
  readonly nextEvent: number;
}

export const SEEK_SAMPLE = {
  seed: 't01-seek-01',
  start: 0,
  sender: 32,
  patient: 17,
  doctor: 24,
  senderLoc: 'p2',
  patientLoc: 'p2',
  doctorLoc: 'p3',
  oldRumor: { value: 'p1', confidence: 6000 },
  strongConfidence: 8000,
  weakConfidence: 4000,
  relayedWeakConfidence: 5000,
  fullBeliefs: 16,
} as const;

export const SHOP_SAMPLE = {
  seed: 'legacy-0',
  start: 60,
  player: 0,
  successor: 12,
  town: 's1',
  midwayMonth: 78,
  midwayDone: 18,
  finishedMonth: 96,
  finishedDone: 36,
  fee: 10,
  playerBefore: 19,
  townBefore: 67,
  income: 2,
} as const;

const indexEvents = (events: readonly GameEvent[]): ReadonlyMap<number, GameEvent> => new Map(events.map((event) => [event.id, event]));

interface BuildState {
  world: World;
  events: GameEvent[];
  inputs: FixtureInput[];
}

function create(seed: string, start: number, options: { map?: 'five'; scale?: Scale } = {}): BuildState {
  const created = createWorld(content, { seed, start, scenario: null, ...options });
  assert.ok(created, `创建测试世界失败：${seed}`);
  return {
    world: created.world,
    events: [...created.events],
    inputs: [{ step: 'createWorld', note: `seed=${seed} start=${start}${options.map === undefined ? ' 默认旧地图' : ` map=${options.map}`}${options.scale === undefined ? ' 未指定 scale' : ` scale=${options.scale}`}` }],
  };
}

function command(state: BuildState, cmd: Command): readonly GameEvent[] {
  const outcome = execute(state.world, content, cmd);
  assert.ok(outcome.ok, `${cmd.type} 被拒绝：${outcome.ok ? '' : outcome.code}`);
  state.world = outcome.world;
  const emitted = [...outcome.events];
  state.events.push(...emitted);
  state.inputs.push({ step: `command:${cmd.type}`, command: cmd });
  return emitted;
}

function advance(state: BuildState, months: number, label = 'advanceMonth'): readonly GameEvent[] {
  const emitted: GameEvent[] = [];
  for (let i = 0; i < months; i += 1) {
    const result = advanceMonth(state.world, content);
    emitted.push(...result.events);
    state.events.push(...result.events);
    state.inputs.push({ step: `${label}:${state.world.month}`, note: '未决定事件走稳妥选项' });
  }
  return emitted;
}

/** 复刻 #208 的 t01-seek-01：成人伤者在 p2，旧闻说医师在 p1，医师实际在 p3。 */
export function seekFixture(): ExpansionFixture {
  const state = create(SEEK_SAMPLE.seed, SEEK_SAMPLE.start);
  const world = state.world;
  const sender = player(world);
  const patient = world.people[SEEK_SAMPLE.patient];
  const doctor = world.people[SEEK_SAMPLE.doctor];
  assert.deepEqual([sender.id, patient.id, doctor.id, sender.loc, patient.loc, doctor.loc], [32, 17, 24, 'p2', 'p2', 'p3']);

  // 只留目标医师有行医资格；本地 p2 的医师资格清掉。
  doctor.careers = [{ career: 'healer', rank: 1, since: world.month, issuer: world.settlements[0].id }];
  for (const person of world.people) {
    if (person.loc === patient.loc) person.careers = person.careers.filter((job) => job.career !== 'healer');
  }
  // 城里的普通求医：对照样本不带合约，目标医师没有医名记录，本地没有在场医师。
  assert.equal(world.contracts.length, 0);
  patient.activity = null;
  patient.temper.caution = 10000;
  patient.skills.taijutsu = 350;
  patient.injuries = [{ area: 'arm', level: 3, months: 6 }];
  patient.beliefs = [];
  patient.conditions = [];

  const topic = 'location' as const;
  const subject = String(doctor.id);
  learn(patient, { topic, subject, value: SEEK_SAMPLE.oldRumor.value, confidence: SEEK_SAMPLE.oldRumor.confidence, learned: world.month - 1, source: sender.id });
  learn(sender, { topic, subject, value: doctor.loc, confidence: 10000, learned: world.month, source: 'witness' });

  state.inputs.push(
    { step: 'setup:doctor-healer', note: '医师 24 设为一级医师，医名归零' },
    { step: 'setup:clear-local-healers', note: '清掉 p2 的本地医师资格' },
    { step: 'setup:patient-injury', note: '伤者 17 空闲、无病、无信念、谨慎 10000、体术 350、手臂三级伤余 6 月' },
    { step: 'setup:old-rumor', note: 'learn 伤者：医师位置 p1，信度 6000，来源 32，上月获知' },
    { step: 'setup:witness', note: 'learn 发送人 32：医师位置 p3，目击，信度 10000' },
  );
  const prepared = structuredClone(state.world);
  return {
    seed: SEEK_SAMPLE.seed,
    map: 'legacy',
    scale: world.scale ?? null,
    start: SEEK_SAMPLE.start,
    inputs: state.inputs,
    world: prepared,
    events: state.events,
    eventIndex: indexEvents(state.events),
    checkpoints: { prepared: structuredClone(state.world) },
    nextEvent: world.nextEvent,
  };
}

/** 两条旧闻：24 与 25 都在 p3，分别被误传在 p1 与 p2，用于观察往返与跨月计划。 */
export function roundTripFixture(): ExpansionFixture {
  const state = create('t01-seek-01', 0);
  const world = state.world;
  const patient = world.people[17];
  assert.deepEqual([17, 24, 25, 32].map((id) => world.people[id].loc), ['p2', 'p3', 'p3', 'p2']);
  for (const person of world.people) person.careers = person.careers.filter((job) => job.career !== 'healer');
  for (const doctor of [world.people[24], world.people[25]]) {
    doctor.careers = [{ career: 'healer', rank: 1, since: 0, issuer: world.settlements[0].id }];
    doctor.renown = 0;
    startTraining(doctor, 'medicine', 12, false);
  }
  Object.assign(patient, { activity: null, beliefs: [], conditions: [], renown: 0 });
  patient.injuries = [{ area: 'arm', level: 3, months: 12 }];
  patient.skills.taijutsu = 350;
  Object.assign(patient.temper, { caution: 10000, ambition: 0, curiosity: 0 });
  // 阻断新接差事的动机和开局信任传播。
  mint(new Sim(world, content), patient, 20);
  for (const edge of Object.values(world.relations)) edge.trust = 0;
  learn(patient, { topic: 'location', subject: '24', value: 'p1', confidence: 6000, source: 32, learned: -1 });
  learn(patient, { topic: 'location', subject: '25', value: 'p2', confidence: 5500, source: 32, learned: -1 });
  state.inputs.push(
    { step: 'setup:two-healers', note: '清掉全部医师资格，24 与 25 设为一级医师并修医术 12 月，清掉医名' },
    { step: 'setup:patient-injury', note: '伤者 17 空闲、无病、无信念、声望 0、手臂三级伤余 12 月、谨慎 10000、野心与好奇 0、体术 350' },
    { step: 'setup:isolate', note: 'mint 给伤者 20 钱，关系信任归零，阻断开局差事与信任传播' },
    { step: 'setup:old-rumors', note: 'learn 伤者：24 在 p1 信度 6000，25 在 p2 信度 5500，来源 32，上月获知' },
  );
  const prepared = structuredClone(state.world);
  return {
    seed: 't01-seek-01',
    map: 'legacy',
    scale: world.scale ?? null,
    start: 0,
    inputs: state.inputs,
    world: prepared,
    events: state.events,
    eventIndex: indexEvents(state.events),
    checkpoints: { prepared: structuredClone(state.world) },
    nextEvent: world.nextEvent,
  };
}

/** 用发送人的目击原话，向伤者注入位置消息；null 表示不传。 */
export function injectSeekMessage(
  world: World,
  confidence: number | null,
  options: { source?: number | 'witness'; value?: string; learned?: number } = {},
): boolean {
  if (confidence === null) return false;
  const sender = world.people[SEEK_SAMPLE.sender];
  const patient = world.people[SEEK_SAMPLE.patient];
  const doctor = world.people[SEEK_SAMPLE.doctor];
  const original = sender.beliefs.find((belief) => belief.topic === 'location' && belief.subject === String(doctor.id));
  assert.ok(original, '发送人没有目标医师的位置消息');
  const belief = {
    ...original,
    ...(options.value === undefined ? {} : { value: options.value }),
    ...(options.learned === undefined ? {} : { learned: options.learned }),
    source: options.source ?? sender.id,
    confidence,
  };
  return learn(patient, belief);
}

export function seekDestination(world: World): string | null {
  const patient = world.people[SEEK_SAMPLE.patient];
  return patient.activity?.kind === 'travel' ? patient.activity.path.at(-1) ?? null : null;
}

/** 复刻 #208 的 legacy-0：60 月开局选 0 开铺，到第 78 月保留 18/36 的快照。 */
export function shopFixture(): ExpansionFixture {
  const state = create(SHOP_SAMPLE.seed, SHOP_SAMPLE.start);
  const checkpoints: Record<string, World> = {};
  checkpoints.start = structuredClone(state.world);
  command(state, { type: 'selectStart', person: SHOP_SAMPLE.player });
  checkpoints.selected = structuredClone(state.world);
  command(state, { type: 'startProject', project: 'shop' });
  checkpoints.opened = structuredClone(state.world);
  advance(state, SHOP_SAMPLE.midwayDone);
  checkpoints.halfway = structuredClone(state.world);
  return {
    seed: SHOP_SAMPLE.seed,
    map: 'legacy',
    scale: state.world.scale ?? null,
    start: SHOP_SAMPLE.start,
    inputs: state.inputs,
    world: structuredClone(state.world),
    events: state.events,
    eventIndex: indexEvents(state.events),
    checkpoints,
    nextEvent: state.world.nextEvent,
  };
}

/** 只在测试副本中注入次月到期的确定身故条件；不是正式规则的一部分。 */
export function injectDueDeath(world: World): void {
  const me = player(world);
  me.conditions.push({ kind: 'bane', severity: 3, since: world.month, until: world.month + 1, calm: 0 });
}

export function advanceMonths(world: World, months = 1): readonly GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < months; i += 1) events.push(...advanceMonth(world, content).events);
  return events;
}

export function runCommand(world: World, cmd: Command): { world: World; events: readonly GameEvent[] } {
  const outcome = execute(world, content, cmd);
  assert.ok(outcome.ok, `${cmd.type} 被拒绝：${outcome.ok ? '' : outcome.code}`);
  return { world: outcome.world, events: outcome.events };
}

export function cashOf(world: World): { player: number | null; town: number } {
  return {
    player: world.player.id === null ? null : world.people[world.player.id].coins,
    town: world.settlements.find((settlement) => settlement.id === SHOP_SAMPLE.town)?.stock.coins ?? -1,
  };
}

export function runningOf(world: World): readonly ProjectRun[] {
  return world.projects?.running ?? [];
}

/** 断言世界符合存档结构、引用完整性与不变量。 */
export function assertSoundWorld(world: World, whole: Content = content): void {
  const parsed = worldSchema.safeParse(world);
  assert.equal(parsed.success, true, parsed.success ? '' : parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; '));
  assert.equal(danglingPeople(world), false);
  assert.deepEqual(problems(world, whole), []);
}

export function eventTypes(events: readonly GameEvent[]): readonly string[] {
  return events.map((event) => event.type);
}

/** 用于两次运行对比：确定性摘要、随机状态、行动、钱、项目与事件分开输出，不含墙钟。 */
export function simulationSummary(world: World, events: readonly GameEvent[]) {
  const projectState = world.projects ?? null;
  return {
    month: world.month,
    revision: world.revision,
    living: world.people.filter((person) => person.died === null).length,
    eventCount: events.length,
    state: hashOf(world),
    events: hashOf(events),
    rng: hashOf(world.rng),
    rngCounters: { ...world.rng },
    actions: hashOf(world.people.map((person) => person.activity)),
    money: {
      player: world.player.id === null ? null : world.people[world.player.id].coins,
      settlementTotal: world.settlements.reduce((sum, settlement) => sum + settlement.stock.coins, 0),
      settlements: Object.fromEntries(world.settlements.map((settlement) => [settlement.id, settlement.stock.coins])),
      contracts: world.contracts.reduce((sum, contract) => sum + contract.escrow, 0),
      total: totalCoins(world),
      in: world.money.in,
      out: world.money.out,
    },
    projects: projectState === null
      ? null
      : {
        running: projectState.running.map((run) => ({ ...run })),
        shops: projectState.shops.map((shop) => ({ ...shop })),
        nets: projectState.nets.map((net) => ({ ...net })),
        moves: projectState.moves.map((move) => ({ ...move })),
      },
  };
}

/** 在确定性随机流里找一个让指定 stream 的 chance(万分比) 成功的最小计数器，用于隔离对照。 */
export function counterForChance(seed: string, stream: string, bp: number): number {
  const counters: Record<string, number> = {};
  for (let count = 0; count < 10_000; count += 1) {
    if (draw(seed, counters, stream, 10000) < bp) return count;
  }
  throw new Error(`找不到 ${seed}/${stream} 的随机计数`);
}
