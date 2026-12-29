import { describe, expect, it } from 'vitest';
import { check } from '../../src/engine/commands';
import { problems } from '../../src/engine/invariants';
import { runMonth } from '../../src/engine/month';
import { Sim } from '../../src/engine/sim';
import { resolveDeaths } from '../../src/engine/systems/death';
import { power } from '../../src/engine/systems/supernatural';
import { beastName, extract, hostedBy, knowsSeal, rampage, SEAL_ART, TAILED, tailedMonth } from '../../src/engine/systems/tailed';
import { upgrade } from '../../src/store/upgrade';
import { ENGINE_VERSION, type Person, type World } from '../../src/engine/types';
import { content, must, newWorld, player } from './helpers';

const start = (): World => {
  const world = newWorld('tailed');
  return must(world, { type: 'selectStart', person: world.player.id! });
};
const grown = (world: World, person: Person): boolean => person.died === null && world.month - person.born >= TAILED.hostAge;
/** 受控角色身边的成年人，个个信得过，头一个会锁灵印。 */
function gathered(): { world: World; others: Person[] } {
  const world = start();
  const me = player(world);
  const others = world.people.filter((person) => grown(world, person) && person.id !== me.id && person.loc === me.loc && hostedBy(new Sim(world, content), person.id) === undefined).slice(0, 3);
  for (const other of others) {
    world.relations[`${other.id}>${me.id}`] = { trust: 5000, affection: 3000, fear: 0, obligation: 0, rivalry: 0 };
    other.techniques = other.techniques.filter((id) => id !== SEAL_ART);
  }
  others[0].techniques.push(SEAL_ART);
  me.techniques = me.techniques.filter((id) => id !== SEAL_ART);
  return { world, others };
}

