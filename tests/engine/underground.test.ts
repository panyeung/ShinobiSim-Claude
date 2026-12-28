import { describe, expect, it } from 'vitest';
import { problems } from '../../src/engine/invariants';
import { Sim } from '../../src/engine/sim';
import { gangOf, marketAt, undergroundMonth, UNDERGROUND } from '../../src/engine/systems/underground';
import { power } from '../../src/engine/systems/supernatural';
import type { Activity, Gang, Person, World } from '../../src/engine/types';
import { worldSchema } from '../../src/store/schema';
import { codeOf, content, must, newWorld, player, run } from './helpers';

/** 受控角色站在黑市所在的省，那里由三个成年人结成的组织管着。 */
function scene(seed: string): { world: World; me: Person; gang: Gang; members: Person[] } {
  const world = run(newWorld(seed), 1);
  const me = player(world);
  if (world.month - me.born < 300) me.born = world.month - 300;
  me.activity = null;
  me.captive = null;
  world.money.in += 200 - me.coins;
  me.coins = 200;
  const market = world.underground!.markets[0];
  const town = world.settlements.find((item) => item.id === market.settlement)!;
  me.loc = town.province;
  const busy = new Set([me.id, ...world.offices.map((item) => item.holder), ...world.nations.map((item) => item.ruler), ...(world.anbu?.members.map((item) => item.person) ?? [])]);
  const members = world.people.filter((person) => person.died === null && !busy.has(person.id) && world.month - person.born >= 240).slice(0, 3);
  for (const person of members) Object.assign(person, { loc: town.province, activity: null, captive: null, vitality: 1000 });
  const gang: Gang = { id: 90, name: '赤蝎组', leader: members[0].id, members: members.map((item) => item.id), base: town.province, founded: world.month, coins: 0 };
  world.underground!.gangs = [gang];
  world.underground!.markets[0].gang = gang.id;
  return { world, me, gang, members };
}

