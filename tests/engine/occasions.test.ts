import { describe, expect, it } from 'vitest';
import { LIFE, OCCASIONS, type Occasion } from '../../src/engine/life';
import { createContent, type Content } from '../../src/engine/registry';
import { createWorld } from '../../src/engine/worldgen';
import { problems } from '../../src/engine/invariants';
import { execute } from '../../src/engine/commands';
import { Sim } from '../../src/engine/sim';
import type { Person, World } from '../../src/engine/types';
import { endWar } from '../../src/engine/systems/civics';
import { resolveDeaths } from '../../src/engine/systems/death';
import { endCouple, formCouple } from '../../src/engine/systems/family';
import { completeContract, createContract } from '../../src/engine/systems/contracts';
import { releaseCaptive } from '../../src/engine/systems/health';
import { makePact } from '../../src/engine/systems/pacts';
import { explore } from '../../src/engine/systems/supernatural';
import { lifeMonth, meet, occasion, occasions } from '../../src/engine/systems/life';
import { holds, type Condition } from '../../src/engine/systems/rules';
import { buildContent, finishMod } from '../../src/mods/load';
import type { Definition, LifeDraft } from '../../src/mods/schema';
import { draft, pack } from '../mods/helpers';
import { idleAll, player } from './helpers';

type Option = LifeDraft['options'][number];
const option = (id: string, extra: Partial<Option> = {}): Option => ({ id, label: id, past: '{me}选了。', lean: {}, effects: {}, ...extra });
const moment = (on: Occasion, extra: Partial<LifeDraft> = {}): LifeDraft => ({
  type: 'life', id: on.replace('_', '-'), title: on, body: OCCASIONS[on].other === null ? '有一件事。' : '是{other}。', kind: 'moment', on, ...(on === 'bereaved' ? { dead: true as const } : {}),
  from: 0, to: 9999, every: 12, cast: null, options: [option('a'), option('b')], ...extra,
});
const contentOf = (...definitions: Definition[]): Content => buildContent([pack(draft('mod-now', { definitions, manifest: { permissions: ['change-life'] } }))]).content;
const ALL = Object.keys(OCCASIONS) as Occasion[];

const setting = (content: Content): { world: World; sim: Sim; me: Person; other: Person } => {
  const { world } = createWorld(content, { seed: 'now', start: 0, scenario: null })!;
  idleAll(world);
  const me = player(world);
  const sim = new Sim(world, content);
  world.couples = [];
  world.crossroads = [];
  // 内置的丧亲、新婚、酬金也会竞争同一时机，当作刚经历过。
  const other = sim.living.find((person) => person.id !== me.id && person.loc === me.loc && !me.parents.includes(person.id) && !person.parents.includes(me.id) && sim.age(person) >= 216)!;
  for (const person of sim.living) person.life = LIFE.filter((def) => def.kind === 'moment').map((def) => ({ event: def.id, option: def.options[0].id, month: world.month, other: null, from: null, about: null, echo: null }));
  return { world, sim, me, other };
};
const mine = (world: World) => world.crossroads.filter((road) => road.person === world.player.id);
/** 模组合计最多 32 件人生事件，所以按时机各建一份。 */
const written = (on: Occasion): Content => contentOf(moment(on));
const base = written('qualified');

const finish = (sim: Sim, me: Person, score: number, reason: string): void => {
  const own = sim.nationOf(sim.mainSettlement(me.loc)!.id)!;
  const foe = sim.w.nations.find((item) => item.id !== own.id)!;
  const war = { id: 'w-test', aggressor: own.id, defender: foe.id, declared: sim.w.month, score, foodA: 0, foodD: 0, materialsA: 0, materialsD: 0, casualtiesA: 0, casualtiesD: 0, vacantA: 0, vacantD: 0 };
  sim.w.wars.push(war);
  endWar(sim, war, reason);
};
const taken = (sim: Sim, taker: Person, victim: Person, items: string[], extra: Record<string, boolean> = {}): void =>
  void sim.emit('looted', [taker.id, victim.id], { items, coins: 0, artifacts: [], ...extra });

