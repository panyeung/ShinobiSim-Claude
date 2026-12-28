/** 族中地位：族功、长老会、客卿、族长之争。见 docs/CLAN.md。 */
import { hasBody } from './clan-art';
import { COMBAT_SKILLS, type ClanState, type Person, type World } from '../types';
import { ADULT, masteryBP, present, type Sim } from '../sim';
import { clamp } from '../util';
import { branchOf, takeOver } from './branch';
import { bodyReady } from './grade';
import { NINJA, ninjaRankFor } from './ninja';
import { power } from './supernatural';

export const CLAN = {
  /** 族功到这个数且是中忍，算骨干。 */
  core: 100,
  /** 够这个数的成年人才进长老推举。 */
  elder: 250,
  seats: 3,
  /** 长老少于这个数又没人够格时，按年资补人。 */
  quorum: 2,
  /** 推举看族功最高的几人。 */
  shortlist: 5,
  backed: 100,
  contractMerit: 3,
  contractLeast: 5,
  teachMerit: 10,
  graduateMerit: 20,
  /** 旁人每年按忍阶记的族功。 */
  yearly: 8,
  cooldown: 12,
  forceCooldown: 60,
  challengeLoss: 30,
  forceLoss: 150,
  forceRenown: 40,
  contestMonths: 6,
  /** 长老对挑头的人比对族长多信这么多，算族长失了他这一票。 */
  sour: 500,
  ambition: 6000,
  npcChallengeBP: 1500,
  npcForceBP: 2000,
  npcGuestBP: 1500,
  guests: 3,
} as const;

export type Rank = 'leader' | 'elder' | 'core' | 'member';

export const clanState = (sim: Sim, clan: string): ClanState | undefined => sim.w.clans.find((item) => item.id === clan);
export const guestOf = (sim: Sim, id: number): string | undefined => sim.w.guests?.find((item) => item.person === id)?.clan;
/** 此人在哪一族里论地位：本族，或投靠的那一族。 */
export const houseOf = (sim: Sim, person: Person): string | null => person.clan ?? guestOf(sim, person.id) ?? null;
export const meritOf = (sim: Sim, id: number): number => sim.w.clanMerit?.[String(id)] ?? 0;
export const eldersOf = (sim: Sim, clan: string): number[] => clanState(sim, clan)?.elders ?? [];
export const membersOf = (sim: Sim, clan: string): Person[] => sim.living.filter((person) => houseOf(sim, person) === clan);

export function clanRank(sim: Sim, person: Person): Rank | null {
  const clan = houseOf(sim, person);
  if (clan === null) return null;
  if (clanState(sim, clan)?.leader === person.id) return 'leader';
  if (eldersOf(sim, clan).includes(person.id)) return 'elder';
  return meritOf(sim, person.id) >= CLAN.core && person.ninja >= NINJA.chunin ? 'core' : 'member';
}

/** 记族功。没有家族也没投靠的人不记。 */
export function addMerit(sim: Sim, person: Person, amount: number): void {
  if (houseOf(sim, person) === null || person.died !== null) return;
  (sim.w.clanMerit ??= {})[String(person.id)] = Math.max(0, meritOf(sim, person.id) + amount);
}

/** 同族的后辈受了指点，指点的人记一笔。 */
export function teachingMerit(sim: Sim, mentor: Person, pupil: Person, amount: number = CLAN.teachMerit): void {
  const clan = houseOf(sim, mentor);
  if (clan !== null && houseOf(sim, pupil) === clan) addMerit(sim, mentor, amount);
}

/** 骨干以上可以带本族的后辈。 */
export function seniorTo(sim: Sim, mentor: Person, pupil: Person): boolean {
  const clan = houseOf(sim, mentor);
  return clan !== null && houseOf(sim, pupil) === clan && sim.age(pupil) < ADULT && clanRank(sim, mentor) !== 'member';
}

const adultOf = (sim: Sim, person: Person): boolean => person.died === null && person.captive === null && sim.age(person) >= ADULT;
const qualified = (sim: Sim, person: Person): boolean => adultOf(sim, person) && person.ninja >= NINJA.chunin && meritOf(sim, person.id) >= CLAN.elder;

