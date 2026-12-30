import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { problems } from '../../src/engine/invariants';
import { Sim } from '../../src/engine/sim';
import { CUSTOMS } from '../../src/engine/systems/customs';
import { resolveDeaths } from '../../src/engine/systems/death';
import { giveBirth } from '../../src/engine/systems/family';
import { birthNation, homeMonth, isForeigner, nationAt, releaseHomes } from '../../src/engine/systems/nationality';
import { declareIndependence } from '../../src/engine/systems/rise';
import { ENGINE_VERSION, type Person, type World } from '../../src/engine/types';
import { worldSchema } from '../../src/store/schema';
import { upgrade } from '../../src/store/upgrade';
import { codeOf, content, must, newWorld, player } from './helpers';

const abroad = (world: World, person: Person): { sim: Sim; province: string; nation: string } => {
  const sim = new Sim(world, content);
  const other = world.nations.find((item) => item.id !== person.nation)!;
  const province = sim.settlement(other.capital).province;
  person.loc = province;
  return { sim, province, nation: nationAt(sim, province)! };
};

/** 不带职分的人，归属可以变。 */
const loose = (world: World): Person => world.people.find((person) => person.died === null && person.nation !== null
  && !world.offices.some((office) => office.holder === person.id) && !world.clans.some((clan) => clan.leader === person.id)
  && !world.squads?.some((squad) => squad.leader === person.id || squad.members.some((member) => member.id === person.id)))!;

