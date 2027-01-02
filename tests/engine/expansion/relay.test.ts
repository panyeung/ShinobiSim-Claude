import { describe, expect, it } from 'vitest';
import { check, execute, type Command } from '../../../src/engine/commands';
import { ENGINE_VERSION, type Belief, type GameEvent, type RelayEvidence, type World } from '../../../src/engine/types';
import { problems } from '../../../src/engine/invariants';
import { REASONS } from '../../../src/engine/reasons';
import { Sim } from '../../../src/engine/sim';
import { beliefOf, beliefsMonth, learn } from '../../../src/engine/systems/beliefs';
import { decisionsMonth } from '../../../src/engine/systems/decide';
import { relayableEvidence } from '../../../src/engine/systems/relay';
import { hashOf } from '../../../src/engine/util';
import { createWorld } from '../../../src/engine/worldgen';
import { decodeWorld, encodeWorld } from '../../../src/store/portable';
import { danglingPeople, worldSchema } from '../../../src/store/schema';
import { upgrade } from '../../../src/store/upgrade';
import { Names, eventText, plain } from '../../../src/ui/text';
import { content, player } from '../helpers';
import { makeSeek } from './fixtures';

const evidenceOf = (belief: Belief): RelayEvidence => ({ value: belief.value, source: belief.source, learned: belief.learned });

function setup() {
  const { world } = makeSeek();
  const sender = player(world);
  const patient = world.people[17];
  const doctor = world.people[24];
  const original = beliefOf(sender, 'location', '24')!;
  const command = (patch: Partial<{ recipientId: number; healerId: number; expectedEvidence: RelayEvidence }> = {}): Command => ({
    type: 'relayHealerLocation', recipientId: 17, healerId: 24, expectedEvidence: evidenceOf(original), ...patch,
  });
  return { world, sender, patient, doctor, original, command };
}

function succeeded(world: World, command: Command) {
  const result = execute(world, content, command);
  if (!result.ok) throw new Error(`转告被拒绝：${result.code}`);
  return result;
}

/** 导入校验要求历史从零连续；用同一种子重放开局记录，再接上本次事件。 */
function withHistory(world: World, events: GameEvent[]): GameEvent[] {
  return [...createWorld(content, { seed: world.seed, start: world.startMonth, scenario: null })!.events, ...events];
}

function assertWorldValid(world: World): void {
  expect(worldSchema.safeParse(world).success).toBe(true);
  expect(danglingPeople(world)).toBe(false);
  expect(problems(world, content)).toEqual([]);
}