/** 真正发生这件事；直接由系统引出的不经过编年史。 */
const HAPPEN: Record<Occasion, (sim: Sim, me: Person, other: Person) => void> = {
  bereaved: (sim, me, other) => { me.parents = [other.id]; resolveDeaths(sim, [{ person: other, cause: 'age' }]); },
  newlywed: (sim, me, other) => formCouple(sim, me, other),
  separated: (sim, me, other) => { sim.w.couples.push({ a: Math.min(me.id, other.id), b: Math.max(me.id, other.id), since: 0, lastBirth: null, due: null }); endCouple(sim, me.id); },
  new_child: (sim, me, other) => void sim.emit('birth', [other.id, me.id], {}),
  contract_done: (sim, me) => { const contract = createContract(sim, sim.w.settlements[0].id, { kind: 'courier', province: me.loc }, 2, 6); contract.taker = me.id; completeContract(sim, contract); },
  graduated: (sim, me, other) => void sim.emit('teaching_finished', [other.id, me.id], { skill: 'craft' }),
  taught: (sim, me, other) => void sim.emit('teaching_finished', [me.id, other.id], { skill: 'craft' }),
  qualified: (sim, me) => void sim.emit('qualified', [me.id], {}),
  victory: (sim, me, other) => void sim.emit('combat', [other.id, me.id], { mode: 'hostile', sides: [[other.id], [me.id]], result: 'lose' }),
  defeat: (sim, me, other) => void sim.emit('combat', [me.id, other.id], { mode: 'hostile', sides: [[me.id], [other.id]], result: 'lose' }),
  freed: (sim, me, other) => { me.captive = { by: other.id, since: 0 }; releaseCaptive(sim, me, 'released'); },
  recovered: (sim, me) => void sim.emit('illness_ended', [me.id], { kind: 'fever' }),
  office: (sim, me) => void sim.emit('office_filled', [me.id], {}),
  clan_head: (sim, me) => void sim.emit('clan_leader', [me.id], {}),
  founded: (sim, me) => void sim.emit('village_founded', [me.id], {}),
  awakened: (sim, me) => void sim.emit('awakening', [me.id], { path: 'spirit' }),
  pact_made: (sim, me) => makePact(sim, me, 'guardian_ward', 'u1', sim.w.settlements[0].id),
  technique_learned: (sim, me) => void sim.emit('technique_learned', [me.id], { technique: 't05', from: null }),
  creature_driven: (sim, me) => void sim.emit('creature_encounter', [me.id], { creature: 'x1', outcome: 'driven_off' }),
  creature_mauled: (sim, me) => void sim.emit('creature_encounter', [me.id], { creature: 'x1', outcome: 'mauled' }),
  creature_slain: (sim, me) => void sim.emit('creature_slain', [me.id], { creature: 'x1' }),
  creature_pact: (sim, me) => makePact(sim, me, 'beast_bond', 'x1', sim.w.settlements[0].id),
  ruin_explored: (sim, me) => void sim.emit('ruin_explored', [me.id], { ruin: 'u1', outcome: 'lore' }),
  ruin_opened: (sim, me) => { sim.emit('ruin_explored', [me.id], { ruin: 'u1', outcome: 'open' }); sim.emit('ruin_opened', [me.id], { ruin: 'u1', realm: 'e1' }); },
  realm_left: (sim, me) => void sim.emit('realm_left', [me.id], { realm: 'e1', reason: 'left' }),
  got_gear: (sim, me) => void sim.emit('gear_bought', [me.id], { item: 'blade' }),
  lost_gear: (sim, me) => void sim.emit('gear_sold', [me.id], { item: 'blade', paid: 5 }),
  disarmed: (sim, me, other) => taken(sim, other, me, ['blade']),
  stripped: (sim, me, other) => taken(sim, other, me, ['brow']),
  reclaimed: (sim, me, other) => taken(sim, me, other, [], { reclaimed: true }),
  battle_won: (sim, me) => void sim.emit('war_return', [me.id], { post: 'front', won: true }),
  battle_lost: (sim, me) => void sim.emit('war_return', [me.id], { post: 'front', won: false }),
  war_won: (sim, me) => finish(sim, me, 5, 'victory'),
  war_lost: (sim, me) => finish(sim, me, -5, 'victory'),
  war_over: (sim, me) => finish(sim, me, 0, 'white_peace'),
  independence: (sim, me) => void sim.emit('nation_formed', [me.id], {}),
  became_kage: (sim, me) => void sim.emit('kage_named', [me.id], {}),
  challenge_won: (sim, me, other) => void sim.emit('kage_taken', [me.id, other.id], {}),
  challenge_lost: (sim, me, other) => void sim.emit('kage_refused', [me.id, other.id], {}),
  promoted: (sim, me) => void sim.emit('promoted', [me.id], { rank: 2 }),
  artifact_found: (sim, me) => { sim.emit('ruin_explored', [me.id], { ruin: 'u1', outcome: 'loot' }); sim.emit('artifact_found', [me.id], { artifact: 'a1', origin: 'ruin' }); },
  summon_signed: (sim, me) => void sim.emit('summon_contract', [me.id], { family: '鸣泽蟾', how: 'sought' }),
  summon_died: (sim, me) => void sim.emit('summon_died', [me.id], { beast: '瓮伯', heir: '青苔婆' }),
  sage_made: (sim, me) => void sim.emit('sage_made', [me.id], { family: '鸣泽蟾' }),
  eye_awakened: (sim, me) => void sim.emit('eye_awakened', [me.id], { eye: 'mirror', why: 'grief' }),
  eye_advanced: (sim, me) => void sim.emit('eye_advanced', [me.id], { eye: 'mirror', stage: 2, art: '' }),
  eye_graft: (sim, me, other) => void sim.emit('graft_done', [me.id, other.id, other.id], { eye: 'mirror' }),
  secret_exposed: (sim, me) => void sim.emit('secret_exposed', [me.id], { clan: 'c1' }),
  way_joined: (sim, me, other) => void sim.emit('way_joined', [me.id, other.id], { way: 'puppet', paid: 0 }),
  way_rank: (sim, me) => void sim.emit('way_rank', [me.id], { way: 'puppet', rank: '学徒' }),
  blade_got: (sim, me) => void sim.emit('blade_won', [me.id], { blade: '断潮' }),
  blade_lost: (sim, me, other) => void sim.emit('blade_seized', [other.id, me.id], { blade: '断潮', stored: false, gained: true }),
  spy_exit: (sim, me) => void sim.emit('spy_done', [me.id], { settlement: sim.w.settlements[0].id, aim: 'intel', paid: 0 }),
  spy_blown: (sim, me) => void sim.emit('spy_blown', [me.id], { settlement: sim.w.settlements[0].id }),
  spy_caught: (sim, me, other) => void sim.emit('spy_caught', [other.id, me.id], { nation: 'x', from: 'y' }),
  turn_accepted: (sim, me, other) => void sim.emit('turn_accepted', [me.id, other.id], { nation: 'x' }),
  beast_sealed: (sim, me) => void sim.emit('beast_sealed', [me.id], { beast: '一尾盐蜥', how: 'hunt', nation: 'x' }),
  beast_rampage: (sim, me) => void sim.emit('beast_rampage', [me.id], { beast: '一尾盐蜥', hurt: 0 }),
  beast_survived: (sim, me, other) => void sim.emit('beast_taken', [me.id, other.id], { beast: '一尾盐蜥', survived: true }),
  project_started: (sim, me) => void sim.emit('project_started', [me.id], { project: 'shop' }),
  project_done: (sim, me) => void sim.emit('project_done', [me.id], { project: 'shop', gain: '' }),
  project_stopped: (sim, me) => void sim.emit('project_paused', [me.id], { project: 'shop' }),
  anbu_joined: (sim, me) => void sim.emit('anbu_joined', [me.id], { nation: 'x' }),
  root_joined: (sim, me, other) => void sim.emit('root_joined', [me.id, other.id], {}),
  anbu_mission: (sim, me, other) => void sim.emit('anbu_mission', [me.id, other.id], { kind: 'spy', success: true, paid: 0 }),
  cover_blown: (sim, me) => void sim.emit('anbu_exposed', [me.id], { nation: 'x' }),
  gang_joined: (sim, me, other) => void sim.emit('gang_joined', [me.id, other.id], { name: '赤蝎帮' }),
  gang_head: (sim, me) => void sim.emit('gang_head', [me.id], { name: '赤蝎帮' }),
  gang_case: (sim, me, other) => void sim.emit('gang_crime', [me.id, other.id], { name: '赤蝎帮', job: 'rob', success: true, coins: 0 }),
  gang_disbanded: (sim, me) => void sim.emit('gang_disbanded', [me.id], { name: '赤蝎帮', why: 'small' }),
};
const DIRECT: Occasion[] = ['bereaved', 'newlywed', 'contract_done', 'war_won', 'war_lost', 'war_over'];

