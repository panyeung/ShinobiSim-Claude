import { describe, expect, it } from 'vitest';
import { check } from '../../src/engine/commands';
import { problems } from '../../src/engine/invariants';
import { runMonth } from '../../src/engine/month';
import { Sim } from '../../src/engine/sim';
import { bestTechnique, hitChance } from '../../src/engine/systems/combat';
import { eyeAfter, eyeMoves, EYES, eyeSight } from '../../src/engine/systems/eyes';
import { mayInherit } from '../../src/engine/systems/clan-art';
import { artOfClan, secretsMonth } from '../../src/engine/systems/secrets';
import { MED_ARTS } from '../../src/engine/systems/medicine';
import { graft, graftProblem, loseGraft } from '../../src/engine/systems/transplant';
import { power } from '../../src/engine/systems/supernatural';
import { upgrade } from '../../src/store/upgrade';
import { ENGINE_VERSION, EYE_KINDS, type Person, type World } from '../../src/engine/types';
import { content, must, newWorld, player } from './helpers';

const start = (): World => {
  const world = newWorld('eyes');
  return must(world, { type: 'selectStart', person: world.player.id! });
};
const bearers = (world: World): Person[] => world.people.filter((person) => person.died === null && person.eye !== undefined && person.eye.stage > 0);

describe('瞳术', () => {
  it('开局三族各有一位开到二阶，独有能力互不相同，受控角色不会凭空开眼', () => {
    const world = newWorld('eyes');
    const open = bearers(world);
    expect(open.map((person) => person.eye!.kind).sort()).toEqual([...EYE_KINDS].sort());
    expect(new Set(open.map((person) => person.eye!.art)).size).toBe(3);
    for (const person of open) expect(person.clan).toBe(EYES[person.eye!.kind].clan);
    expect(player(world).eye?.stage ?? 0).toBe(0);
  });

  it('二阶起多出一招，命中加成随视力损耗扣掉', () => {
    const world = newWorld('eyes');
    const person = bearers(world)[0];
    const [move] = eyeMoves(person);
    expect(move.id).toBe(`eye-${person.eye!.art}`);
    const sim = new Sim(world, content);
    person.chakra = 10000;
    person.energy = 1000;
    expect(bestTechnique(sim, person, move.distances[0], move.id, true)?.id).toBe(move.id);
    expect(bestTechnique(sim, person, move.distances[0], move.id, false)).toBeNull();
    const foe = player(world);
    const before = hitChance(person, foe, move, false, 0);
    const sight = eyeSight(person);
    person.eye!.wear = 20;
    expect(eyeSight(person)).toBeLessThan(sight);
    expect(hitChance(person, foe, move, false, 0)).toBeLessThan(before);
    person.eye!.wear = 100;
    expect(eyeMoves(person)).toHaveLength(0);
  });

  it('生死关头开眼，打得多了进阶', () => {
    const world = start();
    const me = player(world);
    me.ninja = 2;
    me.eye = { kind: 'mirror', stage: 0, wear: 0, fights: 0 };
    const sim = new Sim(world, content);
    const fight = { used: false, brink: true, allyDown: true, felled: false, fled: false };
    for (let i = 0; i < 100 && me.eye.stage < 2; i += 1) eyeAfter(sim, me, fight);
    expect(me.eye.stage).toBeGreaterThanOrEqual(2);
    expect(me.eye.art).toBeDefined();
  });

  it('换上瞳术：外族人进不了阶，取走以后恢复原样', () => {
    const world = start();
    const me = player(world);
    const donor = bearers(world).find((person) => person.clan !== me.clan)!;
    const surgeon = world.people.find((person) => person.died === null && person.id !== me.id && person.id !== donor.id)!;
    Object.assign(donor, { died: world.month, cause: 'combat', loc: me.loc, fused: null });
    surgeon.loc = me.loc;
    surgeon.skills.medicine = 2000;
    surgeon.doctor = { arts: MED_ARTS.map((item) => item.id), cases: {}, fame: 500 };
    surgeon.goods = { herbWound: 5 };
    surgeon.energy = 1000;
    surgeon.activity = null;
    me.coins = 100;
    me.activity = null;
    delete me.eye;
    const sim = new Sim(world, content);
    expect(graftProblem(sim, me, surgeon, donor)).toBeNull();
    for (let i = 0; i < 40 && me.graft === undefined; i += 1) {
      donor.harvested = undefined;
      me.coins = 100;
      surgeon.energy = 1000;
      surgeon.goods = { herbWound: 5 };
      me.injuries = [];
      graft(sim, me, surgeon, donor);
    }
    expect(me.eye).toMatchObject({ kind: donor.eye!.kind, foreign: true });
    expect(me.eye!.stage).toBeLessThanOrEqual(2);
    loseGraft(sim, me, 'taken');
    expect(me.eye).toBeUndefined();
  });

  it('跑上几年不破坏不变量', () => {
    const world = start();
    for (let i = 0; i < 48; i += 1) runMonth(new Sim(world, content));
    expect(problems(world, content)).toEqual([]);
  });

  it('旧存档升级时补上瞳术', () => {
    const world = newWorld('eyes');
    const old = JSON.parse(JSON.stringify(world)) as World & { engine: string };
    for (const person of old.people) delete person.eye;
    old.engine = '1.95.0';
    const done = upgrade(old) as World;
    expect(done.engine).toBe(ENGINE_VERSION);
    expect(bearers(done)).toHaveLength(3);
  });
});

