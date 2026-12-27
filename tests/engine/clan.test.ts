import { describe, expect, it } from 'vitest';
import { problems } from '../../src/engine/invariants';
import { Sim } from '../../src/engine/sim';
import { addMerit, CLAN, clanMonth, clanRank, eldersOf, meritOf, openContest, unpopular } from '../../src/engine/systems/clan';
import type { World } from '../../src/engine/types';
import { worldSchema } from '../../src/store/schema';
import { upgrade } from '../../src/store/upgrade';
import { codeOf, content, must, newWorld, player, run } from './helpers';

const sim = (world: World): Sim => new Sim(world, content);
const sound = (world: World): void => {
  expect(problems(world, content)).toEqual([]);
  expect(worldSchema.safeParse(world).success).toBe(true);
};
/** 受控角色换成本族一名成年族人，并调到指定的忍阶和族功。 */
function member(world: World, merit = 0): World {
  const clan = world.clans[0];
  const person = world.people.find((item) => item.died === null && item.captive === null && item.clan === clan.id && item.id !== clan.leader && !clan.elders!.includes(item.id) && world.month - item.born >= 216)!;
  world.player.id = person.id;
  person.ninja = 2;
  person.activity = null;
  world.clanMerit![String(person.id)] = merit;
  return world;
}

describe('族中地位', () => {
  it('开局每族有长老，族长不占席位', () => {
    const world = newWorld('clan');
    sound(world);
    for (const clan of world.clans) {
      expect(clan.elders!.length).toBeGreaterThan(0);
      expect(clan.elders!.length).toBeLessThanOrEqual(CLAN.seats);
      expect(clan.elders).not.toContain(clan.leader);
    }
  });

  it('族功够了升骨干，长老有空位时推举上去', () => {
    const world = member(newWorld('clan'));
    const me = player(world);
    expect(clanRank(sim(world), me)).toBe('member');
    addMerit(sim(world), me, CLAN.core);
    expect(clanRank(sim(world), me)).toBe('core');
    addMerit(sim(world), me, CLAN.elder * 4);
    world.clans[0].elders = [];
    clanMonth(sim(world));
    expect(eldersOf(sim(world), me.clan!)).toContain(me.id);
  });

  it('骨干可以挑战同处的长老，一年一次', () => {
    const world = member(newWorld('clan'), CLAN.core + 50);
    const me = player(world);
    const elder = world.people[world.clans[0].elders![0]];
    elder.loc = me.loc;
    elder.activity = null;
    const after = must(world, { type: 'challengeElder', target: elder.id });
    sound(after);
    const seats = after.clans[0].elders!;
    expect(seats.includes(me.id)).not.toBe(seats.includes(elder.id));
    if (!seats.includes(me.id)) {
      expect(codeOf(after, { type: 'challengeElder', target: elder.id })).toBe('CLAN_COOLDOWN');
      expect(meritOf(sim(after), me.id)).toBe(CLAN.core + 50 - CLAN.challengeLoss);
    }
  });

  it('族长换代有人争时，半年后长老会推举', () => {
    const world = member(newWorld('clan'), CLAN.elder);
    const me = player(world);
    const state = world.clans[0];
    state.elders = [me.id, ...state.elders!.slice(0, 2)];
    openContest(sim(world), state);
    expect(state.contest).toBeDefined();
    const stood = must(world, { type: 'standLeader' });
    stood.month = stood.clans[0].contest!.until;
    for (const voter of stood.clans[0].elders!.filter((id) => id !== me.id)) sim(stood).relate(voter, me.id, { trust: 10000 });
    player(stood).renown = 500;
    clanMonth(sim(stood));
    expect(stood.clans[0].leader).toBe(me.id);
    expect(stood.clans[0].contest).toBeUndefined();
    sound(stood);
  });

  it('多数长老转向挑头的人才逼得动族长', () => {
    const world = member(newWorld('clan'), CLAN.elder);
    const me = player(world);
    const state = world.clans[0];
    state.elders = [me.id, ...state.elders!.slice(0, 2)];
    world.people[state.leader!].loc = me.loc;
    for (const id of state.elders.slice(1)) {
      delete world.relations[`${id}>${me.id}`];
      delete world.relations[`${id}>${state.leader}`];
    }
    expect(unpopular(sim(world), state, me.id)).toBe(false);
    expect(codeOf(world, { type: 'forceLeader' })).toBe('CLAN_LEADER_HELD');
    for (const id of state.elders.slice(1)) sim(world).relate(id, me.id, { trust: 3000 });
    const after = must(world, { type: 'forceLeader' });
    sound(after);
    const won = after.clans[0].leader === me.id;
    expect(after.clans[0].elders!.includes(me.id)).toBe(false);
    if (!won) expect(meritOf(sim(after), me.id)).toBe(CLAN.elder - CLAN.forceLoss);
  });

  it('没有家族的人投靠做客卿，告辞后清零', () => {
    const world = member(newWorld('clan'));
    const me = player(world);
    me.clan = null;
    me.branch = null;
    const state = world.clans[1];
    delete world.relations[`${state.leader}>${me.id}`];
    const guest = must(world, { type: 'joinClanGuest', clan: state.id });
    sound(guest);
    expect(clanRank(sim(guest), player(guest))).toBe('member');
    const gone = must(guest, { type: 'leaveClanGuest' });
    sound(gone);
    expect(clanRank(sim(gone), player(gone))).toBeNull();
  });

  it('旧存档补上长老，族长不变', () => {
    const world = newWorld('clan-old') as unknown as Record<string, unknown> & World;
    const leaders = world.clans.map((clan) => clan.leader);
    world.engine = '1.55.0';
    delete world.clanMerit;
    delete world.guests;
    for (const clan of world.clans) delete clan.elders;
    const next = upgrade(world);
    expect(next.clans.map((clan) => clan.leader)).toEqual(leaders);
    expect(next.clans.every((clan) => clan.elders!.length > 0)).toBe(true);
    sound(next);
  });

  it('两个小世界过三十年，长老席始终合法', () => {
    for (const seed of ['clan-a', 'clan-b']) sound(run(newWorld(seed), 360));
  });
});

