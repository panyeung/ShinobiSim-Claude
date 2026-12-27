/**
 * 小队与师徒：一名中忍或上忍带几名下忍。电脑与受控角色同一套规则，见 docs/SQUADS.md。
 */
import { CLAN, teachingMerit } from './clan';
import { ADULT, present, rankOf, type Sim } from '../sim';
import { COMBAT_SKILLS, type Person, type Squad } from '../types';
import { NINJA } from './ninja';
import { addInjury } from './health';
import { squadFocus } from './mentor';

export const SQUAD = {
  /** 带队至少满多少个月。 */
  leaderAge: 216,
  /** 中忍、上忍各能带几人。 */
  room: { chunin: 2, jonin: 3 },
  /** 收徒的年纪：满 12 岁、不满 20 岁。 */
  minAge: 144,
  /** 备战时提前毕业的下忍，满 11 岁就能进队。 */
  graduateAge: 132,
  maxAge: 240,
  /** 信任加十倍名声减仇怨，不到这个数不肯来。 */
  willing: 0,
  /** 主动来拜的门槛高一些。 */
  seek: 300,
  /** 徒弟对队长的信任低到这里就反目。 */
  betray: -500,
  /** 分开两地满这么多个月就散了。 */
  apart: 6,
  /** 全世界最多几队。 */
  limit: 24,
  /** 旁人每月想起组队、下忍想起拜入受控角色的机会（万分比）。 */
  formBP: 100,
  askBP: 100,
  /** 旁人带队合练的机会。 */
  drillBP: 2500,
  /** 同去的每个队员让护送击退劫匪的把握增加多少（万分比）。 */
  escortBonus: 600,
  /** 受伤时连累一名队员的机会。 */
  hurtBP: 5000,
} as const;

export const squadsOf = (sim: Sim): Squad[] => sim.w.squads ?? [];
export const squadLedBy = (sim: Sim, id: number): Squad | undefined => squadsOf(sim).find((squad) => squad.leader === id);
export const squadJoined = (sim: Sim, id: number): Squad | undefined => squadsOf(sim).find((squad) => squad.members.some((member) => member.id === id));
export const sameSquad = (sim: Sim, a: number, b: number): boolean => a !== b && squadsOf(sim).some((squad) => {
  const all = [squad.leader, ...squad.members.map((member) => member.id)];
  return all.includes(a) && all.includes(b);
});

export const roomOf = (sim: Sim, leader: Person): number =>
  (leader.ninja >= NINJA.jonin ? SQUAD.room.jonin : leader.ninja >= NINJA.chunin ? SQUAD.room.chunin : 0)
  - (squadLedBy(sim, leader.id)?.members.length ?? 0);

export function leaderProblem(sim: Sim, leader: Person): string | null {
  if (leader.died !== null || leader.captive !== null) return 'CHARACTER_UNAVAILABLE';
  if (sim.age(leader) < SQUAD.leaderAge) return 'PARTICIPANT_TOO_YOUNG';
  if (sim.w.rogues?.some((item) => item.person === leader.id)) return 'WANTED_HERE';
  if (leader.ninja < NINJA.chunin) return 'SQUAD_LEADER_RANK';
  if (squadJoined(sim, leader.id) !== undefined) return 'SQUAD_TAKEN';
  return roomOf(sim, leader) > 0 ? null : 'SQUAD_FULL';
}

/** 能不能收这个人，不问愿不愿意。 */
export function joinProblem(sim: Sim, leader: Person, genin: Person): string | null {
  const own = leaderProblem(sim, leader);
  if (own !== null) return own;
  if (leader.id === genin.id || !present(genin) || !present(leader) || genin.loc !== leader.loc) return 'PARTNER_UNAVAILABLE';
  if (sim.w.rogues?.some((item) => item.person === genin.id)) return 'WANTED_HERE';
  if (genin.ninja !== NINJA.genin) return 'SQUAD_NOT_GENIN';
  if (sim.age(genin) < SQUAD.graduateAge || sim.age(genin) >= SQUAD.maxAge) return 'SQUAD_AGE';
  if (squadJoined(sim, genin.id) !== undefined || squadLedBy(sim, genin.id) !== undefined) return 'SQUAD_TAKEN';
  return squadLedBy(sim, leader.id) === undefined && squadsOf(sim).length >= SQUAD.limit ? 'SQUAD_FULL' : null;
}

