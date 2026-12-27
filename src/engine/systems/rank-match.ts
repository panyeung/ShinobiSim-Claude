/** 排行榜第二期：为名次切磋、比救治、比打造。见 docs/RANKINGS.md。随机只用 rank 一条流（交手本身仍在 combat 里）。 */
import { present, type Sim } from '../sim';
import { BOARDS, type Board, CRAFT_LINES, type Person } from '../types';
import { BOUT } from './bout';
import { fighterProblem, runCombat } from './combat';
import { lineStats } from './crafting';
import { RANKINGS, rankScore, standings } from './rankings';

type Power = (person: Person) => number;

export const MATCH = {
  /** 只能挑战名次在自己前面这么多位以内的人。 */
  reach: 5,
  /** 比救治、比打造费的体力，和各自临场发挥的上下限。 */
  energy: 200,
  luck: 1500,
  /** 赢家长的名声，不接旁人挑战丢的名声。 */
  renown: 10,
  decline: 5,
  /** 旁人每月起念头、其中冲着受控角色来的几率（万分比），和肯为名次较劲的野心。 */
  rivalBP: 2500,
  visitBP: 3000,
  ambition: 6000,
} as const;

export type MatchBoard = Exclude<Board, 'wealth'>;
export const MATCH_BOARDS = BOARDS.filter((board): board is MatchBoard => board !== 'wealth');
/** 靠动手分高下的几张榜。 */
const fights = (board: Board): boolean => board !== 'medicine' && board !== 'craft';

/** 眼下在天下榜或本国榜上，排在 me 前面几位以内的人。me 没上榜时为空。 */
export function withinReach(sim: Sim, me: Person, board: MatchBoard, nation?: string): Person[] {
  if (nation !== undefined && me.nation !== nation) return [];
  const list = standings(sim, board, nation);
  const at = list.findIndex((item) => item.person.id === me.id);
  return at < 0 ? [] : list.slice(Math.max(0, at - MATCH.reach), at).map((item) => item.person);
}

/** 两个人这场比不比得成，和名次无关的部分。 */
function meetProblem(sim: Sim, me: Person, other: Person, board: MatchBoard): string | null {
  if (other.died !== null || other.id === me.id || other.loc !== me.loc || !present(other)) return 'PARTNER_UNAVAILABLE';
  const own = fighterProblem(sim, me, 'sparring');
  if (own !== null) return own;
  const theirs = fighterProblem(sim, other, 'sparring');
  if (theirs !== null) return theirs;
  return me.energy < (fights(board) ? BOUT.energy : MATCH.energy) ? 'INSUFFICIENT_ENERGY' : null;
}

/** 主动向榜上的人挑战。和决斗一样，每月至多一场。 */
export function contestProblem(sim: Sim, me: Person, target: Person, board: MatchBoard): string | null {
  const met = meetProblem(sim, me, target, board);
  if (met !== null) return met;
  if (sim.w.lastEncounter === sim.w.month) return 'RANK_USED';
  if (rankScore(sim, me, board) === null) return 'RANK_UNLISTED';
  const near = (nation?: string): boolean => withinReach(sim, me, board, nation).some((item) => item.id === target.id);
  if (!near() && !(me.nation !== null && near(me.nation))) return 'RANK_TOO_FAR';
  if (fights(board) && (sim.relation(target.id, me.id).trust < -1000 || target.vitality < 500)) return 'SPARRING_DECLINED';
  return null;
}

/** 医术、工艺的临场分：本事加发挥。 */
function showing(sim: Sim, person: Person, board: 'medicine' | 'craft'): number {
  const base = board === 'medicine' ? person.skills.medicine + (person.doctor?.fame ?? 0) * RANKINGS.fame
    : Math.max(...CRAFT_LINES.map((line) => lineStats(person, line).xp));
  return base + sim.int('rank', MATCH.luck);
}

