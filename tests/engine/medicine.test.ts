import { describe, expect, it } from 'vitest';
import { Sim, effective } from '../../src/engine/sim';
import { addInjury, conditionOf, diseaseMonth, firstAid, healersMonth, mend, poison, spare, usesPoison } from '../../src/engine/systems/health';
import type { Person, World } from '../../src/engine/types';
import { codeOf, content, idleAll, must, newWorld, player } from './helpers';

/** 主角与一名同地的医师；别的医师不算。 */
function setup(): { world: World; me: Person; healer: Person } {
  const world = newWorld('medicine');
  idleAll(world);
  const me = player(world);
  const [healer, ...rest] = world.people.filter((person) => person.died === null && person.id !== me.id);
  for (const person of rest) person.careers = [];
  Object.assign(healer, { loc: me.loc, captive: null, parents: [], clan: null, careers: [{ career: 'healer', rank: 2, since: 0, issuer: '' }] });
  Object.assign(healer.temper, { empathy: 5500, ambition: 5000 });
  Object.assign(me, { coins: 20, careers: [], clan: null });
  return { world, me, healer };
}

describe('旧伤与求医', () => {
  it('重伤好全时可能落下旧伤，轻伤不会，每处最多一道', () => {
    const { world, me } = setup();
    const sim = new Sim(world, content);
    const person = sim.person(me.id);
    for (let i = 0; i < 40; i += 1) {
      addInjury(person, { area: 'leg', level: 1, months: 2 });
      mend(sim, person, 2);
    }
    expect(person.scars).toBeUndefined();
    const before = effective(person, 'agi');
    for (let i = 0; i < 40; i += 1) {
      addInjury(person, { area: 'leg', level: 3, months: 8 });
      mend(sim, person, 8);
    }
    expect(person.scars).toEqual(['leg']);
    expect(effective(person, 'agi')).toBeLessThan(before);
  });

  it('上门求治付诊金；付不起时不仁厚的医师不接，危重照救', () => {
    const { world, me, healer } = setup();
    me.injuries = [{ area: 'arm', level: 2, months: 4 }];
    const next = must(world, { type: 'seekCare', healer: healer.id, target: 'injury:arm' });
    expect(player(next).coins).toBe(16);
    healer.temper.empathy = 2000;
    me.coins = 0;
    expect(codeOf(world, { type: 'seekCare', healer: healer.id, target: 'injury:arm' })).toBe('INSUFFICIENT_COINS');
    me.injuries[0].level = 3;
    expect(codeOf(world, { type: 'seekCare', healer: healer.id, target: 'injury:arm' })).toBe(null);
  });

  it('旧伤要二级医师和够高的查克拉控制；电脑医师不替主角花钱', () => {
    const { world, me, healer } = setup();
    me.scars = ['head'];
    healer.control = 1000;
    expect(codeOf(world, { type: 'seekCare', healer: healer.id, target: 'scar:head' })).toBe('SCAR_REQUIREMENTS');
    healer.control = 6000;
    healer.energy = 1000;
    const sim = new Sim(world, content);
    healersMonth(sim);
    expect(player(sim.w).coins).toBe(20);
    expect(codeOf(world, { type: 'seekCare', healer: healer.id, target: 'scar:head' })).toBe(null);
  });

  it('开诊要有医师资格，开诊后闲月接诊收钱', () => {
    const { world, me, healer } = setup();
    expect(codeOf(world, { type: 'clinic', price: 'fair' })).toBe('HEALER_REQUIRED');
    me.careers = [{ career: 'healer', rank: 1, since: 0, issuer: '' }];
    healer.careers = [];
    healer.coins = 10;
    healer.injuries = [{ area: 'torso', level: 2, months: 4 }];
    const next = must(world, { type: 'clinic', price: 'fair' });
    const sim = new Sim(next, content);
    healersMonth(sim);
    expect(sim.person(healer.id).coins).toBe(6);
  });
});

describe('中毒与急救', () => {
  it('中毒只耗到底线，到期自己好；解毒要控制够', () => {
    const { world, me, healer } = setup();
    const sim = new Sim(world, content);
    const person = sim.person(me.id);
    poison(sim, person, 3);
    person.vitality = 320;
    diseaseMonth(sim);
    expect(person.vitality).toBe(300);
    healer.control = 1000;
    expect(codeOf(world, { type: 'seekCare', healer: healer.id, target: 'poison' })).toBe('POISON_REQUIREMENTS');
    sim.w.month += 8;
    diseaseMonth(sim);
    expect(conditionOf(person, 'poison')).toBeUndefined();
  });

  it('急救把重伤降一级', () => {
    const { world, me, healer } = setup();
    const sim = new Sim(world, content);
    const person = sim.person(me.id);
    addInjury(person, { area: 'arm', level: 3, months: 8 });
    firstAid(sim, sim.person(healer.id), person);
    expect(person.injuries).toEqual([{ area: 'arm', level: 2, months: 4, tended: true }]);
  });
});

describe('用毒与救治对手', () => {
  it('受控角色默认不用毒，开了才用；电脑角色看性情', () => {
    const { world, me } = setup();
    me.skills.medicine = 100;
    expect(codeOf(world, { type: 'venom', on: true })).toBe('VENOM_REQUIREMENTS');
    me.skills.medicine = 500;
    me.temper.empathy = 0;
    expect(usesPoison(me, true)).toBe(false);
    expect(usesPoison(me, false)).toBe(true);
    expect(usesPoison(player(must(world, { type: 'venom', on: true })), true)).toBe(true);
  });

  it('救治对手降伤并记人情', () => {
    const { world, me, healer } = setup();
    const sim = new Sim(world, content);
    const foe = sim.person(healer.id);
    addInjury(foe, { area: 'arm', level: 2, months: 4 });
    const before = sim.relation(foe.id, me.id).obligation;
    spare(sim, sim.person(me.id), foe);
    expect(foe.injuries[0]).toMatchObject({ level: 1, months: 2, tended: true });
    expect(sim.relation(foe.id, me.id).obligation).toBeGreaterThan(before);
  });
});
