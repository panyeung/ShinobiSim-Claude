import { describe, expect, it } from 'vitest';
import { execute } from '../../src/engine/commands';
import { lifeDef, type LifeDef } from '../../src/engine/life';
import { problems } from '../../src/engine/invariants';
import { Sim } from '../../src/engine/sim';
import { storyDef, storyStep } from '../../src/engine/story';
import { holds } from '../../src/engine/systems/rules';
import { lifeMonth, meet, occasions } from '../../src/engine/systems/life';
import { begin, castStory, follow, storyMonth } from '../../src/engine/systems/story';
import { resolveDeaths } from '../../src/engine/systems/death';
import { upgrade } from '../../src/store/upgrade';
import { ENGINE_VERSION, type Person, type World } from '../../src/engine/types';
import { content, idleAll, locals, must, newWorld, player } from './helpers';

const MOMENTS: [Operation, string][] = [
  ['summon_signed', 'two-seals'],
  ['summon_died', 'old-knot'],
  ['sage_made', 'sage-footsteps'],
];
const CONDITIONAL = ['wrong-echo', 'watch-turn', 'new-signs'] as const;
const BATCH = ['two-seals', 'old-knot', 'sage-footsteps', 'wrong-echo', 'watch-turn', 'new-signs'] as const;
type Operation = 'summon_signed' | 'summon_died' | 'sage_made';

function ripe(world: World): Person {
  idleAll(world);
  world.crossroads = [];
  const me = player(world);
  me.born = world.month - 300;
  me.parents = [];
  me.life = [];
  me.energy = 1000;
  me.coins = 0;
  return me;
}
function eventOf(id: string): LifeDef {
  const def = lifeDef(content, id);
  if (def === undefined) throw new Error(`没有事件 ${id}`);
  return def;
}
function local(world: World): Person {
  const me = player(world);
  return locals(world).find((person) => person.id !== me.id)!;
}
function offer(world: World, id: string, other: Person | null): World {
  const me = player(world);
  world.crossroads = [{ id: 'h-option', event: id, person: me.id, other: other?.id ?? null, about: null, expires: world.month + 3 }];
  return world;
}
function chosen(world: World, id: string, option: string): World {
  const result = execute(world, content, { type: 'lifeChoice', choice: 'h-option', option });
  if (!result.ok) throw new Error(`${id}.${option} 被拒绝：${result.code}`);
  return result.world;
}

