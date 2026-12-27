/** 家族结盟与族战。见 docs/CLAN.md。 */
import type { ClanState, ClanWar, Person } from '../types';
import { ADULT, present, type Sim } from '../sim';
import { clamp } from '../util';
import { addMerit, clanRank, clanState, membersOf, strength } from './clan';
import { addInjury } from './health';
import { industriesOf, purseOf, shift, tieKey, tieOf } from './estate';
import { move, sink } from './treasury';

export const CLANWAR = {
  /** 结盟要两族好到这个数，旁人主动结盟要更好。 */
  ally: 30,
  npcAlly: 60,
  /** 开战要两族坏到这个数，旁人主动开战要更坏。 */
  hostile: -30,
  npcHostile: -60,
  npcBP: 2000,
  cost: 20,
  fighters: 5,
  helpers: 2,
  /** 三个月一阵。 */
  every: 3,
  rounds: 4,
  lead: 2,
  spoils: 15,
  tribute: 30,
  truce: 60,
  merit: 15,
  injuryBP: 6000,
} as const;

export const warsOf = (sim: Sim): ClanWar[] => sim.w.clanWars ?? [];
export const clanWarOf = (sim: Sim, clan: string): ClanWar | undefined => warsOf(sim).find((war) => war.a === clan || war.b === clan);
export function allyClan(sim: Sim, clan: string): string | undefined {
  const pact = sim.w.clanAllies?.find((item) => item.a === clan || item.b === clan);
  return pact === undefined ? undefined : pact.a === clan ? pact.b : pact.a;
}
const truced = (sim: Sim, a: string, b: string): boolean => (sim.w.clanTruces?.[tieKey(a, b)] ?? -1) > sim.w.month;

const emit = (sim: Sim, type: string, a: string, b: string, data: Record<string, string | boolean> = {}): void => {
  const me = sim.w.player.id;
  const mine = me !== null && [a, b].includes(sim.person(me).clan ?? '');
  const leaders = [a, b].flatMap((id) => clanState(sim, id)?.leader ?? []);
  sim.emit(type, leaders, { clan: a, other: b, ...data }, mine ? 3 : 1);
};

export function clanAllyProblem(sim: Sim, from: string, to: string): string | null {
  if (from === to || clanState(sim, to)?.leader == null || clanState(sim, from) === undefined) return 'INVALID_VALUE';
  if (allyClan(sim, from) !== undefined || allyClan(sim, to) !== undefined) return 'CLAN_ALLIED';
  if (clanWarOf(sim, from) !== undefined || clanWarOf(sim, to) !== undefined) return 'CLAN_AT_WAR';
  return tieOf(sim, from, to) < CLANWAR.ally ? 'CLAN_COOL' : null;
}

export function formPact(sim: Sim, from: string, to: string): void {
  (sim.w.clanAllies ??= []).push({ a: from, b: to, since: sim.w.month });
  shift(sim, from, to, 10);
  emit(sim, 'clan_allied', from, to);
}

export function endClanPact(sim: Sim, clan: string): void {
  const other = allyClan(sim, clan)!;
  sim.w.clanAllies = sim.w.clanAllies!.filter((item) => item.a !== clan && item.b !== clan);
  shift(sim, clan, other, -30);
  emit(sim, 'clan_ally_ended', clan, other);
}

export function clanWarProblem(sim: Sim, from: string, to: string): string | null {
  if (from === to || clanState(sim, to)?.leader == null) return 'INVALID_VALUE';
  if (clanWarOf(sim, from) !== undefined || clanWarOf(sim, to) !== undefined) return 'CLAN_AT_WAR';
  if (allyClan(sim, from) === to || truced(sim, from, to)) return 'CLAN_TRUCE';
  if (tieOf(sim, from, to) > CLANWAR.hostile) return 'CLAN_NOT_HOSTILE';
  return purseOf(clanState(sim, from)!).coins < CLANWAR.cost ? 'CLAN_PURSE_SHORT' : null;
}

export function declareClanWar(sim: Sim, from: string, to: string): void {
  sink(sim, purseOf(clanState(sim, from)!), CLANWAR.cost);
  (sim.w.clanWars ??= []).push({ a: from, b: to, since: sim.w.month, score: 0, rounds: 0 });
  shift(sim, from, to, -20);
  emit(sim, 'clan_war', from, to);
}

const fit = (sim: Sim, person: Person): boolean => present(person) && sim.age(person) >= ADULT && person.ninja > 0 && person.injuries.every((item) => item.level < 3);

/** 一方出阵的人。受控角色点了头才算上。 */
export function fighters(sim: Sim, war: ClanWar, clan: string): Person[] {
  const best = (id: string, count: number): Person[] => membersOf(sim, id).filter((person) => !sim.isPlayer(person) && fit(sim, person))
    .sort((a, b) => strength(sim, b) - strength(sim, a) || a.id - b.id).slice(0, count);
  const ally = allyClan(sim, clan);
  const me = sim.w.player.id === null ? null : sim.person(sim.w.player.id);
  const joined = war.joined === true && me !== null && me.clan === clan && fit(sim, me) ? [me] : [];
  return [...joined, ...best(clan, CLANWAR.fighters - joined.length), ...(ally === undefined || ally === war.a || ally === war.b ? [] : best(ally, CLANWAR.helpers))];
}

