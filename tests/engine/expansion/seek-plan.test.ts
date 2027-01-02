import { expect, it } from 'vitest';
import { content, player } from '../helpers';
import { advanceMonth } from '../../../src/engine/advance';
import { Sim } from '../../../src/engine/sim';
import { activitiesMonth, startTravel } from '../../../src/engine/systems/activity';
import { beliefsMonth, learn } from '../../../src/engine/systems/beliefs';
import { createContract } from '../../../src/engine/systems/contracts';
import { resolveDeaths } from '../../../src/engine/systems/death';
import { choices, decisionsMonth } from '../../../src/engine/systems/decide';
import { accept } from '../../../src/engine/systems/jobs';
import { healersMonth } from '../../../src/engine/systems/health';
import { assessSeek, evaluateSeek } from '../../../src/engine/systems/seek-plan';
import { problems } from '../../../src/engine/invariants';
import { hashOf } from '../../../src/engine/util';
import type { GameEvent, World } from '../../../src/engine/types';
import { decodeWorld, encodeWorld } from '../../../src/store/portable';
import { createWorld } from '../../../src/engine/worldgen';
import { danglingPeople, worldSchema } from '../../../src/store/schema';
import { upgrade } from '../../../src/store/upgrade';
import { makeSeek, makeRoundTrip } from './fixtures';

function setup() {
  const { world: w } = makeSeek();
  const history = createWorld(content, { seed: w.seed, start: w.startMonth, scenario: null })!.events;
  const p = w.people[17], d = w.people[24];
  const sim = new Sim(w, content);
  const tell = (value: string, source: number | 'witness' = 32) => learn(p, {
    topic: 'location', subject: '24', value, confidence: 9000, learned: w.month, source,
  });
  return { w, p, d, sim, tell, events: (): GameEvent[] => [...history, ...sim.events] };
}

async function resume(w: World, events: readonly GameEvent[]) {
  const { world } = await decodeWorld(await encodeWorld('寻医', w, events, [], false), new Map());
  expect(world.people[17].seekPlan).toEqual(w.people[17].seekPlan);
  const copy = structuredClone(w);
  expect(advanceMonth(world, content).events).toEqual(advanceMonth(copy, content).events);
  expect(world.rng).toEqual(copy.rng);
  expect(hashOf(world)).toBe(hashOf(copy));
  expect(problems(world, content)).toEqual([]);
}

it('评估只看可用线索，不读远方生死、位置，不消耗随机；技能目标不变', async () => {
  const { w, p, d, sim, events } = setup();
  const before = hashOf(w);
  const expected = assessSeek(sim, p);
  expect(expected).toMatchObject({ phase: 'ready', lead: { doctor: 24, place: 'p1', source: 32, learned: -1 } });
  expect(hashOf(w)).toBe(before);
  const hidden = structuredClone(w);
  hidden.people[d.id].loc = 'p1';
  hidden.people[d.id].died = 0;
  expect(assessSeek(new Sim(hidden, content), hidden.people[17])).toEqual(expected);
  p.goal = 'medicine';
  decisionsMonth(sim);
  expect(p.goal).toBe('medicine');
  expect(p.seekPlan?.phase).toBe('travel');
  await resume(w, events());
});

it('途中收到强消息仍走原路，抵达扑空后按新消息改道', () => {
  const { w, p, sim, tell } = setup();
  decisionsMonth(sim);
  const first = structuredClone(p.activity);
  tell('p3');
  decisionsMonth(sim);
  expect(p.activity).toEqual(first);
  expect(p.seekPlan).toMatchObject({ phase: 'travel', lead: { place: 'p1' } });
  for (let i = 0; i < 5 && p.loc !== 'p1'; i++) {
    w.month++;
    activitiesMonth(new Sim(w, content));
  }
  expect(p.loc).toBe('p1');
  decisionsMonth(new Sim(w, content));
  expect(p.seekPlan).toMatchObject({ phase: 'travel', lead: { place: 'p3' }, tried: [{ place: 'p1' }] });
});

it('同源转述、到期和衰减不能重试，独立来源及后来的目击可以', async () => {
  const { p, sim, w, tell, events } = setup();
  decisionsMonth(sim);
  p.activity = null;
  p.loc = 'p1';
  w.month++;
  decisionsMonth(sim);
  expect(p.seekPlan).toMatchObject({ phase: 'waiting', reason: 'missed', tried: [{ doctor: 24, place: 'p1' }] });
  await resume(w, events());
  p.activity = null;
  p.loc = 'p2';
  w.month += 4;
  tell('p1');
  p.beliefs[0].confidence -= 200;
  expect(choices(sim, p).some(c => c.kind === 'seek')).toBe(false);
  tell('p1', 31);
  expect(assessSeek(sim, p)?.phase).toBe('ready');
  tell('p1', 'witness');
  expect(assessSeek(sim, p)?.phase).toBe('ready');
});

