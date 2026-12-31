import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { ageOf } from '../../engine/sim';
import { beliefOf, concerns } from '../../engine/systems/beliefs';
import { childrenOf } from '../../engine/systems/family';
import { activityText, ageText, healthText, RANK } from '../text';
import { Portrait } from '../doll';
import { Button, Explain, Field, PersonLink, Section, Tabs, usePageGroup, type PageGroup } from '../parts';
import { PageHead } from '../page-head';
import { useSight } from './person';

type Group = 'here' | 'close' | 'heard' | 'living' | 'dead';

const PAGE_SIZE = 100;

const GROUPS: readonly PageGroup<Group>[] = [
  { id: 'here', label: '同在此地', sections: [] },
  { id: 'close', label: '亲近之人', sections: [] },
  { id: 'heard', label: '有所耳闻', sections: [] },
  { id: 'living', label: '所有在世者', sections: [] },
  { id: 'dead', label: '逝者', sections: [] },
];

export function PeoplePage(): JSX.Element {
  const { world, sim, me, names, all, sees, knows, place } = useSight();
  const [page, setPage] = useState(0);
  const [query, setQuery] = useState('');
  const close = me === null ? new Set<number>() : new Set(concerns(sim, me, new Map([[me.id, childrenOf(sim, me.id).map((item) => item.id)]]), new Map([[me.id, world.mentors.map((link) => link.split('>').map(Number)).filter((link) => link.includes(me.id)).map(([a, b]) => (a === me.id ? b : a))]])));
  const groups = GROUPS.filter((item) => (item.id === 'living' || item.id === 'dead' ? all : me !== null));
  const { group: active, select } = usePageGroup('people', groups, me === null ? 'living' : 'here');
  const list = world.people.filter((person) => {
    if (query !== '' && !person.name.includes(query)) return false;
    if (person.id === me?.id) return false;
    if (active === 'here') return person.died === null && person.loc === me!.loc && sees(person);
    if (active === 'close') return close.has(person.id);
    if (active === 'heard') return beliefOf(me!, 'location', String(person.id)) !== undefined || beliefOf(me!, 'alive', String(person.id)) !== undefined;
    return active === 'dead' ? person.died !== null : person.died === null;
  });
  const pages = Math.ceil(list.length / PAGE_SIZE);
  const current = Math.max(0, Math.min(page, pages - 1));
  const start = current * PAGE_SIZE;
  return (
    <>
      <PageHead page="people" />
      <Section title="人物" id="people" aside={<>
        <Explain title="人物">
          <p>这里只列你见过、听说或同在一地的人。不在眼前的生人，所在与伤病不清楚就写不清楚。切到全知视角可以翻看所有在世者和逝者。</p>
        </Explain>
        <Tabs label="人物分组" value={active} options={groups.map((item) => [item.id, item.label] as const)} onChange={(id) => { setPage(0); select(id); }} />
      </>}>
        <Field label="按姓名查找"><input type="search" value={query} onInput={(event) => { setPage(0); setQuery(event.currentTarget.value.trim()); }} /></Field>
        {pages > 1 && <div class="actions" role="group" aria-label="人物翻页">
          <Button disabled={current === 0} onClick={() => setPage(current - 1)}>上一页</Button>
          <span class="muted" role="status">第 {start + 1} 至 {Math.min(start + PAGE_SIZE, list.length)} 人，共 {list.length} 人</span>
          <Button disabled={current === pages - 1} onClick={() => setPage(current + 1)}>下一页</Button>
        </div>}
      {list.length === 0 ? <p class="muted">这里没有符合条件的人。</p> : (
        <div class="scroll">
          <table class="table wide">
            <thead><tr><th>姓名</th><th>年龄</th><th>家族</th><th>职业</th><th>所在</th><th>正在</th><th>伤病</th></tr></thead>
            <tbody>{list.slice(start, start + PAGE_SIZE).map((person) => {
              const seen = sees(person);
              return (
                <tr key={person.id}>
                  <td><span class="who"><Portrait person={person} size={34} crop="head" seen={seen} exact={knows(person)} /><PersonLink id={person.id} /></span></td><td>{ageText(ageOf(world, person))}</td><td>{names.clan(person.clan)}</td>
                  <td>{person.careers.map((item) => `${RANK[item.rank]}${names.career(item.career)}`).join('、') || '无'}</td>
                  <td>{place(person)}</td><td>{seen && person.died === null ? (person.captive !== null ? '被囚' : activityText(names, person.activity)) : '不清楚'}</td><td>{seen ? healthText(person) : '不清楚'}</td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      )}
      </Section>
    </>
  );
}
