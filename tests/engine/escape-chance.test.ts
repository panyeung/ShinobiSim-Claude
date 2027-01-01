import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { execute } from '../../src/engine/commands';
import { Sim } from '../../src/engine/sim';
import { escapeChance, tryEscape } from '../../src/engine/systems/health';
import type { Person, World } from '../../src/engine/types';
import { escapeOdds, percent } from '../../src/ui/text';
import { content, idleAll, newWorld, player } from './helpers';

interface Scene { world: World; me: Person; other: Person }

function scene(seed = 'escape'): Scene {
  const world = newWorld(seed);
  idleAll(world);
  const me = player(world);
  const other = world.people.find((person) => person.died === null && person.id !== me.id && person.captive === null && person.loc.startsWith('p'));
  if (other === undefined) throw new Error('找不到另一个在世的成年人');
  for (const person of [me, other]) {
    person.injuries = [];
    person.scars = [];
    person.captive = null;
    person.activity = null;
    person.escapeTried = null;
    Object.assign(person, { energy: 1000, vitality: 1000 });
  }
  return { world, me, other };
}

const agi = fc.integer({ min: 0, max: 15000 });
const combo = fc.record({ captiveAgi: agi, captorAgi: agi, watched: fc.boolean() });

describe('逃脱成算', () => {
  it('任意属性组合下，成功与失败事件的 chance 精确等于 escapeChance，看管者为玩家时减半', () => {
    const base = scene();
    fc.assert(fc.property(combo, ({ captiveAgi, captorAgi, watched }) => {
      const captiveId = watched ? base.other.id : base.me.id;
      const captorId = watched ? base.me.id : base.other.id;
      for (const success of [true, false]) {
        const world = structuredClone(base.world);
        const sim = new Sim(world, content);
        world.player.id = watched ? captorId : captiveId;
        const captive = world.people[captiveId];
        const captor = world.people[captorId];
        captive.attr.agi = captiveAgi;
        captor.attr.agi = captorAgi;
        captive.injuries = [];
        captor.injuries = [];
        captive.captive = { by: captorId, since: world.month };
        captive.activity = null;
        captive.escapeTried = null;
        const expected = escapeChance(captive, captor, sim.isPlayer(captor));
        expect(sim.isPlayer(captor)).toBe(watched);
        if (watched) expect(expected).toBe(Math.floor(escapeChance(captive, captor, false) / 2));
        sim.chance = () => success;
        expect(tryEscape(sim, captive)).toBe(success);
        const event = sim.events.at(-1)!;
        expect(event.type).toBe(success ? 'escape_succeeded' : 'escape_failed');
        expect(event.data.chance).toBe(expected);
        expect(event.data.chance).toBe(escapeChance(captive, captor, sim.isPlayer(captor)));
        if (success) expect(captive.captive).toBeNull();
        else {
          expect(captive.captive).not.toBeNull();
          expect(captive.escapeTried).toBe(world.month);
        }
      }
    }), { numRuns: 100, seed: 20270101 });
  });

  it('界面显示的成算文本与 percent(escapeChance(...)) 完全一致', () => {
    const base = scene();
    fc.assert(fc.property(combo, ({ captiveAgi, captorAgi, watched }) => {
      const captive = structuredClone(base.me);
      const captor = structuredClone(base.other);
      captive.attr.agi = captiveAgi;
      captor.attr.agi = captorAgi;
      captive.injuries = [];
      captor.injuries = [];
      captive.scars = [];
      captor.scars = [];
      expect(escapeOdds(captive, captor, watched)).toBe(percent(escapeChance(captive, captor, watched)));
      if (watched) expect(escapeOdds(captive, captor, true)).toBe(percent(Math.floor(escapeChance(captive, captor, false) / 2)));
    }), { numRuns: 200, seed: 20270101 });
  });

  it('玩家被俘时 escape 命令写入的 chance 与界面成算同源', () => {
    const base = scene();
    const world = structuredClone(base.world);
    const holder = world.people[base.other.id];
    const me = world.people[base.me.id];
    world.player.id = me.id;
    me.captive = { by: holder.id, since: world.month };
    me.activity = null;
    me.escapeTried = null;
    const result = execute(world, content, { type: 'escape' });
    if (!result.ok) throw new Error(result.code);
    const events = result.events.filter((event) => event.type === 'escape_succeeded' || event.type === 'escape_failed');
    expect(events).toHaveLength(1);
    expect(events[0].data.chance).toBe(escapeChance(me, holder, false));
    expect(escapeOdds(me, holder, false)).toBe(percent(Number(events[0].data.chance)));
  });
});
