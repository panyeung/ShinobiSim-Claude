/** 家族分家：支系挂在本族之下，族名、血脉、秘传不变，自有家督与本家地。见 docs/BRANCHES.md。 */
import type { Branch, Motion, Person } from '../types';
import { ADULT, type Sim } from '../sim';
import { clamp } from '../util';
import { heirsOf } from './death';
import { childrenOf, partnerOf } from './family';

export const BRANCH = {
  /** 每族最多几支，玩家与旁人一样。 */
  perClan: 2,
  /** 全世界满这个数之后，旁人不再分家；玩家不受此限。 */
  npcWorld: 6,
  npcClan: 22,
  npcMinAge: 300,
  npcMaxAge: 600,
  npcFollowers: 4,
  ambition: 6000,
  grudge: 2000,
  chanceBP: 2500,
  playerClan: 16,
  playerAge: 300,
  playerFollowers: 3,
  cost: 30,
  /** 族长对分出去的人信任到这个数，算和分。 */
  amicableTrust: 2000,
  /** 邀人入支时，对方要信任家督到这个数。子女不论。 */
  inviteTrust: 2000,
  /** 支系家督的名声高出宗家继承人这么多，族长空缺时入主宗家。 */
  takeoverMargin: 100,
  claimMonths: 6,
  peopleMark: 12,
  /** 人丁里要有这么多是分家以后生的，才算兴旺。 */
  peopleBorn: 4,
  markRenown: 60,
} as const;

export const COUNCIL = {
  /** 两件族议至少隔这么久。 */
  gap: 120,
  months: 6,
  /** 劝住或留住之后，本族这么久内不再提分家、归宗。 */
  calm: 60,
  /** 受控角色能说上话的家族，人少一些也会有人提分家。 */
  playerClan: 20,
  /** 支系立了这么久、在世不到这么多人时，家督可能想归宗。 */
  returnAge: 60,
  returnSize: 4,
  returnBP: 1000,
  /** 不过问时对方真走的可能；否则念头就此放下。 */
  stayBP: 5000,
  vouch: 20,
} as const;

export const branchOf = (sim: Sim, person: Person): Branch | undefined => (person.branch === null ? undefined : sim.w.branches.find((item) => item.id === person.branch));
export const branchesOf = (sim: Sim, clan: string): Branch[] => sim.w.branches.filter((item) => item.clan === clan);
export const membersOf = (sim: Sim, branch: Branch): Person[] => sim.living.filter((person) => person.branch === branch.id);

const leaderOf = (sim: Sim, clan: string): number | null => sim.w.clans.find((item) => item.id === clan)?.leader ?? null;
const eldest = (people: readonly Person[]): Person | undefined => [...people].sort((a, b) => a.born - b.born || a.id - b.id)[0];

/** 宗家里能当族长的人：本族在世、成年、没有分出去。 */
export const mainLine = (sim: Sim, clan: string): Person[] =>
  sim.living.filter((person) => person.clan === clan && person.branch === null && sim.age(person) >= ADULT);

/** 宗家的继承人：前任的继承人中仍在宗家者，没有则宗家里最年长的。 */
export function mainHeir(sim: Sim, clan: string, last: number | null): Person | undefined {
  const members = mainLine(sim, clan).filter((person) => person.id !== last);
  return (last === null ? undefined : heirsOf(sim, last).find((person) => members.includes(person))) ?? eldest(members);
}

/** 名声够得上入主宗家的支系家督，名声最高者在先。heir 为空时不论名声。 */
export function rivals(sim: Sim, clan: string, heir: Person | undefined): { branch: Branch; head: Person }[] {
  return branchesOf(sim, clan).map((branch) => ({ branch, head: sim.person(branch.head) }))
    .filter(({ head }) => head.died === null && head.captive === null && sim.age(head) >= ADULT && (heir === undefined || head.renown >= heir.renown + BRANCH.takeoverMargin))
    .sort((a, b) => b.head.renown - a.head.renown || a.head.born - b.head.born || a.head.id - b.head.id);
}

