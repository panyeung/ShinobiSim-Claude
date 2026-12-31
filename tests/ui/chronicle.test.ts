import { describe, expect, it, vi } from 'vitest';
import type { GameEvent } from '../../src/ui/model';
import { chronicleRuns, createChronicleSearch, visibleYears } from '../../src/ui/chronicle';

const entry = (id: number, month: number, type = 'story', weight: GameEvent['weight'] = 1): GameEvent =>
  ({ id, month, type, weight, who: [id], data: {} });

describe('编年史查找与翻页', () => {
  it('按当前视角列出年份，同月新事在前，不泄露只有旁人琐事的年份', () => {
    const events = [entry(1, 11), entry(2, 12), entry(3, 24, 'story', 3), entry(4, 24)];
    expect([...visibleYears(events, 1, false)]).toEqual([[2, [events[2]]], [0, [events[0]]]]);
    expect([...visibleYears(events, null, true)]).toEqual([[2, [events[3], events[2]]], [1, [events[1]]], [0, [events[0]]]]);
  });

  it('按记录数截断，战报各自成段，翻页后同年普通记录接成一段', () => {
    const rows = [entry(1, 12), entry(2, 12, 'combat'), entry(3, 12, 'combat'), entry(4, 12), entry(5, 12), entry(6, 11)];
    const [a, b, c, d, e, f] = rows;
    expect([...chronicleRuns(rows, 4)]).toEqual([[1, [[a], [b], [c], [d]]]]);
    expect([...chronicleRuns(rows, 150)]).toEqual([[1, [[a], [b], [c], [d, e]]], [0, [[f]]]]);
    expect([...chronicleRuns([], 150)]).toEqual([]);
  });

  it('顺读从最早可见记录起，同月按发生顺序排列，翻页不改写原列表', () => {
    const first = entry(1, 11);
    const battle = entry(2, 12, 'combat', 3);
    const latest = entry(3, 12, 'story', 3);
    const visible = [...visibleYears([entry(0, 0), first, battle, latest], 1, false).values()].flat();
    expect([...chronicleRuns(visible, 2, true)]).toEqual([[0, [[first]]], [1, [[battle]]]]);
    expect([...chronicleRuns(visible, 150, true)]).toEqual([[0, [[first]]], [1, [[battle], [latest]]]]);
    expect(visible).toEqual([latest, battle, first]);
  });

  it('逐字缩小范围，回删、改词和更换候选时找回之前被排除的记录', () => {
    const events = [entry(1, 20), entry(2, 19), entry(3, 18)];
    const describeEvent = vi.fn((event: GameEvent) => ['赔款 6 钱', '赔款 8 钱', '议和'][event.id - 1]);
    const search = createChronicleSearch(events, describeEvent);
    expect(search('')).toBe(events);
    expect(describeEvent).not.toHaveBeenCalled();
    expect(search('赔款')).toEqual(events.slice(0, 2));
    describeEvent.mockClear();
    expect(search('赔款 6')).toEqual([events[0]]);
    expect(describeEvent).toHaveBeenCalledTimes(2);
    expect(search('赔款')).toEqual(events.slice(0, 2));
    expect(search('议和')).toEqual([events[2]]);
    expect(search('议和后')).toEqual([]);
    expect(search('议和以后')).toEqual([]);
    expect(search('款 8')).toEqual([events[1]]);
    expect(search('赔款 8 钱')).toEqual([events[1]]);
    expect(search('')).toEqual(events);
    expect(createChronicleSearch([events[0]], describeEvent)('议和')).toEqual([]);
  });
});