const emit = (sim: Sim, type: string, who: number[], data: Record<string, string | boolean>): void => {
  sim.emit(type, who, data, who.some((id) => sim.isPlayer(sim.person(id))) ? 3 : 1);
};

function seat(sim: Sim, state: ClanState, person: Person): void {
  state.elders = [...(state.elders ?? []), person.id];
  delete state.backed;
  emit(sim, 'clan_elder', [person.id], { clan: state.id });
}

export function unseat(state: ClanState, id: number): void {
  state.elders = (state.elders ?? []).filter((elder) => elder !== id);
}

/** 有空位就推举：族功靠前的几人里，看族功、族长的信任、名声和长老的力荐。 */
function fill(sim: Sim, state: ClanState): void {
  if ((state.elders?.length ?? 0) >= CLAN.seats) return;
  const free = membersOf(sim, state.id).filter((person) => person.id !== state.leader && !state.elders?.includes(person.id) && adultOf(sim, person));
  const score = (person: Person): number => meritOf(sim, person.id) + person.renown / 5
    + (state.leader === null ? 0 : sim.relation(state.leader, person.id).trust / 50) + (state.backed === person.id ? CLAN.backed : 0);
  const listed = free.filter((person) => qualified(sim, person)).sort((a, b) => meritOf(sim, b.id) - meritOf(sim, a.id) || a.id - b.id).slice(0, CLAN.shortlist);
  let pick = listed.sort((a, b) => score(b) - score(a) || a.id - b.id)[0];
  if (pick === undefined && (state.elders?.length ?? 0) < CLAN.quorum) {
    pick = free.filter((person) => person.clan === state.id && !sim.isPlayer(person))
      .sort((a, b) => b.ninja - a.ninja || a.born - b.born || a.id - b.id)[0];
  }
  if (pick !== undefined) seat(sim, state, pick);
}

/** 比试的斤两：忍阶之外看属性、最拿手的战技和外力。 */
export const strength = (sim: Sim, person: Person): number =>
  power(sim, person) + Math.floor((person.attr.str + person.attr.agi + person.attr.foc) / 6)
  + masteryBP(Math.max(...COMBAT_SKILLS.map((skill) => person.skills[skill]))) + person.ninja * 500;

export const odds = (sim: Sim, mine: Person, theirs: Person): number =>
  clamp(5000 + Math.floor((strength(sim, mine) - strength(sim, theirs)) / 2), 1000, 9000);

const sour = (sim: Sim, from: number, to: number, rivalry: number): void => sim.relate(from, to, { rivalry, trust: -500 });
const cooling = (sim: Sim, id: number): boolean => (sim.w.clanCooldown?.[String(id)] ?? -1) > sim.w.month;
const cool = (sim: Sim, id: number, months: number): void => void ((sim.w.clanCooldown ??= {})[String(id)] = sim.w.month + months);
const together = (a: Person, b: Person): boolean => present(a) && present(b) && a.loc === b.loc;

export function challengeProblem(sim: Sim, actor: Person, target: Person | undefined): string | null {
  const rank = clanRank(sim, actor);
  if (rank === null) return 'CLAN_NONE';
  if (rank !== 'core') return rank === 'member' ? 'CLAN_RANK' : 'CLAN_SEATED';
  if (sim.age(actor) < ADULT) return 'TOO_YOUNG';
  if (target === undefined || target.died !== null || !eldersOf(sim, houseOf(sim, actor)!).includes(target.id)) return 'CLAN_NOT_ELDER';
  if (!together(actor, target)) return 'PARTNER_UNAVAILABLE';
  return cooling(sim, actor.id) ? 'CLAN_COOLDOWN' : null;
}

export function challengeElder(sim: Sim, actor: Person, target: Person): void {
  const state = clanState(sim, houseOf(sim, actor)!)!;
  const won = sim.chance('clanrank', odds(sim, actor, target));
  cool(sim, actor.id, CLAN.cooldown);
  if (won) {
    unseat(state, target.id);
    state.elders = [...(state.elders ?? []), actor.id];
    sour(sim, target.id, actor.id, 2000);
  } else {
    addMerit(sim, actor, -CLAN.challengeLoss);
    sour(sim, actor.id, target.id, 1000);
  }
  emit(sim, 'clan_challenge', [actor.id, target.id], { clan: state.id, won });
}