describe('时机', () => {
  it.each(ALL)('%s 引出写给它的事，牵涉的人也对', (on) => {
    const { world, sim, me, other } = setting(written(on));
    HAPPEN[on](sim, me, other);
    occasions(sim, sim.events);
    expect(mine(world)).toMatchObject([{ event: `mod-now:${on.replace('_', '-')}`, other: OCCASIONS[on].other === null ? null : other.id }]);
  });

  it('受控角色有时间决定，选得成，世界仍然一致', () => {
    const base = written('victory');
    const { world, sim, me, other } = setting(base);
    HAPPEN.victory(sim, me, other);
    lifeMonth(sim, false);
    const [road] = mine(world);
    expect(road.event).toBe('mod-now:victory');
    const result = execute(world, base, { type: 'lifeChoice', choice: road.id, option: 'a' });
    if (!result.ok) throw new Error(result.code);
    expect(mine(result.world)).toEqual([]);
    expect(player(result.world).life.at(-1)).toMatchObject({ event: 'mod-now:victory', other: other.id });
    expect(problems(result.world, base)).toEqual([]);
  });

  it('切磋、平手和别的消息什么也不引出', () => {
    const { world, sim, me, other } = setting(base);
    sim.emit('combat', [me.id, other.id], { mode: 'sparring', sides: [[me.id], [other.id]], result: 'win' });
    sim.emit('combat', [me.id, other.id], { mode: 'hostile', sides: [[me.id], [other.id]], result: 'draw' });
    sim.emit('life_choice', [me.id], {});
    occasions(sim, sim.events);
    expect(world.crossroads).toEqual([]);
  });

  it('手头已有岔路时不添第二件；同月两件事也只引出一件', () => {
    const { world, sim, me, other } = setting(contentOf(...(['office', 'victory', 'defeat', 'qualified', 'promoted', 'disarmed'] as const).map((on) => moment(on))));
    meet(sim, 'mod-now:office', me, null);
    for (const on of ALL.filter((item) => !DIRECT.includes(item))) HAPPEN[on](sim, me, other);
    occasions(sim, sim.events);
    expect(mine(world).map((road) => road.event)).toEqual(['mod-now:office']);
    world.crossroads = [];
    occasions(sim, sim.events);
    expect(mine(world)).toHaveLength(1);
  });

  it('对方已死，或自己已死，什么也不发生', () => {
    for (const on of ALL.filter((item) => !DIRECT.includes(item) && OCCASIONS[item].other !== null)) {
      const { world, sim, me, other } = setting(written(on));
      HAPPEN[on](sim, me, other);
      other.died = world.month;
      occasions(sim, sim.events);
      expect(world.crossroads, on).toEqual([]);
    }
    const { world, sim, me } = setting(base);
    me.died = world.month;
    occasion(sim, 'qualified', me, null);
    expect(world.crossroads).toEqual([]);
  });

  it('年龄、间隔与条件都要合适', () => {
    const only = (extra: Partial<LifeDraft>, prepare?: (me: Person, world: World) => void): number => {
      const { world, sim, me } = setting(contentOf(moment('qualified', extra)));
      prepare?.(me, world);
      occasion(sim, 'qualified', me, null);
      return mine(world).length;
    };
    expect(only({})).toBe(1);
    expect(only({ from: 1200 })).toBe(0);
    expect(only({ every: null }, (me) => me.life.push({ event: 'mod-now:qualified', option: 'a', month: 0, other: null, from: null, about: null, echo: null }))).toBe(0);
    const when: Condition = { coins: { op: 'gte', value: 5 } };
    expect(only({ when }, (me) => void (me.coins = 4))).toBe(0);
    expect(only({ when }, (me) => void (me.coins = 5))).toBe(1);
  });

  it('概率大致如所写；写满则必定', () => {
    const rate = (chance: number): number => {
      const { world, sim, me } = setting(contentOf(moment('qualified', { chance })));
      let met = 0;
      for (let i = 0; i < 1000; i += 1) {
        occasion(sim, 'qualified', me, null);
        met += mine(world).length;
        world.crossroads = [];
      }
      return met;
    };
    expect(rate(10000)).toBe(1000);
    expect(rate(3000)).toBeGreaterThan(240);
    expect(rate(3000)).toBeLessThan(360);
    expect(rate(1)).toBeLessThan(10);
  });
});

