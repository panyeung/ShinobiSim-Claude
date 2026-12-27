/** 各领域排行榜（第一期）：个人七榜、每年结榜发奖金、对口好处。见 docs/RANKINGS.md。系数都在这里，不掷骰子。 */
import { ADULT, type Sim } from '../sim';
import { BOARDS, type Board, type BoardLists, COMBAT_SKILLS, CRAFT_LINES, type Person } from '../types';
import { byText } from '../util';
import { lineStats } from './crafting';
import { ninjaPower } from './ninja';
import { powersSettle } from './powers';
import { mint } from './treasury';

export const RANKINGS = {
  /** 每榜取几名。 */
  size: 10,
  /** 一份实绩加几分。 */
  deed: 20,
  /** 医名一点、病例一例各加几分。 */
  fame: 3,
  case: 10,
  /** 打成交出去的一件加几分。 */
  work: 100,
  /** 为名次比赢一场加的分。 */
  honor: 200,
  /** 按名次发的奖金，从第一名起。钱由世界之外进来，不出国库。 */
  world: [6, 4, 4, 2, 2, 2, 2, 2, 2, 2],
  nation: [3, 2, 2, 1, 1, 1, 1, 1, 1, 1],
  /** 主事评分里，综合实力与忍体幻榜上的人加几分。 */
  officeWorld: 300,
  officeNation: 150,
  /** 财富榜上的人借钱每季少几厘（百分点）。 */
  loanCut: 1,
} as const;

/** 打打杀杀的几张榜，合约酬金与主事评分看它们。 */
export const FIGHT_BOARDS = ['overall', ...COMBAT_SKILLS] as const;

/** 此人在某个领域的分数；没在这一行露过手的不上榜。 */
export function rankScore(sim: Sim, person: Person, board: Board): number | null {
  if (person.died !== null) return null;
  if (board === 'wealth') return sim.age(person) >= ADULT && person.coins > 0 ? person.coins : null;
  const won = (person.honors?.[board] ?? 0) * RANKINGS.honor;
  if (board === 'medicine') {
    const cases = Object.values(person.doctor?.cases ?? {}).reduce((total, count) => total + count, 0);
    return cases > 0 || won > 0 ? person.skills.medicine + (person.doctor?.fame ?? 0) * RANKINGS.fame + cases * RANKINGS.case + won : null;
  }
  if (board === 'craft') {
    const lines = CRAFT_LINES.map((line) => lineStats(person, line));
    const works = lines.reduce((total, item) => total + item.works, 0);
    return works > 0 || won > 0 ? Math.max(...lines.map((item) => item.xp)) + works * RANKINGS.work + won : null;
  }
  if (person.deeds <= 0 && won === 0) return null;
  const base = board === 'overall' ? ninjaPower(person) : person.skills[board];
  return base > 0 ? base + person.deeds * RANKINGS.deed + won : null;
}

/** 眼下的全部排名，从高到低；给出国家时只排本国人。 */
export function standings(sim: Sim, board: Board, nation?: string): { person: Person; score: number }[] {
  const out: { person: Person; score: number }[] = [];
  for (const person of sim.living) {
    if (nation !== undefined && person.nation !== nation) continue;
    const score = rankScore(sim, person, board);
    if (score !== null) out.push({ person, score });
  }
  return out.sort((a, b) => b.score - a.score || a.person.id - b.person.id);
}

const listsFor = (sim: Sim, nation?: string): BoardLists =>
  Object.fromEntries(BOARDS.map((board) => [board, standings(sim, board, nation).slice(0, RANKINGS.size).map((item) => item.person.id)])) as BoardLists;

/** 上一次结榜时的名次，从 1 起；没上榜是 0。 */
export function placeOf(sim: Sim, person: Person, board: Board): { world: number; nation: number } {
  const posted = sim.w.rankings;
  if (posted === undefined) return { world: 0, nation: 0 };
  const local = person.nation === null ? undefined : posted.nations[person.nation];
  return { world: posted.all[board].indexOf(person.id) + 1, nation: (local?.[board].indexOf(person.id) ?? -1) + 1 };
}

/** 此人在这几张榜里够到的最高一层：2 天下榜，1 本国榜，0 都没有。 */
export function rankTier(sim: Sim, person: Person, boards: readonly Board[]): 0 | 1 | 2 {
  let tier: 0 | 1 = 0;
  for (const board of boards) {
    const place = placeOf(sim, person, board);
    if (place.world > 0) return 2;
    if (place.nation > 0) tier = 1;
  }
  return tier;
}

/** 榜上有名的人多收的钱：天下榜多一半，本国榜多四分之一，最少一钱。 */
export function rankBonus(sim: Sim, person: Person, boards: readonly Board[], base: number): number {
  const tier = rankTier(sim, person, boards);
  return tier === 0 || base <= 0 ? 0 : Math.max(1, Math.floor(base / (tier === 2 ? 2 : 4)));
}

/** 每年结一次榜并发奖金。 */
export function rankingsMonth(sim: Sim): void {
  if (sim.w.month % 12 !== 0) return;
  const nations = [...sim.w.nations].sort((a, b) => byText(a.id, b.id));
  const tally = sim.w.rankings?.tally;
  const posted = { month: sim.w.month, ...(tally === undefined ? {} : { tally }), all: listsFor(sim), nations: Object.fromEntries(nations.map((nation) => [nation.id, listsFor(sim, nation.id)])) };
  sim.w.rankings = posted;
  const pay = (lists: BoardLists, prizes: readonly number[], scope: string | null): void => {
    for (const board of BOARDS) {
      lists[board].forEach((id, index) => {
        const person = sim.person(id);
        mint(sim, person, prizes[index]);
        if (sim.isPlayer(person)) sim.emit('ranking_prize', [id], { board, place: index + 1, coins: prizes[index], ...(scope === null ? {} : { nation: scope }) }, 2);
      });
    }
  };
  pay(posted.all, RANKINGS.world, null);
  for (const nation of nations) pay(posted.nations[nation.id], RANKINGS.nation, nation.name);
  powersSettle(sim);
  const [first] = posted.all.overall;
  if (first !== undefined) sim.emit('rankings_posted', [first], {}, 1);
}