describe('族库与产业', () => {
  /** 受控角色做第一家的族长。 */
  const lead = (): World => {
    const world = newWorld('estate');
    world.player.id = world.clans[0].leader;
    return world;
  };

  it('开局每家一处产业，结算后族库进账且账目对得上', () => {
    const world = run(newWorld('estate'), 120);
    sound(world);
    expect(world.clans.some((clan) => clan.purse!.coins > 0)).toBe(true);
  });

  it('族长花族库建产业、派人手、定开支', () => {
    const world = lead();
    expect(codeOf(world, { type: 'buildIndustry', kind: 'dojo' })).toBe('CLAN_PURSE_SHORT');
    world.clans[0].purse!.coins = 100;
    world.money.in += 100;
    const built = must(world, { type: 'buildIndustry', kind: 'caravan' });
    sound(built);
    expect(built.clans[0].purse!.coins).toBe(70);
    const hand = built.clans[0].elders![0];
    const staffed = must(built, { type: 'staffIndustry', kind: 'caravan', target: hand });
    expect(staffed.clans[0].industries!.find((item) => item.kind === 'caravan')!.staff).toEqual([hand]);
    sound(staffed);
    sound(must(staffed, { type: 'setClanBudget', budget: { stipend: false, training: true, healing: true, gear: false } }));
  });

  it('捐钱记族功，送礼添交情，钱不凭空增减', () => {
    const world = lead();
    player(world).coins += 20;
    world.money.in += 20;
    const given = must(world, { type: 'donateClan', amount: 20 });
    sound(given);
    expect(meritOf(sim(given), given.player.id!) - meritOf(sim(world), world.player.id!)).toBe(20);
    const sent = must(given, { type: 'clanGift', clan: given.clans[1].id });
    sound(sent);
    expect(Object.values(sent.clanTies!)).toContain(15);
    expect(sent.clans[1].purse!.coins).toBe(10);
  });
});

describe('立家、结盟与族战', () => {
  const lead = (): World => {
    const world = newWorld('war');
    world.player.id = world.clans[0].leader;
    world.clans[0].purse!.coins = 100;
    world.money.in += 100;
    return world;
  };

  it('没有家族的人带人自立，新家照常运转', () => {
    const world = newWorld('house');
    const me = player(world);
    me.clan = null;
    me.branch = null;
    Object.assign(me, { born: world.month - 360, renown: 100, activity: null, captive: null });
    me.coins += 40;
    world.money.in += 40;
    for (const clan of world.clans) if (clan.leader === me.id) clan.leader = null;
    for (const clan of world.clans) clan.elders = clan.elders!.filter((id) => id !== me.id);
    me.loc = world.settlements[0].province;
    const others = world.people.filter((item) => item.died === null && item.id !== me.id && world.month - item.born >= 216).slice(0, 2);
    for (const other of others) {
      Object.assign(other, { clan: null, branch: null, loc: me.loc, activity: null, captive: null });
      sim(world).relate(other.id, me.id, { trust: 5000 });
      for (const clan of world.clans) {
        if (clan.leader === other.id) clan.leader = null;
        clan.elders = clan.elders!.filter((id) => id !== other.id);
      }
    }
    const technique = content.techniques.find((item) => item.clan === null && item.minXp > 0)!.id;
    if (!me.techniques.includes(technique)) me.techniques.push(technique);
    const after = must(world, { type: 'foundClan', technique });
    sound(after);
    const made = after.clans.at(-1)!;
    expect(made.house!.surname).toBe(me.surname);
    expect(made.leader).toBe(me.id);
    expect(others.every((other) => after.people[other.id].clan === made.id)).toBe(true);
    sound(run(after, 24));
  });

  it('交好才能结盟，交恶才能开战，打完停战且账目对得上', () => {
    const world = lead();
    const [mine, friend, foe] = world.clans.map((clan) => clan.id);
    expect(codeOf(world, { type: 'clanAlly', clan: friend })).toBe('CLAN_COOL');
    expect(codeOf(world, { type: 'clanWar', clan: foe })).toBe('CLAN_NOT_HOSTILE');
    world.clanTies = { [[mine, friend].sort().join('|')]: 50, [[mine, foe].sort().join('|')]: -50 };
    const allied = must(world, { type: 'clanAlly', clan: friend });
    const war = must(must(allied, { type: 'clanWar', clan: foe }), { type: 'clanFight' });
    sound(war);
    expect(war.clanWars![0].joined).toBe(true);
    const done = run(war, 13);
    sound(done);
    expect(done.clanWars).toEqual([]);
    expect(Object.keys(done.clanTruces!)).toHaveLength(1);
  });

  it('族长可以赔钱求和', () => {
    const world = lead();
    const foe = world.clans[1].id;
    world.clanTies = { [[world.clans[0].id, foe].sort().join('|')]: -80 };
    const after = must(must(world, { type: 'clanWar', clan: foe }), { type: 'clanPeace' });
    sound(after);
    expect(after.clanWars).toEqual([]);
  });
});