describe('指名是哪一个的时机', () => {
  const met = (content: Content, act: (sim: Sim, me: Person) => void): string[] => {
    const { world, sim, me } = setting(content);
    act(sim, me);
    occasions(sim, sim.events);
    return mine(world).map((road) => road.event);
  };
  it('写了 of 的只认那一个，并且先于泛泛的', () => {
    const both = contentOf(moment('technique_learned', { id: 'any' }), moment('technique_learned', { id: 'this', of: 't05' }));
    const learn = (technique: string) => (sim: Sim, me: Person): void => void sim.emit('technique_learned', [me.id], { technique, from: null });
    expect(met(both, learn('t05'))).toEqual(['mod-now:this']);
    expect(met(both, learn('t06'))).toEqual(['mod-now:any']);
    expect(met(contentOf(moment('technique_learned', { of: 't05' })), learn('t06'))).toEqual([]);
  });
  it('与遗迹之灵立约不算与异兽立约', () => {
    expect(met(written('pact_made'), (sim, me) => makePact(sim, me, 'spirit_covenant', 'u1', sim.w.settlements[0].id))).toEqual(['mod-now:pact-made']);
  });
  it('真的探遗迹也会引出', () => {
    const { world, sim, me } = setting(contentOf(moment('ruin_explored', { of: 'u1' }), moment('ruin_opened', { of: 'u1' }), moment('artifact_found')));
    const ruin = world.ruins.find((item) => item.id === 'u1')!;
    me.loc = ruin.province;
    explore(sim, me, ruin, true);
    occasions(sim, sim.events);
    expect(mine(world)).toHaveLength(1);
  });
  it('of 只能与说得出是哪一个的时机合用，编号要存在', () => {
    expect(() => finishMod(draft('mod-now', { definitions: [moment('qualified', { of: 't05' })] }))).toThrow(/of 只能/);
    expect(() => finishMod(draft('mod-now', { definitions: [moment('technique_learned', { of: 't99' })] }))).toThrow(/没有「t99」/);
    expect(() => finishMod(draft('mod-now', { definitions: [moment('technique_learned', { of: 'x1' })] }))).toThrow(/没有「x1」/);
  });
});

