import { expect, it } from 'vitest';
import { content, player } from '../helpers';
import { advanceMonth } from '../../../src/engine/advance';
import { execute } from '../../../src/engine/commands';
import { problems } from '../../../src/engine/invariants';
import { Sim } from '../../../src/engine/sim';
import { beliefOf, beliefsMonth, learn } from '../../../src/engine/systems/beliefs';
import { choices, decisionsMonth } from '../../../src/engine/systems/decide';
import { createContract } from '../../../src/engine/systems/contracts';
import { accept } from '../../../src/engine/systems/jobs';
import { healersMonth } from '../../../src/engine/systems/health';
import type { GameEvent, World } from '../../../src/engine/types';
import { hashOf } from '../../../src/engine/util';
import { decodeWorld, encodeWorld } from '../../../src/store/portable';
import { createWorld } from '../../../src/engine/worldgen';
import { danglingPeople, worldSchema } from '../../../src/store/schema';
import { makeRoundTrip, makeSeek, makeShop } from './fixtures';

function snapshot(w: World, events: GameEvent[]) {
  expect(worldSchema.safeParse(w).success).toBe(true);
  expect(danglingPeople(w)).toBe(false);
  expect(problems(w, content)).toEqual([]);
  return {
    state: hashOf(w), events: hashOf(events), next: w.nextEvent, rng: { ...w.rng },
    money: [w.people.map(p => p.coins), w.settlements.map(s => s.stock.coins)],
    projects: structuredClone(w.projects), actions: hashOf(w.people.map(p => p.activity)),
  };
}

function decide(mode: string) {
  const { world: w } = makeSeek();
  const p = w.people[17], d = w.people[24], sender = player(w);
  const sim = new Sim(w, content);
  const original = beliefOf(sender, 'location', '24')!;
  if (mode === '满额') {
    p.beliefs = [];
    for (const other of w.people.slice(0, 16)) {
      learn(p, { topic: 'alive', subject: String(other.id), value: 'yes', confidence: 10000, learned: w.month, source: 'witness' });
    }
    learn(p, { ...original, source: sender.id, confidence: 8000 });
    expect(p.beliefs).toHaveLength(16);
    expect(beliefOf(p, 'location', '24')).toBeUndefined();
  }
  if (mode === '强' || mode === '弱') learn(p, { ...original, source: sender.id, confidence: mode === '强' ? 8000 : 4000 });
  if (mode === '当地') {
    const other = sim.living.find(x => x.loc === p.loc && ![17, 32].includes(x.id) && sim.age(x) > 216)!;
    other.careers = structuredClone(d.careers);
    other.activity = null;
    other.energy = 1000;
  }
  if (mode === '合约') accept(sim, p, createContract(sim, sim.mainSettlement(p.loc)!.id, { kind: 'courier', province: 'p3' }, 3, 12));
  if (mode === '召诊') {
    p.renown = 300;
    d.doctor = { arts: [], cases: {}, fame: 100 };
    const chance = sim.chance.bind(sim);
    sim.chance = (stream, bp) => stream === 'medical' ? true : chance(stream, bp);
    healersMonth(sim);
    expect(sim.events.some(e => e.type === 'patient_coming' && e.who[0] === p.id)).toBe(true);
  }
  if (mode === '流言') {
    for (const edge of Object.values(w.relations)) edge.trust = 0;
    sim.relate(p.id, sender.id, { trust: 5000 });
    const count = w.rng.rumor ?? 0;
    beliefsMonth(sim);
    expect(w.rng.rumor).toBeGreaterThan(count);
  }
  decisionsMonth(sim);
  return { ...snapshot(w, sim.events), action: p.activity };
}

it.each(['旧闻', '强', '弱', '满额', '当地', '合约', '召诊', '流言'])('寻医对照可重放，%s', mode => {
  const a = decide(mode);
  expect(a).toEqual(decide(mode));
  const to = a.action?.kind === 'travel' ? a.action.path.at(-1) : null;
  if (['旧闻', '强', '弱', '召诊'].includes(mode)) expect(to).toBe(['强', '召诊'].includes(mode) ? 'p3' : 'p1');
  if (mode === '合约') expect(a.action?.kind === 'travel' && a.action.contract !== null).toBe(true);
  if (mode === '当地') expect(to).not.toBe('p1');
});