describe('人物的归属', () => {
  it('开局按所在省定归属', () => {
    const world = newWorld('homes');
    const sim = new Sim(world, content);
    for (const person of sim.living) expect(person.nation === null || world.nations.some((item) => item.id === person.nation)).toBe(true);
    expect(sim.living.filter((person) => person.nation !== null).length).toBeGreaterThan(sim.living.length / 2);
    expect(problems(world, content)).toEqual([]);
  });

  it('遗腹子只继承仍存在的国家，父母都无有效归属时才看出生地', () => {
    const world = newWorld('homes-birth');
    const sim = new Sim(world, content);
    const [first, second] = world.nations;
    const parent = sim.living.find((person) => person.nation === first.id && !sim.isPlayer(person))!;
    const survivor = sim.living.find((person) => person.nation === second.id)!;
    const province = sim.settlement(first.capital).province;
    resolveDeaths(sim, [{ person: parent, cause: 'illness' }]);
    expect(birthNation(sim, [parent, survivor], province)).toBe(first.id);
    parent.nation = 'n9';
    const child = giveBirth(sim, [parent, survivor], province);
    expect(child.nation).toBe(second.id);
    expect(parent.nation).toBe('n9');
    expect(problems(world, content)).toEqual([]);
    expect(birthNation(sim, [parent], province)).toBe(first.id);
  });

  it('在别国连住五年才改属当地，回去一趟就重新算', () => {
    const world = newWorld('homes-settle');
    const person = loose(world);
    const home = person.nation;
    const { sim, nation } = abroad(world, person);
    homeMonth(sim);
    world.month += CUSTOMS.settleIn[world.nations.find((item) => item.id === nation)!.customs.outsiders] - 1;
    homeMonth(sim);
    expect(person.nation).toBe(home);
    world.month += 1;
    homeMonth(sim);
    expect(person.nation).toBe(nation);
    expect(person.settling).toBeUndefined();
  });

  it('在别国可以入籍，交战时不行', () => {
    const world = newWorld('homes-join');
    const me = player(world);
    const { province, nation } = abroad(world, me);
    for (const office of world.offices) if (office.holder === me.id) office.holder = null;
    for (const clan of world.clans) if (clan.leader === me.id) clan.leader = null;
    me.born = world.month - 300;
    // 收税的国入籍要交钱。
    me.coins = 20;
    const war = structuredClone(world);
    war.wars.push({ id: 'w1', aggressor: nation, defender: me.nation!, declared: war.month, score: 0 } as World['wars'][number]);
    expect(codeOf(war, { type: 'naturalize' })).toBe('HOME_AT_WAR');
    const joined = must(world, { type: 'naturalize' });
    expect(joined.people[me.id].nation).toBe(nation);
    expect(isForeigner(new Sim(joined, content), joined.people[me.id], joined.settlements.find((item) => item.province === province)!.id)).toBe(false);
    expect(codeOf(joined, { type: 'naturalize' })).toBe('ALREADY_NATIONAL');
  });

  it('先父的国家没了，遗腹子随在世的一方，都没有就认出生地', () => {
    const world = newWorld('homes-late');
    const sim = new Sim(world, content);
    const [father, mother] = sim.living;
    Object.assign(father, { died: world.month, nation: 'n-gone' });
    mother.nation = world.nations[1].id;
    const birthplace = sim.settlement(world.nations[0].capital).province;
    expect(birthNation(sim, [father, mother], birthplace)).toBe(mother.nation);
    mother.nation = null;
    expect(birthNation(sim, [father, mother], birthplace)).toBe(nationAt(sim, birthplace));
  });

  it('任意父母国籍状态下新生儿的归属都存在，不变量不破', () => {
    const base = newWorld('homes-prop');
    const existing = fc.constantFrom(...base.nations.map((item) => item.id));
    const absent = fc.oneof(fc.constant('n-gone'), fc.string({ minLength: 1, maxLength: 8 }).map((name) => `gone-${name}`));
    const parentState = fc.boolean().chain((dead) => fc.record({
      dead: fc.constant(dead),
      nation: dead ? fc.oneof(existing, fc.constant(null), absent) : fc.oneof(existing, fc.constant(null)),
    }));
    fc.assert(fc.property(
      fc.array(parentState, { minLength: 1, maxLength: 2 }),
      fc.constantFrom(...base.provinces),
      (states, province) => {
        const world = structuredClone(base);
        const sim = new Sim(world, content);
        const candidates = sim.living.filter((person) => !sim.isPlayer(person));
        const parents = states.map((state, index) => {
          const person = candidates[index];
          if (state.dead) resolveDeaths(sim, [{ person, cause: 'illness' }]);
          person.nation = state.nation;
          return person;
        });
        const nation = birthNation(sim, parents, province);
        const child = giveBirth(sim, parents, province);
        expect(child.nation).toBe(nation);
        expect(nation === null || world.nations.some((item) => item.id === nation)).toBe(true);
        expect(problems(world, content)).toEqual([]);
      },
    ));
  });

  it('地方分离时当地人跟着走，国家消亡后改属脚下', () => {
    const world = newWorld('homes-split');
    const sim = new Sim(world, content);
    const from = world.nations.find((item) => item.members.length > 1)!;
    const town = sim.settlement(from.members.find((id) => id !== from.capital && sim.mainSettlement(sim.settlement(id).province)?.id === id)!);
    const leader = sim.living.find((person) => person.clan !== null && person.nation === from.id && person.loc === town.province)!;
    declareIndependence(sim, leader, town.id);
    const created = world.nations.at(-1)!.id;
    for (const person of sim.living) if (person.loc === town.province) expect(person.nation).not.toBe(from.id);
    expect(leader.nation).toBe(created);
    world.nations.pop();
    releaseHomes(sim, created);
    expect(sim.living.some((person) => person.nation === created)).toBe(false);
  });

  it('旧存档按所在省补上归属', () => {
    const world = newWorld('homes-old');
    const old = structuredClone(world) as unknown as { engine: string; people: Partial<Person>[] };
    old.engine = '1.45.0';
    for (const person of old.people) delete person.nation;
    const next = upgrade(old as unknown as World);
    expect(next.engine).toBe(ENGINE_VERSION);
    expect(next.people.map((person) => person.nation)).toEqual(world.people.map((person) => person.nation));
    expect(worldSchema.safeParse(next).success).toBe(true);
  });
});