describe('回响引出的后续', () => {
  const next = (on: Occasion, chain: Partial<LifeDraft> = {}): Content => contentOf(
    moment(on, { options: [option('a', { echo: { after: 1, spread: 0, text: '', effects: {}, next: 'later' } }), option('b')] }),
    { type: 'life', id: 'later', title: '后来', body: '又有一件事。', kind: 'chain', from: 0, to: 9999, every: null, cast: null, options: [option('a'), option('b')], ...chain },
  );
  const follow = (content: Content, on: Occasion): string[] => {
    const { world, sim, me, other } = setting(content);
    HAPPEN[on](sim, me, other);
    occasions(sim, sim.events);
    const result = execute(world, content, { type: 'lifeChoice', choice: mine(world)[0].id, option: 'a' });
    if (!result.ok) throw new Error(result.code);
    result.world.month += 1;
    lifeMonth(new Sim(result.world, content), false);
    return mine(result.world).map((road) => road.event);
  };

  it('丧亲之后的后续说的是逝者，照样遇得到', () => {
    expect(follow(next('bereaved', { body: '又梦见了{other}。' }), 'bereaved')).toEqual(['mod-now:later']);
  });

  it('后续事件的条件也作数', () => {
    expect(follow(next('qualified'), 'qualified')).toEqual(['mod-now:later']);
    expect(follow(next('qualified', { when: { coins: { op: 'gte', value: 900 } } }), 'qualified')).toEqual([]);
  });

  it('后续事件的概率也作数', () => {
    expect(follow(next('qualified', { chance: 1 }), 'qualified')).toEqual([]);
  });
});

