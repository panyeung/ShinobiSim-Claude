import { describe, expect, it } from 'vitest';
import { Sim } from '../../src/engine/sim';
import { mayInherit } from '../../src/engine/systems/clan-art';
import { bodyReady } from '../../src/engine/systems/grade';
import { needXp } from '../../src/engine/systems/nature';
import { artOfClan } from '../../src/engine/systems/secrets';
import { askOptions, teachOptions } from '../../src/ui/pages/person-lessons';
import type { Person } from '../../src/engine/types';
import { content, must, newWorld, player } from '../engine/helpers';

const ready = (person: Person): void => {
  person.skills.taijutsu = 2000;
  Object.assign(person.attr, { str: 9000, agi: 9000, foc: 9000 });
  person.control = 9000;
  person.natures = ['fire'];
  person.techniques = [];
  person.clan = 'c2';
  person.bloodline = null;
  person.parents = [];
  person.guardians = [];
};

describe('人物页指名传授与求教的选项', () => {
  it('外族学不到的秘传不出现在两个下拉里，公开招式照常出现', () => {
    const world = newWorld('person-lessons');
    must(world, { type: 'selectStart', person: world.player.id! });
    const me = player(world);
    const other = world.people.find((person) => person.died === null && person.id !== me.id)!;
    for (const person of [me, other]) ready(person);
    world.couples = world.couples.filter((couple) => ![me.id, other.id].includes(couple.a) && ![me.id, other.id].includes(couple.b));
    const sim = new Sim(world, content);
    const art = artOfClan(sim, 'c1')!;
    for (const person of [me, other]) {
      expect(bodyReady(person, art)).toBe(true);
      expect(needXp(person, art)).toBeLessThanOrEqual(person.skills.taijutsu);
      expect(mayInherit(sim, person, art)).toBe(false);
    }
    me.techniques = [art.id, 't02'];
    expect(teachOptions(sim, content, me, other, 'taijutsu').map((item) => item.id)).toEqual(['t02']);
    other.techniques = [art.id, 't02'];
    me.techniques = [];
    expect(askOptions(sim, content, other, me, 'taijutsu').map((item) => item.id)).toEqual(['t02']);
  });

  it('本族子弟仍能看到家传秘传', () => {
    const world = newWorld('person-lessons-kin');
    must(world, { type: 'selectStart', person: world.player.id! });
    const me = player(world);
    const kin = world.people.find((person) => person.died === null && person.id !== me.id)!;
    for (const person of [me, kin]) ready(person);
    kin.clan = 'c1';
    kin.bloodline = 'b1';
    world.couples = world.couples.filter((couple) => ![me.id, kin.id].includes(couple.a) && ![me.id, kin.id].includes(couple.b));
    const sim = new Sim(world, content);
    const art = artOfClan(sim, 'c1')!;
    expect(mayInherit(sim, kin, art)).toBe(true);
    me.techniques = [art.id];
    expect(teachOptions(sim, content, me, kin, 'taijutsu').map((item) => item.id)).toEqual([art.id]);
  });
});