/** 别的长老多半更信挑头的人，族长就算失了人心。 */
export function unpopular(sim: Sim, state: ClanState, actor: number): boolean {
  if (state.leader === null) return false;
  const others = (state.elders ?? []).filter((id) => id !== actor);
  const lost = others.filter((id) => sim.relation(id, actor).trust >= sim.relation(id, state.leader!).trust + CLAN.sour);
  return others.length > 0 && lost.length * 2 > others.length;
}

/** 能争族长的人：长老或支系家督。 */
export function contender(sim: Sim, person: Person, clan: string): boolean {
  if (person.clan !== clan || !adultOf(sim, person) || clanState(sim, clan)?.leader === person.id) return false;
  return eldersOf(sim, clan).includes(person.id) || branchOf(sim, person)?.head === person.id;
}

export function forceProblem(sim: Sim, actor: Person): string | null {
  const clan = actor.clan;
  if (clan === null) return 'CLAN_NONE';
  const state = clanState(sim, clan)!;
  if (!contender(sim, actor, clan)) return 'CLAN_NOT_CONTENDER';
  if (state.leader === null || !unpopular(sim, state, actor.id)) return 'CLAN_LEADER_HELD';
  if (!together(actor, sim.person(state.leader))) return 'PARTNER_UNAVAILABLE';
  return cooling(sim, actor.id) ? 'CLAN_COOLDOWN' : null;
}

function install(sim: Sim, state: ClanState, person: Person): void {
  const branch = branchOf(sim, person);
  unseat(state, person.id);
  delete state.contest;
  if (branch?.head === person.id) return takeOver(sim, branch);
  person.branch = null;
  state.leader = person.id;
  state.vacant = 0;
  emit(sim, 'clan_leader', [person.id], { clan: state.id });
}

export function forceLeader(sim: Sim, actor: Person): void {
  const state = clanState(sim, actor.clan!)!;
  const leader = sim.person(state.leader!);
  const won = sim.chance('clanrank', odds(sim, actor, leader));
  cool(sim, actor.id, CLAN.forceCooldown);
  emit(sim, 'clan_forced', [actor.id, leader.id], { clan: state.id, won });
  if (won) {
    for (const id of state.elders ?? []) if (id !== actor.id && sim.relation(id, leader.id).trust >= 2000) sour(sim, id, actor.id, 1500);
    sour(sim, leader.id, actor.id, 5000);
    sim.fame(actor, -CLAN.forceRenown);
    install(sim, state, actor);
  } else {
    unseat(state, actor.id);
    addMerit(sim, actor, -CLAN.forceLoss);
    sim.fame(actor, -CLAN.forceRenown);
    sour(sim, leader.id, actor.id, 3000);
  }
}

/** 旁人里想争的：有野心的长老，名声不输代行者的支系家督。 */
function npcContenders(sim: Sim, state: ClanState): Person[] {
  const leader = sim.person(state.leader!);
  return membersOf(sim, state.id).filter((person) => !sim.isPlayer(person) && contender(sim, person, state.id)
    && (branchOf(sim, person)?.head === person.id ? person.renown >= leader.renown : person.temper.ambition >= CLAN.ambition));
}

/** 族长换代时，继承人先接任；有人要争就由长老会在半年后推举。 */
export function openContest(sim: Sim, state: ClanState): void {
  if (state.leader === null) return;
  if (sim.w.council.motion?.kind === 'claim' && sim.w.council.motion.clan === state.id) return;
  if (sim.w.branches.some((item) => item.clan === state.id && item.claim !== null)) return;
  const me = sim.w.player.id === null ? null : sim.person(sim.w.player.id);
  const stake = me !== null && me.died === null && me.clan === state.id
    && (contender(sim, me, state.id) || (me.id === state.leader && npcContenders(sim, state).length > 0));
  if (!stake && npcContenders(sim, state).length === 0) return;
  state.contest = { until: sim.w.month + CLAN.contestMonths };
  emit(sim, 'clan_contest', stake && me.id !== state.leader ? [state.leader, me.id] : [state.leader], { clan: state.id });
}