describe('新的条件', () => {
  it('名声与钱币', () => {
    const { sim, me } = setting(base);
    Object.assign(me, { renown: -80, coins: 3 });
    expect(holds(sim, { renown: { op: 'lte', value: -80 } }, me)).toBe(true);
    expect(holds(sim, { renown: { op: 'gt', value: -80 } }, me)).toBe(false);
    expect(holds(sim, { coins: { op: 'eq', value: 3 } }, me)).toBe(true);
    expect(holds(sim, { coins: { op: 'lt', value: 3 } }, me)).toBe(false);
  });

  it('伴侣与在世的子女', () => {
    const { world, sim, me, other } = setting(base);
    for (const person of world.people) person.parents = person.parents.filter((id) => id !== me.id);
    expect(holds(sim, { has_partner: {} }, me)).toBe(false);
    expect(holds(sim, { has_child: {} }, me)).toBe(false);
    formCouple(sim, me, other);
    expect([me, other].map((person) => holds(sim, { has_partner: {} }, person))).toEqual([true, true]);
    const child = sim.living.find((person) => person !== me && person !== other)!;
    child.parents = [me.id];
    expect(holds(sim, { has_child: {} }, me)).toBe(true);
    child.died = world.month;
    expect(holds(sim, { has_child: {} }, me)).toBe(false);
  });

  it('所在国家交战；没有角色时为假', () => {
    const { world, sim, me } = setting(base);
    const nation = (id: string, members: string[]): World['nations'][number] => ({ id, name: id, capital: members[0], members, clan: 'c1', legitimacy: 5000, ruler: null, vacant: 0, founded: 0, lastSecession: null, purse: { coins: 0 }, tax: 'mid', customs: { succession: 'plain', captives: 'plain', contracts: 'plain', outsiders: 'tax', changed: {}, peace: 0 } });
    const home = sim.mainSettlement(me.loc)!.id;
    world.nations = [nation('n1', [home]), nation('n2', [world.settlements.find((item) => item.id !== home)!.id])];
    expect(holds(sim, { at_war: {} }, me)).toBe(false);
    world.wars = [{ id: 'w1', aggressor: 'n2', defender: 'n1', declared: 0, score: 0, foodA: 0, foodD: 0, materialsA: 0, materialsD: 0, casualtiesA: 0, casualtiesD: 0, vacantA: 0, vacantD: 0 }];
    expect(holds(sim, { at_war: {} }, me)).toBe(true);
    expect(holds(sim, { at_war: {} }, null)).toBe(false);
  });

  it('时节可以跨过新年', () => {
    const { world, sim } = setting(base);
    const months = (from: number, to: number): number[] => Array.from({ length: 12 }, (_, index) => index).filter((index) => {
      world.month = 24 + index;
      return holds(sim, { season: { from, to } }, null);
    }).map((index) => index + 1);
    expect(months(3, 5)).toEqual([3, 4, 5]);
    expect(months(12, 2)).toEqual([1, 2, 12]);
    expect(months(7, 7)).toEqual([7]);
  });

  it('指名招式、异兽、遗迹、灵界与文物', () => {
    const { world, sim, me } = setting(base);
    const creature = world.creatures.find((item) => item.id === 'x1')!;
    const ruin = world.ruins.find((item) => item.id === 'u1')!;
    const is = (condition: Condition, person: Person | null = me): boolean => holds(sim, condition, person);
    me.techniques = ['t05'];
    expect([is({ knows_technique: { technique: 't05' } }), is({ knows_technique: { technique: 't06' } })]).toEqual([true, false]);
    creature.province = me.loc;
    expect(is({ near_creature: { creature: 'x1' } })).toBe(true);
    expect(is({ creature_alive: { creature: 'x1' } }, null)).toBe(true);
    creature.province = 'p0';
    expect(is({ near_creature: { creature: 'x1' } })).toBe(false);
    creature.alive = false;
    expect(is({ creature_alive: { creature: 'x1' } })).toBe(false);
    expect(is({ creature_alive: { creature: 'x-none' } })).toBe(false);
    expect(is({ pact_with: { creature: 'x2' } })).toBe(false);
    makePact(sim, me, 'beast_bond', 'x2', world.settlements[0].id);
    expect(is({ pact_with: { creature: 'x2' } })).toBe(true);
    expect([is({ ruin_status: { ruin: 'u1', status: 'sealed' } }, null), is({ ruin_status: { ruin: 'u1', status: 'open' } }, null)]).toEqual([true, false]);
    me.loc = ruin.province;
    expect(is({ near_ruin: { ruin: 'u1' } })).toBe(true);
    const artifact = world.artifacts[0];
    expect(is({ owns_artifact: { artifact: artifact.id } })).toBe(false);
    artifact.holder = { kind: 'person', id: me.id };
    expect(is({ owns_artifact: { artifact: artifact.id } })).toBe(true);
    me.loc = 'e1';
    expect([is({ in_realm: { realm: 'e1' } }), is({ in_realm: { realm: 'e2' } }), is({ in_realm: { realm: 'e1' } }, null)]).toEqual([true, false, false]);
  });

  it('条件里的特征必须有定义', () => {
    const trait: Definition = { type: 'trait', id: 'calm', name: '沉静', desc: '' };
    const event = moment('qualified', { when: { has_trait: { trait: 'mod-now:calm' } } });
    expect(contentOf(event, trait).life).toHaveLength(1);
    expect(() => contentOf(event)).toThrow(/特征没有定义/);
  });
});