/** 比一场。赢家在这张榜上记一胜；平手什么都不记。 */
export function playMatch(sim: Sim, from: Person, to: Person, board: MatchBoard, power: Power): Person | null {
  sim.w.lastEncounter = sim.w.month;
  let winner: Person | null;
  if (fights(board)) {
    from.energy = Math.max(0, from.energy - BOUT.energy);
    const player = sim.w.player.id;
    const orders = player !== null && (from.id === player || to.id === player) ? { [player]: sim.w.player.orders } : {};
    const { result } = runCombat(sim, { mode: 'sparring', objective: 'defeat', sides: [[from.id], [to.id]], orders }, power);
    winner = result === 'win' ? from : result === 'draw' ? null : to;
  } else {
    from.energy -= Math.min(from.energy, MATCH.energy);
    const trade = board as 'medicine' | 'craft';
    const [mine, theirs] = [showing(sim, from, trade), showing(sim, to, trade)];
    winner = mine > theirs ? from : theirs > mine ? to : null;
  }
  if (winner !== null && winner.died === null) {
    (winner.honors ??= {})[board] = (winner.honors[board] ?? 0) + 1;
    sim.fame(winner, MATCH.renown);
  }
  const shown = sim.isPlayer(from) || sim.isPlayer(to);
  sim.emit('rank_match', [from.id, to.id], { board, outcome: winner === null ? 'draw' : winner.id === from.id ? 'win' : 'lose' }, shown ? 2 : 1);
  return winner;
}

/** 旁人为名次较劲：多半在旁人之间，偶尔找上受控角色。每月至多一场。 */
export function rivalMonth(sim: Sim, power: Power): void {
  if (sim.w.challenge !== undefined || sim.w.lastEncounter === sim.w.month || !sim.chance('rank', MATCH.rivalBP)) return;
  const board = sim.pick('rank', MATCH_BOARDS);
  const eager = (person: Person, target: Person): boolean => !sim.isPlayer(person) && person.temper.ambition >= MATCH.ambition
    && meetProblem(sim, person, target, board) === null;
  const me = sim.w.player.id === null ? null : sim.person(sim.w.player.id);
  if (me !== null && me.died === null && sim.chance('rank', MATCH.visitBP)) {
    // 排在受控角色后面几位以内、又在跟前的人。
    const rivals = [undefined, ...(me.nation === null ? [] : [me.nation])].flatMap((nation) => {
      const list = standings(sim, board, nation);
      const at = list.findIndex((item) => item.person.id === me.id);
      return at < 0 ? [] : list.slice(at + 1, at + 1 + MATCH.reach).map((item) => item.person);
    }).filter((person) => eager(person, me) && sim.relation(person.id, me.id).trust > -1000);
    if (rivals.length > 0) {
      const rival = sim.pick('rank', rivals);
      sim.w.challenge = { from: rival.id, to: me.id, player: me.id, side: 1, mode: 'sparring', ours: [], theirs: [], hired: [], expires: sim.w.month + 1, board };
      sim.emit('duel_challenge', [me.id, rival.id, me.id], { target: true, friendly: true, board }, 3);
      return;
    }
  }
  const nation = sim.w.nations.length > 0 && sim.chance('rank', 5000) ? sim.pick('rank', sim.w.nations).id : undefined;
  const list = standings(sim, board, nation).slice(0, RANKINGS.size + MATCH.reach).map((item) => item.person);
  const pairs = list.flatMap((person, at) => list.slice(Math.max(0, at - MATCH.reach), at)
    .filter((target) => !sim.isPlayer(target) && eager(person, target)).map((target) => [person, target] as const));
  if (pairs.length === 0) return;
  const [from, to] = sim.pick('rank', pairs);
  // 旁人之间的比试不占每月那一场，免得挡住受控角色办事。
  const held = sim.w.lastEncounter;
  playMatch(sim, from, to, board, power);
  sim.w.lastEncounter = held;
}