function descendants(sim: Sim, id: number): Set<number> {
  const found = new Set<number>();
  let layer = [id];
  while (layer.length > 0) {
    layer = layer.flatMap((item) => childrenOf(sim, item).map((child) => child.id)).filter((child) => !found.has(child));
    for (const child of layer) found.add(child);
  }
  return found;
}

/**
 * 跟着分出去的人：本人、后代，以及这些人的同族伴侣。已经分出去的和现任族长不动。
 * 宗家继承人总是留下，宗家因此不会被一房带空。旁人分家时，受控角色和伴侣、后代也不会被带走。
 */
export function followers(sim: Sim, founder: Person): Person[] {
  const player = sim.w.player.id;
  const leader = leaderOf(sim, founder.clan!);
  const stays = new Set<number | null>([leader, mainHeir(sim, founder.clan!, leader)?.id ?? null]);
  if (founder.id !== player && player !== null) for (const id of [player, partnerOf(sim, player), ...descendants(sim, player)]) stays.add(id);
  const free = (id: number): boolean => {
    const person = sim.person(id);
    return person.died === null && person.clan === founder.clan && person.branch === null && !stays.has(id);
  };
  const out = new Set<number>([founder.id]);
  for (const id of [founder.id, ...descendants(sim, founder.id)]) {
    if (id !== founder.id && !free(id)) continue;
    out.add(id);
    const partner = partnerOf(sim, id);
    if (partner !== null && free(partner)) out.add(partner);
  }
  return [...out].sort((a, b) => a - b).map((id) => sim.person(id));
}

export function foundProblem(sim: Sim, actor: Person): string | null {
  if (actor.clan === null) return 'BRANCH_NO_CLAN';
  if (leaderOf(sim, actor.clan) === actor.id) return 'BRANCH_LEADER';
  if (actor.branch !== null) return 'BRANCH_ALREADY';
  if (sim.age(actor) < BRANCH.playerAge) return 'BRANCH_TOO_YOUNG';
  if (sim.living.filter((person) => person.clan === actor.clan).length < BRANCH.playerClan) return 'BRANCH_CLAN_SMALL';
  if (branchesOf(sim, actor.clan).length >= BRANCH.perClan) return 'BRANCH_CLAN_FULL';
  if (followers(sim, actor).length < BRANCH.playerFollowers) return 'BRANCH_FOLLOWERS';
  if (sim.mainSettlement(actor.loc) === undefined) return 'BRANCH_NO_TOWN';
  return actor.coins < BRANCH.cost ? 'INSUFFICIENT_COINS' : null;
}

/** 立起一支。族长信任分出去的人是和分，否则两边结怨。 */
export function found(sim: Sim, founder: Person, blessed = false): Branch {
  const clan = founder.clan!;
  const seat = sim.mainSettlement(founder.loc) ?? sim.settlement(sim.c.get('clans', clan).home);
  const members = followers(sim, founder);
  let name = `${sim.c.get('clans', clan).name}${seat.name}支`;
  while (sim.w.branches.some((item) => item.name === name)) name = `${name.slice(0, -1)}别支`;
  const branch: Branch = { id: sim.nextId('b'), clan, name, founder: founder.id, head: founder.id, seat: seat.id, founded: sim.w.month, marks: [], claim: null };
  sim.w.branches.push(branch);
  for (const person of members) person.branch = branch.id;
  const leader = leaderOf(sim, clan);
  const amicable = blessed || leader === null || sim.relation(leader, founder.id).trust >= BRANCH.amicableTrust;
  if (leader !== null) {
    sim.relate(leader, founder.id, amicable ? { affection: 500, obligation: 500 } : { rivalry: 1500, trust: -500 });
    sim.relate(founder.id, leader, amicable ? { affection: 500, obligation: 500 } : { rivalry: 1000, trust: -500 });
  }
  sim.emit('branch_founded', leader === null ? [founder.id] : [founder.id, leader], { name, amicable }, members.some((person) => sim.isPlayer(person)) ? 3 : 2);
  return branch;
}

