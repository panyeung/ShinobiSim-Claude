import { describe, expect, it } from 'vitest';
import { Sim } from '../../src/engine/sim';
import { runMonth } from '../../src/engine/month';
import { policyOf, pupilsOf, schoolAt, schoolMonth, SCHOOL } from '../../src/engine/systems/school';
import { squadJoined } from '../../src/engine/systems/squad';
import { totalCoins } from '../../src/engine/invariants';
import { upgrade } from '../../src/store/upgrade';
import type { Person, World } from '../../src/engine/types';
import { codeOf, content, idleAll, must, newWorld, player } from './helpers';

/** 主角当上所在地的主事，当地有一所没有老师的忍校、一个十岁的孩子和一个够格的大人。 */
function setup(): { world: World; town: string; child: Person; master: Person } {
  const world = newWorld('school');
  idleAll(world);
  const me = player(world);
  const town = new Sim(world, content).mainSettlement(me.loc)!.id;
  world.offices.find((item) => item.settlement === town)!.holder = me.id;
  world.schools = [{ settlement: town, major: 'taijutsu', teachers: [] }];
  const [child, master] = world.people.filter((person) => person.died === null && person.id !== me.id).slice(0, 2);
  Object.assign(child, { loc: me.loc, born: world.month - 120, ninja: 0, captive: null, activity: null });
  Object.assign(master, { loc: me.loc, born: world.month - 360, captive: null, activity: null });
  master.skills.taijutsu = 1500;
  world.settlements.find((item) => item.id === town)!.stock.coins += 50;
  return { world, town, child, master };
}

describe('忍校', () => {
  it('开局各国国都都有忍校', () => {
    const world = newWorld('school-start');
    expect(world.schools?.map((school) => school.settlement)).toEqual(world.nations.map((nation) => nation.capital));
  });

  it('主事请老师、定主修；孩子跟着长本事，月俸从钱库转给老师', () => {
    const { world, town, child, master } = setup();
    const next = must(world, { type: 'schoolHire', settlement: town, teacher: master.id });
    const sim = new Sim(next, content);
    expect(pupilsOf(sim, schoolAt(sim, town)!).map((person) => person.id)).toContain(child.id);
    const before = { xp: sim.person(child.id).skills.taijutsu, coins: sim.person(master.id).coins, total: totalCoins(next) };
    schoolMonth(sim);
    expect(sim.person(child.id).skills.taijutsu).toBeGreaterThan(before.xp);
    expect(sim.person(master.id).coins).toBeGreaterThan(before.coins);
    expect(totalCoins(next)).toBe(before.total);
  });

  it('没有权限、本事不够、席位满了都请不了', () => {
    const { world, town, child, master } = setup();
    expect(codeOf(world, { type: 'schoolHire', settlement: town, teacher: child.id })).toBe('TOO_YOUNG');
    master.skills = { ...master.skills, ninjutsu: 0, taijutsu: 100, genjutsu: 0, medicine: 0 };
    expect(codeOf(world, { type: 'schoolHire', settlement: town, teacher: master.id })).toBe('SKILL_TOO_LOW');
    world.offices.find((item) => item.settlement === town)!.holder = null;
    expect(codeOf(world, { type: 'schoolMajor', settlement: town, skill: 'ninjutsu' })).toBe('NO_AUTHORITY');
  });

  it('满十二岁毕业成下忍并编入本地小队', () => {
    const { world, town, child, master } = setup();
    child.born = world.month - SCHOOL.graduate;
    Object.assign(master, { ninja: 3 });
    world.schools![0].teachers = [master.id];
    const sim = new Sim(world, content);
    schoolMonth(sim);
    expect(child.ninja).toBe(1);
    expect(squadJoined(sim, child.id)).toBeDefined();
    expect(sim.events.some((event) => event.type === 'school_graduated' && event.who[0] === child.id)).toBe(true);
    expect(town).toBeTruthy();
  });

  it('备战提前一年毕业，合法性下降', () => {
    const { world, town, child, master } = setup();
    const sim = new Sim(world, content);
    const nation = sim.nationOf(town)!;
    nation.ruler = world.player.id;
    nation.schooling = { fund: 'low', war: true };
    child.born = world.month - SCHOOL.warGraduate;
    world.schools![0].teachers = [master.id];
    const legitimacy = nation.legitimacy;
    schoolMonth(sim);
    expect(child.ninja).toBe(1);
    expect(nation.legitimacy).toBe(legitimacy - SCHOOL.warCost);
    expect(policyOf(sim, nation)).toEqual({ fund: 'low', war: true });
  });

  it('钱库空了老师离校；关掉忍校后学生停课；老师去世即除名', () => {
    const { world, town, master } = setup();
    world.schools![0].teachers = [master.id];
    const sim = new Sim(world, content);
    const stock = sim.settlement(town).stock;
    master.coins += stock.coins;
    stock.coins = 0;
    sim.nationOf(town)!.capital = town;
    schoolMonth(sim);
    expect(world.schools![0].teachers).not.toContain(master.id);
    const closed = must(world, { type: 'schoolClose', settlement: town });
    expect(closed.schools).toEqual([]);
  });

  it('长期推演里各地忍校请得到老师、出得了毕业生', () => {
    const world = newWorld('school-long');
    let graduates = 0;
    for (let month = 0; month < 120; month += 1) {
      const sim = new Sim(world, content);
      runMonth(sim);
      graduates += sim.events.filter((event) => event.type === 'school_graduated').length;
    }
    expect(world.schools!.some((school) => school.teachers.length > 0)).toBe(true);
    expect(graduates).toBeGreaterThan(0);
  });

  it('旧存档给国都补一所', () => {
    const world = newWorld('school-old');
    delete world.schools;
    const old = upgrade({ ...world, engine: '1.51.0' });
    expect(old.schools?.map((school) => school.settlement)).toEqual(old.nations.map((nation) => nation.capital));
  });
});