describe('地下组织与黑市', () => {
  it('开局有黑市城镇，世界通得过检查', () => {
    const world = run(newWorld('gang-start'), 2);
    expect(world.underground!.markets).toHaveLength(UNDERGROUND.markets);
    expect(problems(world, content)).toEqual([]);
    expect(worldSchema.safeParse(world).success).toBe(true);
  });

  it('长年运转下组织会出现，钱和名册不出错', { timeout: 60_000 }, () => {
    const world = newWorld('gang-long');
    let formed = 0;
    for (let i = 0; i < 360; i += 1) {
      run(world, 1);
      formed = Math.max(formed, world.underground!.next ?? 1);
    }
    expect(formed).toBeGreaterThan(1);
    expect(problems(world, content)).toEqual([]);
    expect(worldSchema.safeParse(world).success).toBe(true);
  });

  it('不在黑市省份做不了买卖', () => {
    const { world, me } = scene('gang-away');
    me.loc = world.provinces.find((id) => marketAt(new Sim(world, content), id) === undefined)!;
    expect(codeOf(world, { type: 'blackSell', item: 'blade' })).toBe('BLACK_NOT_HERE');
  });

  it('当月死在打斗里的成员分不到钱，分账和收编都只算活着的人', () => {
    const { world, me, gang, members } = scene('gang-fallen');
    const spare = world.people.filter((person) => person.died === null && person.id !== me.id && !members.includes(person) && world.month - person.born >= 240 && person.captive === null
      && !world.offices.some((item) => item.holder === person.id) && !world.nations.some((item) => item.ruler === person.id));
    const [fourth, target, ...rivals] = spare.slice(0, 7);
    for (const person of [fourth, target, ...rivals]) Object.assign(person, { loc: me.loc, activity: null, vitality: 1000 });
    // 只有头目在场，一个人去动手，打不过。
    const elsewhere = content.provinces.find((item) => item.id !== me.loc)!.id;
    for (const person of [members[1], members[2], fourth]) person.loc = elsewhere;
    Object.assign(members[0].skills, { ninjutsu: 0, taijutsu: 0, genjutsu: 0 });
    Object.assign(members[0], { vitality: 600, temper: { ...members[0].temper, ambition: 5000, caution: 0 } });
    // 要绑的人本事高，也不手软。
    Object.assign(target.skills, { ninjutsu: 9000, taijutsu: 9000, genjutsu: 9000 });
    target.temper.empathy = 0;
    gang.members.push(fourth.id);
    // 另一伙人多钱多、头目要争地盘，同一个月里会出钱收编他们。
    const buyer: Gang = { id: 91, name: '黑鸦众', leader: rivals[0].id, members: rivals.map((item) => item.id), base: me.loc, founded: world.month, coins: 100 };
    rivals[0].temper.ambition = 9000;
    gang.coins = 100;
    world.money.in += 200 + 20;
    world.underground!.gangs.push(buyer);
    world.underground!.orders = [{ kind: 'kidnap', client: me.id, target: target.id, gang: gang.id, price: 20, expires: world.month + 6 }];
    const seen = { shared: false, bought: false };
    for (let i = 0; i < 200 && !(seen.shared && seen.bought); i += 1) {
      const trial = structuredClone(world);
      trial.seed = `gang-fallen-${i}`;
      const sim = new Sim(trial, content);
      undergroundMonth(sim, (person) => power(sim, person));
      if (!gang.members.some((id) => trial.people[id].died !== null)) continue;
      const bought = sim.events.some((event) => event.type === 'gang_absorbed');
      seen[bought ? 'bought' : 'shared'] = true;
      for (const id of gang.members) if (trial.people[id].died !== null) expect(trial.people[id].coins).toBe(0);
      expect(problems(trial, content)).toEqual([]);
    }
    expect(seen).toEqual({ shared: true, bought: true });
  });

  it('下单付钱，过期退回', () => {
    const { world, me, members } = scene('gang-order');
    const target = world.people.find((person) => person.died === null && person.id !== me.id && !members.some((item) => item.id === person.id) && world.month - person.born >= 240)!;
    const after = must(world, { type: 'blackOrder', job: 'kidnap', target: target.id });
    const order = after.underground!.orders[0];
    expect(player(after).coins).toBe(200 - order.price);
    expect(codeOf(after, { type: 'blackOrder', job: 'kill', target: target.id })).toBe('BLACK_ORDERED');
    expect(problems(after, content)).toEqual([]);
    after.month = order.expires + 1;
    const sim = new Sim(after, content);
    undergroundMonth(sim, (person) => power(sim, person));
    expect(sim.events.map((event) => event.type)).toContain('market_order_void');
  });

  it('买走私材料和打听行踪，钱只是转手', () => {
    const { world, me, members } = scene('gang-buy');
    const total = (w: World): number => w.people.reduce((sum, item) => sum + item.coins, 0) + w.settlements.reduce((sum, item) => sum + item.stock.coins, 0) + w.underground!.gangs.reduce((sum, item) => sum + item.coins, 0);
    for (const town of world.settlements) if (town.goods !== undefined) town.goods = { ...town.goods };
    const before = total(world);
    let after = must(world, { type: 'blackIntel', target: members[0].id });
    after = must(after, { type: 'blackBuy', good: 'iron' });
    expect(total(after)).toBe(before);
    expect(player(after).goods?.iron).toBe(1);
    expect(player(after).coins).toBeLessThan(me.coins);
  });

  it('读通过禁卷的中忍能在黑市买卷轴', () => {
    const { world, me } = scene('gang-scroll');
    me.ninja = 2;
    expect(codeOf(world, { type: 'blackScroll', art: 'burn' })).toBe('SCROLL_UNREAD');
    me.kin = { arts: {}, primed: true };
    const after = must(world, { type: 'blackScroll', art: 'burn' });
    expect(player(after).kin?.arts.burn).toBe(0);
    expect(problems(after, content)).toEqual([]);
  });

  it('头目死后没人接就解散', () => {
    const { world, members } = scene('gang-gone');
    members[0].died = world.month;
    for (const person of members) person.temper.ambition = 0;
    const sim = new Sim(world, content);
    undergroundMonth(sim, (person) => power(sim, person));
    expect(world.underground!.gangs.some((item) => item.id === 90)).toBe(false);
    expect(gangOf(sim, members[1].id)).toBeUndefined();
  });

  it('入伙、接命令、推掉三次逐出、退伙', () => {
    const { world, me, gang, members } = scene('gang-join');
    for (const nation of world.nations) if (nation.ruler === me.id) nation.ruler = null;
    world.offices = world.offices.filter((item) => item.holder !== me.id);
    let after = must(world, { type: 'gangJoin', gang: 90 });
    expect(after.underground!.gangs[0].members).toContain(me.id);
    expect(codeOf(after, { type: 'gangJoin', gang: 90 })).toBe('GANG_ALREADY');
    for (let i = 0; i < UNDERGROUND.refusals; i += 1) {
      after.underground!.duty!.order = { kind: 'rob', target: after.people.find((person) => person.died === null && !gang.members.includes(person.id) && person.id !== me.id)!.id, expires: after.month + 3 };
      after = must(after, { type: 'gangRefuse' });
    }
    expect(after.underground!.gangs[0].members).not.toContain(me.id);
    expect(after.underground!.duty).toBeUndefined();
    const again = must(world, { type: 'gangJoin', gang: 90 });
    const left = must(again, { type: 'gangLeave' });
    expect(left.underground!.gangs[0].members).toEqual(members.map((item) => item.id));
    expect(problems(left, content)).toEqual([]);
  });

  it('当头目定宗旨和分账，每月按比例分', () => {
    const { world, me, gang } = scene('gang-head');
    gang.members.push(me.id);
    gang.leader = me.id;
    gang.coins = 90;
    world.money.in += 90;
    const after = must(world, { type: 'gangManage', aim: 'money', split: 50 });
    expect(after.underground!.gangs[0].aim).toBe('money');
    const sim = new Sim(after, content);
    sim.w.underground!.orders = [];
    const before = player(after).coins;
    undergroundMonth(sim, (person) => power(sim, person));
    expect(player(after).coins).toBeGreaterThan(before);
  });

  it('打赢头目，外人把组织打散', () => {
    const { world, me, members } = scene('gang-raid');
    me.ninja = 3;
    for (const skill of Object.keys(me.skills) as (keyof typeof me.skills)[]) me.skills[skill] = 100000;
    for (const person of members) person.ninja = 0;
    members.splice(1).forEach((person) => (person.loc = world.provinces.find((id) => id !== me.loc)!));
    const after = must(world, { type: 'gangAttack', gang: 90 });
    expect(problems(after, content)).toEqual([]);
  });

  it('某影收钱放任、清剿、暗中雇人', () => {
    const { world, me } = scene('gang-kage');
    const nation = world.nations[0];
    nation.ruler = me.id;
    world.underground!.gangs[0].base = new Sim(world, content).settlement(nation.capital).province;
    const tolerated = must(world, { type: 'gangTolerate', gang: 90, on: true });
    expect(tolerated.underground!.gangs[0].patron).toBe(nation.id);
    const foreign = world.people.find((person) => person.died === null && person.nation !== null && person.nation !== nation.id && world.month - person.born >= 240)!;
    const coins = nation.purse.coins;
    const hired = must(world, { type: 'gangHire', gang: 90, job: 'kill', target: foreign.id });
    expect(hired.nations.find((item) => item.id === nation.id)!.purse.coins).toBe(coins - UNDERGROUND.hireCost.kill);
    expect(problems(hired, content)).toEqual([]);
    expect(worldSchema.safeParse(hired).success).toBe(true);
    const taken = new Set([me.id, ...world.offices.map((item) => item.holder), ...world.underground!.gangs[0].members]);
    for (const person of world.people.filter((item) => item.died === null && item.nation === nation.id && !taken.has(item.id) && world.month - item.born >= 240).slice(0, 3)) Object.assign(person, { ninja: 2, activity: null, captive: null, vitality: 1000 });
    const crushed = must(world, { type: 'gangSuppress', gang: 90 });
    expect(problems(crushed, content)).toEqual([]);
  });

  describe('手上在练功或休养的人也叫得动', () => {
    const training = (): Activity => ({ kind: 'train', skill: 'taijutsu', left: 3, total: 6, intense: false });
    /** 受控角色没有官职，身边有四个肯落草、正在练功或休养的人。 */
    function idlers(seed: string): { world: World; me: Person; people: Person[] } {
      const { world, me } = scene(seed);
      world.underground!.gangs = [];
      world.underground!.markets[0].gang = null;
      for (const nation of world.nations) if (nation.ruler === me.id) nation.ruler = null;
      world.offices = world.offices.filter((item) => item.holder !== me.id);
      me.ninja = 2;
      const taken = new Set([me.id, ...world.offices.map((item) => item.holder), ...world.nations.map((item) => item.ruler), ...(world.anbu?.members.map((item) => item.person) ?? [])]);
      const grown = world.people.filter((person) => person.died === null && !taken.has(person.id) && world.month - person.born >= 240);
      const elsewhere = world.provinces.find((id) => id !== me.loc)!;
      for (const person of world.people) if (person.id !== me.id) person.loc = elsewhere;
      const people = grown.slice(0, 4);
      for (const person of people) {
        Object.assign(person, { loc: me.loc, activity: training(), captive: null, vitality: 1000, injuries: [], ninja: 1, temper: { ...person.temper, loyalty: 1000 } });
        world.relations[`${person.id}>${me.id}`] = { trust: 1000, affection: 0, fear: 0, obligation: 0, rivalry: 0 };
      }
      people[3].activity = { kind: 'rest', left: 2, total: 2 };
      return { world, me, people };
    }

    it('立帮、招人，入伙的人接着练自己的功', () => {
      const { world, me, people } = idlers('gang-busy-found');
      const founded = must(world, { type: 'gangFound' });
      const gang = gangOf(new Sim(founded, content), me.id)!;
      expect(gang.leader).toBe(me.id);
      expect(gang.members).toHaveLength(UNDERGROUND.min);
      const newcomer = people.find((person) => !gang.members.includes(person.id))!;
      const after = must(founded, { type: 'gangRecruit', person: newcomer.id });
      expect(after.underground!.gangs[0].members).toContain(newcomer.id);
      for (const person of people) expect(after.people[person.id].activity).toEqual(person.activity);
      expect(problems(after, content)).toEqual([]);
    });

    it('走不开的人仍然招不到', () => {
      const { world, people } = idlers('gang-busy-away');
      const founded = must(world, { type: 'gangFound' });
      const newcomer = people.find((person) => !founded.underground!.gangs[0].members.includes(person.id))!;
      founded.people[newcomer.id].activity = { kind: 'gather', good: 'iron', left: 2, total: 2 };
      expect(codeOf(founded, { type: 'gangRecruit', person: newcomer.id })).toBe('GANG_UNWILLING');
    });

    it('派去办事的人放下手上的功课，留在别处的照旧', () => {
      const { world, me, people } = idlers('gang-busy-send');
      const [near, far, victim] = people;
      world.underground!.gangs = [{ id: 90, name: '赤蝎组', leader: me.id, members: [me.id, near.id, far.id], base: me.loc, founded: world.month, coins: 0 }];
      far.loc = world.provinces.find((id) => id !== me.loc)!;
      world.lastEncounter = world.month - 1;
      const after = must(world, { type: 'gangSend', job: 'rob', target: victim.id });
      expect(after.people[near.id].activity).toBeNull();
      expect(after.people[far.id].activity).toEqual(far.activity);
      expect(problems(after, content)).toEqual([]);
    });

    it('某影清剿派得出正在练功的忍者，去的人放下功课', () => {
      const { world, me, people } = idlers('gang-busy-suppress');
      const nation = world.nations[0];
      nation.ruler = me.id;
      me.nation = nation.id;
      world.money.in += 100;
      nation.purse.coins += 100;
      const members = people.slice(0, 3);
      for (const person of members) person.activity = null;
      const base = new Sim(world, content).settlement(nation.capital).province;
      for (const person of members) person.loc = base;
      world.underground!.gangs = [{ id: 90, name: '赤蝎组', leader: members[0].id, members: members.map((item) => item.id), base, founded: world.month, coins: 0 }];
      for (const person of world.people) if (person.nation === nation.id && person.id !== me.id) person.ninja = Math.min(person.ninja, 1);
      const hand = people[3];
      Object.assign(hand, { nation: nation.id, ninja: 3, activity: training() });
      world.lastEncounter = world.month - 1;
      const after = must(world, { type: 'gangSuppress', gang: 90 });
      expect(after.people[hand.id].activity).toBeNull();
      expect(problems(after, content)).toEqual([]);
    });
  });
});