export function inviteProblem(sim: Sim, actor: Person, target: Person | undefined): string | null {
  const branch = branchOf(sim, actor);
  if (branch === undefined || branch.head !== actor.id) return 'BRANCH_NOT_HEAD';
  if (target === undefined || target.died !== null || target.clan !== branch.clan || target.branch !== null || sim.age(target) < ADULT || leaderOf(sim, branch.clan) === target.id) return 'BRANCH_INVITE_INVALID';
  const kin = childrenOf(sim, actor.id).includes(target);
  return kin || sim.relation(target.id, actor.id).trust >= BRANCH.inviteTrust ? null : 'BRANCH_INVITE_DECLINED';
}

/** 一个人入支，同族的伴侣与未成年子女随行。 */
export function join(sim: Sim, branch: Branch, target: Person): void {
  const partner = partnerOf(sim, target.id);
  const along = [...(partner === null ? [] : [sim.person(partner)]), ...childrenOf(sim, target.id).filter((child) => sim.age(child) < ADULT)];
  const leader = leaderOf(sim, branch.clan);
  for (const person of [target, ...along]) {
    if (person.died === null && person.clan === branch.clan && person.branch === null && person.id !== leader) person.branch = branch.id;
  }
  sim.emit('branch_joined', [target.id, branch.head], { name: branch.name }, sim.isPlayer(target) || sim.isPlayer(sim.person(branch.head)) ? 3 : 1);
}

/** 整支归宗：人回到宗家，名声、钱、文物与恩怨都留在各人身上。 */
export function merge(sim: Sim, branch: Branch, reason: 'takeover' | 'dissolved' | 'extinct'): void {
  for (const person of sim.w.people) if (person.branch === branch.id) person.branch = null;
  sim.w.branches = sim.w.branches.filter((item) => item.id !== branch.id);
  const head = sim.person(branch.head);
  sim.emit('branch_merged', head.died === null ? [head.id] : [], { name: branch.name, reason }, 2);
}

/** 支系家督坐上族长之位，整支归宗。 */
export function takeOver(sim: Sim, branch: Branch): void {
  const state = sim.w.clans.find((item) => item.id === branch.clan)!;
  const head = branch.head;
  merge(sim, branch, 'takeover');
  state.leader = head;
  state.vacant = 0;
  sim.emit('clan_leader', [head], { clan: state.id }, 2);
}

/** 换了受控角色时，指定的继承人（或退隐时当场选定的人）先接家督之位。 */
export function passHeadship(sim: Sim, previous: number | null, next: Person | null, reason: 'death' | 'retire'): void {
  if (previous === null || next === null) return;
  const branch = sim.w.branches.find((item) => item.head === previous);
  if (branch === undefined || next.clan !== branch.clan || leaderOf(sim, branch.clan) === next.id) return;
  if (reason === 'death' && sim.w.player.heir !== next.id) return;
  next.branch = branch.id;
  branch.head = next.id;
  branch.claim = null;
  sim.emit('branch_head', [next.id], { name: branch.name }, 3);
}

/** 家督不在了按继承顺序换人；没有成年人的支系归宗。 */
function succeed(sim: Sim): void {
  for (const branch of [...sim.w.branches]) {
    if (branch.claim !== null && branch.claim < sim.w.month) branch.claim = null;
    const members = membersOf(sim, branch);
    const adults = members.filter((person) => sim.age(person) >= ADULT);
    if (adults.length === 0) {
      merge(sim, branch, 'extinct');
      continue;
    }
    if (members.some((person) => person.id === branch.head)) continue;
    const next = heirsOf(sim, branch.head).find((person) => adults.includes(person)) ?? eldest(adults)!;
    branch.head = next.id;
    branch.claim = null;
    sim.emit('branch_head', [next.id], { name: branch.name }, sim.isPlayer(next) ? 3 : 2);
  }
}