/** 眼下要争族长的人，代行者在先。 */
export function candidates(sim: Sim, state: ClanState): Person[] {
  if (state.leader === null) return [];
  const me = sim.w.player.id === null ? null : sim.person(sim.w.player.id);
  const stood = state.contest?.stand === true && me !== null && contender(sim, me, state.id) ? [me] : [];
  return [sim.person(state.leader), ...npcContenders(sim, state), ...stood];
}

function settle(sim: Sim, state: ClanState): void {
  const listed = candidates(sim, state);
  const picked = state.contest?.vote;
  delete state.contest;
  if (listed.length < 2) return;
  const player = sim.w.player.id;
  const elders = (state.elders ?? []).filter((id) => !listed.some((person) => person.id === id));
  const voters = elders.length > 0 ? elders : membersOf(sim, state.id).filter((person) => adultOf(sim, person) && !listed.includes(person)).map((person) => person.id);
  const tally = new Map<number, number>(listed.map((person) => [person.id, 1]));
  for (const voter of voters) {
    const score = (person: Person): number => sim.relation(voter, person.id).trust / 100 + person.renown / 5
      + meritOf(sim, person.id) / 10 + (person.id === state.leader ? 40 : 0);
    const own = voter === player && listed.some((person) => person.id === picked) ? picked! : null;
    const choice = own ?? [...listed].sort((a, b) => score(b) - score(a))[0].id;
    tally.set(choice, tally.get(choice)! + 1);
  }
  // 票数相同时代行者留任。
  const winner = [...listed].sort((a, b) => tally.get(b.id)! - tally.get(a.id)!)[0];
  const old = state.leader!;
  emit(sim, 'clan_vote', [winner.id, ...(winner.id === old ? [] : [old])], { clan: state.id, kept: winner.id === old });
  if (winner.id === old) return;
  sour(sim, old, winner.id, 2000);
  install(sim, state, winner);
}

export function guestProblem(sim: Sim, actor: Person, clan: string): string | null {
  const state = clanState(sim, clan);
  if (state === undefined) return 'INVALID_VALUE';
  if (actor.clan !== null || guestOf(sim, actor.id) !== undefined) return 'CLAN_HAS_HOUSE';
  if (sim.age(actor) < ADULT) return 'TOO_YOUNG';
  if (sim.w.rogues?.some((item) => item.person === actor.id)) return 'WANTED_HERE';
  if (state.leader === null) return 'CLAN_NO_LEADER';
  return sim.relation(state.leader, actor.id).trust < 0 ? 'CLAN_DECLINED' : null;
}

export function joinAsGuest(sim: Sim, actor: Person, clan: string): void {
  (sim.w.guests ??= []).push({ person: actor.id, clan });
  emit(sim, 'clan_guest', [actor.id], { clan });
}

export function leaveGuest(sim: Sim, actor: Person): void {
  const state = clanState(sim, guestOf(sim, actor.id)!)!;
  unseat(state, actor.id);
  sim.w.guests = sim.w.guests!.filter((item) => item.person !== actor.id);
  delete sim.w.clanMerit?.[String(actor.id)];
}

/** 一族的秘传：自带家族是专属的招，自立的家族是立家时定下的那一招。 */
const artOf = (sim: Sim, clan: string) => {
  const id = sim.c.clans.find((item) => item.id === clan)?.technique;
  return sim.c.techniques.find((item) => item.id === id);
};

/** 骨干以上不必等火候全到，练到一半就可以请授本族秘传。 */
export function artProblem(sim: Sim, actor: Person): string | null {
  if (actor.clan === null) return 'CLAN_NONE';
  if (clanRank(sim, actor) === 'member') return 'CLAN_RANK';
  const art = artOf(sim, actor.clan);
  if (art === undefined || actor.techniques.includes(art.id)) return 'CLAN_ART_KNOWN';
  if (actor.skills[art.skill] * 2 < art.minXp) return 'CLAN_ART_EARLY';
  if (!hasBody(sim, actor, art)) return 'CLANART_BODY';
  return bodyReady(actor, art) ? null : 'CLAN_ART_EARLY';
}

