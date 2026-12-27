import { describe, expect, it } from 'vitest';
import { problems } from '../../src/engine/invariants';
import { Sim } from '../../src/engine/sim';
import { listFee } from '../../src/engine/systems/health';
import { placeOf, rankBonus, rankingsMonth, RANKINGS, rankScore, standings } from '../../src/engine/systems/rankings';
import { BOARDS } from '../../src/engine/types';
import { worldSchema } from '../../src/store/schema';
import { content, newWorld, player, run } from './helpers';
import { answerChallenge } from '../../src/engine/systems/feud';
import { MATCH, contestProblem, playMatch } from '../../src/engine/systems/rank-match';
import { power } from '../../src/engine/systems/supernatural';

function yearEnd(seed: string) {
  const world = run(newWorld(seed), 1);
  world.month += (12 - (world.month % 12)) % 12;
  return { world, sim: new Sim(world, content), me: player(world) };
}

describe('排行榜', () => {
  it('没露过手的人不上榜，有实绩的按本事排', () => {
    const { sim, me } = yearEnd('rank-a');
    me.deeds = 0;
    expect(rankScore(sim, me, 'overall')).toBeNull();
    me.deeds = 100000;
    expect(standings(sim, 'overall')[0].person.id).toBe(me.id);
    expect(standings(sim, 'overall', me.nation!)[0].person.id).toBe(me.id);
  });

  it('逢年结榜，前十得赏钱，账目仍然对得上', () => {
    const { world, sim, me } = yearEnd('rank-b');
    me.coins += 100000;
    world.money.in += 100000;
    const before = me.coins;
    rankingsMonth(sim);
    expect(placeOf(sim, me, 'wealth')).toEqual({ world: 1, nation: me.nation === null ? 0 : 1 });
    expect(me.coins).toBeGreaterThanOrEqual(before + RANKINGS.world[0]);
    for (const board of BOARDS) expect(world.rankings!.all[board].length).toBeLessThanOrEqual(10);
    expect(sim.events.some((event) => event.type === 'ranking_prize')).toBe(true);
    expect(problems(world, content)).toEqual([]);
    expect(worldSchema.safeParse(world).success).toBe(true);
  });

  it('不逢年不结榜', () => {
    const { world, sim } = yearEnd('rank-c');
    delete world.rankings;
    world.month += 1;
    rankingsMonth(sim);
    expect(world.rankings).toBeUndefined();
  });

  it('上榜的医师加价，付不起抬价的按原价', () => {
    const { world, sim, me } = yearEnd('rank-d');
    const patient = sim.living.find((person) => person.id !== me.id && person.clan !== me.clan && !person.parents.includes(me.id) && !me.parents.includes(person.id))!;
    patient.injuries = [{ area: 'arm', level: 2, months: 3 }];
    patient.coins = 1000;
    delete world.rankings;
    const plain = listFee(sim, me, patient, 'arm');
    const empty = () => Object.fromEntries(BOARDS.map((board) => [board, [] as number[]])) as never;
    world.rankings = { month: world.month, all: { ...(empty() as object), medicine: [me.id] } as never, nations: {} };
    expect(listFee(sim, me, patient, 'arm')).toBe(plain + rankBonus(sim, me, ['medicine'], plain));
    patient.coins = plain;
    expect(listFee(sim, me, patient, 'arm')).toBe(plain);
  });
});

describe('为名次挑战', () => {
  function duo(seed: string) {
    const { world, sim, me } = yearEnd(seed);
    const other = sim.living.find((person) => person.id !== me.id && sim.age(person) >= 240)!;
    me.born = Math.min(me.born, world.month - 300);
    for (const person of [me, other]) Object.assign(person, { loc: me.loc, activity: null, captive: null, vitality: 1000, energy: 1000, injuries: [], deeds: 0 });
    for (const person of sim.living) person.deeds = 0;
    me.deeds = 1;
    other.deeds = 100000;
    world.lastEncounter = -1;
    return { world, sim, me, other };
  }

  it('只能挑战排在自己前面的人，一个月一场', () => {
    const { world, sim, me, other } = duo('match-a');
    expect(contestProblem(sim, me, other, 'overall')).toBeNull();
    expect(contestProblem(sim, other, me, 'overall')).toBe('RANK_TOO_FAR');
    playMatch(sim, me, other, 'overall', (person) => power(sim, person));
    for (const person of [me, other]) Object.assign(person, { vitality: 1000, energy: 1000, injuries: [] });
    expect(contestProblem(sim, me, other, 'overall')).toBe('RANK_USED');
    expect(problems(world, content)).toEqual([]);
    expect(worldSchema.safeParse(world).success).toBe(true);
  });

  it('比打造赢了记一胜，榜上加分', () => {
    const { world, sim, me, other } = duo('match-b');
    me.skills.craft = 9000;
    other.skills.craft = 100;
    other.lines = {};
    const winner = playMatch(sim, me, other, 'craft', (person) => power(sim, person));
    expect(winner?.id).toBe(me.id);
    expect(me.honors?.craft).toBe(1);
    expect(rankScore(sim, me, 'craft')).toBeGreaterThanOrEqual(RANKINGS.honor);
    expect(worldSchema.safeParse(world).success).toBe(true);
  });

  it('找上受控角色时，不比掉名声', () => {
    const { world, sim, me, other } = duo('match-c');
    world.challenge = { from: other.id, to: me.id, player: me.id, side: 1, mode: 'sparring', ours: [], theirs: [], hired: [], expires: world.month + 1, board: 'overall' };
    const before = me.renown;
    answerChallenge(sim, false, [], (person) => power(sim, person));
    expect(world.challenge).toBeUndefined();
    expect(me.renown).toBe(before - MATCH.decline);
  });
});