describe('尾兽与人柱力', () => {
  it('开局两国各封两头，其余五头在野外，受控角色不在其中', () => {
    const world = newWorld('tailed');
    const hosts = world.beasts!.filter((item) => item.host !== null).map((item) => world.people[item.host!]);
    expect(world.beasts).toHaveLength(9);
    expect(hosts).toHaveLength(4);
    expect(new Set(hosts.map((person) => person.nation)).size).toBe(2);
    expect(hosts.map((person) => person.id)).not.toContain(world.player.id);
    expect(world.beasts!.filter((item) => item.province !== null)).toHaveLength(5);
    expect(world.people.some(knowsSeal)).toBe(true);
    expect(problems(world, content)).toEqual([]);
  });

  it('旧存档补上尾兽，受控角色不会变成人柱力，也不会凭空学会锁灵印', () => {
    const world = start();
    const me = player(world);
    const old: World = { ...structuredClone(world), engine: '1.50.0' };
    delete old.beasts;
    delete old.sealing;
    for (const person of old.people) person.techniques = person.techniques.filter((id) => id !== SEAL_ART);
    const next = upgrade(old);
    expect(next.engine).toBe(ENGINE_VERSION);
    expect(next.beasts!.filter((item) => item.host !== null)).toHaveLength(4);
    expect(next.beasts!.some((item) => item.host === me.id)).toBe(false);
    expect(next.people[me.id].techniques).not.toContain(SEAL_ART);
    expect(old.people.some(knowsSeal)).toBe(false);
    expect(upgrade({ ...structuredClone(old), engine: '1.50.0' })).toEqual(next);
    expect(problems(next, content)).toEqual([]);
  });

  it('讨伐要有会锁灵印的人；打赢就封进选定的人体内', () => {
    const { world, others } = gathered();
    const me = player(world);
    const beast = world.beasts!.find((item) => item.host === null)!;
    beast.province = me.loc;
    expect(check(world, content, { type: 'huntBeast', beast: beast.id, allies: [others[1].id], host: me.id })).toBe('NO_SEALER');
    // 尾兽再强，一队人本事够大就打得赢。
    for (const person of [me, ...others]) person.attr = { str: 200000, agi: 200000, foc: 200000 };
    let won: World | null = null;
    for (let tries = 0; won === null && tries < 20; tries += 1) {
      world.rng.tailed = tries;
      const next = must(world, { type: 'huntBeast', beast: beast.id, allies: [others[0].id], host: me.id });
      if (hostedBy(new Sim(next, content), me.id) !== undefined) won = next;
    }
    expect(won).not.toBeNull();
    expect(problems(won!, content)).toEqual([]);
    // 当了人柱力，真打时的分量跟着涨，也能与尾兽相处。
    expect(power(new Sim(won!, content), player(won!))).toBeGreaterThan(power(new Sim(world, content), me));
    const tamed = must(won!, { type: 'tameBeast' });
    expect(hostedBy(new Sim(tamed, content), me.id)!.tame).toBeGreaterThan(0);
    expect(check(tamed, content, { type: 'tameBeast' })).toBe('ALREADY_ACTED');
  });

  it('擒住人柱力可以抽出尾兽，原宿主死去；宿主别的死法让尾兽散去，过后回到野外', () => {
    const { world, others } = gathered();
    const me = player(world);
    const [beast, second] = world.beasts!.filter((item) => item.host !== null);
    const old = world.people[beast.host!];
    old.loc = me.loc;
    old.captive = { by: me.id, since: world.month };
    const next = must(world, { type: 'extractBeast', captive: old.id, host: others[1].id });
    expect(next.people[old.id].died).toBe(next.month);
    expect(next.beasts!.find((item) => item.id === beast.id)!.host).toBe(others[1].id);
    expect(problems(next, content)).toEqual([]);

    const sim = new Sim(next, content);
    resolveDeaths(sim, [{ person: sim.person(second.host!), cause: 'illness' }]);
    const loose = next.beasts!.find((item) => item.id === second.id)!;
    expect(loose.host).toBeNull();
    expect(loose.province).toBeNull();
    for (let i = 0; i < TAILED.loose.min + TAILED.loose.span && loose.province === null && loose.host === null; i += 1) runMonth(new Sim(next, content));
    expect(loose.province !== null || loose.host !== null).toBe(true);
    expect(problems(next, content)).toEqual([]);
  });

  it('受控角色被抽走尾兽后活下来，旁人照旧死去', () => {
    const { world, others } = gathered();
    const me = player(world);
    const beast = world.beasts!.find((item) => item.host !== null)!;
    beast.host = me.id;
    const sim = new Sim(world, content);
    extract(sim, me, others[1], others[2]);
    expect(me.died).toBeNull();
    expect(beast.host).toBe(others[1].id);
    expect(sim.events.find((item) => item.type === 'beast_taken')!.data.survived).toBe(true);
    expect(problems(world, content)).toEqual([]);
  });

  it('暴走伤到身边的人，名声下降，驯得深一点就退回去一点', () => {
    const world = start();
    const sim = new Sim(world, content);
    const beast = world.beasts!.find((item) => item.host !== null)!;
    const host = sim.person(beast.host!);
    const renown = host.renown;
    rampage(sim, beast, host);
    const event = sim.events.find((item) => item.type === 'beast_rampage')!;
    expect(event.data.beast).toBe(beastName(beast.id));
    expect(event.who.length).toBeGreaterThan(1);
    expect(host.renown).toBeLessThan(renown);
    expect(beast.tame).toBeLessThan(300);
    expect(problems(world, content)).toEqual([]);
  });

  it('某影问到受控角色时可以答应或回绝，回绝就封给别人', () => {
    const world = start();
    const me = player(world);
    const beast = world.beasts!.find((item) => item.host === null)!;
    beast.province = null;
    beast.back = world.month + 4;
    world.sealing = { after: {}, offer: { beast: beast.id, person: me.id, nation: me.nation!, expires: world.month + 3 } };
    const yes = must(world, { type: 'answerSeal', accept: true });
    expect(yes.beasts!.find((item) => item.id === beast.id)!.host).toBe(me.id);
    const no = must(world, { type: 'answerSeal', accept: false });
    expect(no.beasts!.find((item) => item.id === beast.id)!.host).not.toBe(me.id);
    expect(problems(yes, content)).toEqual([]);
    expect(problems(no, content)).toEqual([]);
  });

  it('别国看守手里的受控角色先收到警告', () => {
    const world = start();
    const me = player(world);
    const beast = world.beasts!.find((item) => item.host !== null)!;
    beast.host = me.id;
    const captor = world.people.find((person) => grown(world, person) && person.nation !== null && person.nation !== me.nation)!;
    me.captive = { by: captor.id, since: world.month - 1 };
    const sim = new Sim(world, content);
    tailedMonth(sim, (person) => power(sim, person));
    expect(sim.events.map((event) => event.type)).toContain('beast_threat');
  });
});
