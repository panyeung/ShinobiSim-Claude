import { describe, expect, it } from 'vitest';
import { execute } from '../../src/engine/commands';
import { problems } from '../../src/engine/invariants';
import { runMonth } from '../../src/engine/month';
import { createWorld } from '../../src/engine/worldgen';
import { Sim } from '../../src/engine/sim';
import { rootMonth, rootOf, ROOT } from '../../src/engine/systems/root';
import { power } from '../../src/engine/systems/supernatural';
import type { Person, World } from '../../src/engine/types';
import { eventSchema, worldSchema } from '../../src/store/schema';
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

  it('发难时当众用了禁术又夺了位，本国的榜随即撤下', () => {
    let seen = 0;
    for (let round = 0; round < 12; round += 1) {
      const { world, me, nation, a, b } = scene(`root-burn-${round}`);
      me.kin = { arts: { burn: 0 }, armed: ['burn'] };
      Object.assign(me.skills, { ninjutsu: 9000, taijutsu: 9000 });
      const ready = must(world, { type: 'rootFound', aim: 'seize' });
      ready.roots![0].members.push(a.id, b.id);
      const outcome = execute(ready, content, { type: 'rootCoup' });
      if (!outcome.ok) throw new Error(outcome.code);
      const now = outcome.world;
      const ruler = now.nations.find((item) => item.id === nation.id)!.ruler;
      if (ruler !== me.id || !outcome.events.some((event) => event.type === 'rogue_declared' && event.who[0] === me.id)) continue;
      seen += 1;
      expect(now.rogues.some((item) => item.person === me.id)).toBe(false);
      expect(now.people[me.id].nation).toBe(nation.id);
      fine(now);
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('根里有人当上某影以后再被告发，某影不上本国的榜', () => {
    const { world, me, nation, kage, a } = scene('root-kage-member');
    world.roots = [{ nation: nation.id, leader: a.id, aim: 'seize', members: [a.id, kage.id, me.id], since: world.month, exposure: 90 }];
    const now = must(world, { type: 'rootInform' });
    expect(now.rogues.map((item) => item.person)).toEqual([a.id]);
    expect(now.people[kage.id].nation).toBe(nation.id);
    fine(now);
  });

  it.each([['有人在位', true], ['空着', false]] as const)('影位%s时，旁人的根发不发难', (_label, seated) => {
    const { world, me, nation, kage, a, b } = scene('root-vacant');
    const third = world.people.find((person) => person.died === null && person.nation === nation.id && ![me.id, kage.id, a.id, b.id].includes(person.id))!;
    ready(world, third);
    for (const person of [a, b, third]) {
      person.loc = a.loc;
      Object.assign(person.skills, { ninjutsu: 9000, taijutsu: 9000 });
    }
    if (!seated) nation.ruler = null;
    world.roots = [{ nation: nation.id, leader: a.id, aim: 'seize', members: [a.id, b.id, third.id], since: world.month, exposure: 60 }];
    let coups = 0;
    for (let round = 0; round < 100; round += 1) {
      const trial = structuredClone(world);
      trial.seed = `root-vacant-${round}`;
      trial.lastEncounter = trial.month - 1;
      const sim = new Sim(trial, content);
      rootMonth(sim, (person) => power(sim, person));
      const events = sim.events.filter((event) => event.type === 'root_coup');
      coups += events.length;
      expect(eventSchema.array().safeParse(sim.events).success).toBe(true);
    }
    expect(coups > 0).toBe(seated);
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