it('两条旧闻十个月最多各扑空一次', () => {
  const { world } = makeRoundTrip();
  const starts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const before = world.people[17].seekPlan;
    advanceMonth(world, content);
    const plan = world.people[17].seekPlan;
    if (plan?.phase === 'travel' && plan !== before) starts.push(plan.lead.place);
  }
  expect(starts).toEqual(['p1', 'p2']);
});

it.each(['被俘', '在途', '在场'])('同省医师%s时按实际接诊条件处理', mode => {
  const { p, d, sim, w } = setup();
  d.loc = p.loc;
  d.activity = null;
  d.energy = 1000;
  d.temper.empathy = 9000;
  if (mode === '被俘') d.captive = { by: player(w).id!, since: 0 };
  if (mode === '在途') startTravel(sim, d, 'p1');
  const decision = assessSeek(sim, p);
  if (mode === '在场') expect(decision).toMatchObject({ phase: 'waiting', reason: 'local' });
  else expect(decision?.phase).toBe('ready');
});

it.each(['contract', 'fever', 'busy'])('延后寻医并保留原优先级，%s', async reason => {
  const { p, sim, w, events } = setup();
  if (reason === 'contract') accept(sim, p, createContract(sim, sim.mainSettlement(p.loc)!.id, { kind: 'courier', province: 'p3' }, 3, 12));
  if (reason === 'fever') {
    p.vitality = 300;
    p.conditions.push({ kind: 'fever', severity: 2, since: 0, until: 3, calm: 0 });
  }
  if (reason === 'busy') startTravel(sim, p, 'p3');
  decisionsMonth(sim);
  expect(p.seekPlan).toMatchObject({ phase: 'deferred', reason, tried: [] });
  expect(p.activity?.kind).toBe(reason === 'fever' ? 'rest' : 'travel');
  await resume(w, events());
});

it('无路不出发，证据过期或已知目标死亡后等待，治疗需要结束时清理', () => {
  const { p, w, sim } = setup();
  const isolated = new Sim(w, { ...content, routes: [] });
  expect(assessSeek(isolated, p)).toMatchObject({ phase: 'waiting', reason: 'no-route' });
  learn(p, { topic: 'alive', subject: '24', source: 32, value: 'no', confidence: 10000, learned: 0 });
  expect(assessSeek(sim, p)?.phase).toBe('waiting');
  p.beliefs = p.beliefs.filter(b => b.topic === 'location');
  p.beliefs[0].confidence = 1000;
  p.beliefs[0].learned = -12;
  for (const edge of Object.values(w.relations)) edge.trust = 0;
  beliefsMonth(sim);
  expect(assessSeek(sim, p)?.phase).toBe('waiting');
  decisionsMonth(sim);
  expect(p.seekPlan).toBeDefined();
  p.injuries = [];
  decisionsMonth(sim);
  expect(p.seekPlan).toBeUndefined();
});

it('身故立即清理计划', () => {
  const { p, sim } = setup();
  decisionsMonth(sim);
  resolveDeaths(sim, [{ person: p, cause: 'illness' }]);
  expect(p.seekPlan).toBeUndefined();
});

it('从 1.101.0 导入时保留在途寻医依据，下一月与原局相同', async () => {
  const { w, sim, p, events } = setup();
  decisionsMonth(sim);
  expect(p.seekPlan?.phase).toBe('travel');
  const old = { ...structuredClone(w), engine: '1.101.0' };
  delete old.parley;
  delete old.distrust;
  const { world } = await decodeWorld(await encodeWorld('途中', old, events(), [], false), new Map());
  expect(world.people[p.id].seekPlan).toEqual(p.seekPlan);
  expect(world.people[p.id].activity).toEqual(p.activity);
  expect(advanceMonth(world, content).events).toEqual(advanceMonth(w, content).events);
  expect(world.rng).toEqual(w.rng);
  expect(hashOf(world)).toBe(hashOf(w));
});

it('同线旧档不填计划，不改事件和随机流', () => {
  const { w } = setup();
  const old = { ...structuredClone(w), engine: '1.100.0' };
  expect(upgrade(old)).toEqual(w);
  expect(old.people.every(person => !('seekPlan' in person))).toBe(true);
});

it('严格拒绝坏阶段、超量记录、悬空人名和地图外地点', () => {
  const { p, w, sim } = setup();
  decisionsMonth(sim);
  const plan = p.seekPlan;
  if (plan?.phase !== 'travel') throw new Error('缺少行程');
  p.seekPlan = { ...plan, tried: Array(17).fill(plan.lead) };
  expect(worldSchema.safeParse(w).success).toBe(false);
  Object.assign(p.seekPlan, { tried: [], phase: 'unknown' });
  expect(worldSchema.safeParse(w).success).toBe(false);
  for (const patch of [{ doctor: w.people.length }, { source: w.people.length }, { place: 'not-here' }]) {
    p.seekPlan = { ...plan, lead: { ...plan.lead, ...patch } };
    expect(danglingPeople(w)).toBe(true);
    expect(problems(w, content).length).toBeGreaterThan(0);
  }
});

