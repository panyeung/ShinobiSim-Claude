import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  CHRONICLE_PAGE,
  chronicleCandidates,
  chronicleMatches,
  chroniclePrefix,
  chronicleRuns,
  personChoices,
  visiblePersons,
  visibleYears,
} from '../../src/ui/chronicle';
import type { GameEvent } from '../../src/ui/model';
import { TOPIC, TOPICS } from '../../src/ui/text';

const TYPES = ['death', 'combat', 'rumor', 'story_step', 'war_declared', 'mystery'];
const describeEvent = (event: GameEvent): string => String(event.data.text ?? '');
const makeEvent = (id: number, month: number, type: string, weight: GameEvent['weight'], who: number[], text = ''): GameEvent =>
  ({ id, month, type, weight, who, data: { text } });

const rawArb = fc.record({
  month: fc.integer({ min: 0, max: 47 }),
  type: fc.constantFrom(...TYPES),
  weight: fc.constantFrom<GameEvent['weight']>(1, 2, 3),
  who: fc.array(fc.integer({ min: 0, max: 5 }), { maxLength: 4 }),
  text: fc.array(fc.constantFrom('a', 'b', '中', ' '), { maxLength: 10 }).map((chars) => chars.join('')),
});
type Raw = { month: number; type: string; weight: GameEvent['weight']; who: number[]; text: string };
const build = (rows: readonly Raw[]): GameEvent[] =>
  rows.map((row, index) => makeEvent(index + 1, row.month, row.type, row.weight, row.who, row.text));
const eventsArb = fc.array(rawArb, { maxLength: 60 }).map(build);
const longEventsArb = fc.array(rawArb, { maxLength: 400 }).map(build);
const personArb = fc.constantFrom<number | null>(null, 0, 1, 2, 3, 4, 5);

interface Filter {
  selectedYear: number;
  topic: string;
  query: string;
  mine: boolean;
  major: boolean;
  who: number | null;
}
const baseFilters: Filter = { selectedYear: -1, topic: '', query: '', mine: false, major: false, who: null };
const filterArb: fc.Arbitrary<Filter> = fc.record({
  selectedYear: fc.constantFrom(-1, 0, 1, 2, 3),
  topic: fc.constantFrom('', ...TOPICS),
  query: fc.constantFrom('', 'a', 'b', '中', 'a 中'),
  mine: fc.boolean(),
  major: fc.boolean(),
  who: fc.constantFrom<number | null>(null, 0, 1, 2, 3, 4, 5),
});

const visibleOf = (event: GameEvent, person: number | null, all: boolean): boolean =>
  all || event.weight >= 3 || (person !== null && event.who.includes(person));
const expectedEvents = (events: readonly GameEvent[], person: number | null, all: boolean, filter: Filter): GameEvent[] => {
  const keyword = filter.query.trim();
  return events.filter((event) =>
    visibleOf(event, person, all)
    && (filter.selectedYear === -1 || Math.floor(event.month / 12) === filter.selectedYear)
    && (!filter.mine || (person !== null && event.who.includes(person)))
    && (!filter.major || event.weight >= 2)
    && (filter.topic === '' || (TOPIC[event.type] ?? '其他') === filter.topic)
    && (keyword === '' || describeEvent(event).includes(keyword))
    && (filter.who === null || event.who.includes(filter.who)));
};
const ids = (events: readonly GameEvent[]): number[] => events.map((event) => event.id).sort((a, b) => a - b);

