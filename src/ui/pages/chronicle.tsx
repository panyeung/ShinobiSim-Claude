import type { JSX } from 'preact';
import { useLayoutEffect, useMemo, useState } from 'preact/hooks';
import type { World } from '../model';
import { CHRONICLE_PAGE, chronicleCandidates, chronicleRuns, createChronicleSearch, personChoices, visiblePersons, visibleYears } from '../chronicle';
import { eventText, plain, TOPICS } from '../text';
import { Button, Check, EventList, Explain, Field, Section, Select, useWorld } from '../parts';
import { PageHead } from '../page-head';
import { CombatLog } from './combat';

const PAGE = CHRONICLE_PAGE;

const defaults = (all: boolean) => ({ all, selectedYear: -1, topic: '', query: '', mine: false, major: all, oldestFirst: false, count: PAGE, who: null as number | null });
type Filters = ReturnType<typeof defaults>;
// 只在当前世界快照内记住查找条件，重新读档或离开世界后不保留。
const recent = new WeakMap<World, Filters>();

export function ChroniclePage(): JSX.Element {
  const { world, me, names, events, all } = useWorld();
  const [filters, setFilters] = useState(() => {
    const saved = recent.get(world);
    return saved?.all === all ? saved : defaults(all);
  });
  useLayoutEffect(() => { recent.set(world, filters); }, [world, filters]);
  const { selectedYear, topic, query, mine, major, oldestFirst, count, who } = filters;
  const changed = selectedYear !== -1 || topic !== '' || query !== '' || mine || major !== all || oldestFirst || count > PAGE || who !== null;
  const filter = (patch: Partial<Omit<Filters, 'all' | 'count'>>): void => {
    setFilters((current) => ({ ...current, ...patch, count: PAGE }));
  };
  const person = me?.id ?? null;
  const byYear = useMemo(() => visibleYears(events, person, all), [events, person, all]);
  const persons = useMemo(() => visiblePersons(events, person, all), [events, person, all]);
  const choices = useMemo(() => personChoices(persons, (id) => world.people[id]?.name ?? '某人'), [persons, world]);
  const search = useMemo(() => {
    const candidates = chronicleCandidates(events, person, all, { selectedYear, topic, query: '', mine, major, who });
    return createChronicleSearch(candidates, (event) => plain(world, eventText(names, event)));
  }, [events, person, all, selectedYear, topic, mine, major, who, world, names]);
  const found = search(query.trim());
  const years = useMemo(() => chronicleRuns(found, count, oldestFirst), [found, count, oldestFirst]);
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
          <Select label="年份" value={selectedYear} options={[[-1, '全部年份'] as const, ...Array.from(byYear.keys(), (year) => [year, `第 ${year + 1} 年`] as const)]} onChange={(value) => filter({ selectedYear: value })} />
          <Select label="人物" value={who ?? -1} options={[[-1, '全部'] as const, ...choices.map(([id, name]) => [id, name] as const)]} onChange={(value) => filter({ who: value === -1 ? null : value })} />
          <Select label="主题" value={topic} options={[['', '全部'] as const, ...TOPICS.map((item) => [item, item] as const)]} onChange={(value) => filter({ topic: value })} />
          <Field label="查找文字"><input type="search" value={query} onInput={(event) => filter({ query: event.currentTarget.value })} /></Field>
          {me !== null && <Check label="只看与我有关的" value={mine} onChange={(value) => filter({ mine: value })} />}
          <Check label="略去日常琐事" value={major} onChange={(value) => filter({ major: value })} />
          <Check label="从最早记录读起" value={oldestFirst} onChange={(value) => filter({ oldestFirst: value })} />
          <Button tone="plain" disabled={!changed} onClick={() => setFilters(defaults(all))}>恢复默认筛选</Button>
        </div>
        {found.length === 0 && <p class="muted">没有符合条件的记录。</p>}
        {Array.from(years, ([year, runs]) => (
          <div key={year} class="year"><h3 aria-label={`第 ${year + 1} 年`}><span aria-hidden="true">第</span><span aria-hidden="true">{year + 1}</span><span aria-hidden="true">年</span></h3><div>
            {runs.map((run) => (run[0].type === 'combat' ? <CombatLog key={run[0].id} event={run[0]} /> : <EventList key={run[0].id} events={run} />))}
          </div></div>
        ))}
        {found.length > count && <Button onClick={() => setFilters({ ...filters, count: count + PAGE })}>{oldestFirst ? '接着往后读' : '再往前翻'}</Button>}
      </Section>
    </>
  );
}