/** 打完收场：赢家分走一半族库、拆掉一级产业。winner 为空是不分胜负。 */
export function endWar(sim: Sim, war: ClanWar, winner: string | null): void {
  sim.w.clanWars = warsOf(sim).filter((item) => item !== war);
  (sim.w.clanTruces ??= {})[tieKey(war.a, war.b)] = sim.w.month + CLANWAR.truce;
  shift(sim, war.a, war.b, 20);
  if (winner !== null) {
    const lost = clanState(sim, winner === war.a ? war.b : war.a)!;
    move(purseOf(lost), purseOf(clanState(sim, winner)!), Math.floor(purseOf(lost).coins / 2));
    const target = [...industriesOf(lost)].sort((a, b) => b.level - a.level)[0];
    if (target !== undefined) {
      target.level -= 1;
      target.staff = target.staff.slice(0, target.level);
      lost.industries = industriesOf(lost).filter((item) => item.level > 0);
    }
  }
  emit(sim, 'clan_peace', winner ?? war.a, winner === war.b ? war.a : war.b, { won: winner !== null });
}

function clash(sim: Sim, war: ClanWar): void {
  const [ours, theirs] = [fighters(sim, war, war.a), fighters(sim, war, war.b)];
  const total = (side: Person[]): number => side.reduce((sum, person) => sum + strength(sim, person), 0);
  const [a, b] = [total(ours), total(theirs)];
  const won = sim.chance('clanwar', a + b === 0 ? 5000 : clamp(Math.floor((a * 10000) / (a + b)), 1000, 9000));
  const [winners, losers] = won ? [ours, theirs] : [theirs, ours];
  const [winner, loser] = won ? [war.a, war.b] : [war.b, war.a];
  war.score += won ? 1 : -1;
  war.rounds += 1;
  for (const person of winners) if (person.clan === winner) addMerit(sim, person, CLANWAR.merit);
  if (losers.length > 0 && sim.chance('clanwar', CLANWAR.injuryBP)) {
    const hurt = sim.pick('clanwar', losers);
    addInjury(sim, hurt, { area: sim.pick('clanwar', ['head', 'torso', 'arm', 'leg'] as const), level: 1 + sim.int('clanwar', 2), months: 4 + sim.int('clanwar', 5) });
    sim.strain(hurt, 100);
  }
  move(purseOf(clanState(sim, loser)!), purseOf(clanState(sim, winner)!), CLANWAR.spoils);
  emit(sim, 'clan_clash', winner, loser);
  if (Math.abs(war.score) >= CLANWAR.lead || war.rounds >= CLANWAR.rounds) endWar(sim, war, war.score === 0 ? null : war.score > 0 ? war.a : war.b);
}

export function suePeace(sim: Sim, clan: string): void {
  const war = clanWarOf(sim, clan)!;
  const other = war.a === clan ? war.b : war.a;
  move(purseOf(clanState(sim, clan)!), purseOf(clanState(sim, other)!), CLANWAR.tribute);
  endWar(sim, war, null);
}

export const peaceProblem = (sim: Sim, actor: Person): string | null => {
  if (clanRank(sim, actor) !== 'leader') return 'CLAN_NOT_LEADER';
  if (clanWarOf(sim, actor.clan!) === undefined) return 'CLAN_NO_WAR';
  return purseOf(clanState(sim, actor.clan!)!).coins < CLANWAR.tribute ? 'CLAN_PURSE_SHORT' : null;
};

/** 旁人族长一年看一次结盟和开战。 */
function policy(sim: Sim, state: ClanState): void {
  const leader = state.leader === null ? null : sim.person(state.leader);
  if (leader === null || sim.isPlayer(leader)) return;
  for (const other of sim.w.clans) {
    const chief = other.leader === null ? null : sim.person(other.leader);
    if (other === state || chief === null) continue;
    const tie = tieOf(sim, state.id, other.id);
    if (tie >= CLANWAR.npcAlly && !sim.isPlayer(chief) && clanAllyProblem(sim, state.id, other.id) === null) formPact(sim, state.id, other.id);
    else if (tie <= CLANWAR.npcHostile && leader.temper.ambition >= 6000 && clanWarProblem(sim, state.id, other.id) === null
      && sim.chance('clanwar', CLANWAR.npcBP)) declareClanWar(sim, state.id, other.id);
  }
}

export function clanWarMonth(sim: Sim): void {
  for (const war of [...warsOf(sim)]) {
    if (membersOf(sim, war.a).length === 0 || membersOf(sim, war.b).length === 0) endWar(sim, war, null);
    else if (sim.w.month > war.since && (sim.w.month - war.since) % CLANWAR.every === 0) clash(sim, war);
  }
  // 盟约在一方没了族长、或两族闹翻时作废。
  for (const pact of [...(sim.w.clanAllies ?? [])]) {
    if (tieOf(sim, pact.a, pact.b) < 0 || membersOf(sim, pact.a).length === 0 || membersOf(sim, pact.b).length === 0) endClanPact(sim, pact.a);
  }
  if (sim.w.month % 12 === 9) for (const state of sim.w.clans) policy(sim, state);
}
