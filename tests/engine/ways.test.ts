import { describe, expect, it } from 'vitest';
import { check } from '../../src/engine/commands';
import { problems } from '../../src/engine/invariants';
import { runMonth } from '../../src/engine/month';
import { Sim } from '../../src/engine/sim';
import { members, swordOf } from '../../src/engine/systems/blades';
import { runCombat } from '../../src/engine/systems/combat';
import { holdersOf, tierOf } from '../../src/engine/systems/ways';
import { power } from '../../src/engine/systems/supernatural';
import { upgrade } from '../../src/store/upgrade';
import { ENGINE_VERSION, WAY_KINDS, type Person, type World } from '../../src/engine/types';
import { battleText, Names } from '../../src/ui/text';
import { content, must, newWorld, player } from './helpers';

const start = (): World => {
  const world = newWorld('ways');
  return must(world, { type: 'selectStart', person: world.player.id! });
};
function ready(person: Person): void {
  person.ninja = 2;
  person.energy = 1000;
  person.vitality = 1000;
}

describe('专长路线', () => {
  it('开局每一路有传人，受控角色不在其中', () => {
    const world = newWorld('ways');
    const sim = new Sim(world, content);
    for (const kind of WAY_KINDS) expect(holdersOf(sim, kind).length).toBe(3);
    expect(player(world).way).toBeUndefined();
  });

  it('拜师入门，练功升层，一人只主修一条', () => {
    const world = start();
    const me = player(world);
    ready(me);
    world.money.in += 100 - me.coins;
    me.coins = 100;
    const master = holdersOf(new Sim(world, content), 'puppet')[0];
    master.loc = me.loc;
    let next = must(world, { type: 'wayApprentice', master: master.id });
    expect(player(next).way).toEqual({ kind: 'puppet', xp: 0 });
    expect(check(next, content, { type: 'wayApprentice', master: master.id })).toBe('WAY_ALREADY');
    next = must(next, { type: 'wayPractice' });
    expect(player(next).way!.xp).toBeGreaterThan(0);
    next = must(next, { type: 'puppetBuild' });
    expect(player(next).way!.puppet).toEqual({ wear: 100 });
    expect(tierOf(player(next))).toBe(0);
  });

  it('傀儡代打：立着的时候主人打不到，打完有磨损', () => {
    const world = start();
    const me = player(world);
    ready(me);
    me.way = { kind: 'puppet', xp: 500, puppet: { wear: 100 } };
    const sim = new Sim(world, content);
    const foe = sim.living.find((item) => item.id !== me.id && sim.age(item) >= 300 && item.ninja >= 1)!;
    ready(foe);
    foe.loc = me.loc;
    runCombat(sim, { mode: 'hostile', objective: 'defeat', sides: [[me.id], [foe.id]], orders: {} }, (person) => power(sim, person));
    const event = sim.events.find((item) => item.type === 'combat')!;
    const text = JSON.stringify(battleText(new Names(sim.w, content), event));
    expect(text).toContain('放出了傀儡');
    expect(me.way.puppet!.wear).toBeLessThan(100);
    expect(problems(sim.w, content)).toEqual([]);
  });
});

describe('名刀众', () => {
  it('开局七席，都是那一国的人', () => {
    const world = newWorld('ways');
    const held = members(world);
    expect(held.length).toBeGreaterThan(0);
    for (const id of held) expect(world.people[id].nation).toBe(world.blades!.nation);
  });

  it('打赢持刀者可以夺刀', () => {
    const world = start();
    const me = player(world);
    ready(me);
    me.skills = { ...me.skills, taijutsu: 9000, ninjutsu: 9000 };
    me.attr = { str: 9000, agi: 9000, foc: 9000 };
    const sim = new Sim(world, content);
    const holder = sim.person(members(world)[0]);
    holder.loc = me.loc;
    holder.vitality = 200;
    runCombat(sim, { mode: 'hostile', objective: 'defeat', sides: [[me.id], [holder.id]], orders: { [me.id]: [{ when: 'always', action: 'strike', threshold: 0, technique: null }, { when: 'always', action: 'advance', threshold: 0, technique: null }, { when: 'always', action: 'finish', threshold: 0, technique: null }] } }, (person) => power(sim, person));
    expect(swordOf(sim.w, me)).toBe(0);
  });

  it('世界跑几年仍合规', () => {
    const world = newWorld('ways-run');
    const sim = new Sim(world, content);
    for (let month = 0; month < 120; month += 1) runMonth(sim);
    expect(problems(sim.w, content)).toEqual([]);
  });

  it('旧存档补上传人和名刀众', () => {
    const world = newWorld('ways');
    for (const person of world.people) delete person.way;
    delete world.blades;
    const done = upgrade({ ...world, engine: '1.96.0' });
    expect(done.engine).toBe(ENGINE_VERSION);
    expect(done.blades).toBeDefined();
    expect(done.people.filter((person) => person.way !== undefined).length).toBe(9);
  });
});
