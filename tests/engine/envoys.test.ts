import { describe, expect, it } from 'vitest';
import { createContent } from '../../src/engine/registry';
import { createWorld } from '../../src/engine/worldgen';
import { execute, type Command } from '../../src/engine/commands';
import { Sim } from '../../src/engine/sim';
import { declareWar } from '../../src/engine/systems/civics';
import { bestTerms, liveMission, liveOffer, parleyMonth, peaceMonth, treatyOf, distrusted } from '../../src/engine/systems/envoys';
import type { Nation, PeaceTerms, World } from '../../src/engine/types';
import { worldSchema } from '../../src/store/schema';

const content = createContent();
function must(world: World, command: Command): World {
  const result = execute(world, content, command);
  if (!result.ok) throw new Error(`${command.type} 被拒绝：${result.code}`);
  return result.world;
}
const codeOf = (world: World, command: Command): string | null => {
  const result = execute(world, content, command);
  return result.ok ? null : result.code;
};

/** 两国开战三个月，甲一方大占上风。 */
function atWar(): { world: World; sim: Sim; a: Nation; b: Nation } {
  const world = createWorld(content, { seed: 'envoys', start: 0, scenario: null })!.world;
  const sim = new Sim(world, content);
  const [a, b] = world.nations;
  for (const nation of [a, b]) {
    Object.assign(sim.settlement(nation.capital).stock, { food: 200, materials: 100 });
    world.people[nation.ruler!].temper.ambition = 0;
    nation.purse.coins = 100;
  }
  declareWar(sim, a, b);
  Object.assign(world.wars[0], { declared: world.month - 3, score: 3, morale: [100, 20] });
  return { world, sim, a, b };
}
const terms = (payer: Nation, extra: Partial<PeaceTerms> = {}): PeaceTerms => ({ payer: payer.id, coins: 10, town: false, vassal: false, captives: true, years: 2, ...extra });

describe('和谈', () => {
  it('占上风的某影开得出条件，对方应下后赔款停战并记和约', () => {
    const { world, a, b } = atWar();
    world.player.id = a.ruler;
    const even = structuredClone(world);
    Object.assign(even.wars[0], { score: 0, morale: [100, 100] });
    expect(codeOf(even, { type: 'peaceTerms', terms: terms(b, { coins: 30, years: 5 }) })).toBe('PEACE_REFUSED');
    const coins = b.purse.coins;
    const next = must(world, { type: 'peaceTerms', terms: terms(b) });
    expect(next.wars).toHaveLength(0);
    expect(next.nations.find((item) => item.id === b.id)!.purse.coins).toBe(coins - 10);
    expect(next.truces[0].until).toBe(next.month + 24);
    expect(treatyOf(new Sim(next, content), a.id, b.id)).toBeDefined();
    expect(worldSchema.safeParse(next).success).toBe(true);
  });

  it('撕毁和约失人心、伤名声，停战作废', () => {
    const { world, a, b } = atWar();
    world.player.id = a.ruler;
    const signed = must(world, { type: 'peaceTerms', terms: terms(b) });
    const before = signed.nations.find((item) => item.id === a.id)!.legitimacy;
    const next = must(signed, { type: 'tearTreaty', target: b.id });
    expect(next.nations.find((item) => item.id === a.id)!.legitimacy).toBeLessThan(before);
    expect(next.truces).toHaveLength(0);
    expect(distrusted(new Sim(next, content), a.id)).toBe(true);
    expect(codeOf(next, { type: 'tearTreaty', target: b.id })).toBe('NO_TREATY');
  });

  it('两个电脑国家，上风明显时按条件议和', () => {
    const { world, sim, a, b } = atWar();
    expect(bestTerms(sim, world.wars[0], a).payer).toBe(b.id);
    for (let i = 0; i < 200 && world.wars.length > 0; i += 1) peaceMonth(sim);
    expect(world.wars).toHaveLength(0);
    expect(world.treaties).toHaveLength(1);
  });

  it('敌国向受控的某影递和议，可以应下', () => {
    const { world, sim, b } = atWar();
    world.player.id = b.ruler;
    for (let i = 0; i < 200 && world.parley?.offer === undefined; i += 1) parleyMonth(sim);
    expect(liveOffer(sim)?.own.id).toBe(b.id);
    expect(worldSchema.safeParse(world).success).toBe(true);
    expect(must(world, { type: 'answerPeace', accept: true }).wars).toHaveLength(0);
    expect(must(world, { type: 'answerPeace', accept: false }).wars).toHaveLength(1);
  });

  it('够名望的国民会被派去出使', () => {
    const { world, sim, a } = atWar();
    const home = a.members.map((id) => sim.settlement(id).province);
    const person = sim.living.find((item) => home.includes(item.loc) && sim.age(item) >= 20 && a.ruler !== item.id && item.captive === null)!;
    Object.assign(person, { renown: 500, vitality: 1000, energy: 1000 });
    world.player.id = person.id;
    for (let i = 0; i < 200 && world.parley?.mission === undefined; i += 1) parleyMonth(sim);
    expect(liveMission(sim)?.mission.role).toBe('envoy');
    expect(worldSchema.safeParse(world).success).toBe(true);
    const next = must(world, { type: 'peaceMission', choice: 'go' });
    expect(next.parley?.mission).toBeUndefined();
    expect(codeOf(next, { type: 'peaceMission', choice: 'go' })).toBe('PEACE_NO_MISSION');
  });
});
