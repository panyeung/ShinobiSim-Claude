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
import type { Page } from './store';

/** 需要标数字的页面。 */
export type TodoPage = 'home' | 'skills' | 'projects' | 'contracts' | 'combat' | 'family' | 'nations' | 'intel';
interface TodoPlace { page: TodoPage; group?: string }
interface TodoEntry { count: number; places: readonly TodoPlace[] }

/** 一件事可以在不止一处办（比如缴获在近况和交锋都能挑），总数字只算一次。 */
export function todos(sim: Sim, content: Content, me: Person): TodoEntry[] {
  const world = sim.w;
  const { motion } = world.council;
  const step = world.story === null ? null : storyStep(content, world.story)?.kind;
  const entries: TodoEntry[] = [];
  const add = (count: number, ...places: TodoPlace[]): void => { if (count > 0) entries.push({ count, places }); };
  add(world.pending.filter((item) => item.person === me.id).length, { page: 'home' });
  add(world.crossroads.filter((item) => item.person === me.id && !moot(sim, item)).length, { page: 'home' });
  add(world.spoils.filter((item) => item.taker === me.id).length, { page: 'home' }, { page: 'combat', group: 'fight' });
  add(liveCall(sim) === null ? 0 : 1, { page: 'home' });
  add(liveOffer(sim)?.own.ruler === me.id ? 1 : 0, { page: 'home' });
  add(liveMission(sim)?.person.id === me.id ? 1 : 0, { page: 'home' });
  add(liveChallenge(sim) === null ? 0 : 1, { page: 'home' });
  add(bidOpen(sim) ? 1 : 0, { page: 'home' }, { page: 'skills', group: 'craft' });
  add(liveAsk(sim) === null ? 0 : 1, { page: 'home' });
  add(world.breakthrough !== undefined && (world.breakthrough.pupil === me.id || world.breakthrough.mentor === me.id) ? 1 : 0, { page: 'home' });
  add(world.squadOffer !== undefined && (world.squadOffer.kind === 'invite' ? world.squadOffer.to : world.squadOffer.from) === me.id ? 1 : 0, { page: 'home' });
  add(world.warned === undefined ? 0 : 1, { page: 'home' }, { page: 'contracts' });
  add(world.sealing?.offer?.person === me.id ? 1 : 0, { page: 'home' }, { page: 'nations', group: 'org' });
  add(me.clan !== null && world.clans.some((item) => item.id === me.clan && item.contest !== undefined && item.contest.stand !== true && contender(sim, me, item.id)) ? 1 : 0, { page: 'family', group: 'clan' });
  add(motion !== null && motion.player === me.id && motion.stand === null && !motionMoot(sim, motion) ? 1 : 0, { page: 'home' }, { page: 'family', group: 'clan' });
  add(anbuOffer(sim, me) === undefined ? 0 : 1, { page: 'home' }, { page: 'nations', group: 'org' });
  add(world.anbu?.order?.person === me.id ? 1 : 0, { page: 'home' }, { page: 'nations', group: 'org' });
  add(world.spying?.op?.person === me.id ? 1 : 0, { page: 'home' }, { page: 'intel', group: 'spy' });
  add(world.spying?.offer === undefined ? 0 : 1, { page: 'home' }, { page: 'intel', group: 'spy' });
  add(rootOffer(sim, me) === undefined ? 0 : 1, { page: 'home' }, { page: 'nations', group: 'org' });
  add(gangOf(sim, me.id) !== undefined && world.underground?.duty?.order !== undefined ? 1 : 0, { page: 'home' }, { page: 'nations', group: 'org' });
  add(world.underground?.sale !== undefined && world.nations.some((item) => item.id === world.underground!.sale!.nation && item.ruler === me.id) ? 1 : 0, { page: 'home' }, { page: 'nations', group: 'org' });
  add(world.projects?.running.filter((run) => run.person === me.id && run.ask !== undefined).length ?? 0, { page: 'home' }, { page: 'projects', group: 'doing' });
  add(festivalOpen(sim, me) ? 1 : 0, { page: 'home' });
  add(clanAsk(sim, me) === null ? 0 : 1, { page: 'family', group: 'clan' });
  add(step === 'choice' || step === 'test' ? 1 : 0, { page: 'home' });
  return entries;
}

export interface TodoSummary { all: number; pages: Partial<Record<TodoPage, number>>; groups: Partial<Record<string, number>> }

export function summarize(sim: Sim, content: Content, me: Person | null): TodoSummary {
  const pages: Partial<Record<TodoPage, number>> = {};
  const groups: Partial<Record<string, number>> = {};
  let all = 0;
  if (me !== null) {
    for (const entry of todos(sim, content, me)) {
      all += entry.count;
      for (const place of entry.places) {
        pages[place.page] = (pages[place.page] ?? 0) + entry.count;
        if (place.group !== undefined) groups[`${place.page}:${place.group}`] = (groups[`${place.page}:${place.group}`] ?? 0) + entry.count;
      }
    }
  }
  return { all, pages, groups };
}

export const pageTodo = (summary: TodoSummary, page: Page): number => summary.pages[page as TodoPage] ?? 0;
export const groupTodo = (summary: TodoSummary, page: TodoPage, group: string): number => summary.groups[`${page}:${group}`] ?? 0;

/** 近况页上等玩家拿主意的事有几件。只数到期就会过去、或推进就照默认办的。 */
export function waiting(sim: Sim, content: Content, me: Person): number {
  return summarize(sim, content, me).all;
}