describe('通灵与仙术第一批', () => {
  it('三个时机各自引出这一批事件', () => {
    const emitted = {
      summon_signed: (sim: Sim, id: number) => void sim.emit('summon_contract', [id], { family: '鸣泽蟾', how: 'sought' }),
      summon_died: (sim: Sim, id: number) => void sim.emit('summon_died', [id], { beast: '瓮伯', heir: '青苔婆' }),
      sage_made: (sim: Sim, id: number) => void sim.emit('sage_made', [id], { family: '鸣泽蟾' }),
    } satisfies Record<Operation, (sim: Sim, id: number) => void>;
    for (const [on, id] of MOMENTS) {
      const world = newWorld('summon-batch-moment');
      const me = ripe(world);
      const sim = new Sim(world, content);
      emitted[on](sim, me.id);
      occasions(sim, sim.events);
      expect(world.crossroads.filter((road) => road.person === me.id).map((road) => road.event)).toEqual([id]);
      expect(world.crossroads.find((road) => road.person === me.id)).toMatchObject({ other: null });
    }
  });

  it('另外三件只在有通灵契或已学仙术时遇到', () => {
    for (const id of CONDITIONAL) {
      const def = eventOf(id);
      const world = newWorld(`summon-batch-condition-${id}`);
      const me = ripe(world);
      const other = local(world);
      const sim = new Sim(world, content);
      const met = (): string[] => {
        world.crossroads = [];
        meet(sim, id, me, def.cast === null ? null : other);
        return world.crossroads.map((road) => road.event);
      };
      delete me.summon;
      expect(met(), id).toEqual([]);
      me.summon = { family: 'toad', bond: 500, heir: 0 };
      expect(met(), id).toEqual(id === 'new-signs' ? [] : [id]);
      me.summon.sage = 0;
      expect(met(), id).toEqual([id]);
    }
  });

  it('至少三件能改交情，单次不越过五十，每件都有不用代价的路', () => {
    const kinEvents = BATCH.filter((id) => eventOf(id).options.some((option) => option.effects.kin !== undefined
      || option.echo?.effects.kin !== undefined));
    expect(kinEvents.length).toBeGreaterThanOrEqual(3);
    for (const id of BATCH) {
      const def = eventOf(id);
      for (const option of def.options) {
        const values = [option.effects.kin, option.echo?.effects.kin].filter((value): value is number => value !== undefined);
        for (const value of values) expect(Math.abs(value), `${id}.${option.id}`).toBeLessThanOrEqual(50);
      }
      const free = def.options.some(({ effects }) => effects.energy === undefined && effects.coins === undefined
        && effects.mourn === undefined && effects.wed === undefined && effects.learn === undefined
        && effects.artifact === undefined && effects.news === undefined && (effects.hurt ?? 0) <= 0 && (effects.stress ?? 0) <= 0);
      expect(free, id).toBe(true);
    }
  });

  it('每个选项改与不改交情都照数值来', () => {
    for (const id of BATCH) {
      const def = eventOf(id);
      for (const option of def.options) {
        const world = newWorld(`summon-batch-option-${id}-${option.id}`);
        const me = ripe(world);
        const other = local(world);
        me.summon = { family: 'toad', bond: 500, heir: 0, ...(id === 'new-signs' ? { sage: 0 } : {}) };
        offer(world, id, def.cast === null ? null : other);
        const after = chosen(world, id, option.id);
        const bond = player(after).summon!.bond;
        expect(bond, `${id}.${option.id}`).toBe(Math.max(0, Math.min(1000, 500 + (option.effects.kin ?? 0))));
        expect(problems(after, content), `${id}.${option.id}`).toEqual([]);
      }
    }
  });

  it('离开通灵系统后回响照常发生，交情那一项略过', () => {
    for (const id of BATCH) {
      const def = eventOf(id);
      for (const option of def.options) {
        if (option.echo === undefined) continue;
        const world = newWorld(`summon-batch-echo-${id}-${option.id}`);
        const me = ripe(world);
        const other = local(world);
        me.summon = { family: 'toad', bond: 500, heir: 0, ...(id === 'new-signs' ? { sage: 0 } : {}) };
        offer(world, id, def.cast === null ? null : other);
        const after = chosen(world, id, option.id);
        const left = player(after);
        delete left.summon;
        left.life.at(-1)!.echo = after.month;
        const sim = new Sim(after, content);
        sim.events.length = 0;
        lifeMonth(sim, false);
        expect(sim.events.some((event) => event.type === 'life_echo' && event.who[0] === left.id), `${id}.${option.id}`).toBe(true);
        expect(left.summon).toBeUndefined();
        expect(problems(after, content), `${id}.${option.id}`).toEqual([]);
      }
    }
  });

  it('旧档打开后不会补记或补发过去的事件', () => {
    const world = newWorld('summon-batch-old');
    const me = ripe(world);
    me.summon = { family: 'toad', bond: 500, heir: 0, sage: 0 };
    const old = structuredClone(world) as World;
    old.engine = '1.101.0';
    const done = upgrade(old);
    expect(done.engine).toBe(ENGINE_VERSION);
    expect(done.people.flatMap((person) => person.life).some((mark) => (BATCH as readonly string[]).includes(mark.event))).toBe(false);
    expect(done.crossroads.some((road) => (BATCH as readonly string[]).includes(road.event))).toBe(false);
    expect(problems(done, content)).toEqual([]);
  });
});

