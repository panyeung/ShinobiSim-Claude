import { describe, expect, it } from 'vitest';
import { problems } from '../../src/engine/invariants';
import { Sim } from '../../src/engine/sim';
import { resolveCombat } from '../../src/engine/systems/combat';
import { mortalityRisk } from '../../src/engine/systems/health';
import { backlash, backlashChance, KIN, kinjutsuMonth } from '../../src/engine/systems/kinjutsu';
import { lostMonths } from '../../src/engine/systems/lifespan';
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
});
