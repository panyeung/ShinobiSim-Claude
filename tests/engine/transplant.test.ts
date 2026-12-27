import { describe, expect, it } from 'vitest';
import { Sim } from '../../src/engine/sim';
import { problems } from '../../src/engine/invariants';
import { conditionOf, treat } from '../../src/engine/systems/health';
import { adjust } from '../../src/engine/systems/supply';
import { ailmentMonth, graft, loseGraft } from '../../src/engine/systems/transplant';
import type { Person, World } from '../../src/engine/types';
import { codeOf, content, idleAll, newWorld, player } from './helpers';

/** 主角、一名能主刀的医师和一具带霜血继的遗体，三者同地。 */
function setup(seed = 'graft'): { world: World; me: Person; surgeon: Person; donor: Person } {
  const world = newWorld(seed);
  idleAll(world);
  world.month = Math.max(world.month, 1);
  const me = player(world);
  const [surgeon, donor] = world.people.filter((person) => person.died === null && person.id !== me.id);
  Object.assign(surgeon, { loc: me.loc, captive: null, clan: null, energy: 1000, careers: [{ career: 'healer', rank: 3, since: 0, issuer: '' }], doctor: { arts: ['surgery1', 'surgery2', 'surgery3'], cases: {}, fame: 0 } });
  surgeon.temper.empathy = 8000;
  Object.assign(donor, { loc: me.loc, died: world.month, blood: 'frost', fused: 0, clan: null });
  Object.assign(me, { coins: 100, blood: null, fused: null, clan: null });
  for (const town of world.settlements) adjust(town, 'herbWound', 9);
  return { world, me, surgeon, donor };
}

describe('伤病大事', () => {
  it('移植要有主刀、遗体和药材；成了得血继并排异，废了还原', () => {
    const { world, surgeon, donor } = setup();
    const command = { type: 'graft', surgeon: surgeon.id, donor: donor.id } as const;
    expect(codeOf(world, command)).toBe(null);
    surgeon.careers = [{ career: 'healer', rank: 2, since: 0, issuer: '' }];
    surgeon.doctor = undefined;
    expect(codeOf(world, command)).toBe('GRAFT_SURGEON');
    let tries = 0;
    for (let seed = 0; seed < 30 && tries === 0; seed += 1) {
      const next = setup(`graft-${seed}`);
      const sim = new Sim(next.world, content);
      const own = [...next.me.natures];
      if (!graft(sim, next.me, next.surgeon, next.donor)) continue;
      tries += 1;
      expect(next.me.blood).toBe('frost');
      expect(conditionOf(next.me, 'rejection')).toBeDefined();
      expect(next.donor.harvested).toBe(true);
      loseGraft(sim, next.me, 'rejected');
      expect(next.me.blood).toBeNull();
      expect(next.me.natures).toEqual(own);
      expect(conditionOf(next.me, 'rejection')).toBeUndefined();
    }
    expect(tries).toBe(1);
  });

  it('不治之症只有顶级医师或神医根治得了', () => {
    const { world, me, surgeon } = setup();
    me.conditions = [{ kind: 'incurable', severity: 3, since: 0, until: world.month + 30, calm: 0 }];
    let cured = false;
    for (let i = 0; i < 40 && !cured; i += 1) {
      surgeon.energy = 1000;
      me.treated = null;
      treat(new Sim(world, content), surgeon, me, 'incurable');
      cured = conditionOf(me, 'incurable') === undefined;
    }
    expect(cured).toBe(true);
  });

  it('起病后存档检查通过，垂危的旁人会去寻访名医', () => {
    const world = newWorld('seek');
    idleAll(world);
    const surgeon = player(world);
    surgeon.careers = [{ career: 'healer', rank: 3, since: 0, issuer: '' }];
    const sim = new Sim(world, content);
    const other = sim.living.find((person) => person.loc !== surgeon.loc && !sim.minor(person) && !sim.isPlayer(person) && person.captive === null)!;
    other.conditions = [{ kind: 'incurable', severity: 3, since: 0, until: world.month + 30, calm: 0 }];
    for (let i = 0; i < 60 && other.activity === null; i += 1) ailmentMonth(sim, () => 1);
    expect(other.activity?.kind).toBe('travel');
    expect(problems(world, content)).toEqual([]);
  });
});
