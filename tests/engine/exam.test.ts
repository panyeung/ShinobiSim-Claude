import { describe, expect, it } from 'vitest';
import { Sim } from '../../src/engine/sim';
import { examMonth, liveAsk, teamOf } from '../../src/engine/systems/exam';
import { estimate } from '../../src/engine/systems/feud';
import { problems } from '../../src/engine/invariants';
import { upgrade } from '../../src/store/upgrade';
import { worldSchema } from '../../src/store/schema';
import type { World } from '../../src/engine/types';
import { codeOf, content, idleAll, must, newWorld, player } from './helpers';

const power = (): number => 0;

/** 每个国家配四名能打的下忍，下个月就开考。主角也是下忍。 */
function setup(seed = 'exam'): { world: World; sim: Sim } {
  const world = newWorld(seed);
  idleAll(world);
  world.wars = [];
  const me = player(world);
  Object.assign(me, { ninja: 1, born: world.month - 180, vitality: 1000, conditions: [], injuries: [] });
  me.skills.taijutsu = Math.max(me.skills.taijutsu, 800);
  const sim = new Sim(world, content);
  const taken = new Set([me.id]);
  for (const nation of world.nations) {
    const province = sim.settlement(nation.capital).province;
    for (const person of world.people.filter((item) => item.died === null && !taken.has(item.id) && !world.nations.some((n) => n.ruler === item.id)).slice(0, 4)) {
      taken.add(person.id);
      Object.assign(person, { loc: province, born: world.month - 190, ninja: 1, vitality: 1000, captive: null, conditions: [], injuries: [], activity: null });
      person.skills.taijutsu = 2500;
      person.renown = 0;
    }
  }
  me.loc = sim.settlement(world.nations[0].capital).province;
  world.exam = { next: world.month, turn: 0, session: null, seen: [] };
  return { world, sim };
}

const month = (sim: Sim): void => {
  sim.w.month += 1;
  examMonth(sim, power);
};

describe('中忍考试', () => {
  it('开考时组队，受控角色报名后占住身子，不能接合约和远行', () => {
    const { world, sim } = setup();
    month(sim);
    const session = world.exam!.session!;
    expect(new Set(session.teams.map((team) => team.nation)).size).toBeGreaterThanOrEqual(2);
    expect(liveAsk(sim)?.role).toBe('entrant');
    const next = must(world, { type: 'examAnswer', join: true });
    expect(player(next).activity?.kind).toBe('exam');
    const far = next.settlements.find((item) => item.province !== player(next).loc)!.province;
    expect(codeOf(next, { type: 'travel', to: far })).toBe('CHARACTER_BUSY');
    expect(problems(next, content).filter((text) => !text.includes('比双亲年长'))).toEqual([]);
    expect(worldSchema.safeParse(next).success).toBe(true);
  });

  it('第一关不应声就算缺席', () => {
    const { world, sim } = setup();
    month(sim);
    month(sim);
    expect(teamOf(world.exam!.session!, world.player.id!)).toBeUndefined();
    expect(player(world).activity).toBeNull();
  });

  it('三关过后决出胜者，放人离场，下一届顺延两年', () => {
    const { world, sim } = setup();
    const due = world.exam!.next;
    for (let i = 0; i < 4; i += 1) month(sim);
    expect(world.exam!.session).toBeNull();
    expect(sim.events.some((event) => event.type === 'exam_champion')).toBe(true);
    expect(world.people.some((person) => person.activity?.kind === 'exam')).toBe(false);
    expect(world.exam!.next).toBe(due + 24);
    // 擂台上赢过的人够实力就升中忍。
    expect(sim.events.filter((event) => event.type === 'promoted' && event.data.exam === true).length).toBeGreaterThan(0);
    expect(problems(world, content).filter((text) => !text.includes('比双亲年长'))).toEqual([]);
  });

  it('亮过招的人，不熟的对手也估得准', () => {
    const { world, sim } = setup();
    const [b] = world.people.filter((person) => person.died === null && person.id !== world.player.id && person.clan !== player(world).clan).slice(-1);
    const before = estimate(sim, player(world), b);
    world.exam!.seen.push(b.id);
    expect(estimate(sim, player(world), b)).not.toBe(before);
  });

  it('承办国打仗最多顺延一年，之后换一国', () => {
    const { world, sim } = setup();
    const [first, second] = world.nations;
    world.wars.push({ id: 'w1', aggressor: first.id, defender: second.id } as World['wars'][number]);
    month(sim);
    expect(world.exam!.session).toBeNull();
    for (let i = 0; i < 12; i += 1) month(sim);
    const host = world.exam!.session?.host;
    if (world.nations.length > 2) expect([first.id, second.id]).not.toContain(host);
    else expect(host).toBeUndefined();
  });

  it('只有一国有考生时办国内考试，不加名声', () => {
    const { world, sim } = setup();
    const home = sim.settlement(world.nations[0].capital).province;
    for (const person of world.people) if (person.died === null && person.loc !== home) person.ninja = Math.max(person.ninja, 2);
    month(sim);
    const session = world.exam!.session!;
    expect(session.domestic).toBe(true);
    expect(session.host).toBe(world.nations[0].id);
    expect(worldSchema.safeParse(world).success).toBe(true);
    must(world, { type: 'examAnswer', join: false });
    const legitimacy = world.nations[0].legitimacy;
    for (let i = 0; i < 3; i += 1) month(sim);
    const [champion] = sim.events.find((event) => event.type === 'exam_champion')!.who;
    expect(world.people[champion].renown).toBe(0);
    expect(world.nations[0].legitimacy).toBe(legitimacy);
  });

  it('旧存档能打开', () => {
    const old = structuredClone(newWorld()) as World;
    old.engine = '1.42.0';
    expect(upgrade(old).exam).toBeUndefined();
  });
});