describe('装备、属性、队友、国主与忍者等级的条件', () => {
  it('照当下的世界判断', () => {
    const { world, sim, me, other } = setting(base);
    const is = (condition: Condition): boolean => holds(sim, condition, me);
    me.gear = { worn: ['blade'], pouch: ['shuriken'], spare: {} };
    expect([is({ has_gear: { gear: 'weapon' } }), is({ has_gear: { gear: 'blade' } }), is({ has_gear: { gear: 'tool' } }), is({ has_gear: { gear: 'armor' } })]).toEqual([true, true, true, false]);
    me.natures = ['fire'];
    expect([is({ has_nature: { nature: 'fire' } }), is({ has_nature: { nature: 'water' } })]).toEqual([true, false]);
    expect(is({ has_team: {} })).toBe(false);
    world.teams = [{ combo: 'm01', members: [me.id, other.id], since: 0 }];
    expect(is({ has_team: {} })).toBe(true);
    expect(is({ is_ruler: {} })).toBe(false);
    world.nations[0].ruler = me.id;
    expect(is({ is_ruler: {} })).toBe(true);
    me.ninja = 2;
    expect([is({ ninja_rank: { op: 'gte', value: 2 } }), is({ ninja_rank: { op: 'gte', value: 3 } })]).toEqual([true, false]);
  });

  it('用到这些的模组至少要 1.36.0', () => {
    const made = (extra: Partial<LifeDraft>): string | undefined => finishMod(draft('mod-new', { definitions: [{ ...moment('qualified'), ...extra }], manifest: { permissions: ['change-life'] } })).manifest.engine.min;
    expect(made({ when: { has_team: {} } })).toBe('1.36.0');
    expect(made({ on: 'war_won' })).toBe('1.36.0');
  });
});

