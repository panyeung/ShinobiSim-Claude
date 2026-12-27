import { describe, expect, it } from 'vitest';
import { problems } from '../../src/engine/invariants';
import { Sim } from '../../src/engine/sim';
import { dissolve } from '../../src/engine/systems/civics';
import { declare, rogueOf } from '../../src/engine/systems/rogue';
import { memberOf } from '../../src/engine/systems/anbu';
import { rootOf } from '../../src/engine/systems/root';
import type { Nation, World } from '../../src/engine/types';
import { codeOf, content, newWorld, player } from './helpers';

/** 受控角色同时在暗部和根里。 */
function scene(seed: string): { world: World; home: Nation; boss: number } {
  const world = newWorld(seed);
  const me = player(world);
  const home = world.nations.find((item) => item.id === me.nation)!;
  const [kage, boss] = world.people.filter((person) => person.died === null && person.id !== me.id && person.nation === me.nation);
  home.ruler = kage.id;
  if (world.month - me.born < 300) me.born = world.month - 300;
  Object.assign(me, { ninja: 2, activity: null, captive: null, energy: 1000, vitality: 1000 });
  for (const office of world.offices) if (office.holder === me.id) office.holder = null;
  world.anbu = { members: [{ person: me.id, nation: home.id, since: 0, exposure: 0, refusals: [] }], exposed: [], captains: {} };
  world.anbu.order = { kind: 'guard', target: kage.id, person: me.id, expires: world.month + 3 };
  kage.loc = me.loc;
  world.roots = [{ nation: home.id, leader: boss.id, aim: 'seize', members: [boss.id, me.id], since: 0, exposure: 0 }];
  return { world, home, boss: boss.id };
}

/** 本国并进别国。 */
function fall(world: World, home: Nation): void {
  const other = world.nations.find((item) => item.id !== home.id)!;
  other.members.push(...home.members);
  home.members = [];
  dissolve(new Sim(world, content), home, 'joined');
}

describe('系统交界', () => {
  it('国家没了，暗部、根和叛忍榜当场散掉', () => {
    const { world, home } = scene('seam-fall');
    const wanted = world.people.find((person) => person.died === null && person.id !== world.player.id && person.nation === home.id && person.id !== home.ruler && rootOf(new Sim(world, content), person.id) === undefined)!;
    declare(new Sim(world, content), wanted, 'chose');
    fall(world, home);
    const sim = new Sim(world, content);
    expect(memberOf(sim, world.player.id!)).toBeUndefined();
    expect(world.anbu!.order).toBeUndefined();
    expect(rootOf(sim, world.player.id!)).toBeUndefined();
    expect(rogueOf(sim, wanted.id)).toBeUndefined();
    expect(codeOf(world, { type: 'anbuExecute', slot: -1 })).toBe('ANBU_NOT_MEMBER');
    expect(codeOf(world, { type: 'rootInform' })).toBe('ROOT_NOT_MEMBER');
    expect(problems(world, content).filter((item) => !item.startsWith('货币'))).toEqual([]);
  });

  it('叛逃当场退出暗部和根', () => {
    const { world } = scene('seam-defect');
    declare(new Sim(world, content), player(world), 'chose');
    const sim = new Sim(world, content);
    expect(memberOf(sim, world.player.id!)).toBeUndefined();
    expect(rootOf(sim, world.player.id!)).toBeUndefined();
    expect(codeOf(world, { type: 'anbuExecute', slot: -1 })).toBe('ANBU_NOT_MEMBER');
  });

  it('根的首领叛逃，根当场散伙', () => {
    const { world, boss } = scene('seam-boss');
    declare(new Sim(world, content), world.people[boss], 'chose');
    expect(world.roots).toEqual([]);
  });
});