/** observer 愿不愿意同 other 结成师徒。 */
export function willing(sim: Sim, observer: Person, other: Person, bar: number = SQUAD.willing): boolean {
  const bond = sim.relation(observer.id, other.id);
  return bond.trust + 10 * other.renown - bond.rivalry >= bar;
}

export function medicProblem(sim: Sim, leader: Person, medic: Person): string | null {
  const squad = squadLedBy(sim, leader.id);
  if (squad === undefined) return 'NO_SQUAD';
  if (squad.medic !== undefined) return 'SQUAD_HAS_MEDIC';
  if (rankOf(medic, 'healer') === 0) return 'HEALER_REQUIRED';
  if (sim.age(medic) < ADULT) return 'TOO_YOUNG';
  if (medic.id === leader.id || !present(medic) || medic.loc !== leader.loc) return 'PARTNER_UNAVAILABLE';
  if (squadsOf(sim).some((item) => item.leader === medic.id || item.medic === medic.id || item.members.some((member) => member.id === medic.id))) return 'SQUAD_TAKEN';
  return willing(sim, medic, leader) ? null : 'SQUAD_UNWILLING';
}

export function addMedic(sim: Sim, leader: Person, medic: Person): void {
  squadLedBy(sim, leader.id)!.medic = medic.id;
  sim.relate(medic.id, leader.id, { trust: 300 });
  sim.emit('squad_medic', [medic.id, leader.id], {}, sim.isPlayer(leader) || sim.isPlayer(medic) ? 2 : 1);
}

export function joinSquad(sim: Sim, leader: Person, genin: Person): void {
  let squad = squadLedBy(sim, leader.id);
  if (squad === undefined) {
    squad = { leader: leader.id, members: [], since: sim.w.month };
    (sim.w.squads ??= []).push(squad);
  }
  squad.members.push({ id: genin.id, since: sim.w.month, apart: 0 });
  sim.relate(genin.id, leader.id, { trust: 500 });
  sim.relate(leader.id, genin.id, { trust: 300, affection: 300 });
  squadFocus(sim, leader, genin);
  const mine = sim.isPlayer(leader) || sim.isPlayer(genin);
  sim.emit('squad_joined', [genin.id, leader.id], {}, mine ? 2 : 1);
}

export type LeaveReason = 'graduated' | 'grown' | 'betrayed' | 'war' | 'apart' | 'quit' | 'dismissed';

export function leaveSquad(sim: Sim, squad: Squad, id: number, reason: LeaveReason): void {
  squad.members = squad.members.filter((member) => member.id !== id);
  if (squad.members.length === 0) sim.w.squads = squadsOf(sim).filter((item) => item !== squad);
  const [genin, leader] = [sim.person(id), sim.person(squad.leader)];
  if (reason === 'graduated') {
    // 出师：师徒的名分留下。
    const link = `${leader.id}>${genin.id}`;
    if (!sim.w.mentors.includes(link)) sim.w.mentors.push(link);
    sim.relate(genin.id, leader.id, { obligation: 1000, trust: 500 });
    sim.fame(leader, 5);
    leader.taught += 1;
    teachingMerit(sim, leader, genin, CLAN.graduateMerit);
  } else if (reason === 'betrayed') {
    sim.relate(genin.id, leader.id, { rivalry: 1000 });
    sim.relate(leader.id, genin.id, { rivalry: 500, trust: -500 });
  }
  sim.emit('squad_left', [genin.id, leader.id], { reason }, sim.isPlayer(leader) || sim.isPlayer(genin) ? 2 : 1);
}

/** 死了的人出队；队长身故整队解散。待答复的邀请一并作废。 */
export function dropFromSquads(sim: Sim, dead: ReadonlySet<number>): void {
  const offer = sim.w.squadOffer;
  if (offer !== undefined && (dead.has(offer.from) || dead.has(offer.to))) delete sim.w.squadOffer;
  if (sim.w.squads === undefined) return;
  for (const squad of sim.w.squads) if (squad.medic !== undefined && dead.has(squad.medic)) delete squad.medic;
  sim.w.squads = sim.w.squads.filter((squad) => !dead.has(squad.leader));
  for (const squad of sim.w.squads) squad.members = squad.members.filter((member) => !dead.has(member.id));
  sim.w.squads = sim.w.squads.filter((squad) => squad.members.length > 0);
}

