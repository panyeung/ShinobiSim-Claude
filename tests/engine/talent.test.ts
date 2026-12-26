import { describe, expect, it } from 'vitest';
import { Sim, trainingXp } from '../../src/engine/sim';
import { bodyReady, gradeOf } from '../../src/engine/systems/grade';
import { controlBars, techniqueCost } from '../../src/engine/systems/chakra';
import { GENIN_XP, nextNinja, NINJA_DEEDS, NINJA_POWER, ninjaPower, ninjaRankFor } from '../../src/engine/systems/ninja';
import { gradeOfCap, midCap, rollGrade, TALENTS, TRAITS, type Trait } from '../../src/engine/systems/talent';
import { upgrade } from '../../src/store/upgrade';
import { SKILLS, type Person, type Skill, type World } from '../../src/engine/types';
import { execute } from '../../src/engine/commands';
import { content, newWorld, player } from './helpers';

const art = (id: string) => content.techniques.find((item) => item.id === id)!;
const copy = (person: Person): Person => structuredClone(person);

describe('天赋', () => {
  it('没有父母时按占比抽，有父母时落在两人附近', () => {
    let at = 0;
    const roll = (bound: number): number => (at++ * 7919) % bound;
    const seen = Array.from({ length: 2000 }, () => rollGrade(roll, []));
    expect(Math.min(...seen)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...seen)).toBeLessThan(TALENTS.length);
    for (let i = 0; i < 200; i += 1) expect(Math.abs(rollGrade(roll, [5, 5]) - 5)).toBeLessThanOrEqual(2);
    for (let grade = 0; grade < TALENTS.length; grade += 1) expect(gradeOfCap(midCap(grade))).toBe(grade);
  });

  it('技能天赋决定修习快慢', () => {
    const person = copy(newWorld().people[0]);
    person.talent.ninjutsu = 0;
    person.talent.taijutsu = 7;
    expect(trainingXp(content, person, 400, 'ninjutsu')).toBe(10);
    expect(trainingXp(content, person, 400, 'taijutsu')).toBe(35);
  });

  it('学招要属性够，A 级忍术还要查克拉控制够', () => {
    const person = copy(player(newWorld()));
    const high = content.techniques.find((item) => item.skill === 'ninjutsu' && gradeOf(item) === 'S')!;
    person.attr = { str: 9000, agi: 9000, foc: 9000 };
    person.control = 4900;
    expect(bodyReady(person, high)).toBe(false);
    expect(controlBars(person, high)).toBe(true);
    person.control = 5000;
    expect(bodyReady(person, high)).toBe(true);
    expect(controlBars(person, high)).toBe(false);
    person.attr.foc = 100;
    expect(bodyReady(person, high)).toBe(false);
  });

  it('控制超过要求越多越省查克拉，最多省两成', () => {
    const person = copy(player(newWorld()));
    const fire = art('t05');
    const cost = (control: number): number => techniqueCost({ ...person, control }, fire);
    const plain = (control: number): number => Math.floor((fire.energy * (15000 - control)) / 10000);
    expect(cost(0)).toBe(plain(0));
    expect(cost(4000)).toBeLessThan(plain(4000));
    expect(cost(10000)).toBeGreaterThanOrEqual(Math.floor((plain(10000) * 8) / 10));
  });

  it('实力和实绩够了升忍者等级，只升不降', () => {
    const person = copy(player(newWorld()));
    person.ninja = 0;
    person.skills = { ...person.skills, ninjutsu: 0, taijutsu: 0, genjutsu: 0 };
    expect(ninjaRankFor(person, 300)).toBe(0);
    person.skills.taijutsu = 100;
    person.deeds = 0;
    expect(ninjaRankFor(person, 143)).toBe(0);
    expect(ninjaRankFor(person, 144)).toBe(1);
    person.skills.taijutsu = 3000;
    person.deeds = 100;
    expect(ninjaRankFor(person, 300)).toBe(3);
    person.ninja = 3;
    person.skills.taijutsu = 0;
    expect(ninjaRankFor(person, 300)).toBe(3);
  });

  it('旧存档按总资质换算天赋，同一份存档结果固定', () => {
    const world = newWorld();
    const old = structuredClone(world) as unknown as { engine: string; people: Record<string, unknown>[] };
    old.engine = '1.29.0';
    for (const person of old.people) {
      person.aptitude = 10000;
      delete person.talent;
      delete person.ninja;
      delete person.deeds;
      (person.genes as Record<string, unknown>).aptitude = [10000, 10000];
    }
    const first = upgrade(structuredClone(old) as unknown as World);
    expect(upgrade(structuredClone(old) as unknown as World)).toEqual(first);
    new Sim(first, content);
    for (const person of first.people) {
      expect(Object.values(person.talent).every((grade) => grade >= 2 && grade <= 4)).toBe(true);
      expect('aptitude' in person).toBe(false);
      if (world.month - person.born >= 192) expect(person.attr).toEqual(world.people[person.id].attr);
    }
  });
});

describe('新来的人', () => {
  it('自定角色按给定经验该会的招，开局就会', () => {
    const world = newWorld('custom-knows');
    const talent = Object.fromEntries([...SKILLS, ...TRAITS].map((key) => [key, 3])) as Record<Skill | Trait, number>;
    const out = execute(world, content, { type: 'createProtagonist', protagonist: { mode: 'unrestricted', name: '老松', clan: 'c1', bloodline: null, age: 600, talent, skills: { taijutsu: 900 } } });
    if (!out.ok) throw new Error(out.code);
    const me = out.world.people[out.world.player.id!];
    expect(bodyReady(me, art('t09'))).toBe(true);
    expect(me.techniques).toContain('t09');
  });
});

describe('离下一级还差什么', () => {
  it('给出实力与实绩的差额，上忍没有下一级', () => {
    const me = copy(player(newWorld('next-rank')));
    me.ninja = 0;
    me.skills.taijutsu = 0; me.skills.ninjutsu = 0; me.skills.genjutsu = 0;
    expect(nextNinja(me, 200)).toEqual({ rank: 1, age: 0, skill: GENIN_XP, power: 0, deeds: 0 });
    me.ninja = 1;
    me.deeds = 2;
    expect(nextNinja(me, 200)).toEqual({ rank: 2, age: 0, skill: 0, power: NINJA_POWER[2] - ninjaPower(me), deeds: NINJA_DEEDS[2] - 2 });
    me.ninja = 3;
    expect(nextNinja(me, 200)).toBeNull();
  });
});