it('没有消息时等待，有新消息立即重评', () => {
  const { p, w, sim, tell } = setup();
  p.beliefs = [];
  decisionsMonth(sim);
  expect(p.seekPlan).toMatchObject({ phase: 'waiting', reason: 'no-lead' });
  const waiting = p.seekPlan;
  p.activity = null;
  expect(assessSeek(sim, p)).toBe(waiting);
  tell('p3');
  expect(p.seekPlan?.review).toBe(0);
  decisionsMonth(sim);
  expect(p.seekPlan).toMatchObject({ phase: 'travel', lead: { place: 'p3' } });
  expect(player(w).seekPlan).toBeUndefined();
});

it('名医召诊先占用活动时不重复出发，也不登记普通寻医的扑空', () => {
  const { p, d, sim } = setup();
  p.renown = 300;
  d.doctor = { arts: [], cases: {}, fame: 100 };
  const chance = sim.chance.bind(sim);
  sim.chance = (stream, bp) => stream === 'medical' ? true : chance(stream, bp);
  healersMonth(sim);
  expect(sim.events.filter(event => event.type === 'patient_coming' && event.who[0] === p.id)).toHaveLength(1);
  const trip = p.activity;
  decisionsMonth(sim);
  expect(p.activity).toBe(trip);
  expect(p.seekPlan).toMatchObject({ phase: 'deferred', tried: [] });
});

it('未到达便中断不登记扑空，改为手动控制后不自动出发', () => {
  const { w, p, sim } = setup();
  decisionsMonth(sim);
  p.activity = null;
  expect(assessSeek(sim, p)).toMatchObject({ phase: 'ready', tried: [] });
  w.player.id = p.id;
  w.player.assist.enabled = false;
  decisionsMonth(new Sim(w, content));
  expect(p.activity).toBeNull();
  expect(p.seekPlan).toBeUndefined();
});

it('无路时不启动旅行，也不占用已试名额', () => {
  const { w, p } = setup();
  decisionsMonth(new Sim(w, { ...content, routes: [] }));
  expect(p.activity?.kind).not.toBe('travel');
  expect(p.seekPlan).toMatchObject({ phase: 'waiting', reason: 'no-route', tried: [] });
});

it('扑空记录最多十六条，按先入先出淘汰，目击必须晚于已试版本', () => {
  const lead = { doctor: 24, place: 'p1', source: 'witness' as const, learned: 5 };
  const view = { month: 10, loc: 'p1', severity: 3, local: false, leads: [], reachable: () => true };
  const tried = Array.from({ length: 16 }, (_, source) => ({ ...lead, source }));
  const waiting = evaluateSeek(view, { phase: 'travel', lead, tried, review: 10 });
  expect(waiting.tried).toEqual([...tried.slice(1), lead]);
  if (waiting.phase !== 'waiting') throw new Error('缺少扑空记录');
  for (const learned of [4, 5, 6]) {
    const candidate = evaluateSeek({ ...view, loc: 'p2', leads: [{ ...lead, learned, confidence: 10000 }] }, waiting);
    expect(candidate.phase).toBe(learned > 5 ? 'ready' : 'waiting');
  }
});

it('同信度先按医师编号选择，无路才按顺序换人', () => {
  const leads = [25, 24].map(doctor => ({ doctor, place: 'p' + doctor, learned: 2, source: 32, confidence: 5000 }));
  const view = { month: 3, loc: 'p1', severity: 3, local: false, leads, reachable: () => true };
  expect(evaluateSeek(view)).toMatchObject({ lead: { doctor: 24 } });
  expect(evaluateSeek({ ...view, reachable: place => place !== 'p24' })).toMatchObject({ lead: { doctor: 25 } });
  expect(leads.map(lead => lead.doctor)).toEqual([25, 24]);
});

it('寻医评分落选时不登记出发或扑空', () => {
  const { p, w, sim } = setup();
  p.injuries = [];
  p.conditions = [{ kind: 'fever', severity: 1, since: 0, until: 3, calm: 0 }];
  p.vitality = 900;
  p.energy = 0;
  p.temper.caution = 0;
  p.temper.ambition = 0;
  expect(assessSeek(sim, p)?.phase).toBe('ready');
  decisionsMonth(sim);
  expect(p.activity?.kind).toBe('rest');
  expect(p.seekPlan).toEqual({ phase: 'waiting', reason: 'outscored', tried: [], review: w.month + 1 });
});

it('严格导入拒收坏线索，升级真实旧版格式不重掷随机', async () => {
  const { w, p, sim, events } = setup();
  const old = structuredClone(w);
  old.engine = '1.100.0';
  const copy = await decodeWorld(await encodeWorld('上一版', old, events(), [], false), new Map());
  expect(copy.world).toEqual(w);
  expect(copy.events).toEqual(events());
  decisionsMonth(sim);
  if (p.seekPlan?.phase !== 'travel') throw new Error('缺少行程');
  p.seekPlan.lead.doctor = w.people.length;
  const bytes = await encodeWorld('坏线索', w, events(), [], false);
  await expect(decodeWorld(bytes, new Map())).rejects.toMatchObject({ code: 'CORRUPT' });
});