describe('M10-05 编年史按可见人物筛选', () => {
  it('人物选「全部」时与既有可见记录一致', () => {
    fc.assert(fc.property(eventsArb, personArb, fc.boolean(), (events, person, all) => {
      const actual = chronicleMatches(events, person, all, { ...baseFilters }, describeEvent);
      const existing = [...visibleYears(events, person, all).values()].flat();
      expect(actual.map((event) => event.id)).toEqual(existing.map((event) => event.id));
      expect(chronicleCandidates(events, person, all, { ...baseFilters }).map((event) => event.id))
        .toEqual(existing.map((event) => event.id));
    }));
  });

  it('选非本人时结果是可见、年份、主题、文字、权重、本人与人物身份的交集', () => {
    fc.assert(fc.property(eventsArb, personArb, fc.boolean(), filterArb, (events, person, all, filter) => {
      const who = filter.who;
      fc.pre(who !== null && who !== person);
      const actual = chronicleMatches(events, person, all, filter, describeEvent);
      expect(ids(actual)).toEqual(ids(expectedEvents(events, person, all, filter)));
      for (const event of actual) expect(event.who).toContain(who as number);
    }));
  });

  it('同名两个可见人物按身份分别筛选，结果按 id 而非姓名', () => {
    const events = [
      makeEvent(1, 0, 'death', 3, [1], 'a'),
      makeEvent(2, 1, 'death', 3, [2], 'a'),
      makeEvent(3, 2, 'death', 3, [1, 2], 'a'),
      makeEvent(4, 3, 'death', 1, [9], 'a'),
    ];
    const choose = (who: number | null): Filter => ({ ...baseFilters, who });
    expect(ids(chronicleMatches(events, 0, true, choose(1), describeEvent))).toEqual([1, 3]);
    expect(ids(chronicleMatches(events, 0, true, choose(2), describeEvent))).toEqual([2, 3]);
    expect(chronicleMatches(events, 0, true, choose(1), describeEvent))
      .not.toEqual(chronicleMatches(events, 0, true, choose(2), describeEvent));
    const labels = personChoices([1, 2, 3], () => '张伟');
    expect(labels.map(([, label]) => label)).toEqual(['张伟（一）', '张伟（二）', '张伟（三）']);
    expect(labels.every(([, label]) => /^[\u4e00-\u9fff]+（[一二三四五六七八九十]+）$/u.test(label))).toBe(true);
    fc.assert(fc.property(fc.integer({ min: 1, max: 4 }), fc.integer({ min: 5, max: 9 }), (a, b) => {
      fc.pre(a !== b);
      const list = [
        makeEvent(1, 0, 'death', 3, [a]),
        makeEvent(2, 1, 'death', 3, [b]),
        makeEvent(3, 2, 'death', 3, [a, b]),
      ];
      const pair = personChoices([a, b], () => '张伟');
      expect(pair[0][1]).toBe('张伟（一）');
      expect(pair[1][1]).toBe('张伟（二）');
      expect(pair[0][1]).not.toBe(pair[1][1]);
      expect(ids(chronicleMatches(list, 0, true, { ...baseFilters, who: a }, describeEvent))).toEqual([1, 3]);
      expect(ids(chronicleMatches(list, 0, true, { ...baseFilters, who: b }, describeEvent))).toEqual([2, 3]);
    }));
  });

  it('选中的人没有可匹配事件时返回零条且不报错', () => {
    const events = [makeEvent(1, 0, 'death', 3, [1]), makeEvent(2, 1, 'combat', 3, [2])];
    expect(chronicleMatches(events, 0, true, { ...baseFilters, who: 1, selectedYear: 4 }, describeEvent)).toEqual([]);
    fc.assert(fc.property(eventsArb, personArb, fc.boolean(), filterArb, (list, person, all, filter) => {
      expect(chronicleMatches(list, person, all, { ...filter, selectedYear: 99 }, describeEvent)).toEqual([]);
    }));
  });

  it('翻页按事件累加一百五十条，正读与逆读展开到末不重不漏', () => {
    fc.assert(fc.property(longEventsArb, personArb, fc.boolean(), filterArb, fc.boolean(), (events, person, all, filter, oldestFirst) => {
      const filtered = chronicleMatches(events, person, all, filter, describeEvent);
      const readOrder = oldestFirst ? [...filtered].reverse() : filtered;
      const total = readOrder.length;
      let count = CHRONICLE_PAGE;
      let previous: readonly GameEvent[] = [];
      for (let guard = 0; guard < 20; guard += 1) {
        const prefix = chroniclePrefix(filtered, count, oldestFirst);
        const expectedLength = Math.min(count, total);
        expect(prefix.map((event) => event.id)).toEqual(readOrder.slice(0, expectedLength).map((event) => event.id));
        expect(prefix.length).toBe(expectedLength);
        expect(prefix.slice(0, previous.length)).toEqual([...previous]);
        if (previous.length > 0) expect(prefix.length).toBe(Math.min(previous.length + CHRONICLE_PAGE, total));
        const runs = [...chronicleRuns(filtered, count, oldestFirst).values()].flat(2);
        expect(runs.map((event) => event.id)).toEqual(prefix.map((event) => event.id));
        expect(new Set(prefix.map((event) => event.id)).size).toBe(prefix.length);
        if (prefix.length === total) {
          expect(new Set(prefix.map((event) => event.id))).toEqual(new Set(readOrder.map((event) => event.id)));
          return;
        }
        previous = prefix;
        count += CHRONICLE_PAGE;
      }
      throw new Error('分页没有在合理页数内结束');
    }), { numRuns: 30 });
  });

  it('候选人物集合去重、稳定排序、含本人，不含只在不可见事件出现的人', () => {
    const events = [
      makeEvent(1, 0, 'death', 3, [4]),
      makeEvent(2, 1, 'death', 1, [1, 6]),
      makeEvent(3, 2, 'death', 1, [9]),
    ];
    expect(visiblePersons(events, 1, false)).toEqual([1, 4, 6]);
    expect(visiblePersons(events, 1, true)).toEqual([1, 4, 6, 9]);
    expect(visiblePersons(events, null, false)).toEqual([4]);
    expect(visiblePersons(events, 7, false)).toEqual([4, 7]);
    fc.assert(fc.property(eventsArb, personArb, fc.boolean(), (list, person, all) => {
      const actual = visiblePersons(list, person, all);
      const expected = new Set<number>();
      if (person !== null) expected.add(person);
      for (const event of list) if (visibleOf(event, person, all)) for (const id of event.who) expected.add(id);
      expect(actual).toEqual([...expected].sort((a, b) => a - b));
      expect(new Set(actual).size).toBe(actual.length);
      expect(actual).toEqual([...actual].sort((a, b) => a - b));
      if (person !== null) expect(actual).toContain(person);
      const hidden = new Set<number>();
      for (const event of list) {
        if (visibleOf(event, person, all)) continue;
        for (const id of event.who) if (!expected.has(id) && id !== person) hidden.add(id);
      }
      for (const id of hidden) expect(actual).not.toContain(id);
    }));
  });
});
