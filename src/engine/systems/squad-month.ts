/** 小队每月的来去，以及旁人怎样组队、合练。 */
import { idle, present, traveling, type Sim } from '../sim';
import { COMBAT_SKILLS, type Person, type Squad } from '../types';
import { startTraining, TRAIN_ENERGY } from './activity';
import { NINJA } from './ninja';
import { addMedic, answerOffer, medicProblem, drillable, joinProblem, joinSquad, leaderProblem, leaveSquad, roomOf, SQUAD, squadJoined, squadLedBy, squadsOf, willing, type LeaveReason } from './squad';

const nationAt = (sim: Sim, province: string): string | undefined => {
  const town = sim.mainSettlement(province);
  return town === undefined ? undefined : sim.nationOf(town.id)?.id;
};

function atWar(sim: Sim, a: Person, b: Person): boolean {
  const [x, y] = [nationAt(sim, a.loc), nationAt(sim, b.loc)];
  return x !== undefined && y !== undefined && sim.w.wars.some((war) => (war.aggressor === x && war.defender === y) || (war.aggressor === y && war.defender === x));
}

function reasonToLeave(sim: Sim, squad: Squad, member: Squad['members'][number]): LeaveReason | null {
  const [genin, leader] = [sim.person(member.id), sim.person(squad.leader)];
  if (genin.ninja >= NINJA.chunin) return 'graduated';
  if (sim.age(genin) >= SQUAD.maxAge) return 'grown';
  // 被俘时名额留着。
  if (genin.captive !== null || leader.captive !== null) return null;
  if (sim.relation(genin.id, leader.id).trust <= SQUAD.betray) return 'betrayed';
  if (traveling(genin) || traveling(leader)) return null;
  if (genin.loc === leader.loc) {
    member.apart = 0;
    return null;
  }
  if (atWar(sim, genin, leader)) return 'war';
  member.apart += 1;
  return member.apart >= SQUAD.apart ? 'apart' : null;
}

const free = (sim: Sim, person: Person): boolean => squadJoined(sim, person.id) === undefined && squadLedBy(sim, person.id) === undefined;

export function squadMonth(sim: Sim): void {
  const offer = sim.w.squadOffer;
  // 到期不答复，按推辞算。
  if (offer !== undefined && (sim.w.month >= offer.expires || joinProblem(sim, sim.person(offer.from), sim.person(offer.to)) !== null)) answerOffer(sim, false);
  for (const squad of [...squadsOf(sim)]) {
    for (const member of [...squad.members]) {
      const reason = reasonToLeave(sim, squad, member);
      if (reason !== null) leaveSquad(sim, squad, member.id, reason);
    }
  }
  // 医忍走散或被俘就离队。
  for (const squad of squadsOf(sim)) {
    if (squad.medic === undefined) continue;
    const [medic, leader] = [sim.person(squad.medic), sim.person(squad.leader)];
    if (medic.captive !== null || (medic.loc !== leader.loc && !traveling(medic) && !traveling(leader))) delete squad.medic;
  }
  const living = sim.living;
  const youths = living.filter((person) => person.ninja === NINJA.genin && sim.age(person) >= SQUAD.minAge && sim.age(person) < SQUAD.maxAge && present(person));
  for (const leader of living) {
    if (sim.isPlayer(leader) || leader.ninja < NINJA.chunin || !idle(leader) || leaderProblem(sim, leader) !== null) continue;
    const near = youths.filter((genin) => genin.loc === leader.loc && free(sim, genin) && joinProblem(sim, leader, genin) === null
      && willing(sim, leader, genin) && willing(sim, genin, leader));
    if (near.length === 0 || !sim.chance('squad', SQUAD.formBP)) continue;
    near.sort((a, b) => sim.relation(leader.id, b.id).trust - sim.relation(leader.id, a.id).trust || a.id - b.id);
    for (const genin of near.slice(0, roomOf(sim, leader))) {
      if (!sim.isPlayer(genin)) joinSquad(sim, leader, genin);
      else if (sim.w.squadOffer === undefined) {
        sim.w.squadOffer = { from: leader.id, to: genin.id, kind: 'invite', expires: sim.w.month + 1 };
        sim.emit('squad_offer', [genin.id, leader.id], { kind: 'invite' }, 3);
      }
    }
  }
  const me = sim.w.player.id === null ? null : sim.person(sim.w.player.id);
  if (me !== null && sim.w.squadOffer === undefined && present(me) && leaderProblem(sim, me) === null) {
    const keen = youths.filter((genin) => !sim.isPlayer(genin) && genin.loc === me.loc && free(sim, genin) && joinProblem(sim, me, genin) === null && willing(sim, genin, me, SQUAD.seek));
    if (keen.length > 0 && sim.chance('squad', SQUAD.askBP)) {
      const genin = sim.pick('squad', keen);
      sim.w.squadOffer = { from: me.id, to: genin.id, kind: 'ask', expires: sim.w.month + 1 };
      sim.emit('squad_offer', [me.id, genin.id], { kind: 'ask' }, 3);
    }
  }
  for (const squad of squadsOf(sim)) {
    const leader = sim.person(squad.leader);
    if (!sim.isPlayer(leader) && squad.medic === undefined && sim.chance('medical', SQUAD.formBP)) {
      const medic = living.find((person) => !sim.isPlayer(person) && medicProblem(sim, leader, person) === null);
      if (medic !== undefined) addMedic(sim, leader, medic);
    }
    if (sim.isPlayer(leader) || !idle(leader) || leader.energy < TRAIN_ENERGY) continue;
    const group = drillable(sim, leader).filter((person) => !sim.isPlayer(person) && person.activity === null && person.energy >= TRAIN_ENERGY);
    if (group.length === 0 || !sim.chance('squad', SQUAD.drillBP)) continue;
    const skill = COMBAT_SKILLS.reduce((a, b) => (leader.skills[b] > leader.skills[a] ? b : a));
    for (const person of [leader, ...group]) startTraining(person, skill, 1, false, true);
  }
}
