import { describe, expect, it } from 'vitest';
import { Sim } from '../../src/engine/sim';
import { bloodKnown, bloodMonth, BLOOD, omenStage, pairOf, tryAwaken } from '../../src/engine/systems/blood';
import { createPerson } from '../../src/engine/systems/family';
import { bodyReady } from '../../src/engine/systems/grade';
import { techniqueCost } from '../../src/engine/systems/chakra';
import { natureDamage } from '../../src/engine/systems/nature';
import { upgrade } from '../../src/store/upgrade';
import { bloodHouses } from '../../src/ui/blood-text';
import { BLOODS, type Person, type World } from '../../src/engine/types';
import { content, newWorld } from './helpers';

const moves = content.techniques.filter((item) => item.blood !== undefined);
const carrier = (sim: Sim): Person => sim.living.find((person) => person.blood !== null)!;

describe('血继', () => {
  it('五种都只由不相克的两属性合成，各有两招', () => {
    for (const id of BLOODS) {
      expect(moves.filter((item) => item.blood === id)).toHaveLength(2);
      expect(pairOf(BLOOD[id].natures)).toBe(id);
    }
    expect(pairOf(['fire', 'wind'])).toBeNull();
    expect(pairOf(['fire'])).toBeNull();
  });

  it('开局两个家族带血继，有一人已经觉醒', () => {
    const world = newWorld();
    const houses = new Set(world.people.filter((person) => person.blood !== null).map((person) => person.clan));
    expect(houses.size).toBe(2);
    expect(world.bloods).toHaveLength(2);
    expect(world.people.filter((person) => person.fused !== null)).toHaveLength(1);
  });

  it('双亲带血继时子女有机会承继', () => {
    const sim = new Sim(structuredClone(newWorld()), content);
    const parent = carrier(sim);
    const kids = Array.from({ length: 200 }, () => createPerson(sim, { surname: parent.surname, born: sim.w.month, loc: parent.loc, clan: parent.clan, parents: [parent.id] }));
    const got = kids.filter((person) => person.blood === parent.blood);
    expect(got.length).toBeGreaterThan(60);
    expect(got.length).toBeLessThan(120);
  });

  it('两种属性齐备、年纪与忍术够了才觉醒，觉醒了才学得会血继招式', () => {
    const sim = new Sim(structuredClone(newWorld()), content);
    const person = sim.living.find((item) => item.blood !== null && item.fused === null && sim.age(item) >= 168)!;
    const move = moves.find((item) => item.blood === person.blood && item.minXp === 900)!;
    person.attr = { str: 9000, agi: 9000, foc: 9000 };
    person.control = 9000;
    person.skills.ninjutsu = 1000;
    person.natures = [BLOOD[person.blood!].natures[0]];
    tryAwaken(sim, person, 10000);
    expect(person.fused).toBeNull();
    expect(bodyReady(person, move)).toBe(false);
    person.natures = [...BLOOD[person.blood!].natures];
    tryAwaken(sim, person, 10000);
    expect(person.fused).toBe(sim.w.month);
    expect(person.techniques).toContain(move.id);
  });

  it('血继招式查克拉多耗三成，两种属性任一占到地利与相克都算', () => {
    const person = structuredClone(newWorld().people[0]);
    person.control = 6000;
    const move = moves.find((item) => item.blood === 'frost')!;
    const { blood: _blood, ...plain } = move;
    expect(techniqueCost(person, move)).toBe(Math.floor((techniqueCost(person, plain) * 130) / 100));
    expect(natureDamage(person, move, 'water', { natures: ['thunder'] })).toBe(125);
    expect(natureDamage(person, move, 'fire', { natures: ['fire'] })).toBe(100 - 10 + 15 - 15);
  });

  it('外人不知道谁带血继，当众使过就人人知道', () => {
    const sim = new Sim(structuredClone(newWorld()), content);
    const person = carrier(sim);
    const stranger = sim.living.find((item) => item.clan !== person.clan && !item.parents.includes(person.id) && !person.parents.includes(item.id))!;
    expect(bloodKnown(sim, stranger, person)).toBe(false);
    expect(bloodKnown(sim, null, person)).toBe(true);
    person.unveiled = true;
    expect(bloodKnown(sim, stranger, person)).toBe(true);
  });

  it('受控角色分步察觉，血脉断绝记一笔', () => {
    const sim = new Sim(structuredClone(newWorld()), content);
    const person = carrier(sim);
    person.born = sim.w.month - 100;
    person.skills.ninjutsu = 0;
    expect(omenStage(person, sim.age(person))).toBe(1);
    sim.w.player.id = person.id;
    bloodMonth(sim);
    expect(person.omen).toBe(1);
    for (const item of sim.w.people) if (item.blood === person.blood) item.blood = null;
    const lost = person.blood;
    bloodMonth(sim);
    expect(sim.events.some((event) => event.type === 'blood_omen')).toBe(true);
    expect(sim.w.bloods).not.toContain(lost);
  });

  it('旧存档按种子补两家血继，同一份存档补出来一样', () => {
    const old = structuredClone(newWorld()) as unknown as { engine: string; bloods?: unknown; people: Record<string, unknown>[] };
    old.engine = '1.38.0';
    delete old.bloods;
    for (const person of old.people) for (const key of ['blood', 'fused', 'omen', 'unveiled']) delete person[key];
    const a = upgrade(structuredClone(old) as unknown as World);
    const b = upgrade(structuredClone(old) as unknown as World);
    expect(a.people).toEqual(b.people);
    expect(a.bloods).toHaveLength(2);
    expect(a.people.every((person) => person.fused === null)).toBe(true);
  });
});

describe('血继传闻', () => {
  it('说得出开局两家的姓氏', () => {
    const world = newWorld();
    const houses = bloodHouses(world);
    expect(houses.map((item) => item.blood).sort()).toEqual([...world.bloods].sort());
    expect(new Set(houses.map((item) => item.clan)).size).toBe(2);
  });
});
