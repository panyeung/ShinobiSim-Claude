import { describe, expect, it } from 'vitest';
import { problems } from '../../src/engine/invariants';
import { runMonth } from '../../src/engine/month';
import { createWorld } from '../../src/engine/worldgen';
import { Sim } from '../../src/engine/sim';
import { rootOf, ROOT } from '../../src/engine/systems/root';
import type { Person, World } from '../../src/engine/types';
import { worldSchema } from '../../src/store/schema';
import { codeOf, content, must, newWorld, player } from './helpers';

const ready = (world: World, person: Person): void => {
  if (world.month - person.born < 300) person.born = world.month - 300;
  person.ninja = 3;
  person.activity = null;
  person.captive = null;
  person.energy = 1000;
  person.vitality = 1000;
  person.injuries = [];
  for (const office of world.offices) if (office.holder === person.id) office.holder = null;
};

/** 受控角色是某影信不过的上忍，身在国都，另有两名同国同伴。 */
function scene(seed: string) {
  const world = newWorld(seed);
  const me = player(world);
  const nation = world.nations.find((item) => item.id === me.nation)!;
  const [kage, a, b] = world.people.filter((person) => person.died === null && person.id !== me.id && person.nation === me.nation);
  nation.ruler = kage.id;
  const capital = world.settlements.find((item) => item.id === nation.capital)!.province;
  for (const person of [me, kage, a, b]) {
    ready(world, person);
    person.loc = capital;
  }
  new Sim(world, content).relate(kage.id, me.id, { trust: -5000 });
  delete world.roots;
  delete world.anbu;
  return { world, me, nation, kage, a, b };
}

const fine = (world: World): void => {
  expect(worldSchema.safeParse(world).success).toBe(true);
  expect(problems(world, content)).toEqual([]);
};

describe('根', () => {
  it('失意的上忍能起根，招人，告发到头就全员通缉', () => {
    const { world, me, a } = scene('root-found');
    let now = must(world, { type: 'rootFound', aim: 'seize' });
    expect(codeOf(now, { type: 'rootFound', aim: 'guard' })).not.toBeNull();
    now = must(now, { type: 'rootRecruit', person: a.id });
    fine(now);
    now.roots![0].members = [me.id];
    now.roots![0].leader = a.id;
    now.roots![0].members.push(a.id);
    now.roots![0].exposure = 60;
    now = must(now, { type: 'rootInform' });
    expect(now.roots).toEqual([]);
    expect(now.rogues.map((item) => item.person)).toContain(a.id);
    expect(now.rogues.find((item) => item.person === a.id)!.cause).toBe('plot');
    fine(now);
  });

  it('政变要够人；打完不是首领继位就是全员通缉', () => {
    const { world, me, nation, a, b } = scene('root-coup');
    let now = must(world, { type: 'rootFound', aim: 'seize' });
    expect(codeOf(now, { type: 'rootCoup' })).toBe('ROOT_TOO_FEW');
    now.roots![0].members.push(a.id, b.id);
    expect(rootOf(new Sim(now, content), b.id)).toBeDefined();
    now = must(now, { type: 'rootCoup' });
    const ruler = now.nations.find((item) => item.id === nation.id)!.ruler;
    if (ruler !== me.id) expect(now.rogues.length).toBeGreaterThan(0);
    expect(now.roots).toEqual([]);
    fine(now);
  });

  it('护村的根不夺位', () => {
    const { world } = scene('root-guard');
    const now = must(world, { type: 'rootFound', aim: 'guard' });
    expect(codeOf(now, { type: 'rootCoup' })).toBe('ROOT_GUARD_ONLY');
  });

  it.each([undefined, 'five'] as const)('旁人的根逐月运转，不出坏状态（地图 %s）', (map) => {
    const world = createWorld(content, { seed: 'root-months-2', start: 0, scenario: null, map })!.world;
    let seen = 0;
    for (let i = 0; i < 180; i += 1) {
      runMonth(new Sim(world, content));
      seen += world.roots?.length ?? 0;
    }
    expect(seen).toBeGreaterThan(0);
    expect(world.roots!.every((item) => item.members.length <= ROOT.cap)).toBe(true);
    fine(world);
  });
});
