import type { GameEvent } from './model';
import { TOPIC } from './text';

/** 编年史每次翻页多看的事件数。 */
export const CHRONICLE_PAGE = 150;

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

/** 人物筛选里可选的可见身份：当前视角可见事件的参与者，加上本人（若有）。 */
export function visiblePersons(events: readonly GameEvent[], person: number | null, all: boolean): number[] {
  const ids = new Set<number>();
  if (person !== null) ids.add(person);
  for (const event of events) {
    if (!all && event.weight < 3 && (person === null || !event.who.includes(person))) continue;
    for (const id of event.who) ids.add(id);
  }
  return [...ids].sort((a, b) => a - b);
}

const ORDINAL_DIGITS = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
function ordinal(value: number): string {
  if (value < 10) return ORDINAL_DIGITS[value];
  if (value === 10) return '十';
  if (value < 20) return `十${ORDINAL_DIGITS[value - 10]}`;
  if (value < 100) return `${ORDINAL_DIGITS[Math.floor(value / 10)]}十${value % 10 === 0 ? '' : ORDINAL_DIGITS[value % 10]}`;
  return String(value);
}

/** 人物选项的文字只写姓名；同名时按身份次序补「（一）」这类可读区分，不露出身份编号。 */
export function personChoices(ids: readonly number[], nameOf: (id: number) => string): [number, string][] {
  const names = ids.map(nameOf);
  const counts = new Map<string, number>();
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  const seen = new Map<string, number>();
  return ids.map((id, index) => {
    const name = names[index];
    if ((counts.get(name) ?? 0) < 2) return [id, name];
    const order = (seen.get(name) ?? 0) + 1;
    seen.set(name, order);
    return [id, `${name}（${ordinal(order)}）`];
  });
}

/** 编年史各筛选条件；查找文字在 chronicleMatches 或 createChronicleSearch 里另算。 */
export interface ChronicleFilters {
  selectedYear: number;
  topic: string;
  query: string;
  mine: boolean;
  major: boolean;
  who: number | null;
}

/** 按当前视角、年份、主题、本人、权重与人物身份取交集，顺序沿用可见年份从新到旧。 */
export function chronicleCandidates(events: readonly GameEvent[], person: number | null, all: boolean, filter: ChronicleFilters): GameEvent[] {
  const byYear = visibleYears(events, person, all);
  const out: GameEvent[] = [];
  const groups = filter.selectedYear === -1 ? byYear.values() : [byYear.get(filter.selectedYear) ?? []];
  for (const group of groups) {
    for (const event of group) {
      if (filter.mine && (person === null || !event.who.includes(person))) continue;
      if (filter.major && event.weight < 2) continue;
      if (filter.topic !== '' && (TOPIC[event.type] ?? '其他') !== filter.topic) continue;
      if (filter.who !== null && !event.who.includes(filter.who)) continue;
      out.push(event);
    }
  }
  return out;
}

/** 在 chronicleCandidates 之上再按查找文字取交集。 */
export function chronicleMatches(
  events: readonly GameEvent[],
  person: number | null,
  all: boolean,
  filter: ChronicleFilters,
  describe: (event: GameEvent) => string,
): GameEvent[] {
  const candidates = chronicleCandidates(events, person, all, filter);
  const keyword = filter.query.trim();
  return keyword === '' ? candidates : candidates.filter((event) => describe(event).includes(keyword));
}

/** 翻到 count 条为止该显示的有序事件前缀；正读从最新起，逆读从最早起。 */
export function chroniclePrefix(events: readonly GameEvent[], count: number, oldestFirst = false): GameEvent[] {
  const limit = Math.min(Math.max(0, Math.floor(count)), events.length);
  const out: GameEvent[] = [];
  for (let i = 0; i < limit; i += 1) out.push(events[oldestFirst ? events.length - 1 - i : i]);
  return out;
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
  for (const event of chroniclePrefix(events, count, oldestFirst)) {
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