describe('秘传', () => {
  it('嫁进来的人学不到，当面求得族长点头才行', () => {
    const world = start();
    const me = player(world);
    const sim = new Sim(world, content);
    const clan = sim.c.clans.find((item) => item.id !== me.clan && item.id === 'c1')!;
    const art = artOfClan(sim, clan.id)!;
    expect(mayInherit(sim, me, art)).toBe(false);
    me.skills[art.skill] = 2000;
    Object.assign(me.attr, { str: 9000, agi: 9000, foc: 9000 });
    expect(check(world, content, { type: 'clanSecretAsk', clan: clan.id })).toBe('CLANART_NOT_KIN');
    const leader = world.people[world.clans.find((item) => item.id === clan.id)!.leader!];
    leader.loc = me.loc;
    leader.activity = null;
    me.clan = clan.id;
    me.bloodline = null;
    me.parents = [];
    const member = world.people.find((person) => person.died === null && person.id !== me.id && person.bloodline === clan.bloodline)!;
    world.couples = world.couples.filter((item) => ![me.id, member.id].includes(item.a) && ![me.id, member.id].includes(item.b));
    world.couples.push({ a: me.id, b: member.id, since: world.month, lastBirth: null, due: null });
    expect(mayInherit(new Sim(world, content), me, art)).toBe(false);
    world.relations[`${leader.id}>${me.id}`] = { trust: 3000, affection: 0, fear: 0, obligation: 0, rivalry: 0 };
    const taught = must(world, { type: 'clanSecretAsk', clan: clan.id });
    expect(player(taught).techniques).toContain(art.id);
  });

  it('偷来的秘传败露以后有人上门，打输了就被废去', () => {
    const world = start();
    const me = player(world);
    const sim = new Sim(world, content);
    const art = artOfClan(sim, 'c1')!;
    me.techniques.push(art.id);
    me.stolen = [{ clan: 'c1', art: art.id, month: world.month, exposed: world.month }];
    const hunter = world.people.find((person) => person.died === null && person.id !== me.id && person.clan === 'c1' && person.ninja > 0)!;
    for (let i = 0; i < 200 && me.stolen !== undefined; i += 1) {
      Object.assign(hunter, { loc: me.loc, activity: null, vitality: 1000, skills: { ...hunter.skills, taijutsu: 9000 }, attr: { str: 9000, agi: 9000, foc: 9000 } });
      me.vitality = 250;
      me.injuries = [];
      secretsMonth(new Sim(world, content), (person) => power(sim, person));
      if (me.died !== null) break;
    }
    expect(me.stolen).toBeUndefined();
    expect(me.techniques).not.toContain(art.id);
  });
});
