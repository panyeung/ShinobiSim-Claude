import { describe, expect, it } from 'vitest';
import { Sim } from '../../src/engine/sim';
import { BATTLE, battleCount, BEATS, campaign, toll } from '../../src/engine/systems/battle';
import { npcOrders, runCombat } from '../../src/engine/systems/combat';
import { endWar } from '../../src/engine/systems/civics';
import { problems } from '../../src/engine/invariants';
import { STRATEGIES, type War, type World } from '../../src/engine/types';
import { worldSchema } from '../../src/store/schema';
import { content, newWorld } from './helpers';

const sim = (world: World): Sim => new Sim(world, content);
const battleWorld = newWorld('battle');
const war = (world: World): War => ({
  id: 'w-test', aggressor: world.nations[0].id, defender: world.nations[1].id, declared: world.month, score: 0,
  foodA: 0, foodD: 0, materialsA: 0, materialsD: 0, casualtiesA: 0, casualtiesD: 0, vacantA: 0, vacantD: 0,
});

/** 一个本领为 strong 的人对 count 个本领为 weak 的人，返回强者赢、输的场数。 */
function odds(count: number, strong: number, weak: number): { won: number; lost: number } {
  const result = { won: 0, lost: 0 };
  const adults = sim(battleWorld).living.filter((person) => sim(battleWorld).age(person) >= 240 && sim(battleWorld).age(person) < 500).map((person) => person.id);
  for (let i = 0; i < 80; i += 1) {
    const world = structuredClone(battleWorld);
    world.rng.battle = (i + 1) * 7919;
    const run = sim(world);
    const ids = adults.slice(i % 10, (i % 10) + count + 1);
    for (const id of ids) {
      const person = run.person(id);
      Object.assign(person, { vitality: 1000, energy: 1000, injuries: [], conditions: [], captive: null, activity: null });
      for (const skill of ['taijutsu', 'ninjutsu', 'genjutsu'] as const) person.skills[skill] = id === ids[0] ? strong : weak;
      Object.assign(person.attr, { str: 5000, agi: 5000, foc: 5000 });
    }
    const [hero, ...rest] = ids;
    const orders = Object.fromEntries(ids.map((id) => [id, npcOrders(run.person(id), 'hostile', 'defeat').filter((item) => item.action !== 'retreat')]));
    const { result: outcome } = runCombat(run, { mode: 'hostile', objective: 'defeat', sides: [[hero], rest], orders, war: { formations: ['duel', count > 1 ? 'gang' : 'duel'] } },
      (person) => Math.floor((5000 * person.skills.taijutsu) / (person.skills.taijutsu + 1000)));
    if (outcome === 'win') result.won += 1;
    else if (outcome !== 'draw') result.lost += 1;
  }
  return result;
}

describe('战场', () => {
  it('远强于对手的人一对一几乎必胜，两三人围攻有悬念，人再多就吃亏', () => {
    expect(odds(1, 3000, 300).won).toBeGreaterThanOrEqual(76);
    const three = odds(3, 3000, 300);
    expect(three.won).toBeGreaterThan(8);
    expect(three.won).toBeLessThan(72);
    const five = odds(5, 3000, 300);
    expect(five.won).toBeLessThan(8);
    expect(five.lost).toBeGreaterThan(24);
  });

  it('方略环环相克，撤退不打', () => {
    const fighting = STRATEGIES.filter((item) => item !== 'withdraw');
    expect(fighting.map((item) => BEATS[item]).sort()).toEqual([...fighting].sort());
    expect(battleCount('assault', 'withdraw')).toBe(0);
    expect(toll('siege', 'assault', false, 0, false)).toBeGreaterThan(toll('siege', 'hold', false, 0, false));
  });

  it('战役的场数和人数不超限，名单对得上', () => {
    const world = structuredClone(battleWorld);
    const [a, d] = world.nations;
    const { reports } = campaign(sim(world), war(world), a, d, ['assault', 'assault'], 5000, null);
    expect(reports.length).toBeGreaterThan(0);
    expect(reports.length).toBeLessThanOrEqual(battleCount('assault', 'assault'));
    for (const report of reports) {
      expect(report.winners.length).toBeLessThanOrEqual(BATTLE.cap);
      for (const id of [...report.down, ...report.killed, ...report.captured]) expect([...report.winners, ...report.losers]).toContain(id);
    }
    expect(problems(world, content)).toEqual([]);
    expect(worldSchema.safeParse(world).success).toBe(true);
  });

  it('罢兵时阵上俘去的人放还，别处被俘的不动', () => {
    const world = structuredClone(battleWorld);
    const item = war(world);
    world.wars.push(item);
    const [mine, other, captor] = sim(world).living;
    mine.captive = { by: captor.id, since: world.month, war: item.id };
    other.captive = { by: captor.id, since: world.month };
    endWar(sim(world), item, 'white_peace');
    expect(mine.captive).toBeNull();
    expect(other.captive).not.toBeNull();
  });
});
