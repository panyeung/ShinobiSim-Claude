import { describe, expect, it } from 'vitest';
import { problems } from '../../src/engine/invariants';
import { runMonth } from '../../src/engine/month';
import { Sim } from '../../src/engine/sim';
import { foundInstitution, strength } from '../../src/engine/systems/civics';
import { makePact, pactsMonth } from '../../src/engine/systems/pacts';
import { STUDY, studyMonth, studyNeed } from '../../src/engine/systems/study';
import type { World } from '../../src/engine/types';
import { codeOf, content, idleAll, must, newWorld, player } from './helpers';

/** 主角身在有学院的地方，学问够用，身上有钱。 */
function scholar(): World {
  const world = newWorld();
  const me = player(world);
  const town = world.settlements.find((item) => item.province === me.loc)!;
  Object.assign(town.stock, { food: 200, materials: 100 });
  foundInstitution(new Sim(world, content), town, 'academy', me);
  me.skills.scholarship = 400;
  me.coins = 500;
  idleAll(world);
  return world;
}
const finish = (world: World): void => {
  for (let i = 0; i < 200 && world.study !== undefined; i += 1) {
    player(world).coins = Math.max(player(world).coins, 10);
    studyMonth(new Sim(world, content));
  }
};
const known = (world: World, id: string) => world.knowledge.find((item) => item.id === id)!;

describe('自费钻研', () => {
  it('不必任职；精研已知的学问，每项只能一次，作用提高一半', () => {
    let world = scholar();
    const nation = (w: World) => new Sim(w, content).nationOf(w.settlements.find((item) => item.province === player(w).loc)!.id)!;
    foundInstitution(new Sim(world, content), world.settlements.find((item) => item.province === player(world).loc)!, 'garrison', player(world));
    const before = strength(new Sim(world, content), nation(world), false, false);
    world = must(world, { type: 'study', knowledge: 'k04' });
    expect(codeOf(world, { type: 'study', knowledge: 'k04' })).toBe('STUDY_UNDERWAY');
    const coins = player(world).coins;
    studyMonth(new Sim(world, content));
    expect(player(world).coins).toBe(coins - STUDY.fee);
    finish(world);
    expect(known(world, 'k04').refined).toBe(world.player.id);
    expect(known(world, 'k04').carriers).toContain(world.player.id);
    expect(strength(new Sim(world, content), nation(world), false, false)).toBe(before + 2);
    expect(codeOf(world, { type: 'study', knowledge: 'k04' })).toBe('KNOWLEDGE_REFINED');
    expect(problems(world, content).filter((item) => !item.startsWith('货币'))).toEqual([]); // 钱是测试里直接塞的
  });

  it('没人懂的研成了算自己发现的；前置不全不能研', () => {
    let world = scholar();
    expect(codeOf(world, { type: 'study', knowledge: 'k10' })).toBe('KNOWLEDGE_NOT_RESEARCHABLE');
    expect(studyNeed(new Sim(world, content), 'k05')).toBe(48);
    world = must(world, { type: 'study', knowledge: 'k05' });
    finish(world);
    expect(known(world, 'k05')).toMatchObject({ status: 'known', inventor: world.player.id });
  });

  it('搁下太久就作废', () => {
    let world = scholar();
    world = must(world, { type: 'study', knowledge: 'k05' });
    player(world).coins = 0;
    for (let i = 0; i < STUDY.lapse; i += 1) studyMonth(new Sim(world, content));
    expect(world.study).toBeDefined();
    studyMonth(new Sim(world, content));
    expect(world.study).toBeUndefined();
  });

  it('禁卷没读过不能精研', () => {
    const world = scholar();
    Object.assign(known(world, 'k12') ?? {}, { status: 'known' });
    if (known(world, 'k12') !== undefined) expect(codeOf(world, { type: 'study', knowledge: 'k12' })).toBe('SCROLL_UNREAD');
  });
});

describe('兽契自动续约', () => {
  const bonded = (): World => {
    const world = newWorld();
    const me = player(world);
    const creature = world.creatures[0];
    Object.assign(creature, { province: me.loc, alive: true });
    world.pacts.length = 0;
    makePact(new Sim(world, content), me, 'beast_bond', creature.id, world.settlements[0].id);
    Object.assign(world.pacts[0], { own: true, until: world.month });
    me.coins = 10;
    return world;
  };

  it('到期自己续上，钱照付', () => {
    const world = bonded();
    pactsMonth(new Sim(world, content));
    expect(world.pacts.find((item) => item.partner === world.player.id)!.until).toBe(world.month + content.get('pacts', 'beast_bond').term);
    expect(player(world).coins).toBe(9);
  });

  it('可以关掉；欠过供奉的也不续', () => {
    for (const change of [(world: World) => must(world, { type: 'setRenew', renew: false }), (world: World) => { world.pacts[0].breaches = 1; return world; }]) {
      const world = change(bonded());
      pactsMonth(new Sim(world, content));
      expect(world.pacts.some((item) => item.partner === world.player.id)).toBe(false);
    }
  });

  it('推演照常', () => {
    const world = bonded();
    runMonth(new Sim(world, content));
    expect(problems(world, content).filter((item) => !item.startsWith('货币'))).toEqual([]); // 钱是测试里直接塞的
  });
});