/** 家业：人丁兴旺与三代同堂，各记一次。 */
function marks(sim: Sim): void {
  for (const branch of sim.w.branches) {
    const members = membersOf(sim, branch);
    const ids = new Set(members.map((person) => person.id));
    const done = (mark: Branch['marks'][number], met: boolean): void => {
      if (!met || branch.marks.includes(mark)) return;
      branch.marks.push(mark);
      sim.fame(sim.person(branch.head), BRANCH.markRenown);
      sim.emit('branch_mark', [branch.head], { name: branch.name, mark }, sim.isPlayer(sim.person(branch.head)) ? 3 : 2);
    };
    // 两样都要分家以后挣来的，带过去的人不算。
    const born = members.filter((person) => person.born > branch.founded);
    done('people', members.length >= BRANCH.peopleMark && born.length >= BRANCH.peopleBorn);
    done('generations', born.some((person) => person.parents.some((id) => ids.has(id) && sim.person(id).parents.some((grand) => ids.has(grand)))));
  }
}

/** 受控角色在这个家族里能说上话：成年、没被俘，眼下没有别的族议，离上一件也够久。 */
export function hasSay(sim: Sim, clan: string): Person | null {
  const { player, council } = sim.w;
  if (player.id === null || council.motion !== null || sim.w.month < council.after) return null;
  const me = sim.person(player.id);
  return me.died === null && me.captive === null && me.clan === clan && sim.age(me) >= ADULT ? me : null;
}

/** 摆出一件族议，推进会停下来等答复。 */
export function propose(sim: Sim, me: Person, kind: Motion['kind'], clan: string, person: number, branch: string | null): void {
  sim.w.council = { motion: { kind, clan, person, player: me.id, branch, expires: sim.w.month + COUNCIL.months, stand: null }, after: sim.w.month + COUNCIL.gap };
  sim.emit('branch_council', [person, me.id], { kind, leader: leaderOf(sim, clan) === me.id, clan, name: sim.w.branches.find((item) => item.id === branch)?.name ?? '' }, 3);
}

export type CouncilRole = 'leader' | 'heir' | 'member';
/** 受控角色在这件族议里的身份。争宗家时代行族长的是宗家继承人。 */
export const councilRole = (sim: Sim, motion: Motion): CouncilRole => (leaderOf(sim, motion.clan) !== motion.player ? 'member' : motion.kind === 'claim' ? 'heir' : 'leader');

export type Choice = 'dissuade' | 'vouch' | 'follow' | 'stay' | 'approve' | 'forbid' | 'agree' | 'keep' | 'yield' | 'contest' | 'backHeir' | 'backHead' | 'neutral';
export function choices(sim: Sim, motion: Motion): Choice[] {
  const role = councilRole(sim, motion);
  if (motion.kind === 'split') return role === 'leader' ? ['approve', 'forbid'] : ['dissuade', 'vouch', 'follow', 'stay'];
  if (motion.kind === 'return') return ['agree', 'keep'];
  if (role === 'heir') return ['yield', 'contest'];
  return motion.stand === null ? ['backHeir', 'backHead', 'neutral'] : [];
}

/** 有成败的选择有几分把握（万分比）；没有成败的为 null。 */
export function odds(sim: Sim, motion: Motion, choice: Choice): number | null {
  const me = sim.person(motion.player);
  const other = sim.person(motion.person);
  // 劝人留下看对方多信你，也看两人名声的高低。
  if (choice === 'dissuade' || choice === 'keep') return clamp(3000 + Math.floor(sim.relation(other.id, me.id).trust / 2) + (me.renown - other.renown) * 10, 1000, 9000);
  if (choice === 'forbid') return clamp(5000 + Math.floor(sim.relation(other.id, me.id).trust / 2), 1000, 9000);
  if (choice !== 'contest') return null;
  // 力争看名声，也看宗家的成年人更信谁。
  const voters = mainLine(sim, motion.clan).filter((person) => person.id !== me.id);
  const lean = voters.reduce((sum, person) => sum + sim.relation(person.id, me.id).trust - sim.relation(person.id, other.id).trust, 0) / Math.max(1, voters.length);
  return clamp(5000 + (me.renown - other.renown) * 20 + Math.floor(lean / 2), 1000, 9000);
}

/** 旁观族人争宗家时，支系家督要高出代行族长多少名声才能入主。 */
export function claimMargin(sim: Sim, motion: Motion, stand: Motion['stand']): number {
  const weight = 50 + Math.floor(sim.person(motion.player).renown / 5);
  return BRANCH.takeoverMargin + (stand === 'backHeir' ? weight : stand === 'backHead' ? -weight : 0);
}

