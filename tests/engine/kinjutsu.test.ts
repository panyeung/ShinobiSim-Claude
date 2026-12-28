import { describe, expect, it } from 'vitest';
import { problems, totalPopulation } from '../../src/engine/invariants';
import { createWorld } from '../../src/engine/worldgen';
import { Sim } from '../../src/engine/sim';
import { resolveDeaths } from '../../src/engine/systems/death';
import { resolveCombat } from '../../src/engine/systems/combat';
import { mortalityRisk } from '../../src/engine/systems/health';
import { backlash, backlashChance, deadEdge, deadSpent, expose, KIN, kinjutsuMonth, releaseCharge } from '../../src/engine/systems/kinjutsu';
import { LIFE, lostMonths } from '../../src/engine/systems/lifespan';
import type { Person, World } from '../../src/engine/types';
import { worldSchema } from '../../src/store/schema';
import { codeOf, content, locals, must, newWorld, player, run } from './helpers';

/** 受控角色是上忍，身在本国国都，某影很信任。 */
function scene(seed: string): { world: World; me: Person; kage: Person } {
  const world = newWorld(seed);
  const me = player(world);
  const nation = world.nations.find((item) => item.id === me.nation)!;
  const kage = world.people.find((person) => person.died === null && person.id !== me.id && person.nation === me.nation)!;
  nation.ruler = kage.id;
  me.loc = content.get('settlements', nation.capital).province;
  if (world.month - me.born < 300) me.born = world.month - 300;
  Object.assign(me, { ninja: 3, activity: null, captive: null, energy: 1000, vitality: 1000 });
  me.skills.scholarship = 200;
  new Sim(world, content).relate(kage.id, me.id, { trust: 3000 });
  return { world, me, kage };
}

