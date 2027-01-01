import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { takeControl } from '../../src/engine/systems/death';
import { advanceMonth } from '../../src/engine/advance';
import { createContent } from '../../src/engine/registry';
import { createWorld } from '../../src/engine/worldgen';
import { execute, type Command } from '../../src/engine/commands';
import { netCoins, problems } from '../../src/engine/invariants';
import { Sim } from '../../src/engine/sim';
import { adjacent, declareWar, dissolve, truceOf, warProblem } from '../../src/engine/systems/civics';
import { breakAlliance, formAlliance } from '../../src/engine/systems/alliances';
import { caseOf } from '../../src/engine/systems/espionage';
import { accepts, bestTerms, distrusted, liveMission, liveOffer, makePeace, parleyMonth, peaceMonth, PEACE, treatyOf } from '../../src/engine/systems/envoys';
import type { GameEvent, Nation, Parley, PeaceTerms, World } from '../../src/engine/types';
import { decodeWorld, encodeWorld } from '../../src/store/portable';
import { worldSchema } from '../../src/store/schema';
import { upgrade } from '../../src/store/upgrade';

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
const sound = (world: World): void => {
  expect(problems(world, content)).toEqual([]);
  expect(worldSchema.safeParse(world).success).toBe(true);
};
const nation = (world: World, id: string): Nation => world.nations.find((item) => item.id === id)!;

/** 两国开战三个月，甲一方大占上风。five 时甲是大国、乙是接壤的小国。 */
function atWar(five = false): { world: World; sim: Sim; a: Nation; b: Nation; events: GameEvent[] } {
  const created = createWorld(content, { seed: 'envoys', start: 0, scenario: null, ...(five ? { map: 'five' as const } : {}) })!;
  const { world } = created;
  const events = created.events;
  const sim = new Sim(world, content);
  world.wars = [];
  world.truces = [];
  world.alliances = [];
  for (const item of world.nations) { delete item.overlord; delete item.bound; }
  const small = five ? world.nations.find((item) => item.rank === 'small' && world.nations.some((other) => other.rank === 'great' && adjacent(sim, other, item)))! : world.nations[1];
  const [a, b] = [five ? world.nations.find((item) => item.rank === 'great' && adjacent(sim, item, small))! : world.nations[0], small];
  for (const item of [a, b]) {
    Object.assign(sim.settlement(item.capital).stock, { food: 200, materials: 100 });
    world.people[item.ruler!].temper.ambition = 0;
  }
  declareWar(sim, a, b);
  events.push(...sim.events);
  Object.assign(world.wars[0], { declared: world.month - 3, score: 3, morale: [100, 20] });
  return { world, sim, a, b, events };
}
const terms = (payer: Nation, extra: Partial<PeaceTerms> = {}): PeaceTerms => ({ payer: payer.id, coins: 10, town: false, vassal: false, captives: true, years: 2, ...extra });

/** 甲国派受控角色出使。 */
function onMission(): ReturnType<typeof atWar> {
  const state = atWar();
  const { world, sim, a, events } = state;
  const seen = sim.events.length;
  const home = a.members.map((id) => sim.settlement(id).province);
  const person = sim.living.find((item) => home.includes(item.loc) && sim.age(item) >= 20 && a.ruler !== item.id && item.captive === null)!;
  Object.assign(person, { renown: 500, vitality: 1000, energy: 1000 });
  world.player.id = person.id;
  for (let i = 0; i < 200 && world.parley?.mission === undefined; i += 1) parleyMonth(sim);
  expect(liveMission(sim)?.mission.role).toBe('envoy');
  sound(world);
  events.push(...sim.events.slice(seen));
  return state;
}