/** 当事人和那一支是否还在原样；变了这件事就不了了之。 */
export function motionMoot(sim: Sim, motion: Motion): boolean {
  const person = sim.person(motion.person);
  if (person.died !== null || person.clan !== motion.clan) return true;
  if (motion.kind === 'split') return person.branch !== null || person.captive !== null || leaderOf(sim, motion.clan) === person.id || branchesOf(sim, motion.clan).length >= BRANCH.perClan;
  const branch = sim.w.branches.find((item) => item.id === motion.branch);
  if (branch === undefined || branch.head !== person.id) return true;
  return motion.kind === 'claim' && (person.captive !== null || leaderOf(sim, motion.clan) === null);
}

const sour = (sim: Sim, from: number, to: number): void => sim.relate(from, to, { rivalry: 1000, trust: -500 });
const warm = (sim: Sim, from: number, to: number): void => sim.relate(from, to, { affection: 500, trust: 500 });

/** 按选定的做法了结族议。调用前由命令或期限保证族议仍然作数。 */
export function answer(sim: Sim, choice: Choice): void {
  const motion = sim.w.council.motion!;
  // 旁观族人表态后，要等期限到了才见分晓。
  if (choice === 'backHeir' || choice === 'backHead' || choice === 'neutral') {
    motion.stand = choice;
    const leader = leaderOf(sim, motion.clan)!;
    if (choice !== 'neutral') {
      const [friend, foe] = choice === 'backHeir' ? [leader, motion.person] : [motion.person, leader];
      warm(sim, friend, motion.player);
      sour(sim, foe, motion.player);
    }
    return;
  }
  const chance = odds(sim, motion, choice);
  const won = chance !== null && sim.chance('branch', chance);
  sim.w.council.motion = null;
  const me = sim.person(motion.player);
  const other = sim.person(motion.person);
  const clan = sim.w.clans.find((item) => item.id === motion.clan)!;
  const branch = sim.w.branches.find((item) => item.id === motion.branch);
  const say = (result: string): void => void sim.emit('branch_answer', [other.id, me.id], { result, name: branch?.name ?? '' }, 2);
  switch (choice) {
    case 'dissuade':
      if (won) {
        clan.calm = sim.w.month + COUNCIL.calm;
        warm(sim, other.id, me.id);
        if (clan.leader !== null) warm(sim, clan.leader, me.id);
        say('dissuaded');
      } else {
        say('dissuadeFailed');
        sour(sim, other.id, me.id);
        found(sim, other);
      }
      return;
    case 'vouch':
      me.coins -= COUNCIL.vouch;
      other.coins += COUNCIL.vouch;
      say('vouched');
      sim.relate(other.id, me.id, { affection: 1500, trust: 1000, obligation: 1500 });
      found(sim, other, true);
      return;
    case 'follow': {
      const made = found(sim, other);
      join(sim, made, me);
      warm(sim, other.id, me.id);
      if (clan.leader !== null) sour(sim, clan.leader, me.id);
      return;
    }
    case 'stay':
      // 旁人不插手，想分家的人未必真走得成。
      if (sim.chance('branch', COUNCIL.stayBP)) found(sim, other);
      else {
        clan.calm = sim.w.month + COUNCIL.calm;
        say('dropped');
      }
      return;
    case 'approve':
      warm(sim, other.id, me.id);
      found(sim, other, true);
      return;
    case 'forbid':
      sour(sim, other.id, me.id);
      if (won) {
        clan.calm = sim.w.month + COUNCIL.calm;
        say('forbidden');
      } else {
        say('forbidFailed');
        found(sim, other);
      }
      return;
    case 'agree':
      merge(sim, branch!, 'dissolved');
      return;
    case 'keep':
      if (won) {
        clan.calm = sim.w.month + COUNCIL.calm;
        warm(sim, other.id, me.id);
        say('kept');
      } else {
        say('keepFailed');
        merge(sim, branch!, 'dissolved');
      }
      return;
    case 'yield':
      say('yielded');
      sim.relate(other.id, me.id, { affection: 1500, trust: 1000, obligation: 1500 });
      takeOver(sim, branch!);
      return;
    case 'contest':
      sour(sim, other.id, me.id);
      if (won) say('held');
      else {
        say('lost');
        takeOver(sim, branch!);
      }
  }
}

