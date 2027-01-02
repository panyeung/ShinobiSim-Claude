import type { JSX } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { present } from '../../engine/sim';
import { relayableEvidence } from '../../engine/systems/relay';
import { SpyPanel } from './espionage';
import type { Belief, Person, RelayEvidence } from '../model';
import { savePrefs, say, useStore } from '../store';
import { beliefText, confidenceText, monthText } from '../text';
import { Do, Explain, Fold, Observer, PersonLink, Section, Select, Sentence, Tabs, usePageGroup, useWorld } from '../parts';
import { PageHead } from '../page-head';
import { groupTodo, summarize } from '../todo';
import { DecisionDiagnostics } from './decisions';

const BASE_GROUPS = [
  { id: 'know', label: '所知', sections: ['view', 'beliefs', 'relay'] },
  { id: 'spy', label: '谍报', sections: ['infiltrate', 'counterspy', 'turned', 'prisoners', 'spy-now'] },
] as const;
const DIAGNOSE = { id: 'diagnose', label: '诊断', sections: ['decisions'] } as const;
type Group = (typeof BASE_GROUPS)[number]['id'] | 'diagnose';

/** 一条可当面转告的位置消息。只选同地、在场的人，不在界面写原信度或对方是否采信。 */
function RelayRow({ healer, evidence, recipients }: { healer: number; evidence: RelayEvidence; recipients: readonly Person[] }): JSX.Element {
  const { names } = useWorld();
  const [picked, setPicked] = useState(recipients[0].id);
  const recipient = recipients.find((item) => item.id === picked) ?? recipients[0];
  return (
    <li>
      <span><Sentence parts={beliefText(names, 'location', String(healer), evidence.value)} /><small>只照你记下的地点说，对方按自己的消息取舍。</small></span>
      <span class="actions">
        <Select label={`把${names.person(healer)}的事说给谁`} value={recipient.id} options={recipients.map((item) => [item.id, item.name] as const)} onChange={setPicked} />
        <Do command={{ type: 'relayHealerLocation', recipientId: recipient.id, healerId: healer, expectedEvidence: evidence }}>转告</Do>
      </span>
    </li>
  );
}

function RelayPanel({ me }: { me: Person }): JSX.Element {
  const { sim } = useWorld();
  const candidates = relayableEvidence(sim, me);
  const recipients = present(me)
    ? sim.living.filter((other) => other.id !== me.id && other.loc === me.loc && present(other)).sort((a, b) => a.id - b.id)
    : [];
  if (candidates.length === 0) return <p class="muted">你还没有可以当面转告的医师去向。</p>;
  if (recipients.length === 0) return <p class="muted">要当面转告，得两人都在这里，没有被俘，也不在路上。</p>;
  return <ul class="rows">{candidates.map(({ healer, evidence }) => (
    <RelayRow key={`${healer}:${evidence.value}:${String(evidence.source)}:${evidence.learned}`} healer={healer} evidence={evidence} recipients={recipients} />
  ))}</ul>;
}

export function IntelPage(): JSX.Element {
  const { world, content, sim, me, names, all } = useWorld();
  const { prefs } = useStore();
  const summary = useMemo(() => summarize(sim, content, me), [sim, content, me]);
  const groups: readonly { id: Group; label: string; sections: readonly string[] }[] = prefs.developer
    ? [BASE_GROUPS[0], BASE_GROUPS[1], DIAGNOSE]
    : [BASE_GROUPS[0], BASE_GROUPS[1]];
  const { group, select } = usePageGroup<Group>('intel', groups, 'know');
  const active: Group = prefs.developer ? group : group === 'diagnose' ? 'know' : group;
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
      <div class="subtabs group-tabs"><Tabs label="情报分组" value={active} options={groups.map((item) => [item.id, item.label] as const)} onChange={select} counts={counts} /></div>
      {active === 'know' && <>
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
        <Section title="当面转告" id="relay" aside={<Explain title="当面转告">
          <p>同在一地、都在场时，可以把你记下的医师去向说给对方。只列你已知的消息；地点照你记下的原样说，对方信不信按自己的取舍。转告的把握是原消息的八折，不等于亲眼所见。</p>
        </Explain>}>
          {me === null ? <Observer /> : <RelayPanel me={me} />}
        </Section>
      </>}
      {active === 'spy' && me !== null && <SpyPanel me={me} />}
      {active === 'diagnose' && prefs.developer && <DecisionDiagnostics />}
    </>
  );
}
