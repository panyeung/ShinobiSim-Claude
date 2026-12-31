import type { Sim } from './sim';
import { offerOf as anbuOffer } from './systems/anbu';
import { offerFor as rootOffer } from './systems/root';
import { gangOf } from './systems/underground';
import { clanAsk } from './systems/loans';
import { candidates, clanRank, contender } from './systems/clan';
import { motionMoot } from './systems/branch';
import { bidOpen } from './systems/crafting';
import { festivalOpen } from './systems/festival';
import { liveAsk } from './systems/exam';
import { liveMission, liveOffer } from './systems/envoys';
import { liveCall } from './systems/duty';
import { liveChallenge } from './systems/feud';
import { moot } from './systems/life';
import { storyStep } from './story';
import type { Person } from './types';
import type { Content } from './registry';

/** 每项只数一次。供待办栏与后台逐月推进共同核对。 */
export function decisionCounts(sim: Sim, content: Content, me: Person) {
  const world = sim.w;
  const clan = world.clans.find(item => item.id === me.clan);
  const contest = clan?.contest && clan.contest.stand !== true && contender(sim, me, clan.id);
  const { motion } = world.council;
  const step = world.story === null ? null : storyStep(content, world.story)?.kind;
  return {
    pending: world.pending.filter((item) => item.person === me.id).length,
    crossroads: world.crossroads.filter((item) => item.person === me.id && !moot(sim, item)).length,
    spoils: world.spoils.filter((item) => item.taker === me.id).length,
    summons: liveCall(sim) === null ? 0 : 1,
    peace: liveOffer(sim)?.own.ruler === me.id ? 1 : 0,
    mission: liveMission(sim)?.person.id === me.id ? 1 : 0,
    challenge: liveChallenge(sim) === null ? 0 : 1,
    bid: bidOpen(sim) ? 1 : 0,
    exam: liveAsk(sim) === null ? 0 : 1,
    breakthrough: world.breakthrough !== undefined && (world.breakthrough.pupil === me.id || world.breakthrough.mentor === me.id) ? 1 : 0,
    squad: world.squadOffer !== undefined && (world.squadOffer.kind === 'invite' ? world.squadOffer.to : world.squadOffer.from) === me.id ? 1 : 0,
    warning: world.warned === undefined ? 0 : 1,
    sealing: world.sealing?.offer?.person === me.id ? 1 : 0,
    claim: world.branches.some(item => item.head === me.id && item.claim !== null) ? 1 : 0,
    contest: contest ? 1 : 0,
    // 参选和投票在同一处。参选后仍未投票的长老，继续保留一件待办。
    vote: !contest && clan?.contest && clan.contest.vote === undefined && clanRank(sim, me) === 'elder' && candidates(sim, clan).length ? 1 : 0,
    motion: motion !== null && motion.player === me.id && motion.stand === null && !motionMoot(sim, motion) ? 1 : 0,
    anbu: anbuOffer(sim, me) === undefined ? 0 : 1,
    order: world.anbu?.order?.person === me.id ? 1 : 0,
    spy: world.spying?.op?.person === me.id ? 1 : 0,
    spyOffer: world.spying?.offer === undefined ? 0 : 1,
    root: rootOffer(sim, me) === undefined ? 0 : 1,
    duty: gangOf(sim, me.id) !== undefined && world.underground?.duty?.order !== undefined ? 1 : 0,
    sale: world.underground?.sale !== undefined && world.nations.some((item) => item.id === world.underground!.sale!.nation && item.ruler === me.id) ? 1 : 0,
    projects: world.projects?.running.filter((run) => run.person === me.id && run.ask !== undefined).length ?? 0,
    festival: festivalOpen(sim, me) ? 1 : 0,
    loan: clanAsk(sim, me) === null ? 0 : 1,
    story: step === 'choice' || step === 'test' ? 1 : 0,
  };
}
