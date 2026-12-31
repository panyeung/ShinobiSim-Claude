import { describe, expect, it } from 'vitest';
import { execute, type Command } from '../../src/engine/commands';
import { problems } from '../../src/engine/invariants';
import { insight, NeedChoice, type DuelView } from '../../src/engine/systems/duel';
import type { DuelChoice, Person, World } from '../../src/engine/types';
import { worldSchema } from '../../src/store/schema';
import { content, locals, newWorld, player } from './helpers';

/** 主角和一名同省成年人，两边都能动手。 */
function ring(seed = 'duel'): { world: World; foe: Person; fight: Command } {
  const world = newWorld(seed);
  const me = player(world);
  const foe = locals(world)[0];
  for (const person of [me, foe]) Object.assign(person, { born: world.month - 300, vitality: 1000, energy: 1000, activity: null, captive: null, injuries: [], conditions: [] });
  return { world, foe, fight: { type: 'fight', mode: 'sparring', objective: 'defeat', allies: [], enemies: [foe.id] } };
}
const pick = (move: DuelChoice['move'], target: number | null = null, technique: string | null = null): DuelChoice => ({ move, technique, target, stance: 'free', focus: null });
function play(world: World, command: Command, choices: DuelChoice[]): { view: DuelView } | { world: World } {
  try {
    const result = execute(world, content, command, { choices, used: 0 });
    if (!result.ok) throw new Error(result.code);
    return { world: result.world };
  } catch (error) {
    if (error instanceof NeedChoice) return { view: error.view };
    throw error;
  }
}
/** 一直挑第一个做得到的招，打到完。 */
function finish(world: World, command: Command, move?: (view: DuelView) => DuelChoice): { world: World; views: DuelView[] } {
  const choices: DuelChoice[] = [];
  const views: DuelView[] = [];
  for (let i = 0; i < 40; i += 1) {
    const step = play(world, command, choices);
    if ('world' in step) return { world: step.world, views };
    views.push(step.view);
    choices.push(move?.(step.view) ?? (() => {
      const option = step.view.options.find((item) => item.move === 'strike') ?? step.view.options.find((item) => item.move === 'advance') ?? step.view.options[0];
      return pick(option.move, option.targets[0] ?? null, option.technique);
    })());
  }
  throw new Error('打不完');
}
const withoutSight = (world: World): World => {
  const copy = structuredClone(world);
  delete copy.rng.telegraph;
  return copy;
};

describe('亲自打', () => {
  it('开打前停下，给出起手和能做的事，原世界不动', () => {
    const { world, foe, fight } = ring();
    const before = structuredClone(world);
    const step = play(world, fight, []);
    expect(world).toEqual(before);
    if (!('view' in step)) throw new Error('没有停下');
    expect(step.view).toMatchObject({ round: 1, opening: true, hero: world.player.id });
    expect(step.view.telegraphs.map((item) => item.id)).toEqual([foe.id]);
    expect(step.view.options.map((item) => item.move)).toEqual(expect.arrayContaining(['guard', 'dodge', 'retreat']));
  });

  it.each([['duel', true], ['smoke-4', false]] as const)('亮出风切后，命中或落空都不再标为底牌（%s）', (seed, hit) => {
    const { world, foe, fight } = ring(seed);
    const me = player(world);
    me.techniques = ['t09'];
    foe.techniques = ['t09'];
    const strike = pick('strike', foe.id, 't09');
    const { views, world: done } = finish(world, fight, view => view.round <= 2 ? strike : pick('auto'));
    const wind = (view: DuelView) => view.options.find(option => option.technique === 't09');
    expect(wind(views[0])?.trump).toBe(true);
    const first = views[1].log.find(line => line.actor === me.id && line.action === 'strike');
    expect(first?.technique).toBe('t09');
    expect(first?.damage !== null).toBe(hit);
    expect(wind(views[1])?.trump).toBe(false);
    expect(play(structuredClone(world), fight, [strike])).toEqual({ view: views[1] });
    expect(views[2].log.filter(line => line.actor === me.id && line.action === 'trump')).toHaveLength(1);
    expect(me.shown).toBeUndefined();
    expect(player(done).shown).toContain('t09');
  });

  it('进攻目标无效时改守，只有对方亮出风切，我方仍有底牌', () => {
    const { world, foe, fight } = ring();
    const me = player(world);
    me.techniques = ['t09'];
    foe.techniques = ['t09'];
    const step = play(world, fight, [pick('strike', me.id, 't09')]);
    if (!('view' in step)) throw new Error('没有停下');
    expect(step.view.log).toContainEqual(expect.objectContaining({ actor: me.id, action: 'guard' }));
    expect(step.view.log).toContainEqual(expect.objectContaining({ actor: foe.id, action: 'trump', technique: 't09' }));
    expect(step.view.options.find(option => option.technique === 't09')?.trump).toBe(true);
  });

  it('照章法打完与不亲自打结果一样', () => {
    for (const seed of ['duel', 'duel2', 'duel3']) {
      const { world, fight } = ring(seed);
      const plain = execute(world, content, fight);
      const manual = play(world, fight, [pick('auto')]);
      if (!plain.ok || !('world' in manual)) throw new Error('没打成');
      expect(withoutSight(manual.world)).toEqual(withoutSight(plain.world));
    }
  });

  it('逐回合打到底，同样的指令重放出同样的结果', () => {
    const { world, fight } = ring();
    const first = finish(world, fight);
    const again = finish(world, fight);
    expect(again.world).toEqual(first.world);
    expect(first.views.length).toBeGreaterThan(1);
    expect(problems(first.world, content)).toEqual([]);
  });

  it('闪避和格挡都记进战报，打完不留待下的指令', () => {
    for (const move of ['guard', 'dodge'] as const) {
      const { world, fight } = ring();
      const done = finish(world, fight, () => pick(move));
      const last = done.views.at(-1)!;
      expect(last.log.some((line) => line.actor === world.player.id && line.action === move)).toBe(true);
      expect(done.world.player.duel).toBeUndefined();
    }
  });

  it('打到一半别的事都做不了', () => {
    const { world, fight } = ring();
    world.player.duel = { command: { ...fight }, choices: [] };
    expect(worldSchema.safeParse(world).success).toBe(true);
    expect(execute(world, content, fight)).toEqual({ ok: false, code: 'DUEL_PENDING' });
  });

  it('专注和历练高的人看得准', () => {
    const { world, foe } = ring();
    const me = player(world);
    const before = insight(me, foe);
    me.attr.foc = Math.min(10000, me.attr.foc + 2000);
    me.deeds += 30;
    expect(insight(me, foe)).toBeGreaterThan(before);
  });
});
