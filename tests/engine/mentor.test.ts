import { describe, expect, it } from 'vitest';
import { Sim } from '../../src/engine/sim';
import { runMonth } from '../../src/engine/month';
import { bondOf, mentorMonth, rightChoice } from '../../src/engine/systems/mentor';
import { heirsOf, resolveDeaths } from '../../src/engine/systems/death';
import { monthlyXp } from '../../src/engine/systems/activity';
import { problems } from '../../src/engine/invariants';
import type { Person, World } from '../../src/engine/types';
import { codeOf, content, idleAll, must, newWorld, player } from './helpers';

/** 主角是成年的师父，同省有一个十五岁、是主角孩子的弟子。 */
function setup(): { world: World; me: Person; pupil: Person } {
  const world = newWorld('mentor');
  idleAll(world);
  const me = player(world);
  me.born = world.month - 360;
  me.skills.taijutsu = 2000;
  me.energy = 1000;
  const pupil = world.people.find((person) => person.died === null && person.id !== me.id)!;
  Object.assign(pupil, { loc: me.loc, born: world.month - 180, captive: null, activity: null, energy: 1000, parents: [me.id] });
  pupil.skills.taijutsu = 100;
  return { world, me, pupil };
}

describe('培养', () => {
  it('定方向后自己修习多学两成；别人不能指点', () => {
    const { world, pupil } = setup();
    const before = monthlyXp(new Sim(world, content), pupil, 'taijutsu');
    const next = must(world, { type: 'setFocus', pupil: pupil.id, skill: 'taijutsu' });
    expect(monthlyXp(new Sim(next, content), next.people[pupil.id], 'taijutsu')).toBeGreaterThan(before);
    const other = next.people.find((person) => person.died === null && person.id !== next.player.id && person.id !== pupil.id)!;
    expect(codeOf(next, { type: 'setFocus', pupil: other.id, skill: 'taijutsu' })).toBe('NOT_YOUR_PUPIL');
  });

  it('陪练一个月只长弟子，满月不算正式授课', () => {
    const { world, pupil } = setup();
    const next = must(must(world, { type: 'setFocus', pupil: pupil.id, skill: 'taijutsu' }), { type: 'accompany', pupil: pupil.id });
    const me = player(next);
    const [mine, theirs, taught] = [me.skills.taijutsu, next.people[pupil.id].skills.taijutsu, me.taught];
    const sim = new Sim(next, content);
    runMonth(sim);
    expect(next.people[pupil.id].skills.taijutsu).toBeGreaterThan(theirs);
    expect(me.skills.taijutsu).toBeLessThanOrEqual(mine);
    expect(me.taught).toBe(taught);
  });

  it('嫡传弟子只有一个；师父去世后承衣钵、可接手', () => {
    const { world, me, pupil } = setup();
    pupil.parents = [];
    world.mentors.push(`${me.id}>${pupil.id}`);
    world.relations[`${pupil.id}>${me.id}`] = { trust: 1000, affection: 0, fear: 0, obligation: 0, rivalry: 0 };
    const next = must(must(world, { type: 'setFocus', pupil: pupil.id, skill: 'taijutsu' }), { type: 'takeHeir', pupil: pupil.id });
    expect(bondOf(new Sim(next, content), pupil.id)?.heir).toBe(true);
    expect(codeOf(next, { type: 'takeHeir', pupil: pupil.id })).toBe('HEIR_PUPIL_TAKEN');
    const sim = new Sim(next, content);
    expect(heirsOf(sim, me.id).map((person) => person.id)).toContain(pupil.id);
    const before = next.people[pupil.id].skills.taijutsu;
    resolveDeaths(sim, [{ person: player(next), cause: 'age' }]);
    expect(next.people[pupil.id].skills.taijutsu).toBeGreaterThan(before);
    expect(sim.events.some((event) => event.type === 'legacy_passed')).toBe(true);
    expect(next.bonds).toEqual([]);
    expect(problems(next, content).filter((item) => /师徒|嫡传/.test(item))).toEqual([]);
  });

  it('突破时刻：按性情回应，答对涨信任，两年内不再出现', () => {
    const { world, me, pupil } = setup();
    const next = must(world, { type: 'setFocus', pupil: pupil.id, skill: 'taijutsu' });
    const child = next.people[pupil.id];
    child.stress = 800;
    child.temper = { ...child.temper, ambition: 9000, empathy: 1000, caution: 1000, curiosity: 1000 };
    expect(rightChoice(child)).toBe('push');
    for (let tries = 0; tries < 500 && next.breakthrough === undefined; tries += 1) mentorMonth(new Sim(next, content));
    expect(next.breakthrough).toMatchObject({ pupil: child.id, mentor: me.id, kind: 'setback' });
    const trust = new Sim(next, content).relation(child.id, me.id).trust;
    const after = must(next, { type: 'breakthrough', choice: 'push' });
    expect(new Sim(after, content).relation(child.id, me.id).trust).toBeGreaterThan(trust);
    expect(after.breakthrough).toBeUndefined();
    for (let tries = 0; tries < 200; tries += 1) mentorMonth(new Sim(after, content));
    expect(after.breakthrough).toBeUndefined();
  });
});
