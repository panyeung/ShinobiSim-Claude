import assert from 'node:assert/strict';
import { createContent } from '../src/engine/registry';
import { createWorld } from '../src/engine/worldgen';
import { runMonth } from '../src/engine/month';
import { Sim } from '../src/engine/sim';
import { problems } from '../src/engine/invariants';
import { hashOf } from '../src/engine/util';
import type { World } from '../src/engine/types';
import { encodeWorld, decodeWorld } from '../src/store/portable';
const c = createContent();
const seed = 't01-five-01';
const step = (w: World) => {
  const sim = new Sim(w, c);
  runMonth(sim);
  return sim.events;
};
async function measure(scale: 'small' | 'mid' | 'large') {
  const { world, events } = createWorld(c, { seed, map: 'five', scale, start: 0, scenario: null })!;
  const start = world.people.length, times = [];
  for (let m = 0; m < 24; m++) {
    const t = performance.now();
    const emitted = step(world);
    times.push(performance.now() - t);
    events.push(...emitted);
    assert.deepEqual(problems(world, c), []);
  }
  const bytes = await encodeWorld('扩充基线', world, events, [], false);
  const copy = await decodeWorld(bytes, new Map());
  assert.equal(hashOf(copy.world), hashOf(world));
  assert.equal(hashOf(copy.events), hashOf(events));
  assert.deepEqual(copy.world.rng, world.rng);
  const person = world.people.find(p => p.died === null && world.provinces.includes(p.loc))!;
  const state = { seed, map: 'five', scale, start, month: world.month, events: events.length,
    sample: [person.id, person.loc], projects: hashOf(world.projects ?? null),
    money: hashOf([world.people.map(p => p.coins), world.settlements.map(t => t.stock.coins)]),
    state: hashOf(world), stream: hashOf(events), rng: hashOf(world.rng) };
  assert.deepEqual(step(world), step(copy.world));
  assert.equal(hashOf(copy.world), hashOf(world));
  assert.deepEqual(problems(copy.world, c), []);
  const p95 = times.sort((a, b) => a - b)[Math.ceil(times.length * .95) - 1];
  return {
    state: { ...state, next: hashOf(copy.world) },
    metrics: { scale, bytes: bytes.length, p95: +p95.toFixed(2), totalMs: Math.round(times.reduce((a, b) => a + b)) },
  };
}
for (const scale of ['small', 'mid', 'large'] as const) {
  const outcomes = [];
  for (let i = 0; i < 3; i++) {
    const result = await measure(scale);
    console.error(JSON.stringify(result.metrics));
    outcomes.push(result);
  }
  const data = outcomes.map(result => result.state);
  console.log(JSON.stringify(data[0]));
  assert.deepEqual(data[0], data[1]);
  assert.deepEqual(data[0], data[2]);
}
