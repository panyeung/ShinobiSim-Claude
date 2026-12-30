import type { JSX } from 'preact';
import { useMemo } from 'preact/hooks';
import { SpyPanel } from './espionage';
import type { Belief } from '../model';
import { savePrefs, say, useStore } from '../store';
import { beliefText, confidenceText, monthText } from '../text';
import { Explain, Fold, Observer, PersonLink, Section, Sentence, Tabs, usePageGroup, useWorld } from '../parts';
import { PageHead } from '../page-head';
import { groupTodo, summarize } from '../todo';

const GROUPS = [
  { id: 'know', label: '所知', sections: ['view', 'beliefs'] },
  { id: 'spy', label: '谍报', sections: ['infiltrate', 'counterspy', 'turned', 'prisoners', 'spy-now'] },
] as const;
type Group = (typeof GROUPS)[number]['id'];

export function IntelPage(): JSX.Element {
  const { world, content, sim, me, names, all } = useWorld();
  const { prefs } = useStore();
  const summary = useMemo(() => summarize(sim, content, me), [sim, content, me]);
  const { group, select } = usePageGroup('intel', GROUPS, 'know');
  const counts: Partial<Record<Group, number>> = { spy: groupTodo(summary, 'intel', 'spy') };
  const truth = (belief: Belief): boolean => {
    switch (belief.topic) {
      case 'location': return world.people[Number(belief.subject)].loc === belief.value && world.people[Number(belief.subject)].died === null;
      case 'alive': return (world.people[Number(belief.subject)].died === null) === (belief.value === 'yes');
      case 'office': return String(world.offices.find((item) => item.settlement === belief.subject)?.holder ?? '') === belief.value;
      case 'ruin': return world.ruins.find((item) => item.id === belief.subject)?.status === belief.value;
      case 'war': return sim.w.wars.some((war) => war.aggressor === belief.subject || war.defender === belief.subject) === (belief.value === 'yes');
    }
  };
  const list = me === null ? [] : [...me.beliefs].sort((a, b) => b.learned - a.learned);
  const table = (rows: typeof list): JSX.Element => (
    <div class="scroll"><table class="table wide"><thead><tr><th>内容</th><th>来源</th><th>何时得知</th><th>可信程度</th>{all && <th>实情</th>}</tr></thead>
      <tbody>{rows.map((belief) => (
        <tr key={belief.topic + belief.subject}><td><Sentence parts={beliefText(names, belief.topic, belief.subject, belief.value)} /></td><td>{belief.source === 'witness' ? '亲眼所见' : <>听<PersonLink id={belief.source} />说</>}</td>
          <td>{monthText(belief.learned)}</td><td>{confidenceText(belief)}（{Math.round(belief.confidence / 100)}%）</td>{all && <td>{truth(belief) ? '属实' : '不实或已过时'}</td>}</tr>
      ))}</tbody></table></div>
  );
  const recent = list.slice(0, 20);
  const older = list.slice(20);
  return (
    <>
      <PageHead page="intel" />
      <div class="subtabs group-tabs"><Tabs label="情报分组" value={group} options={GROUPS.map((item) => [item.id, item.label] as const)} onChange={select} counts={counts} /></div>
      {group === 'know' && <>
        <Section title="视角" id="view" aside={<>
          <Explain title="视角">
            <p>「角色所知」只显示你看见或听说的事，可能过时，也可能是错的。「全知」显示世界的真实情况。</p>
          </Explain>
          <Tabs label="视角" value={prefs.view} options={[['known', '角色所知'], ['all', '全知']]} onChange={(view) => { savePrefs({ view }); say(view === 'all' ? '已切到全知视角。你看到的不会改变角色知道的事。' : '已切到角色所知视角。'); }} />
        </>}>
          <p class="muted">眼下看的是{prefs.view === 'all' ? '全知' : '角色所知'}视角。</p>
        </Section>
        <Section title="你知道的事" id="beliefs">
          {me === null ? <Observer /> : list.length === 0 ? <p class="muted">你还没有留意到什么。推进一个月，看看身边的人和事。</p> : (
            <>
              {table(recent)}
              {older.length > 0 && <Fold id="beliefs-older" title={`更早的（${older.length} 条）`}>{table(older)}</Fold>}
            </>
          )}
        </Section>
      </>}
      {group === 'spy' && me !== null && <SpyPanel me={me} />}
    </>
  );
}