function storyStart(id: string): { world: World; me: Person; friend: Person; def: ReturnType<typeof storyDef> } {
  const world = newWorld(`story-batch-${id}`);
  idleAll(world);
  world.crossroads = [];
  const me = player(world);
  me.born = world.month - 300;
  const friend = local(world);
  const def = storyDef(content, id)!;
  const roles = castStory(new Sim(world, content), def, me) ?? { friend: friend.id };
  begin(new Sim(world, content), def, me, roles);
  return { world, me, friend: world.people[roles.friend], def };
}
function play(world: World, steps: [string, string][]): World {
  let now = world;
  for (const [at, branch] of steps) {
    expect(now.story?.step, at).toBe(at);
    const step = storyStep(content, now.story!)!;
    if (step.kind === 'wait') {
      now.month = now.story!.expires;
      storyMonth(new Sim(now, content));
    } else if (step.kind === 'choice') {
      now = must(now, { type: 'storyChoice', step: now.story!.step, option: branch });
    } else {
      const sim = new Sim(now, content);
      follow(sim, branch);
    }
  }
  return now;
}

describe('通灵与仙术连环故事', () => {
  it('以契约为入口，两条结局都走得到，交情随选择不同', () => {
    const def = storyDef(content, 'mismatched-call')!;
    const probe = newWorld('story-batch-open');
    const me = ripe(probe);
    const sim = new Sim(probe, content);
    expect(holds(sim, def.opening.when!, me)).toBe(false);
    me.summon = { family: 'toad', bond: 500, heir: 0 };
    expect(holds(sim, def.opening.when!, me)).toBe(true);
    expect(Object.values(def.steps).filter((step) => step.kind === 'end').length).toBeGreaterThanOrEqual(2);

    const first = storyStart('mismatched-call');
    player(first.world).summon = { family: 'toad', bond: 500, heir: 0 };
    const roadA = play(first.world, [
      ['misfire', 'seek'], ['trail', 'pass'], ['found', 'take'], ['carry', 'then'],
      ['meet', 'teach'], ['settle', 'then'], ['last', 'keep'],
    ]);
    expect(roadA.story).toBeNull();
    expect(roadA.told.at(-1)!.end).toBe('one-knot');
    expect(player(roadA).summon!.bond).toBe(500);
    expect(problems(roadA, content)).toEqual([]);

    const second = storyStart('mismatched-call');
    player(second.world).summon = { family: 'toad', bond: 500, heir: 0 };
    const roadB = play(second.world, [
      ['misfire', 'answer'], ['again', 'fetch'], ['company', 'with'], ['trail', 'pass'],
      ['found', 'show'], ['carry', 'then'], ['meet', 'refuse'], ['settle', 'then'], ['last', 'add'],
    ]);
    expect(roadB.story).toBeNull();
    expect(roadB.told.at(-1)!.end).toBe('two-knots');
    expect(roadB.told.at(-1)!.end).not.toBe(roadA.told.at(-1)!.end);
    expect(player(roadB).summon!.bond).toBe(550);
    expect(player(roadB).summon!.bond).not.toBe(player(roadA).summon!.bond);
    expect(problems(roadB, content)).toEqual([]);
  });

  it('人物中途去世时转去独自继续的步骤，仍能走到结局', () => {
    const { world, friend } = storyStart('mismatched-call');
    const sim = new Sim(world, content);
    resolveDeaths(sim, [{ person: friend, cause: 'illness' }]);
    storyMonth(new Sim(world, content));
    expect(world.story?.step, 'friend-gone').toBe('friend-gone');
    const ended = must(world, { type: 'storyChoice', step: 'friend-gone', option: 'stop' });
    expect(ended.story).toBeNull();
    expect(ended.told.at(-1)!.end).toBe('putaway');
    expect(problems(ended, content)).toEqual([]);
  });
});