export function teachArt(sim: Sim, actor: Person): void {
  const art = artOf(sim, actor.clan!)!;
  actor.techniques.push(art.id);
  sim.emit('technique_learned', [actor.id], { technique: art.id, from: null }, sim.isPlayer(actor) ? 2 : 1);
}

/** 开局与旧存档：按忍阶、名声和年资坐满长老席，各人按眼下的资历记一笔族功。 */
export function seatElders(world: World): void {
  const merit: Record<string, number> = { ...world.clanMerit };
  const adults = world.people.filter((person) => person.died === null && person.clan !== null && world.month - person.born >= ADULT);
  const rank = new Map(adults.map((person) => [person.id, ninjaRankFor(person, world.month - person.born)]));
  for (const person of adults) merit[String(person.id)] ??= rank.get(person.id)! * 30 + Math.min(100, Math.max(0, Math.floor(person.renown / 2)));
  for (const state of world.clans) {
    if (state.elders !== undefined) continue;
    state.elders = adults.filter((person) => person.clan === state.id && person.id !== state.leader)
      .sort((a, b) => rank.get(b.id)! - rank.get(a.id)! || b.renown - a.renown || a.born - b.born || a.id - b.id).slice(0, CLAN.seats).map((person) => person.id);
    for (const id of state.elders) merit[String(id)] = Math.max(merit[String(id)], CLAN.elder);
  }
  world.clanMerit = merit;
}

function yearly(sim: Sim): void {
  for (const person of sim.living) {
    if (!sim.isPlayer(person) && sim.age(person) >= ADULT && person.captive === null) addMerit(sim, person, person.ninja * CLAN.yearly);
  }
  for (const state of sim.w.clans) {
    if (state.contest !== undefined || state.leader === null) continue;
    const members = membersOf(sim, state.id);
    const rebel = members.find((person) => !sim.isPlayer(person) && person.temper.ambition >= CLAN.ambition && forceProblem(sim, person) === null);
    if (rebel !== undefined && sim.chance('clanrank', CLAN.npcForceBP)) {
      forceLeader(sim, rebel);
      continue;
    }
    // 旁人只挑战旁人的席位。
    for (const person of members) {
      if (sim.isPlayer(person) || person.temper.ambition < CLAN.ambition) continue;
      const target = (state.elders ?? []).map((id) => sim.person(id))
        .filter((elder) => !sim.isPlayer(elder) && challengeProblem(sim, person, elder) === null)
        .sort((a, b) => strength(sim, a) - strength(sim, b))[0];
      if (target === undefined || (state.elders?.length ?? 0) < CLAN.seats || !sim.chance('clanrank', CLAN.npcChallengeBP)) continue;
      challengeElder(sim, person, target);
      break;
    }
  }
  // 有本事又没有家族的人，偶尔来投靠。
  for (const person of sim.living) {
    if (sim.isPlayer(person) || person.clan !== null || person.ninja < NINJA.chunin || !present(person)) continue;
    const state = sim.w.clans.find((item) => sim.settlement(sim.c.get('clans', item.id).home).province === person.loc);
    if (state === undefined || (sim.w.guests ?? []).filter((item) => item.clan === state.id).length >= CLAN.guests) continue;
    if (guestProblem(sim, person, state.id) === null && sim.chance('clanrank', CLAN.npcGuestBP)) joinAsGuest(sim, person, state.id);
  }
}

export function clanMonth(sim: Sim): void {
  const { w } = sim;
  // 成婚入族的客卿转为本族人，身故的除名。
  if (w.guests !== undefined) w.guests = w.guests.filter((item) => {
    const person = sim.person(item.person);
    return person.died === null && person.clan === null;
  });
  for (const state of w.clans) {
    if (state.elders === undefined) continue;
    state.elders = state.elders.filter((id) => {
      const person = sim.person(id);
      return person.died === null && houseOf(sim, person) === state.id && id !== state.leader;
    });
    if (state.leader === null) delete state.contest;
    else if (state.contest !== undefined && w.month >= state.contest.until) settle(sim, state);
    if (state.contest === undefined) fill(sim, state);
  }
  if (w.month % 12 === 6) yearly(sim);
}