/** 这一趟跟着队长办事的队员。同路、下个月就到的也算。追捕只带得动能真打的人。 */
export function companions(sim: Sim, leader: Person, kind: string): Person[] {
  if (kind !== 'escort' && kind !== 'patrol' && kind !== 'capture') return [];
  const squad = squadLedBy(sim, leader.id);
  const ids = [...(squad?.members ?? []).map((member) => member.id), ...(squad?.medic === undefined ? [] : [squad.medic])];
  return ids.map((id) => sim.person(id)).filter((person) =>
    person.died === null && person.captive === null && person.vitality >= 500 && person.activity?.kind !== 'exam'
    && (present(person) ? person.loc === leader.loc : person.activity?.kind === 'travel' && person.activity.path.at(-1) === leader.loc && person.activity.left <= 1)
    && (kind !== 'capture' || sim.age(person) >= 192));
}

/** 受控角色按自己的开关；旁人里心肠软的队长遇险先撤。 */
export function cautious(sim: Sim, leader: Person): boolean {
  const squad = squadLedBy(sim, leader.id);
  if (squad === undefined) return false;
  return sim.isPlayer(leader) ? squad.cautious === true : leader.temper.empathy >= 7000;
}

/** 队长这一趟受了挫，可能连累一名同去的队员。 */
export function hurtCompanion(sim: Sim, leader: Person, group: readonly Person[]): void {
  if (group.length === 0 || !sim.chance('squad', SQUAD.hurtBP)) return;
  const person = sim.pick('squad', group);
  const area = sim.pick('squad', ['head', 'torso', 'arm', 'leg'] as const);
  sim.hurt(person, 200);
  // 随队医忍在场，伤一个月就好。
  const medic = group.find((item) => item.id !== person.id && squadLedBy(sim, leader.id)?.medic === item.id);
  addInjury(sim, person, { area, level: 1, months: medic === undefined ? 2 : 1 });
  if (medic !== undefined) sim.emit('first_aid', [medic.id, person.id], {}, sim.isPlayer(medic) || sim.isPlayer(person) ? 2 : 1);
  sim.strain(person, 100);
  sim.relate(person.id, leader.id, { trust: -150 });
  sim.emit('squad_hurt', [person.id, leader.id], { area }, sim.isPlayer(leader) || sim.isPlayer(person) ? 2 : 1);
}

/** 同去办成一件合约：队长拿一半，队员均分另一半，各记一件实绩。酬金已经在队长手里。 */
export function shareReward(sim: Sim, leader: Person, group: readonly Person[], reward: number): void {
  if (group.length === 0) return;
  const part = Math.floor(Math.floor(reward / 2) / group.length);
  for (const person of group) {
    leader.coins -= part;
    person.coins += part;
    person.deeds += 1;
    const skill = COMBAT_SKILLS.reduce((a, b) => (person.skills[b] > person.skills[a] ? b : a));
    sim.addXp(person, skill, 30);
    sim.relate(person.id, leader.id, { trust: 150 });
    sim.relate(leader.id, person.id, { trust: 100 });
  }
}

/** 一起合练之后彼此更信得过。 */
export function drilled(sim: Sim, person: Person): void {
  const squad = squadLedBy(sim, person.id) ?? squadJoined(sim, person.id);
  if (squad === undefined) return;
  for (const id of [squad.leader, ...squad.members.map((member) => member.id)]) {
    const other = sim.person(id);
    if (id !== person.id && other.loc === person.loc && other.died === null) sim.relate(person.id, id, { trust: 150 });
  }
}

/** 带队合练叫得动的人：同地、闲着或正在修习、歇着的队员。 */
export const drillable = (sim: Sim, leader: Person): Person[] => (squadLedBy(sim, leader.id)?.members ?? [])
  .map((member) => sim.person(member.id))
  .filter((person) => present(person) && person.loc === leader.loc && (person.activity === null || person.activity.kind === 'train' || person.activity.kind === 'rest'));

export function answerOffer(sim: Sim, accept: boolean): void {
  const offer = sim.w.squadOffer;
  delete sim.w.squadOffer;
  if (offer === undefined) return;
  const [leader, genin] = [sim.person(offer.from), sim.person(offer.to)];
  if (accept && joinProblem(sim, leader, genin) === null) return joinSquad(sim, leader, genin);
  if (!accept) {
    const [asker, refuser] = offer.kind === 'invite' ? [leader, genin] : [genin, leader];
    sim.relate(asker.id, refuser.id, { trust: -100 });
  }
}
