import { describe, expect, it } from 'vitest';
import { Sim, vitalityCap } from '../../src/engine/sim';
import { chakraMax } from '../../src/engine/systems/chakra';
import { addInjury, mortalityRisk, treat } from '../../src/engine/systems/health';
import { expectedSpan, LIFE, nurture, settleWaning, shorten, spanOf } from '../../src/engine/systems/lifespan';
import { upgrade } from '../../src/store/upgrade';
import type { Person, World } from '../../src/engine/types';
import { codeOf, content, must, newWorld, player } from './helpers';

const fresh = (): { world: World; sim: Sim; me: Person } => {
  const world = newWorld('lifespan');
  const sim = new Sim(world, content);
  return { world, sim, me: player(world) };
};

describe('寿命', () => {
  it('每个人寿元不一样，上了年纪的人一开局不会到头', () => {
    const { world } = fresh();
    const living = world.people.filter((person) => person.died === null);
    expect(new Set(living.map((person) => person.span.born)).size).toBeGreaterThan(20);
    for (const person of living) {
      expect(person.span.born).toBeGreaterThanOrEqual(LIFE.least);
      expect(person.span.born - (world.month - person.born)).toBeGreaterThanOrEqual(LIFE.grace);
    }
  });

  it('重伤折寿，医治补回一些；调养有总上限', () => {
    const { sim, me } = fresh();
    const born = spanOf(me);
    addInjury(sim, me, { area: 'leg', level: 3, months: 8 });
    expect(spanOf(me)).toBe(born - LIFE.wound[3]);
    const healer = sim.living.find((person) => person.id !== me.id)!;
    healer.careers = [{ career: 'healer', rank: 3, since: 0, issuer: '' }];
    for (let i = 0; i < 20 && me.injuries[0]?.tended === undefined; i += 1) {
      healer.energy = 1000;
      me.treated = null;
      treat(sim, healer, me, 'injury:leg');
    }
    expect(spanOf(me)).toBe(born - LIFE.wound[3] + Math.floor(LIFE.wound[3] / 2));
    nurture(sim, me, 500);
    expect(me.span.care).toBe(LIFE.careMost);
    shorten(sim, me, 'forbidden', 5000);
    expect(spanOf(me)).toBe(LIFE.floor);
  });

  it('离寿终近了才衰退，添寿能缓回来，过了寿终很快走', () => {
    const { world, sim, me } = fresh();
    const cap = { life: vitalityCap(me), chakra: chakraMax(me) };
    settleWaning(sim, me);
    expect(me.waning).toBeUndefined();
    me.born = world.month - spanOf(me) + 12;
    settleWaning(sim, me);
    expect(vitalityCap(me)).toBeLessThan(cap.life);
    expect(chakraMax(me)).toBeLessThan(cap.chakra);
    expect(mortalityRisk(sim, me).age).toBe(content.rules.mortality70);
    const before = me.waning!;
    nurture(sim, me, 24);
    expect(me.waning!).toBeLessThan(before);
    me.born = world.month - expectedSpan(world, me) - 1;
    expect(mortalityRisk(sim, me).age).toBe(content.rules.mortality80);
  });

  it('沙盒倍率乘在各人的寿元上', () => {
    const { world, me } = fresh();
    world.settings.lifespanBP = 20000;
    expect(expectedSpan(world, me)).toBe(spanOf(me) * 2);
  });

  it('补方要年纪、药材和钱，一年一次', () => {
    const { world, me } = fresh();
    expect(codeOf(world, { type: 'nourish', good: 'jade' })).toBe('NOURISH_TOO_YOUNG');
    me.born = world.month - LIFE.careAge;
    me.activity = null;
    me.coins = 100;
    me.goods = { jade: 2 };
    const after = must(world, { type: 'nourish', good: 'jade' });
    expect(player(after).span.care).toBe(LIFE.nourishMonths);
    expect(player(after).coins).toBe(80);
    expect(codeOf(after, { type: 'nourish', good: 'jade' })).toBe('NOURISH_TOO_SOON');
  });

  it('旧存档补上寿元，很老的人不会一打开就成批老死', () => {
    const { world } = fresh();
    const old = structuredClone(world) as World;
    old.engine = '1.60.0';
    for (const person of old.people) delete (person as Partial<Person>).span;
    for (const person of old.people.slice(0, 5)) person.born = old.month - 1200;
    const next = upgrade(old);
    for (const person of next.people.filter((item) => item.died === null)) expect(person.span.born - (next.month - person.born)).toBeGreaterThanOrEqual(LIFE.grace);
    expect(upgrade(old).people.map((person) => person.span.born)).toEqual(next.people.map((person) => person.span.born));
  });
});