/** 到期没有答复按默认办；受控角色换了人也一样。 */
function councilMonth(sim: Sim): void {
  const { motion } = sim.w.council;
  if (motion === null) return;
  if (motionMoot(sim, motion)) {
    sim.w.council.motion = null;
    return;
  }
  if (motion.player === sim.w.player.id && sim.w.month < motion.expires) return;
  if (motion.kind !== 'claim') {
    // 默认：不过问分家（族长则照常看信任），赞成归宗。
    answer(sim, motion.kind === 'split' ? 'stay' : 'agree');
    return;
  }
  sim.w.council.motion = null;
  const leader = leaderOf(sim, motion.clan)!;
  const branch = sim.w.branches.find((item) => item.id === motion.branch)!;
  // 受控角色是继承人而没有应声，照旧被取代。
  const wins = leader === motion.player || sim.person(motion.person).renown >= sim.person(leader).renown + claimMargin(sim, motion, motion.stand);
  if (motion.stand !== null) sim.emit('branch_answer', [motion.person, motion.player], { result: wins ? 'headWins' : 'heirStays', name: branch.name }, 2);
  if (wins) takeOver(sim, branch);
}

/** 每年看一次，人多的家族里有心气的人带着一房分出去。受控角色能说上话时先问过。 */
function npcSplits(sim: Sim): void {
  for (const { id: clan, leader, calm } of sim.w.clans) {
    const me = hasSay(sim, clan);
    const heard = me !== null && me.branch === null;
    if (sim.w.branches.length >= BRANCH.npcWorld) continue;
    if (branchesOf(sim, clan).length >= BRANCH.perClan || sim.w.month < calm) continue;
    const members = sim.living.filter((person) => person.clan === clan);
    if (leader === null || members.length < (heard ? COUNCIL.playerClan : BRANCH.npcClan)) continue;
    const player = sim.w.player.id;
    const barred = new Set<number | null>([leader, player, player === null ? null : partnerOf(sim, player), mainHeir(sim, clan, leader)?.id ?? null]);
    if (player !== null) for (const id of descendants(sim, player)) barred.add(id);
    const founder = members.filter((person) => !barred.has(person.id) && person.branch === null && person.captive === null
      && sim.age(person) >= BRANCH.npcMinAge && sim.age(person) <= BRANCH.npcMaxAge
      && (person.temper.ambition >= BRANCH.ambition || sim.relation(person.id, leader).rivalry >= BRANCH.grudge)
      && childrenOf(sim, person.id).some((child) => child.died === null)
      && followers(sim, person).length >= BRANCH.npcFollowers)
      .sort((a, b) => b.temper.ambition - a.temper.ambition || a.id - b.id)[0];
    if (founder === undefined || !sim.chance('branch', BRANCH.chanceBP)) continue;
    if (heard) propose(sim, me, 'split', clan, founder.id, null);
    else found(sim, founder);
  }
}

/** 人丁单薄的老支系，家督可能收起名号回宗家。受控角色当家督的自己决定。 */
function npcReturns(sim: Sim): void {
  for (const branch of [...sim.w.branches]) {
    const state = sim.w.clans.find((item) => item.id === branch.clan)!;
    if (sim.isPlayer(sim.person(branch.head)) || sim.w.month < state.calm || sim.w.month - branch.founded < COUNCIL.returnAge) continue;
    if (membersOf(sim, branch).length >= COUNCIL.returnSize || !sim.chance('branch', COUNCIL.returnBP)) continue;
    const me = hasSay(sim, branch.clan);
    if (me === null) merge(sim, branch, 'dissolved');
    else propose(sim, me, 'return', branch.clan, branch.head, branch.id);
  }
}

export function branchMonth(sim: Sim): void {
  succeed(sim);
  marks(sim);
  councilMonth(sim);
  if (sim.w.month % 12 === 0) {
    npcReturns(sim);
    npcSplits(sim);
  }
}
