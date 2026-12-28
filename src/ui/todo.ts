import type { Sim } from '../engine/sim';
import { offerOf as anbuOffer } from '../engine/systems/anbu';
import { offerFor as rootOffer } from '../engine/systems/root';
import { gangOf } from '../engine/systems/underground';
import { clanAsk } from '../engine/systems/loans';
import { contender } from '../engine/systems/clan';
import { motionMoot } from '../engine/systems/branch';
import { bidOpen } from '../engine/systems/crafting';
import { festivalOpen } from '../engine/systems/festival';
import { liveAsk } from '../engine/systems/exam';
import { liveMission, liveOffer } from '../engine/systems/envoys';
import { liveCall } from '../engine/systems/duty';
import { liveChallenge } from '../engine/systems/feud';
import { moot } from '../engine/systems/life';
import { storyStep } from '../engine/story';
import type { Content, Person } from './model';

/** 近况页上等玩家拿主意的事有几件。只数到期就会过去、或推进就照默认办的。 */
export function waiting(sim: Sim, content: Content, me: Person): number {
  const world = sim.w;
  const { motion } = world.council;
  const step = world.story === null ? null : storyStep(content, world.story)?.kind;
  return world.pending.filter((item) => item.person === me.id).length
    + world.crossroads.filter((item) => item.person === me.id && !moot(sim, item)).length
    + world.spoils.filter((item) => item.taker === me.id).length
    + (liveCall(sim) === null ? 0 : 1)
    + (liveOffer(sim)?.own.ruler === me.id ? 1 : 0)
    + (liveMission(sim)?.person.id === me.id ? 1 : 0)
    + (liveChallenge(sim) === null ? 0 : 1)
    + (bidOpen(sim) ? 1 : 0)
    + (liveAsk(sim) === null ? 0 : 1)
    + (world.breakthrough !== undefined && (world.breakthrough.pupil === me.id || world.breakthrough.mentor === me.id) ? 1 : 0)
    + (world.squadOffer !== undefined && (world.squadOffer.kind === 'invite' ? world.squadOffer.to : world.squadOffer.from) === me.id ? 1 : 0)
    + (world.warned === undefined ? 0 : 1)
    + (world.sealing?.offer?.person === me.id ? 1 : 0)
    + (me.clan !== null && world.clans.some((item) => item.id === me.clan && item.contest !== undefined && item.contest.stand !== true && contender(sim, me, item.id)) ? 1 : 0)
    + (motion !== null && motion.player === me.id && motion.stand === null && !motionMoot(sim, motion) ? 1 : 0)
    + (anbuOffer(sim, me) === undefined ? 0 : 1)
    + (world.anbu?.order?.person === me.id ? 1 : 0)
    + (world.spying?.op?.person === me.id ? 1 : 0)
    + (world.spying?.offer === undefined ? 0 : 1)
    + (rootOffer(sim, me) === undefined ? 0 : 1)
    + (gangOf(sim, me.id) !== undefined && world.underground?.duty?.order !== undefined ? 1 : 0)
    + (world.underground?.sale !== undefined && world.nations.some((item) => item.id === world.underground!.sale!.nation && item.ruler === me.id) ? 1 : 0)
    + (festivalOpen(sim, me) ? 1 : 0)
    + (clanAsk(sim, me) === null ? 0 : 1)
    + (step === 'choice' || step === 'test' ? 1 : 0);
}
