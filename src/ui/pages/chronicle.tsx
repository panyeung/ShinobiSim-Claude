import type { JSX } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import type { GameEvent } from '../model';
import { eventText, plain, TOPIC, TOPICS } from '../text';
import { Button, Check, EventList, Explain, Field, Section, Select, useWorld } from '../parts';
import { PageHead } from '../page-head';
import { CombatLog } from './combat';

const PAGE = 150;

/** 按时间顺序切段：战斗单独成段（可展开战报），其余相邻事件合成一段。 */
function runs(events: readonly GameEvent[]): GameEvent[][] {
  const out: GameEvent[][] = [];
  for (const event of events) {
    const last = out.at(-1);
    if (last === undefined || event.type === 'combat' || last[0].type === 'combat') out.push([event]);
    else last.push(event);
  }
  return out;
}

export function ChroniclePage(): JSX.Element {
  const { world, me, names, events, all } = useWorld();
  const [selectedYear, setYear] = useState(-1);
  const [topic, setTopic] = useState('');
  const [query, setQuery] = useState('');
  const [mine, setMine] = useState(false);
  const [major, setMajor] = useState(all);
  const [count, setCount] = useState(PAGE);
  const changed = selectedYear !== -1 || topic !== '' || query !== '' || mine || major !== all;
  const reset = (): void => {
    setYear(-1);
    setTopic('');
    setQuery('');
    setMine(false);
    setMajor(all);
    setCount(PAGE);
  };
  // 年份只取当前视角能见的记录，其他筛选条件不改变年份列表。
  const byYear = useMemo(() => {
    const groups = new Map<number, GameEvent[]>();
    for (let i = events.length - 1; i >= 0; i -= 1) {
      const event = events[i];
      if (!all && event.weight < 3 && (me === null || !event.who.includes(me.id))) continue;
      const year = Math.floor(event.month / 12);
      const group = groups.get(year);
      if (group) group.push(event);
      else groups.set(year, [event]);
    }
    return groups;
  }, [events, all, me]);
  const keyword = query.trim();
  const found = useMemo(() => {
    const out = [];
    for (const [year, group] of byYear) {
      if (selectedYear !== -1 && selectedYear !== year) continue;
      for (const event of group) {
        if (mine && (me === null || !event.who.includes(me.id))) continue;
        if (major && event.weight < 2) continue;
        if (topic !== '' && (TOPIC[event.type] ?? '其他') !== topic) continue;
        if (keyword !== '' && !plain(world, eventText(names, event)).includes(keyword)) continue;
        out.push(event);
      }
    }
    return out;
  }, [byYear, selectedYear, topic, keyword, mine, major, me, world, names]);
  const shown = found.slice(0, count);
  const years = [...new Set(shown.map((event) => Math.floor(event.month / 12)))];
  return (
    <>
      <PageHead page="chronicle" />
      <Section title="编年史" id="chronicle" aside={<>
        <span class="muted">{found.length} 条</span>
        <Explain title="编年史">
          <p>{all ? '这里记着世界上发生过的一切。' : '只记着你经历的事和传遍各地的大事。切到全知视角可以翻看全部。'}</p>
        </Explain>
      </>}>
        <div class="row">
          <Select label="年份" value={selectedYear} options={[[-1, '全部年份'] as const, ...Array.from(byYear.keys(), (year) => [year, `第 ${year + 1} 年`] as const)]} onChange={(value) => { setYear(value); setCount(PAGE); }} />
          <Select label="主题" value={topic} options={[['', '全部'] as const, ...TOPICS.map((item) => [item, item] as const)]} onChange={(value) => { setTopic(value); setCount(PAGE); }} />
          <Field label="查找文字"><input type="search" value={query} onInput={(event) => { setQuery(event.currentTarget.value); setCount(PAGE); }} /></Field>
          {me !== null && <Check label="只看与我有关的" value={mine} onChange={(value) => { setMine(value); setCount(PAGE); }} />}
          <Check label="略去日常琐事" value={major} onChange={(value) => { setMajor(value); setCount(PAGE); }} />
          <Button tone="plain" disabled={!changed} onClick={reset}>恢复默认筛选</Button>
        </div>
      {shown.length === 0 && <p class="muted">没有符合条件的记录。</p>}
      {years.map((year) => {
        const inside = shown.filter((event) => Math.floor(event.month / 12) === year);
        return (
          <div key={year} class="year"><h3 aria-label={`第 ${year + 1} 年`}><span aria-hidden="true">第</span><span aria-hidden="true">{year + 1}</span><span aria-hidden="true">年</span></h3><div>
            {runs(inside).map((run) => (run[0].type === 'combat' ? <CombatLog key={run[0].id} event={run[0]} /> : <EventList key={run[0].id} events={run} />))}
          </div></div>
        );
      })}
      {found.length > count && <Button onClick={() => setCount(count + PAGE)}>再往前翻</Button>}
      </Section>
    </>
  );
}
