import { describe, expect, it } from 'vitest';
import { problems } from '../../src/engine/invariants';
import { PROJECTS } from '../../src/engine/systems/projects';
import { PROJECT_IDS, type ProjectId, type World } from '../../src/engine/types';
import { codeOf, content, idleAll, must, newWorld, player, run } from './helpers';

function ready(): World {
  const world = newWorld();
  const me = player(world);
  world.money.in += 500 - me.coins;
  me.coins = 500;
  me.clan ??= world.clans[0].id;
  me.summon = { family: 'toad', bond: 100, heir: 0 };
  idleAll(world);
  return world;
}
const name = (id: ProjectId): { name?: string } => (id === 'create' ? { name: '回风落叶' } : {});
/** 一直推到项目结束，途中的事一律冒险。 */
function through(world: World, id: ProjectId): World {
  for (let i = 0; i < 60 && world.projects!.running.some((item) => item.id === id); i += 1) {
    const me = player(world);
    me.injuries = [];
    me.captive = null;
    me.vitality = 1000;
    if (me.activity !== null && me.activity.kind !== 'project') me.activity = null;
    if (world.projects!.running[0]?.ask !== undefined) world = must(world, { type: 'answerProject', project: id, bold: true });
    run(world, 1);
  }
  return world;
}

describe('长期项目', () => {
  it('十八个项目，每类六个', () => {
    expect(PROJECT_IDS).toHaveLength(18);
    for (const group of ['闭关修炼', '远游探险', '经营培育']) expect(Object.values(PROJECTS).filter((item) => item.group === group)).toHaveLength(6);
  });

  it.each(PROJECT_IDS)('%s 能从开工做到收获，世界保持完好', (id) => {
    let world = ready();
    world = must(world, { type: 'startProject', project: id, ...name(id) });
    expect(player(world).activity?.kind === 'project').toBe(PROJECTS[id].occupies);
    world = through(world, id);
    expect(world.projects!.running).toEqual([]);
    expect(player(world).died).toBeNull();
    expect(problems(world, content)).toEqual([]);
  });

  it('占人的只能做一个，后台的两个；放弃后空出来', () => {
    let world = must(ready(), { type: 'startProject', project: 'temper' });
    expect(codeOf(world, { type: 'startProject', project: 'mind' })).toBe('PROJECT_SLOT_FULL');
    world = must(world, { type: 'startProject', project: 'garden' });
    world = must(world, { type: 'startProject', project: 'shop' });
    expect(codeOf(world, { type: 'startProject', project: 'dojo' })).toBe('PROJECT_SLOT_FULL');
    world = must(world, { type: 'abandonProject', project: 'temper' });
    expect(player(world).activity).toBeNull();
    must(world, { type: 'startProject', project: 'mind' });
  });

  it('自创的招能记在身上，重名不行', () => {
    let world = ready();
    expect(codeOf(world, { type: 'startProject', project: 'create', name: 'a' })).toBe('PROJECT_NAME');
    world = through(must(world, { type: 'startProject', project: 'create', name: '回风落叶' }), 'create');
    const made = world.projects!.moves[0];
    expect(made.name).toBe('回风落叶');
    expect(player(world).techniques).toContain(made.id);
    expect(codeOf(world, { type: 'startProject', project: 'create', name: '回风落叶' })).toBe('PROJECT_NAME');
  });
});