describe('血继与国别的条件', () => {
  it('血继看带没带、觉没觉醒；两国版图上没有国别', () => {
    const { sim, me } = setting(base);
    const is = (condition: Condition): boolean => holds(sim, condition, me);
    me.blood = null;
    expect(is({ has_blood: {} })).toBe(false);
    me.blood = 'frost';
    me.fused = null;
    expect([is({ has_blood: {} }), is({ has_blood: { blood: 'frost' } }), is({ has_blood: { blood: 'sand' } }), is({ has_blood: { awakened: false } }), is({ has_blood: { awakened: true } })]).toEqual([true, true, false, true, false]);
    expect(is({ of_nation: { capital: 's1' } })).toBe(false);
  });

  it('五大国版图上，身在或归属都算', () => {
    const content = createContent();
    const { world } = createWorld(content, { seed: 'of-nation', start: 0, scenario: null, map: 'five' })!;
    const sim = new Sim(world, content);
    const me = sim.person(world.player.id!);
    const is = (capital: string): boolean => holds(sim, { of_nation: { capital } }, me);
    const windy = world.nations.find((item) => item.members.includes('s1'))!.id;
    const snowy = sim.settlement('s4');
    me.nation = windy;
    me.loc = snowy.province;
    expect([is('s1'), is('s4'), is('sf1')]).toEqual([true, true, false]);
  });

  it('用到这些的模组至少要 1.91.0', () => {
    const made = (when: Condition): string | undefined => finishMod(draft('mod-new', { definitions: [{ ...moment('qualified'), when }], manifest: { permissions: ['change-life'] } })).manifest.engine.min;
    expect(made({ has_blood: {} })).toBe('1.91.0');
    expect(made({ of_nation: { capital: 's1' } })).toBe('1.91.0');
  });
});

describe('说的是觉醒之路或契约的事件', () => {
  it.each([['awakened', 'spirit'], ['pact_made', 'spirit_covenant']] as const)('%s 的事做完决定后，世界仍通得过检查', (on, of) => {
    const content = contentOf(moment(on));
    const { world, sim, me } = setting(content);
    occasion(sim, on, me, null, of);
    expect(problems(world, content).filter((item) => /往事|人生选择/u.test(item))).toEqual([]);
    const road = mine(world)[0];
    const after = execute(world, content, { type: 'lifeChoice', choice: road.id, option: 'a' });
    expect(after.ok).toBe(true);
    if (after.ok) expect(problems(after.world, content).filter((item) => /往事|人生选择/u.test(item))).toEqual([]);
  });
});