it('只在副本反复评分，避免扰动正式决策', () => {
  const { world } = makeSeek();
  const probe = structuredClone(world), sim = new Sim(probe, content);
  for (let i = 0; i < 10; i++) choices(sim, probe.people[17]);
  const delta = Object.fromEntries(Object.keys(probe.rng).filter(k => probe.rng[k] !== world.rng[k])
    .map(k => [k, probe.rng[k] - (world.rng[k] ?? 0)]));
  expect(delta).toEqual({ decide: 10, pass: 10, combo: 10 });
});

it('两条旧闻，首月存档后续行九个月', async () => {
  const { world, events } = makeRoundTrip();
  events.push(...createWorld(content, { seed: world.seed, start: world.startMonth, scenario: null })!.events);
  events.push(...advanceMonth(world, content).events);
  const bytes = await encodeWorld('寻医', world, events, [], false);
  const copy = await decodeWorld(bytes, new Map());
  await expect(decodeWorld(bytes.slice(0, 24), new Map())).rejects.toMatchObject({ code: 'FILE_INVALID' });
  for (let month = 2; month <= 10; month++) {
    const a = advanceMonth(world, content), b = advanceMonth(copy.world, content);
    expect(a.events).toEqual(b.events);
    expect(hashOf(world)).toBe(hashOf(copy.world));
  }
  expect(snapshot(world, events)).toEqual(snapshot(copy.world, copy.events));
}, 30000);

function shop() {
  const { world, events, payment } = makeShop();
  // 前史中的寻医决定会影响开局余额。核对开工双方，另在基线文档保留旧版本读数。
  const [[purse, treasury], [paid, received]] = payment;
  expect([paid - purse, received - treasury]).toEqual([-10, 10]);
  for (let i = 0; i < 18; i++) events.push(...advanceMonth(world, content).events);
  expect(world.month).toBe(78);
  expect(world.projects!.running[0]).toMatchObject({ done: 18, quality: 100, next: 20, asked: 3 });
  const rows = [snapshot(world, events)];
  const retired = execute(structuredClone(world), content, { type: 'retire', successor: 12 });
  if (!retired.ok) throw new Error(retired.code);
  expect(retired.world.player.id).toBe(12);
  const log = [...events, ...retired.events];
  rows.push(snapshot(retired.world, log));
  log.push(...advanceMonth(retired.world, content).events);
  rows.push(snapshot(retired.world, log));
  // 测试专用的确定死期，独立于真实退隐。只比较两次回放，不锁死交接后是否丢失项目。
  for (const month of [78, 95]) {
    const w = structuredClone(world), history = [...events];
    while (w.month < month) history.push(...advanceMonth(w, content).events);
    player(w).conditions.push({ kind: 'bane', severity: 3, since: w.month, until: w.month + 1, calm: 0 });
    const result = advanceMonth(w, content);
    history.push(...result.events);
    expect(w.people[0].died).toBe(month + 1);
    if (month === 78) expect(w.projects!.running[0]?.done).toBe(19);
    else {
      const order = result.events.filter(e => e.who.includes(0) && /project|^death$|control_changed/.test(e.type));
      expect(order.map(e => e.type)).toEqual(['project_done', 'project_income', 'death', 'control_changed']);
      expect(order[1].data).toEqual({ coins: 2 });
    }
    rows.push(snapshot(w, history));
    history.push(...advanceMonth(w, content).events);
    rows.push(snapshot(w, history));
  }
  return rows;
}

it('开铺、退隐、未完工身故、完工当月身故均可重放', () => {
  expect(shop()).toEqual(shop());
}, 30000);

it('无伤病时保持行动次序及随机流', () => {
  const { world } = makeSeek();
  for (const p of world.people) {
    p.conditions = [];
    p.injuries = [];
  }
  const sim = new Sim(world, content);
  decisionsMonth(sim);
  expect(hashOf(world.people.map(p => p.activity))).toBe('cf992bce2c5415315b14a4232d82c372eb031d79ecc51652855a7ef66c9d05e1');
  expect(hashOf(world.rng)).toBe('9dea711937e53327f90ce9b69b6e68e75e54b9cd6bb0356d961689c8fcb29b14');
  expect(sim.events).toEqual([]);
});