describe('禁术', () => {
  it('求准进书库，读通禁卷才学得了', () => {
    const { world, me } = scene('kin-study');
    expect(codeOf(world, { type: 'kinStudy', art: 'burn' })).toBe('KIN_NO_PERMIT');
    let now = must(world, { type: 'kinRequest' });
    expect(codeOf(now, { type: 'kinStudy', art: 'burn' })).toBe('SCROLL_UNREAD');
    now = must(must(now, { type: 'kinRead' }), { type: 'kinStudy', art: 'burn' });
    expect(now.people[me.id].kin?.arts.burn).toBe(0);
    expect(codeOf(now, { type: 'kinStudy', art: 'burn' })).toBe('KIN_KNOWN');
    now = must(now, { type: 'kinPractice', art: 'burn' });
    expect(now.people[me.id].kin?.arts.burn).toBe(KIN.practiceGain);
    expect(worldSchema.safeParse(now).success).toBe(true);
    expect(problems(now, content)).toEqual([]);
  });

  it('国都是后来新建的村子时，书库跟着国都走', () => {
    const { world, me } = scene('kin-new-capital');
    const nation = world.nations.find((item) => item.id === me.nation)!;
    const old = world.settlements.find((item) => item.id === nation.capital)!;
    const province = world.settlements.find((item) => item.province !== old.province)!.province;
    old.population -= 60;
    world.settlements.push({ ...structuredClone(old), id: 'v900', name: '新村', province, population: 60, stock: { food: 0, materials: 0, coins: 0 }, parent: old.id, founded: world.month });
    world.offices.push({ settlement: 'v900', holder: null });
    nation.members.push('v900');
    nation.capital = 'v900';
    expect(codeOf(world, { type: 'kinRequest' })).toBe('KIN_NOT_CAPITAL');
    me.loc = province;
    const now = must(must(world, { type: 'kinRequest' }), { type: 'kinRead' });
    expect(now.people[me.id].kin?.primed).toBe(true);
    expect(problems(now, content)).toEqual([]);
  });

  it('解禁的术中忍不用求准', () => {
    const { world, me } = scene('kin-lifted');
    me.ninja = 2;
    world.nations.find((item) => item.id === me.nation)!.allowed = ['mutual'];
    me.kin = { arts: {}, primed: true };
    expect(codeOf(world, { type: 'kinStudy', art: 'burn' })).toBe('KIN_NO_PERMIT');
    expect(must(world, { type: 'kinStudy', art: 'mutual' }).people[me.id].kin?.arts.mutual).toBe(0);
  });

  it('禁单只有某影能改', () => {
    const { world, me } = scene('kin-ban');
    expect(codeOf(world, { type: 'kinBan', art: 'burn', allow: true })).toBe('KIN_NOT_KAGE');
    world.nations.find((item) => item.id === me.nation)!.ruler = me.id;
    const after = must(world, { type: 'kinBan', art: 'burn', allow: true });
    expect(after.nations.find((item) => item.id === me.nation)!.allowed).toEqual(['burn']);
  });

  it('燃命术真打时折寿，没打开就不用', () => {
    for (const armed of [true, false]) {
      const { world, me } = scene('kin-burn');
      const foe = locals(world)[0] ?? world.people.find((person) => person.died === null && person.id !== me.id)!;
      Object.assign(foe, { loc: me.loc, captive: null, activity: null, vitality: 1000 });
      me.kin = { arts: { burn: 0 }, ...(armed ? { armed: ['burn' as const] } : {}) };
      resolveCombat(new Sim(world, content), { mode: 'hostile', objective: 'defeat', sides: [[me.id], [foe.id]], orders: {} }, () => 0);
      expect(lostMonths(me.span) >= KIN.burnMonths).toBe(armed);
    }
  });

  it('同归印被打倒就引爆，自己一定死', () => {
    const { world, me } = scene('kin-mutual');
    const foe = world.people.find((person) => person.died === null && person.id !== me.id)!;
    Object.assign(foe, { loc: me.loc, captive: null, activity: null, vitality: 1000 });
    foe.skills.taijutsu = 20000;
    me.vitality = 200;
    me.kin = { arts: { mutual: 100 }, armed: ['mutual'] };
    resolveCombat(new Sim(world, content), { mode: 'hostile', objective: 'defeat', sides: [[me.id], [foe.id]], orders: {} }, () => 0);
    expect(me.died).not.toBeNull();
    expect(foe.died).not.toBeNull();
    expect(problems(world, content)).toEqual([]);
  });

  it('熟练度越高反噬越少；绝症到期很险，医师能续命', () => {
    const { world, me } = scene('kin-backlash');
    me.kin = { arts: { mutual: 0 } };
    const raw = backlashChance(me, 'mutual');
    me.kin.arts.mutual = 100;
    expect(backlashChance(me, 'mutual')).toBeLessThan(raw);
    expect(backlashChance(me, 'mutual')).toBeGreaterThanOrEqual(KIN.backlashLeast);
    const sim = new Sim(world, content);
    for (let i = 0; i < 2000 && !me.conditions.some((item) => item.kind === 'backlash'); i += 1) backlash(sim, me, 'mutual');
    const curse = me.conditions.find((item) => item.kind === 'backlash')!;
    expect(curse.until).toBeGreaterThan(world.month);
    curse.until = world.month;
    expect(mortalityRisk(sim, me).illness).toBeGreaterThan(0);
  });

  it('多年推进下旁人会偷学、某影改禁单，世界仍然合法', () => {
    const { world } = scene('kin-long');
    run(world, 24);
    const sim = new Sim(world, content);
    for (let i = 0; i < 2000; i += 1) kinjutsuMonth(sim);
    expect(world.people.some((person) => person.kin !== undefined)).toBe(true);
    expect(problems(world, content)).toEqual([]);
    expect(worldSchema.safeParse(world).success).toBe(true);
  });

  it('夺元术拿俘虏当代价：人死了，寿命和查克拉量见长', () => {
    const { world, me } = scene('kin-drain');
    const prey = world.people.find((person) => person.died === null && person.id !== me.id && person.nation !== me.nation && world.month - person.born >= 216)!;
    Object.assign(prey, { loc: me.loc, captive: { by: me.id, since: world.month } });
    me.kin = { arts: { drain: 0 } };
    const volume = me.volume;
    const after = must(world, { type: 'kinDrain', victim: prey.id });
    expect(after.people[prey.id].died).not.toBeNull();
    expect(after.people[me.id].span.care).toBeGreaterThan(0);
    expect(after.people[me.id].volume).toBeGreaterThanOrEqual(volume);
    expect(worldSchema.safeParse(after).success).toBe(true);
    expect(problems(after, content)).toEqual([]);
  });

  it('掳镇民记进伤亡，五大国地图上书库和禁术也走得通', () => {
    for (const map of [undefined, 'five'] as const) {
      const world = createWorld(content, { seed: 'kin-five', start: 0, scenario: null, map })!.world;
      const me = player(world);
      const nation = world.nations.find((item) => item.id === me.nation) ?? world.nations[0];
      const town = world.settlements.find((item) => item.id === nation.capital)!;
      Object.assign(me, { nation: nation.id, loc: town.province, born: world.month - 300, activity: null, captive: null, energy: 1000, ninja: 2, kin: { arts: { ritual: 0 }, primed: true } });
      nation.allowed = ['burn'];
      const before = totalPopulation(world);
      const after = must(world, { type: 'kinRitual', own: false });
      expect(totalPopulation(after)).toBe(before);
      expect(after.casualties - world.casualties).toBe(KIN.ritualVictims);
      expect(must(after, { type: 'kinStudy', art: 'burn' }).people[me.id].kin?.arts.burn).toBe(0);
      expect(releaseCharge(new Sim(after, content), after.people[me.id])).toBeGreaterThanOrEqual(KIN.blast);
      expect(problems(after, content)).toEqual([]);
    }
  });

  it('枯荣术耗功力换寿，有总上限', () => {
    const { world, me } = scene('kin-wither');
    me.kin = { arts: { wither: 0 } };
    me.volume = 1000;
    const after = must(world, { type: 'kinWither' });
    const now = after.people[me.id];
    expect(now.span.stolen).toBe(KIN.witherMonths);
    expect(now.volume).toBeLessThan(1000);
    expect(now.injuries.length).toBeGreaterThan(me.injuries.length);
    expect(worldSchema.safeParse(after).success).toBe(true);
    expect(problems(after, content)).toEqual([]);
    me.span.stolen = LIFE.stolenMost;
    expect(codeOf(world, { type: 'kinWither' })).toBe('KIN_SPAN_FULL');
  });

  it('移寿术挪走年月，替命术过掉绝症', () => {
    const { world, me } = scene('kin-transfer');
    const prey = world.people.find((person) => person.died === null && person.id !== me.id && world.month - person.born >= 300)!;
    Object.assign(prey, { loc: me.loc, captive: { by: me.id, since: world.month } });
    me.kin = { arts: { transfer: 0, substitute: 0 } };
    const moved = must(world, { type: 'kinTransfer', victim: prey.id });
    expect(moved.people[prey.id].died).not.toBeNull();
    expect(moved.people[me.id].span.stolen).toBeGreaterThanOrEqual(KIN.transferLeast);
    expect(problems(moved, content)).toEqual([]);
    expect(codeOf(world, { type: 'kinSubstitute', victim: prey.id })).toBe('KIN_NO_FATAL');
    me.conditions.push({ kind: 'incurable', severity: 3, since: world.month, until: world.month + 24, calm: 0 });
    const swapped = must(world, { type: 'kinSubstitute', victim: prey.id });
    expect(swapped.people[prey.id].died).not.toBeNull();
    expect(swapped.people[me.id].conditions.some((item) => item.kind === 'incurable')).toBe(false);
    expect(worldSchema.safeParse(swapped).success).toBe(true);
    expect(problems(swapped, content)).toEqual([]);
  });

  it('认出是谁干的就上叛忍榜，解禁的术不算', () => {
    for (const allowed of [false, true]) {
      const { world, me } = scene('kin-expose');
      if (allowed) world.nations.find((item) => item.id === me.nation)!.allowed = ['drain'];
      expose(new Sim(world, content), { person: me.id, art: 'drain', month: world.month, victims: [] });
      expect(world.rogues.some((item) => item.person === me.id && item.cause === 'forbidden')).toBe(!allowed);
      expect(worldSchema.safeParse(world).success).toBe(true);
    }
  });

  it('尸傀跟着上阵，打一场朽一截，朽尽了散去', () => {
    const { world, me } = scene('kin-puppet');
    const body = world.people.find((person) => person.died === null && person.id !== me.id && world.month - person.born >= 216)!;
    body.loc = me.loc;
    resolveDeaths(new Sim(world, content), [{ person: body, cause: 'age' }]);
    body.skills.taijutsu = 4000;
    me.kin = { arts: { puppet: 0 } };
    const after = must(world, { type: 'kinRaise', body: body.id });
    const owner = after.people[me.id];
    expect(owner.kin?.puppet?.body).toBe(body.id);
    expect(worldSchema.safeParse(after).success).toBe(true);
    expect(problems(after, content)).toEqual([]);
    const sim = new Sim(after, content);
    expect(deadEdge(sim, owner)!.dealt).toBeGreaterThan(0);
    for (let i = 0; i < 5; i += 1) deadSpent(sim, owner, []);
    expect(owner.kin?.puppet).toBeUndefined();
    expect(codeOf(after, { type: 'kinRaise', body: body.id })).not.toBeNull();
  });

  it('唤魂要遗物和活祭：传一招，或代打一场', () => {
    const { world, me } = scene('kin-summon');
    const [elder, prey] = world.people.filter((person) => person.died === null && person.id !== me.id && world.month - person.born >= 216);
    resolveDeaths(new Sim(world, content), [{ person: elder, cause: 'age' }]);
    elder.techniques = [...new Set([...elder.techniques, ...content.techniques.filter((item) => item.clan === null && item.blood === undefined).map((item) => item.id)])];
    Object.assign(prey, { loc: me.loc, captive: { by: me.id, since: world.month } });
    me.kin = { arts: { summon: 0 } };
    elder.clan = null;
    me.parents = [];
    expect(codeOf(world, { type: 'kinSummon', body: elder.id, boon: 'talk', victim: prey.id })).toBe('KIN_NO_RELIC');
    me.parents = [elder.id];
    const taught = must(world, { type: 'kinSummon', body: elder.id, boon: 'teach', victim: prey.id });
    expect(taught.people[me.id].techniques.length).toBeGreaterThan(me.techniques.length);
    expect(taught.people[prey.id].died).not.toBeNull();
    expect(problems(taught, content)).toEqual([]);
    const fought = must(world, { type: 'kinSummon', body: elder.id, boon: 'fight', victim: prey.id });
    const owner = fought.people[me.id];
    const sim = new Sim(fought, content);
    expect(deadEdge(sim, owner)).not.toBeNull();
    deadSpent(sim, owner, []);
    expect(deadEdge(sim, owner)).toBeNull();
  });
});