describe('和谈', () => {
  it.each(['1.98.0', '1.100.0', '1.101.0'])('%s 打着仗的存档照常打开，原有的休战不算和约', (version) => {
    const { world, sim, a, b } = atWar();
    const other = sim.nextId('n');
    world.truces.push({ a: a.id, b: other, until: world.month + 12 });
    const opened = upgrade({ ...structuredClone(world), engine: version });
    expect(opened).toEqual(world);
    sound(opened);
    expect(treatyOf(new Sim(opened, content), a.id, other)).toBeUndefined();
    expect(opened.wars[0].defender).toBe(b.id);
  });

  it('占上风的某影开得出条件，对方应下后赔款停战并记和约', () => {
    const { world, a, b } = atWar();
    world.player.id = a.ruler;
    const even = structuredClone(world);
    Object.assign(even.wars[0], { score: 0, morale: [100, 100] });
    expect(codeOf(even, { type: 'peaceTerms', terms: terms(b, { coins: 30, years: 5 }) })).toBe('PEACE_TERMS_REFUSED');
    const [paid, got] = [b.purse.coins, a.purse.coins];
    const next = must(world, { type: 'peaceTerms', terms: terms(b) });
    expect(next.wars).toHaveLength(0);
    expect(nation(next, b.id).purse.coins).toBe(paid - 10);
    expect(nation(next, a.id).purse.coins).toBe(got + 10);
    expect(next.truces).toHaveLength(1);
    expect(next.truces[0].until).toBe(next.month + 24);
    expect(treatyOf(new Sim(next, content), a.id, b.id)).toBeDefined();
    sound(next);
  });

  it('国库不够的赔款由国都补，两处都不够就开不出，钱只转移', () => {
    const { world, sim, a, b } = atWar();
    world.player.id = a.ruler;
    const { stock } = sim.settlement(b.capital);
    world.money.out += b.purse.coins - 4 + stock.coins - 20;
    b.purse.coins = 4;
    stock.coins = 20;
    const before = netCoins(world);
    expect(codeOf(world, { type: 'peaceTerms', terms: terms(b, { coins: 25 }) })).toBe('PEACE_NO_COINS');
    const next = must(world, { type: 'peaceTerms', terms: terms(b, { coins: 24 }) });
    expect(nation(next, b.id).purse.coins).toBe(0);
    expect(new Sim(next, content).settlement(b.capital).stock.coins).toBe(0);
    expect(nation(next, a.id).purse.coins).toBe(a.purse.coins + 24);
    expect(netCoins(next)).toBe(before);
    sound(next);
  });

  it('割地割走前线，国都留着；只剩一座城时割不了', () => {
    const { world, sim, a, b } = atWar();
    makePeace(sim, world.wars[0], terms(b, { town: b.members.length > 1 }));
    expect(b.members).toContain(b.capital);
    const last = atWar();
    last.world.player.id = last.a.ruler;
    last.a.members.push(...last.b.members.filter((id) => id !== last.b.capital));
    last.b.members = [last.b.capital];
    expect(codeOf(last.world, { type: 'peaceTerms', terms: terms(last.b, { town: true }) })).toBe('PEACE_NO_TOWN');
    expect(new Set([...a.members, ...b.members]).size).toBe(a.members.length + b.members.length);
    sound(world);
  });

  it('和约必须能按两国编号查到，同一对国家不能另存反序休战', () => {
    const { world, sim, b } = atWar();
    makePeace(sim, world.wars[0], terms(b));
    const [valid] = world.truces;
    fc.assert(fc.property(fc.boolean(), fc.boolean(), fc.integer({ min: 1, max: 60 }), (duplicate, treaty, months) => {
      const reversed = { a: valid.b, b: valid.a, until: world.month + months };
      world.truces = duplicate ? [valid, treaty ? { ...reversed, treaty: true } : reversed] : [{ ...reversed, treaty: true }];
      expect(problems(world, content)).toContain('和约无效');
    }), { seed: 127 });
  });

  it('撕毁和约失人心、伤名声，停战作废', () => {
    const { world, a, b } = atWar();
    world.player.id = a.ruler;
    const signed = must(world, { type: 'peaceTerms', terms: terms(b) });
    const before = nation(signed, a.id).legitimacy;
    const next = must(signed, { type: 'tearTreaty', target: b.id });
    expect(nation(next, a.id).legitimacy).toBeLessThan(before);
    expect(next.truces).toHaveLength(0);
    expect(distrusted(new Sim(next, content), a.id)).toBe(true);
    expect(codeOf(next, { type: 'tearTreaty', target: b.id })).toBe('NO_TREATY');
    sound(next);
  });

  it('停战到期后和约自己失效，可以再开战，撕不了', () => {
    const { world, sim, a, b } = atWar();
    world.player.id = a.ruler;
    makePeace(sim, world.wars[0], terms(b, { years: 1 }));
    world.month += 11;
    expect(warProblem(sim, a, b)).toBe('WAR_TRUCE_ACTIVE');
    world.month += 1;
    expect(warProblem(sim, a, b)).toBeNull();
    expect(codeOf(world, { type: 'tearTreaty', target: b.id })).toBe('NO_TREATY');
  });

  it('和约期内结盟又毁盟，停战不会因此缩短', () => {
    const { world, sim, a, b } = atWar();
    world.player.id = a.ruler;
    makePeace(sim, world.wars[0], terms(b, { years: 5 }));
    formAlliance(sim, a, b);
    expect(codeOf(world, { type: 'tearTreaty', target: b.id })).toBe('WAR_ALLIED');
    breakAlliance(sim, a);
    expect(truceOf(sim, a.id, b.id)?.until).toBe(world.month + 60);
  });

  it('一国没了，和约与失信的记录一并撤去', () => {
    const { world, sim, a, b } = atWar();
    makePeace(sim, world.wars[0], terms(b));
    world.distrust = [{ nation: b.id, until: world.month + 60 }];
    a.members.push(...b.members);
    b.members = [];
    dissolve(sim, b, 'joined');
    expect(world.truces).toHaveLength(0);
    expect(world.distrust).toHaveLength(0);
  });

  it('互还俘虏放走两国平日互扣的人，服刑的叛忍照旧关着', () => {
    const { world, sim, a, b } = atWar();
    const [thief, rogue] = sim.living.filter((item) => item.nation === b.id && item.captive === null && item.id !== b.ruler);
    for (const person of [thief, rogue]) Object.assign(person, { activity: null, captive: { by: a.ruler!, since: world.month } });
    world.rogues.push({ person: rogue.id, from: a.id, since: world.month, cause: 'left' as never, jailed: world.month });
    const held = structuredClone(world);
    makePeace(sim, world.wars[0], terms(b));
    expect(thief.captive).toBeNull();
    expect(rogue.captive).not.toBeNull();
    makePeace(new Sim(held, content), held.wars[0], terms(b, { captives: false }));
    expect(held.people[thief.id].captive).not.toBeNull();
  });

  it('互还俘虏时，被拿住的间谍也放还，案子销掉，人回本国国都', () => {
    const { world, sim, a, b } = atWar();
    const [spy, turncoat] = sim.living.filter((item) => item.nation === b.id && item.captive === null && item.id !== b.ruler);
    const jail = sim.settlement(a.capital).province;
    Object.assign(spy, { activity: null, loc: jail, captive: { by: a.ruler!, since: world.month } });
    Object.assign(turncoat, { activity: null, captive: { by: b.ruler!, since: world.month } });
    world.spying = {
      plants: [], found: [],
      cases: [{ person: spy.id, nation: a.id, from: b.id, since: world.month, doomed: world.month }, { person: turncoat.id, nation: b.id, from: a.id, since: world.month }],
    };
    makePeace(sim, world.wars[0], terms(b));
    expect(spy.captive).toBeNull();
    expect(caseOf(world, spy.id)).toBeUndefined();
    expect(spy.loc).toBe(sim.settlement(b.capital).province);
    // 替敌国做事的本国人归本国处置，不算两国互扣。
    expect(turncoat.captive).not.toBeNull();
    sound(world);
  });

  it('称附庸的小国在和约期内脱离，算毁约；宗主放归不缩短停战', () => {
    const { world, a, b } = atWar(true);
    world.player.id = a.ruler;
    world.people[a.ruler!].renown = 1000;
    const lord = must(world, { type: 'peaceTerms', terms: terms(b, { coins: 0, vassal: true, years: 3 }) });
    expect(nation(lord, b.id).overlord).toBe(a.id);
    expect(codeOf(lord, { type: 'tearTreaty', target: b.id })).toBe('TREATY_VASSAL');
    sound(lord);
    const freed = must(lord, { type: 'releaseVassal', target: b.id });
    expect(truceOf(new Sim(freed, content), a.id, b.id)?.until).toBe(lord.month + 36);
    lord.player.id = b.ruler;
    const before = nation(lord, b.id).legitimacy;
    const left = must(lord, { type: 'breakVassal' });
    expect(nation(left, b.id).overlord).toBeUndefined();
    expect(nation(left, b.id).legitimacy).toBe(Math.max(0, before + PEACE.breakLegitimacy));
    expect(distrusted(new Sim(left, content), b.id)).toBe(true);
    expect(left.truces).toHaveLength(0);
    sound(left);
  });

  it('两个电脑国家，上风明显时按条件议和', () => {
    const { world, sim, a, b } = atWar();
    expect(bestTerms(sim, world.wars[0], a).payer).toBe(b.id);
    for (let i = 0; i < 200 && world.wars.length > 0; i += 1) peaceMonth(sim);
    expect(world.wars).toHaveLength(0);
    expect(treatyOf(sim, a.id, b.id)).toBeDefined();
  });

  it('过期、错国或不属于这场仗的和议不能替两国签约', () => {
    const { world, a, b } = atWar(true);
    const bystander = world.nations.find((item) => item !== a && item !== b && item.ruler !== null)!;
    fc.assert(fc.property(fc.constantFrom(a, b, bystander), fc.integer({ min: -5, max: 3 }), fc.boolean(), (own, remaining, wrongWar) => {
      const input = structuredClone(world);
      input.player.id = own.ruler;
      const war = wrongWar ? 'w-missing' : input.wars[0].id;
      input.parley = { offer: { nation: own.id, war, expires: input.month + remaining, terms: terms(b, { coins: 0 }) } };
      const valid = own !== bystander && remaining === 1 && !wrongWar;
      const result = execute(input, content, { type: 'answerPeace', accept: true });
      expect(result.ok).toBe(valid);
      expect(problems(input, content).includes('和谈事项无效')).toBe(!valid);
      if (result.ok) expect(result.world.wars).toHaveLength(0);
    }), { seed: 127 });
  });

  it('使节出发前读档，沿用原条件，途中遭遇与和谈结果一致', async () => {
    const { world, events } = onMission();
    const { world: loaded } = await decodeWorld(await encodeWorld('出使', world, events, [], false), new Map());
    expect(loaded.parley).toEqual(world.parley);
    const command = { type: 'peaceMission', choice: 'go' } as const;
    const direct = execute(world, content, command);
    expect(direct.ok).toBe(true);
    expect(execute(loaded, content, command)).toEqual(direct);
  });

  it('和议答复前读档，签约后再读档不能重复收取赔款', async () => {
    const { world, a, b, events } = atWar();
    world.player.id = a.ruler;
    world.parley = { offer: { nation: a.id, war: world.wars[0].id, terms: terms(b), expires: world.month + 1 } };
    const command = { type: 'answerPeace', accept: true } as const;
    const pending = await decodeWorld(await encodeWorld('待答复', world, events, [], false), new Map());
    const applied = execute(pending.world, content, command);
    if (!applied.ok) throw Error(applied.code);
    const signed = applied.world;
    expect(signed).toEqual(must(world, command));
    const saved = await decodeWorld(await encodeWorld('已签约', signed, [...events, ...applied.events], [], false), new Map());
    expect(saved.world).toEqual(signed);
    expect(treatyOf(new Sim(saved.world, content), a.id, b.id)).toBeDefined();
    expect(codeOf(saved.world, command)).toBe('PEACE_NO_OFFER');
  });

  it.each<[string, (mission: NonNullable<Parley['mission']>, world: World) => void]>([
    ['过期', (mission, world) => { mission.expires = world.month; }],
    ['战事不存在', (mission) => { mission.war = 'w-missing'; }],
    ['使节不存在', (mission, world) => { mission.person = world.people.length; }],
    ['付款国不存在', (mission) => { mission.terms.payer = 'n-missing'; }],
  ])('拒收使节差事损坏的存档，%s', async (_, damage) => {
    const { world, events } = onMission();
    damage(world.parley!.mission!, world);
    expect(worldSchema.safeParse(world).success).toBe(true);
    const bytes = await encodeWorld('出使', world, events, [], false);
    await expect(decodeWorld(bytes, new Map())).rejects.toMatchObject({ code: 'CORRUPT' });
  });

  it('换人立即撤回使节差事，不留给下一任', () => {
    const { sim, world, b } = onMission();
    takeControl(sim, world.people[b.ruler!], 'retire');
    expect(world.parley?.mission).toBeUndefined();
  });

  it('和议尚未答复时自行议和，原和议随战事一并撤回', () => {
    const { world, a, b } = atWar();
    world.player.id = a.ruler;
    world.parley = { offer: { nation: a.id, war: world.wars[0].id, terms: terms(b), expires: world.month + 1 } };
    const next = must(world, { type: 'peaceTerms', terms: terms(b) });
    expect(next.parley?.offer).toBeUndefined();
    expect(codeOf(next, { type: 'answerPeace', accept: true })).toBe('PEACE_NO_OFFER');
    sound(next);
  });

  it('敌国向受控的某影递和议，可以应下，也可以回绝', () => {
    const { world, sim, b } = atWar();
    world.player.id = b.ruler;
    for (let i = 0; i < 200 && world.parley?.offer === undefined; i += 1) parleyMonth(sim);
    expect(liveOffer(sim)?.own.id).toBe(b.id);
    sound(world);
    const signed = must(world, { type: 'answerPeace', accept: true });
    expect(signed.wars).toHaveLength(0);
    sound(signed);
    const refused = must(world, { type: 'answerPeace', accept: false });
    expect(refused.wars).toHaveLength(1);
    expect(codeOf(refused, { type: 'answerPeace', accept: true })).toBe('PEACE_NO_OFFER');
  });

  it('和议递到时时间停下来，下个月不答就作罢', () => {
    const { world, b } = atWar();
    world.player.id = b.ruler;
    let reasons: string[] = [];
    for (let i = 0; i < 40 && world.parley?.offer === undefined; i += 1) {
      Object.assign(world.wars[0], { score: 3, morale: [100, 60], declared: world.month - 3 });
      ({ reasons } = advanceMonth(world, content));
    }
    const { offer } = world.parley!;
    expect(reasons).toContain('choice');
    advanceMonth(world, content);
    expect(world.parley?.offer?.expires).not.toBe(offer!.expires);
  });

  it('一方无人主事时谈不成，递来的和议也作废', () => {
    const { world, sim, a, b } = atWar();
    world.player.id = b.ruler;
    for (let i = 0; i < 200 && world.parley?.offer === undefined; i += 1) parleyMonth(sim);
    a.ruler = null;
    expect(liveOffer(sim)).toBeNull();
    expect(codeOf(world, { type: 'peaceTerms', terms: terms(b) })).toBe('ALLIANCE_NO_RULER');
  });

  it('某影被俘后，案头的和议作废，也不再递新的', () => {
    const { world, sim, a, b } = atWar();
    world.player.id = b.ruler;
    for (let i = 0; i < 200 && world.parley?.offer === undefined; i += 1) parleyMonth(sim);
    expect(liveOffer(sim)).not.toBeNull();
    Object.assign(world.people[b.ruler!], { activity: null, captive: { by: a.ruler!, since: world.month } });
    expect(liveOffer(sim)).toBeNull();
    for (let i = 0; i < 200; i += 1) parleyMonth(sim);
    expect(world.parley?.offer).toBeUndefined();
  });

  it('某影离境后不能答复原和议，也不再收到新和议', () => {
    const { world, sim, a, b } = atWar();
    world.player.id = b.ruler;
    for (let i = 0; i < 200 && world.parley?.offer === undefined; i++) parleyMonth(sim);
    expect(liveOffer(sim)).not.toBeNull();
    world.people[b.ruler!].loc = sim.settlement(a.capital).province;
    expect(codeOf(world, { type: 'answerPeace', accept: true })).toBe('PEACE_NO_OFFER');
    for (let i = 0; i < 200; i++) parleyMonth(sim);
    expect(world.parley?.offer).toBeUndefined();
  });

  it('潜入敌国的人不会被敌国派去出使', () => {
    const { world, sim, a, b } = atWar();
    const person = sim.living.find((item) => item.nation === a.id && sim.age(item) >= 200 && a.ruler !== item.id && item.captive === null)!;
    Object.assign(person, { renown: 500, vitality: 1000, energy: 1000, activity: null, loc: sim.settlement(b.capital).province });
    world.player.id = person.id;
    for (let i = 0; i < 200; i += 1) parleyMonth(sim);
    expect(world.parley?.mission).toBeUndefined();
  });

  it('使节和护送都须付得起整笔能量，推掉差事不耗能量', () => {
    const { world } = onMission();
    const id = world.player.id!;
    fc.assert(fc.property(fc.constantFrom('envoy' as const, 'escort' as const), fc.integer({ min: 0, max: 200 }), (role, energy) => {
      world.parley!.mission!.role = role;
      world.people[id].energy = energy;
      const go = execute(world, content, { type: 'peaceMission', choice: 'go' });
      if (energy < PEACE.energy) expect(go).toEqual({ ok: false, code: 'INSUFFICIENT_ENERGY' });
      else expect(go.ok && go.world.people[id].energy).toBe(energy - PEACE.energy);
      expect(must(world, { type: 'peaceMission', choice: 'decline' }).people[id].energy).toBe(energy);
    }), { seed: 127, numRuns: 24 });
  });

  it('本国不肯接受的赔款不能交给国民签，即使敌方同意', () => {
    const { world, sim, a, b } = onMission();
    const war = world.wars[0];
    Object.assign(war, { score: -1, morale: [100, 100] });
    world.distrust = [{ nation: b.id, until: world.month + 60 }];
    const offer = bestTerms(sim, war, b);
    expect(accepts(sim, war, a, offer)).toBe(false);
    expect(accepts(sim, war, b, offer)).toBe(true);
    world.parley!.mission!.terms = offer;
    expect(codeOf(world, { type: 'peaceMission', choice: 'go' })).toBe('PEACE_NO_MISSION');
    for (let i = 0; i < 200; i++) parleyMonth(sim);
    expect(world.parley?.mission).toBeUndefined();
  });

  it('够名望的国民会被派去出使，办完差事就撤', () => {
    const { world } = onMission();
    const next = must(world, { type: 'peaceMission', choice: 'go' });
    expect(next.parley?.mission).toBeUndefined();
    expect(codeOf(next, { type: 'peaceMission', choice: 'go' })).toBe('PEACE_NO_MISSION');
    sound(next);
  });

  it.each<[string, (state: ReturnType<typeof atWar>) => void]>([
    ['已过答复期限', ({ world }) => { world.parley!.mission!.expires = world.month; }],
    ['仗已经打完', ({ world }) => { world.wars = []; }],
    ['使节被俘', ({ world, a }) => { world.people[world.player.id!].captive = { by: a.ruler!, since: world.month }; }],
    ['使节身故', ({ world }) => { world.people[world.player.id!].died = world.month; }],
    ['使节去了别国', ({ world, sim, b }) => { world.people[world.player.id!].loc = sim.settlement(b.capital).province; }],
    ['受控角色换了人', ({ world, b }) => { world.player.id = b.ruler; }],
    ['对方某影出缺', ({ b }) => { b.ruler = null; }],
    ['对方亡国', ({ sim, a, b }) => { a.members.push(...b.members); b.members = []; dissolve(sim, b, 'joined'); }],
    ['出不起说好的赔款', ({ world, sim }) => {
      const mission = world.parley!.mission!;
      mission.terms.coins = 10;
      const payer = nation(world, mission.terms.payer);
      payer.purse.coins = 0;
      sim.settlement(payer.capital).stock.coins = 0;
    }],
  ])('%s，出使的差事作废', (_, change) => {
    const state = onMission();
    change(state);
    expect(liveMission(state.sim)).toBeNull();
    expect(codeOf(state.world, { type: 'peaceMission', choice: 'go' })).not.toBeNull();
    parleyMonth(state.sim);
    expect(state.world.parley?.mission).toBeUndefined();
  });
});
