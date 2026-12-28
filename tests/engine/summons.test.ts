import { describe, expect, it } from 'vitest';
import { check } from '../../src/engine/commands';
import { problems } from '../../src/engine/invariants';
import { runMonth } from '../../src/engine/month';
import { Sim } from '../../src/engine/sim';
import { chakraMax } from '../../src/engine/systems/chakra';
import { runCombat } from '../../src/engine/systems/combat';
import { FAMILIES, holders, SAGE, sages, sanctuary } from '../../src/engine/systems/summons';
import { power } from '../../src/engine/systems/supernatural';
import { upgrade } from '../../src/store/upgrade';
import { ENGINE_VERSION, type Person, type World } from '../../src/engine/types';
import { battleText, Names } from '../../src/ui/text';
import { content, must, newWorld, player } from './helpers';

const start = (): World => {
  const world = newWorld('summons');
  return must(world, { type: 'selectStart', person: world.player.id! });
};
function ready(person: Person): void {
  person.ninja = 2;
  person.volume = 9000;
  person.control = 9000;
  person.chakra = chakraMax(person);
  person.energy = 1000;
  person.vitality = 1000;
}

describe('通灵兽与仙术', () => {
  it('开局每一族有一个传人，其中一个是仙人，受控角色不在其中', () => {
    const world = newWorld('summons');
    const sim = new Sim(world, content);
    for (const family of FAMILIES) expect(holders(sim, family.id)).toHaveLength(1);
    expect(sages(sim)).toHaveLength(1);
    expect(player(world).summon).toBeUndefined();
  });

  it('可以请契主引荐，信不过就不成；自己寻访要身在圣地', () => {
    const world = start();
    const me = player(world);
    ready(me);
    const master = holders(new Sim(world, content), 'toad')[0];
    master.loc = me.loc;
    expect(check(world, content, { type: 'summonApprentice', master: master.id })).toBe('SUMMON_DISTRUSTED');
    world.relations[`${master.id}>${me.id}`] = { trust: 3000, affection: 0, fear: 0, obligation: 0, rivalry: 0 };
    const signed = must(world, { type: 'summonApprentice', master: master.id });
    expect(player(signed).summon?.family).toBe('toad');
    expect(check(signed, content, { type: 'summonSeek', family: 'deer' })).toBe('SUMMON_ALREADY');
    me.loc = world.provinces.find((id) => id !== sanctuary(world, 'deer'))!;
    expect(check(world, content, { type: 'summonSeek', family: 'deer' })).toBe('SUMMON_NOT_HERE');
  });

  it('真打时叫出通灵兽、进入仙人模式，切磋叫不出', () => {
    for (const mode of ['hostile', 'sparring'] as const) {
      const world = start();
      const sim = new Sim(world, content);
      const [a, b] = sim.living.filter((person) => person.id !== world.player.id && sim.age(person) >= 240).slice(0, 2);
      ready(a);
      ready(b);
      a.summon = { family: 'tortoise', bond: 800, heir: 0, sage: 0 };
      b.summon = undefined;
      runCombat(sim, { mode, objective: 'defeat', sides: [[a.id], [b.id]], orders: {} }, (person) => power(sim, person));
      const event = sim.events.find((item) => item.type === 'combat')!;
      expect(event.who).toEqual([a.id, b.id]);
      const actions = (event.data.log as [number, number, string][]).map((line) => line[2]);
      expect(actions.includes('summon')).toBe(mode === 'hostile');
      expect(actions.includes('sage')).toBe(mode === 'hostile');
      // 战报里通灵兽按名字写，不当成人物。
      const lines = battleText(new Names(world, content), event);
      for (const part of lines.flatMap((line) => line.parts)) if (typeof part === 'object' && 'person' in part) expect(part.person).toBeGreaterThanOrEqual(0);
      expect(problems(world, content)).toEqual([]);
    }
  });

  it('在圣地修满几个月见分晓', () => {
    const world = start();
    const me = player(world);
    ready(me);
    me.summon = { family: 'toad', bond: 900, heir: 0 };
    me.loc = sanctuary(world, 'toad');
    let now = must(world, { type: 'sageTrain' });
    const seen: string[] = [];
    for (let month = 0; month < SAGE.months + 2 && player(now).activity?.kind === 'sage'; month += 1) {
      const next = structuredClone(now);
      player(next).energy = 1000;
      const sim = new Sim(next, content);
      runMonth(sim);
      seen.push(...sim.events.map((event) => event.type));
      now = next;
    }
    expect(seen.some((type) => type === 'sage_made' || type === 'sage_failed')).toBe(true);
  });

  it('旧存档升级时补上各族传人', () => {
    const world = start();
    const old = structuredClone(world) as World;
    old.engine = '1.94.0';
    for (const person of old.people) delete person.summon;
    const done = upgrade(old) as World;
    expect(done.engine).toBe(ENGINE_VERSION);
    expect(done.people.filter((person) => person.summon !== undefined)).toHaveLength(FAMILIES.length);
    expect(done.people[done.player.id!].summon).toBeUndefined();
    expect(problems(done, content)).toEqual([]);
  });
});