describe('当面转告医师位置', () => {
  it('忠实转述强度打八折，压过旧闻，不升格为目击，不消耗随机流', () => {
    const { world, sender, original, command } = setup();
    const rng = { ...world.rng };
    const before = hashOf(world);
    const cmd = command();
    expect(check(world, content, cmd)).toBeNull();
    expect(hashOf(world)).toBe(before);
    const result = succeeded(world, cmd);
    const next = result.world;
    expect(hashOf(world)).toBe(before);
    expect(next.rng).toEqual(rng);
    expect(result.events.map((event) => event.type)).toEqual(['healer_relayed']);
    const heard = beliefOf(next.people[17], 'location', '24');
    expect(heard).toMatchObject({ value: 'p3', confidence: 8000, source: 32, learned: next.month });
    expect(heard?.source).not.toBe('witness');
    expect(next.people[17].beliefs.filter((belief) => belief.topic === 'location' && belief.subject === '24')).toHaveLength(1);
    expect(beliefOf(next.people[32], 'location', '24')).toEqual(original);
    expect(next.people[32].relayReceipts).toEqual([{ recipient: 17, healer: 24, value: 'p3', source: 'witness', learned: 0 }]);
    expect(beliefOf(next.people[17], 'location', '24')?.learned).toBe(0);
    assertWorldValid(next);
    const names = new Names(next, content);
    const text = plain(next, eventText(names, result.events[0]));
    expect(text).toContain(sender.name);
    expect(text).toContain(next.people[17].name);
    expect(text).toContain(next.people[24].name);
    expect(text).not.toMatch(/采信|相信|采纳|%/);
  });

  it('弱传闻折成四千，保留六千旧消息，不强制重排，仍留送达回执', () => {
    const { world, sender, patient, original, command } = setup();
    sender.beliefs = [{ ...original, confidence: 5000 }];
    patient.seekPlan = { phase: 'waiting', reason: 'missed', review: world.month + 3, tried: [] };
    const oldBeliefs = structuredClone(patient.beliefs);
    const oldPlan = structuredClone(patient.seekPlan);
    const result = succeeded(world, command({ expectedEvidence: evidenceOf(sender.beliefs[0]) }));
    const next = result.world;
    expect(next.people[17].beliefs).toEqual(oldBeliefs);
    expect(next.people[17].seekPlan).toEqual(oldPlan);
    expect(next.people[17].beliefs.find((belief) => belief.topic === 'location' && belief.subject === '24')).toMatchObject({ value: 'p1', confidence: 6000 });
    expect(next.people[32].relayReceipts).toEqual([{ recipient: 17, healer: 24, value: 'p3', source: 'witness', learned: 0 }]);
    expect(result.events.map((event) => event.type)).toEqual(['healer_relayed']);
    assertWorldValid(next);
  });

  it('十六条高置信消息下 learn 返回真但被淘汰时只算送达，不误报采信', () => {
    const { world, patient, command } = setup();
    patient.beliefs = world.people.slice(0, 16).map((_, id) => ({
      topic: 'alive' as const, subject: String(id), value: 'yes', confidence: 10000, source: 'witness' as const, learned: world.month,
    }));
    const oldBeliefs = structuredClone(patient.beliefs);
    const result = succeeded(world, command());
    const next = result.world;
    expect(next.people[17].beliefs).toEqual(oldBeliefs);
    expect(beliefOf(next.people[17], 'location', '24')).toBeUndefined();
    expect(next.people[32].relayReceipts).toHaveLength(1);
    expect(result.events.map((event) => event.type)).toEqual(['healer_relayed']);
    assertWorldValid(next);
  });

  it('同一存档不传、传强、传弱分别走向旧闻、新地和旧闻', () => {
    const destination = (mode: 'none' | 'strong' | 'weak'): string | null => {
      const { world, sender, command } = setup();
      let current = world;
      if (mode !== 'none') {
        sender.beliefs = [{ ...sender.beliefs[0], confidence: mode === 'strong' ? 10000 : 5000 }];
        current = succeeded(world, command({ expectedEvidence: evidenceOf(sender.beliefs[0]) })).world;
      }
      decisionsMonth(new Sim(current, content));
      const activity = current.people[17].activity;
      return activity?.kind === 'travel' ? activity.path.at(-1) ?? null : null;
    };
    expect([destination('none'), destination('strong'), destination('weak')]).toEqual(['p1', 'p3', 'p1']);
  });

  it('同月、跨月和读档重发都不额外写入，不刷新获知月、不叠加信度、不刷事件', async () => {
    const { world, command } = setup();
    const cmd = command();
    const first = succeeded(world, cmd);
    const after = first.world;
    const afterHash = hashOf(after);
    const afterRng = { ...after.rng };
    expect(execute(after, content, cmd)).toMatchObject({ ok: false, code: 'RELAY_ALREADY' });
    expect(hashOf(after)).toBe(afterHash);
    expect(after.rng).toEqual(afterRng);

    const later = structuredClone(after);
    later.month += 1;
    beliefsMonth(new Sim(later, content));
    const heardBefore = beliefOf(later.people[17], 'location', '24')!;
    const laterHash = hashOf(later);
    const laterRng = { ...later.rng };
    const laterEvents = later.nextEvent;
    expect(execute(later, content, cmd)).toMatchObject({ ok: false, code: 'RELAY_ALREADY' });
    expect(hashOf(later)).toBe(laterHash);
    expect(later.rng).toEqual(laterRng);
    expect(later.nextEvent).toBe(laterEvents);
    expect(beliefOf(later.people[17], 'location', '24')).toEqual(heardBefore);
    expect(beliefOf(later.people[17], 'location', '24')?.learned).toBe(0);

    const history = withHistory(after, first.events);
    const bytes = await encodeWorld('转告', after, history, [], false);
    const { world: loaded, events } = await decodeWorld(bytes, new Map());
    expect(loaded.people[32].relayReceipts).toEqual(after.people[32].relayReceipts);
    expect(loaded.people[17].beliefs).toEqual(after.people[17].beliefs);
    expect(events).toEqual(history);
    const loadedHash = hashOf(loaded);
    const loadedRng = { ...loaded.rng };
    expect(execute(loaded, content, cmd)).toMatchObject({ ok: false, code: 'RELAY_ALREADY' });
    expect(hashOf(loaded)).toBe(loadedHash);
    expect(loaded.rng).toEqual(loadedRng);
    expect(beliefOf(loaded.people[17], 'location', '24')?.learned).toBe(0);
  });

  it('拒绝异地、自己、无消息、冒造地点、失效版本、无效地点和过弱消息且不改世界', () => {
    const cases: { name: string; arrange: (state: ReturnType<typeof setup>) => Command; code: string }[] = [
      { name: '异地', arrange: ({ command, world, sender }) => command({ recipientId: world.people.find((person) => person.id !== sender.id && person.id !== 17 && person.died === null && person.loc !== sender.loc)!.id }), code: 'CHARACTER_UNAVAILABLE' },
      { name: '自己', arrange: ({ command, sender }) => command({ recipientId: sender.id }), code: 'RELAY_SELF' },
      { name: '无消息', arrange: ({ command }) => command({ healerId: 25 }), code: 'RELAY_NO_EVIDENCE' },
      { name: '冒造地点', arrange: ({ command }) => command({ expectedEvidence: { value: 'p4', source: 'witness', learned: 0 } }), code: 'RELAY_EVIDENCE_CHANGED' },
      { name: '来源已变', arrange: ({ command }) => command({ expectedEvidence: { value: 'p3', source: 31, learned: 0 } }), code: 'RELAY_EVIDENCE_CHANGED' },
      { name: '获知月已变', arrange: ({ command }) => command({ expectedEvidence: { value: 'p3', source: 'witness', learned: -1 } }), code: 'RELAY_EVIDENCE_CHANGED' },
      { name: '通知对象已故', arrange: ({ command, world }) => { world.people[17].died = 0; return command(); }, code: 'CHARACTER_UNAVAILABLE' },
      { name: '通知对象被俘', arrange: ({ command, world }) => { world.people[17].captive = { by: 32, since: 0 }; return command(); }, code: 'CHARACTER_UNAVAILABLE' },
      { name: '通知对象在途', arrange: ({ command, world }) => { world.people[17].activity = { kind: 'travel', path: ['p2', 'p1'], leg: 0, legLeft: 1, left: 1, total: 1, contract: null }; return command(); }, code: 'CHARACTER_UNAVAILABLE' },
      { name: '发送人被俘', arrange: ({ command, world }) => { world.people[32].captive = { by: 17, since: 0 }; return command(); }, code: 'CAPTIVE' },
      { name: '发送人在途', arrange: ({ command, world }) => { world.people[32].activity = { kind: 'travel', path: ['p2', 'p1'], leg: 0, legLeft: 1, left: 1, total: 1, contract: null }; return command(); }, code: 'TRAVELING' },
      { name: '人名编号越界', arrange: ({ command }) => command({ recipientId: 9999 }), code: 'INVALID_VALUE' },
      { name: '医师编号越界', arrange: ({ command }) => command({ healerId: -1 }), code: 'INVALID_VALUE' },
      { name: '版本字段缺失', arrange: ({ command }) => command({ expectedEvidence: { value: 'p3', source: 'witness' } as unknown as RelayEvidence }), code: 'INVALID_VALUE' },
      { name: '版本夹带别处', arrange: ({ command }) => command({ expectedEvidence: { value: 'p3', source: 'witness', learned: 0, place: 'p1' } as unknown as RelayEvidence }), code: 'INVALID_VALUE' },
      { name: '来源无效', arrange: ({ command }) => command({ expectedEvidence: { value: 'p3', source: 9999, learned: 0 } }), code: 'INVALID_VALUE' },
      { name: '学习月不是整数', arrange: ({ command }) => command({ expectedEvidence: { value: 'p3', source: 'witness', learned: 1.5 } }), code: 'INVALID_VALUE' },
    ];
    for (const item of cases) {
      const state = setup();
      const cmd = item.arrange(state);
      const before = hashOf(state.world);
      const events = state.world.nextEvent;
      expect(check(state.world, content, cmd), item.name).toBe(item.code);
      expect(hashOf(state.world), item.name).toBe(before);
      const result = execute(state.world, content, cmd);
      expect(result, item.name).toMatchObject({ ok: false, code: item.code });
      expect(hashOf(state.world), item.name).toBe(before);
      expect(state.world.nextEvent, item.name).toBe(events);
      expect(REASONS[item.code], item.name).toMatch(/\p{Script=Han}/u);
    }
  });

  it('无效地点、已知不在世和不足一千的消息不传播', () => {
    for (const { name, arrange, code } of [
      { name: '无效地点', arrange: (state: ReturnType<typeof setup>) => { state.sender.beliefs[0].value = 'nowhere'; return state.command({ expectedEvidence: evidenceOf(state.sender.beliefs[0]) }); }, code: 'RELAY_BAD_PLACE' },
      { name: '已知不在世', arrange: (state: ReturnType<typeof setup>) => { learn(state.sender, { topic: 'alive', subject: '24', value: 'no', confidence: 10000, source: 'witness', learned: state.world.month }); return state.command(); }, code: 'RELAY_TARGET_GONE' },
      { name: '不足一千', arrange: (state: ReturnType<typeof setup>) => { state.sender.beliefs[0].confidence = 1000; return state.command({ expectedEvidence: evidenceOf(state.sender.beliefs[0]) }); }, code: 'RELAY_TOO_FAINT' },
    ]) {
      const state = setup();
      const cmd = arrange(state);
      const before = hashOf(state.world);
      expect(check(state.world, content, cmd), name).toBe(code);
      expect(execute(state.world, content, cmd), name).toMatchObject({ ok: false, code });
      expect(hashOf(state.world), name).toBe(before);
    }
  });

  it('只看发送人记下的消息，不查远方医师的真实生死与位置', () => {
    const { world, sender, original, command } = setup();
    world.people[24].loc = 'p8';
    world.people[24].died = 0;
    expect(check(world, content, command())).toBeNull();
    const result = succeeded(world, command());
    expect(beliefOf(result.world.people[17], 'location', '24')).toMatchObject({ value: 'p3', confidence: 8000, source: sender.id });
    expect(beliefOf(result.world.people[17], 'location', '24')).not.toEqual(original);

    const hidden = setup();
    const unknown = hidden.command({ healerId: 25 });
    hidden.doctor.died = 0;
    hidden.doctor.loc = 'p8';
    expect(check(hidden.world, content, unknown)).toBe('RELAY_NO_EVIDENCE');
    hidden.world.people[25].died = 0;
    hidden.world.people[25].loc = 'p7';
    expect(check(hidden.world, content, unknown)).toBe('RELAY_NO_EVIDENCE');
  });

  it('只列自己已知且可转告的位置记录，不读真实位置或不知内容', () => {
    const { world, sender } = setup();
    const sim = new Sim(world, content);
    expect(relayableEvidence(sim, sender)).toEqual([{ healer: 24, evidence: { value: 'p3', source: 'witness', learned: 0 } }]);
    sender.beliefs.push({ topic: 'location', subject: '25', value: 'p4', confidence: 1000, source: 32, learned: world.month });
    sender.beliefs.push({ topic: 'location', subject: '23', value: 'nowhere', confidence: 10000, source: 'witness', learned: world.month });
    sender.beliefs.push({ topic: 'alive', subject: '24', value: 'yes', confidence: 10000, source: 'witness', learned: world.month });
    expect(relayableEvidence(sim, sender)).toEqual([{ healer: 24, evidence: { value: 'p3', source: 'witness', learned: 0 } }]);
    const hidden = structuredClone(world);
    hidden.people[24].loc = 'p8';
    hidden.people[24].died = 0;
    expect(relayableEvidence(new Sim(hidden, content), hidden.people[32])).toEqual([{ healer: 24, evidence: { value: 'p3', source: 'witness', learned: 0 } }]);
    learn(sender, { topic: 'alive', subject: '24', value: 'no', confidence: 10000, source: 'witness', learned: world.month });
    expect(relayableEvidence(sim, sender)).toEqual([]);
  });

  it('原文换版或衰减消失时清理回执，不把衰减当作新版本', () => {
    const { world, command } = setup();
    const after = succeeded(world, command()).world;
    const replacement = structuredClone(after);
    learn(replacement.people[32], { topic: 'location', subject: '24', value: 'p4', confidence: 10000, source: 'witness', learned: replacement.month });
    expect(replacement.people[32].relayReceipts).toBeUndefined();
    expect(beliefOf(replacement.people[32], 'location', '24')?.value).toBe('p4');

    const weakened = structuredClone(after);
    const faded = beliefOf(weakened.people[32], 'location', '24')!;
    faded.confidence = 1200;
    for (const edge of Object.values(weakened.relations)) edge.trust = 0;
    beliefsMonth(new Sim(weakened, content));
    expect(weakened.people[32].relayReceipts).toBeUndefined();
    expect(problems(weakened, content)).toEqual([]);

    const decayed = structuredClone(after);
    const original = beliefOf(decayed.people[32], 'location', '24')!;
    original.confidence = 1000;
    original.learned = decayed.month - 12;
    for (const edge of Object.values(decayed.relations)) edge.trust = 0;
    beliefsMonth(new Sim(decayed, content));
    expect(beliefOf(decayed.people[32], 'location', '24')).toBeUndefined();
    expect(decayed.people[32].relayReceipts).toBeUndefined();
    expect(problems(decayed, content)).toEqual([]);
  });

  it('持久化保留回执，严格拒收坏回执，旧档照常升级', async () => {
    const { world, command } = setup();
    const first = succeeded(world, command());
    const after = first.world;
    const bytes = await encodeWorld('转告', after, withHistory(after, first.events), [], false);
    const { world: loaded } = await decodeWorld(bytes, new Map());
    expect(loaded.people[32].relayReceipts).toEqual(after.people[32].relayReceipts);

    const dangling = structuredClone(after);
    dangling.people[32].relayReceipts!.push({ recipient: dangling.people.length, healer: 24, value: 'p3', source: 'witness', learned: 0 });
    expect(danglingPeople(dangling)).toBe(true);
    expect(problems(dangling, content).length).toBeGreaterThan(0);

    const mismatched = structuredClone(after);
    mismatched.people[32].relayReceipts![0].value = 'p4';
    expect(danglingPeople(mismatched)).toBe(true);
    expect(problems(mismatched, content).length).toBeGreaterThan(0);

    const extra = structuredClone(after) as unknown as { people: { relayReceipts: Record<string, unknown>[] }[] };
    extra.people[32].relayReceipts[0].extra = 1;
    expect(worldSchema.safeParse(extra).success).toBe(false);

    const old = structuredClone(world);
    old.engine = '1.102.0';
    old.people[32].relayReceipts = [{ recipient: 17, healer: 24, value: 'p3', source: 'witness', learned: 0 }];
    const upgraded = upgrade(old);
    expect(upgraded.engine).toBe(ENGINE_VERSION);
    expect(upgraded.people[32].relayReceipts).toBeUndefined();
    expect(worldSchema.safeParse(upgraded).success).toBe(true);
    expect(problems(upgraded, content)).toEqual([]);
  });

  it('转告回执只记送达，不把接收者信念或未知人物写进公开文字', () => {
    const { world, patient, doctor, command } = setup();
    const result = succeeded(world, command());
    const event = result.events[0];
    expect(event.who).toEqual([32, 17]);
    expect(event.data).toEqual({ subject: '24', value: 'p3' });
    const text = plain(result.world, eventText(new Names(result.world, content), event));
    expect(text).not.toContain(String(patient.id));
    expect(text).not.toContain(String(doctor.id));
    expect(text).not.toContain('%');
  });
});
