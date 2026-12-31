import type { GameEvent } from './model';

/** 年份只取当前视角能见的记录，其他筛选条件不改变年份列表。 */
export function visibleYears(events: readonly GameEvent[], person: number | null, all: boolean): Map<number, GameEvent[]> {
  const groups = new Map<number, GameEvent[]>();
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const event = events[i];
    if (!all && event.weight < 3 && (person === null || !event.who.includes(person))) continue;
    const year = Math.floor(event.month / 12);
    const group = groups.get(year);
    if (group) group.push(event);
    else groups.set(year, [event]);
  }
  return groups;
}

/** 只保留上次命中的记录，不缓存整部编年史的文字。更换候选或文字来源时重建。 */
export function createChronicleSearch(events: readonly GameEvent[], describe: (event: GameEvent) => string) {
  let previous = '';
  let matches = events;
  return (keyword: string): readonly GameEvent[] => {
    if (keyword === previous) return matches;
    const candidates = keyword.includes(previous) ? matches : events;
    matches = keyword === '' ? events : candidates.filter((event) => describe(event).includes(keyword));
    previous = keyword;
    return matches;
  };
}

/** 一次遍历当前页，按年分段。每份战报单独成段，其他相邻记录合在一起。 */
export function chronicleRuns(events: readonly GameEvent[], count: number, oldestFirst = false): Map<number, GameEvent[][]> {
  const years = new Map<number, GameEvent[][]>();
  for (let i = 0; i < count && i < events.length; i += 1) {
    const event = events[oldestFirst ? events.length - 1 - i : i];
    const year = Math.floor(event.month / 12);
    let runs = years.get(year);
    if (!runs) {
      runs = [];
      years.set(year, runs);
    }
    const last = runs.at(-1);
    if (!last || event.type === 'combat' || last[0].type === 'combat') runs.push([event]);
    else last.push(event);
  }
  return years;
}
