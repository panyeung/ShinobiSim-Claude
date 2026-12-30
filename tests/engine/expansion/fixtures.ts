import assert from 'node:assert/strict';
import { content, newWorld, player } from '../helpers';
import { Sim } from '../../../src/engine/sim';
import { execute, type Command } from '../../../src/engine/commands';
import { startTraining } from '../../../src/engine/systems/activity';
import { learn } from '../../../src/engine/systems/beliefs';
import { mint } from '../../../src/engine/systems/treasury';
import type { GameEvent, World } from '../../../src/engine/types';

// 旧地图没有 scale，显式 small 会换一批人。
function fixture(world: World, inputs: readonly string[], events: GameEvent[] = []) {
  return { world, inputs, events, seed: world.seed, map: 'legacy', scale: world.scale, nextEvent: world.nextEvent };
}

export function makeSeek() {
  const w = newWorld('t01-seek-01');
  const sender = player(w), patient = w.people[17], doctor = w.people[24];
  assert.deepEqual([sender.id, sender.loc, patient.loc, doctor.loc], [32, 'p2', 'p2', 'p3']);
  doctor.careers = [{ career: 'healer', rank: 1, since: w.month, issuer: w.settlements[0].id }];
  for (const p of w.people) {
    if (p.loc === patient.loc) p.careers = p.careers.filter(job => job.career !== 'healer');
  }
  patient.activity = null;
  patient.temper.caution = 10000;
  patient.skills.taijutsu = 350;
  patient.injuries = [{ area: 'arm', level: 3, months: 6 }];
  patient.beliefs = [];
  patient.conditions = [];
  const topic = 'location', subject = String(doctor.id);
  learn(patient, { topic, subject, value: 'p1', confidence: 6000, learned: w.month - 1, source: sender.id });
  learn(sender, { topic, subject, value: doctor.loc, confidence: 10000, learned: w.month, source: 'witness' });
  return fixture(w, ['旧闻 6000', '可选转述 8000 或 4000', '决策']);
}

export function makeRoundTrip() {
  const world = newWorld('t01-seek-01');
  const patient = world.people[17];
  assert.deepEqual([17, 24, 25, 32].map(id => world.people[id].loc), ['p2', 'p3', 'p3', 'p2']);
  for (const person of world.people) person.careers = person.careers.filter(job => job.career !== 'healer');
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
  return fixture(world, ['两条旧闻', '首月后可选转述', '共推进十个月']);
}

export function makeShop() {
  let world = newWorld('legacy-0', 60);
  const events: GameEvent[] = [];
  const commands: Command[] = [{ type: 'selectStart', person: 0 }, { type: 'startProject', project: 'shop' }];
  const cash = () => [player(world).coins, new Sim(world, content).settlement('s1').stock.coins];
  const payment = commands.map(command => {
    const result = execute(world, content, command);
    if (!result.ok) throw new Error(result.code);
    world = result.world;
    events.push(...result.events);
    return cash();
  });
  return { ...fixture(world, ['推进到月 60', '选 0', '开铺', '推进 18 个月'], events), payment, commands };
}
