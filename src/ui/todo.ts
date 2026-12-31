import type { Sim } from '../engine/sim';
import { decisionCounts } from '../engine/decisions';
import type { Content, Person } from './model';
import type { Page } from './store';

/** 需要标数字的页面。 */
export type TodoPage = 'home' | 'skills' | 'projects' | 'contracts' | 'combat' | 'family' | 'nations' | 'intel';
interface TodoPlace { page: TodoPage; group?: string }
interface TodoEntry { count: number; places: readonly TodoPlace[] }

/** 一件事可以在不止一处办（比如缴获在近况和交锋都能挑），总数字只算一次。 */
export function todos(sim: Sim, content: Content, me: Person): TodoEntry[] {
  const count = decisionCounts(sim, content, me);
  const entries: TodoEntry[] = [];
  const add = (count: number, ...places: TodoPlace[]): void => { if (count > 0) entries.push({ count, places }); };
  add(count.pending, { page: 'home' });
  add(count.crossroads, { page: 'home' });
  add(count.spoils, { page: 'home' }, { page: 'combat', group: 'fight' });
  add(count.summons, { page: 'home' });
  add(count.peace, { page: 'home' });
  add(count.mission, { page: 'home' });
  add(count.challenge, { page: 'home' });
  add(count.bid, { page: 'home' }, { page: 'skills', group: 'craft' });
  add(count.exam, { page: 'home' });
  add(count.breakthrough, { page: 'home' });
  add(count.squad, { page: 'home' });
  add(count.warning, { page: 'home' }, { page: 'contracts' });
  add(count.sealing, { page: 'home' }, { page: 'nations', group: 'org' });
  add(count.claim, { page: 'family', group: 'clan' });
  add(count.contest + count.vote, { page: 'family', group: 'clan' });
  add(count.motion, { page: 'home' }, { page: 'family', group: 'clan' });
  add(count.anbu, { page: 'home' }, { page: 'nations', group: 'org' });
  add(count.order, { page: 'home' }, { page: 'nations', group: 'org' });
  add(count.spy, { page: 'home' }, { page: 'intel', group: 'spy' });
  add(count.spyOffer, { page: 'home' }, { page: 'intel', group: 'spy' });
  add(count.root, { page: 'home' }, { page: 'nations', group: 'org' });
  add(count.duty, { page: 'home' }, { page: 'nations', group: 'org' });
  add(count.sale, { page: 'home' }, { page: 'nations', group: 'org' });
  add(count.projects, { page: 'home' }, { page: 'projects', group: 'doing' });
  add(count.festival, { page: 'home' });
  add(count.loan, { page: 'family', group: 'clan' });
  add(count.story, { page: 'home' });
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
