import { describe, expect, it } from 'vitest';
import { Sim } from '../../src/engine/sim';
import { doctorLeads, nearbyHealers } from '../../src/ui/sight';
import { makeSeek } from '../engine/expansion/fixtures';
import { content, player } from '../engine/helpers';

function sample() {
  const { world } = makeSeek();
  const me = player(world);
  const doctor = world.people[24];
  doctor.careers = [{ career: 'healer', rank: 3, since: world.month, issuer: 's1' }];
  doctor.activity = null;
  me.beliefs = [{ topic: 'location', subject: '24', value: 'p1', learned: world.month - 1, source: 17, confidence: 6000 }];
  const leads = (all = false) => doctorLeads(new Sim(world, content), me, all).find(item => item.id === doctor.id);
  return { world, me, doctor, leads };
}

describe('按所知寻访名医', () => {
  it('旧消息只指向消息中的地点，全知才指向真址。反复读取不写入世界', () => {
    const { world, me, leads } = sample();
    const before = structuredClone(world);
    for (let i = 0; i < 10; i++) {
      expect(leads()).toEqual({ id: 24, rank: 3, place: 'p1', evidence: me.beliefs[0] });
      expect(leads(true)).toEqual({ id: 24, rank: 3, place: 'p3', evidence: null });
    }
    expect(world).toEqual(before);
  });

  it('远处换地、旅行、被俘或去世，普通视角没有新消息就不变', () => {
    const { world, doctor, leads } = sample();
    const old = leads();
    expect(old).toBeDefined();
    doctor.loc = 'p1';
    expect(leads()).toEqual(old);
    doctor.activity = { kind: 'travel', path: ['p1', 'p2'], leg: 0, legLeft: 1, left: 1, total: 1, contract: null };
    expect(leads()).toEqual(old);
    expect(leads(true)).toBeUndefined();
    doctor.activity = null;
    doctor.captive = { by: 17, since: world.month };
    expect(leads()).toEqual(old);
    expect(leads(true)).toBeUndefined();
    doctor.captive = null;
    doctor.died = world.month;
    expect(leads()).toEqual(old);
    expect(leads(true)).toBeUndefined();
  });

  it('无消息、消息过弱、传闻已故或原址无效时不指路', () => {
    const { world, me, leads } = sample();
    me.beliefs[0].value = 'unknown';
    expect(leads()).toBeUndefined();
    me.beliefs[0].value = 'p1';
    me.beliefs[0].confidence = 999;
    expect(leads()).toBeUndefined();
    me.beliefs[0].confidence = 1000;
    expect(leads()?.place).toBe('p1');
    me.beliefs.push({ topic: 'alive', subject: '24', value: 'no', source: 17, learned: world.month, confidence: 8000 });
    expect(leads()).toBeUndefined();
    me.beliefs = [];
    expect(leads()).toBeUndefined();
    expect(leads(true)?.place).toBe('p3');
  });

  it('当面遇见优先于旧闻，当事人不在场时不凭地点编号认作相遇', () => {
    const { world, me, doctor, leads } = sample();
    const local = (all = false) => nearbyHealers(new Sim(world, content), me, all);
    me.beliefs[0].source = 'witness';
    doctor.loc = me.loc;
    expect(leads()).toEqual({ id: 24, rank: 3, place: me.loc, evidence: null });
    expect(local()).toContain(doctor);
    me.activity = { kind: 'travel', path: ['p2', 'p1'], leg: 0, legLeft: 1, left: 1, total: 1, contract: null };
    expect(leads()?.place).toBe('p1');
    expect(leads()?.evidence?.source).toBe('witness');
    expect(local()).toBeNull();
    expect(local(true)).toContain(doctor);
    me.activity = null;
    doctor.captive = { by: me.id, since: world.month };
    expect(leads()).toBeUndefined();
    expect(local()).not.toContain(doctor);
    doctor.captive = null;
    doctor.careers = [];
    expect(leads()).toBeUndefined();
  });
});
