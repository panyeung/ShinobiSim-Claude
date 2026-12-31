import type { JSX } from 'preact';
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { SKILLS, type Person, type Skill } from '../../engine/types';
import { TALENTS, talentKnown } from '../../engine/systems/talent';
import { bloodText } from '../blood-text';
import { Portrait } from '../doll';
import { familyLayout, familyRegister, familyRoles, kinName, otherEnd, type Kin, type Register, type TreeView } from '../family-tree';
import { Button, Do, EventList, Explain, Facts, Section, Select, Tabs } from '../parts';
import { set } from '../store';
import { ageText, healthText, monthText, SKILL } from '../text';
import { MentorActions } from './mentor';
import { PartnerOffer, useSight } from './person';
import { lessonTerms } from './person-lessons';
import { TreeCanvas } from './tree-canvas';
import './family-tree.css';

const VIEWS = [['family', '家族'], ['blood', '血脉'], ['power', '权力'], ['relations', '关系']] as const;
const PAGE = 24;
const LABELS = { family: '同族与亲属', blood: '已知血脉', power: '族中职分与个人接手', relations: '往来与师承' };

export function FamilyTree({ heirs }: { heirs: readonly Person[] }): JSX.Element | null {
  const { world, sim, all, me, names, events, sees, knows, place } = useSight();
  const book = useMemo(() => familyRegister(world, events, all, sees), [world, events, all]);
  const { register, history, teachers, pupils } = book;
  const { roles, order } = useMemo(() => familyRoles(world, book, heirs), [world, book, heirs]);
  const home = me?.id ?? world.people.find((p) => p.died === null)?.id ?? world.people[0]?.id;
  const [picked, pick] = useState({ id: home, locate: false });
  const chosen = register.has(picked.id) ? picked.id : home;
  const [view, switchTo] = useState<TreeView>('family');
  const [folded, fold] = useState(new Set<number>());
  const [query, search] = useState('');
  const [showDirectory, showList] = useState(false);
  const [group, filter] = useState('');
  const [limit, showMore] = useState(PAGE);
  const [records, showRecords] = useState(10);
  const searchBox = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLUListElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  // 从名单重选同一人也要重新居中。只在本次选人时移焦，避免下一帧夺走新焦点。
  const layout = useMemo(() => familyLayout(register, chosen, view, folded), [register, chosen, view, folded, picked]);
  useLayoutEffect(() => {
    if (!picked.locate) return;
    stage.current?.querySelector<HTMLButtonElement>('.tree-node[aria-pressed=true]')?.focus({ preventScroll: true });
    stage.current?.scrollIntoView({ block: 'start' });
  }, [picked]);
  const current = register.get(chosen);
  if (!current) return null;
  const { person } = current;
  const clan = current.insider ? person.clan : null;
  const branches = world.branches.filter((item) => all || item.clan === me?.clan);
  const branch = (kin: Kin) => kin.insider ? branches.find((item) => item.id === kin.person.branch)?.name : undefined;
  const title = (kin: Kin): string => roles.get(kin.person.id)?.join('、') ?? '';
  const age = (kin: Kin): string => !kin.dated ? '年龄不详' : `${ageText(sim.age(kin.person))}${kin.person.died !== null ? '，已故' : ''}`;
  const bloodline = (p: Person): string => sees(p) ? p.bloodline ? names.bloodline(p.bloodline) : '无血脉' : '血脉不详';
  const blood = (p: Person): string | null => bloodText(sim, all ? null : me, p);
  const social = (p: Person): string => {
    if (p.id === me?.id) return '自己';
    if (teachers.has(p.id)) return '师父';
    if (pupils.has(p.id)) return '弟子';
    const from = me?.id ?? chosen;
    if (from === p.id) return '所选';
    const { affection, trust } = sim.relation(from, p.id);
    return `好感 ${affection}，信任 ${trust}`;
  };
  const label = (kin: Kin): string => {
    if (view === 'relations') return social(kin.person);
    if (view === 'blood') return blood(kin.person) ?? bloodline(kin.person);
    const rank = order.get(kin.person.id);
    if (view === 'power' && rank) return `${title(kin)} 顺位 ${rank}`;
    return title(kin) || branch(kin) || names.clan(kin.person.clan);
  };
  const closeDirectory = (): void => {
    search('');
    showList(false);
    filter('');
    showMore(PAGE);
  };
  const select = (id: number, locate = false): void => {
    pick({ id, locate });
    closeDirectory();
    showRecords(10);
  };
  const locate = (id: number): void => select(id, true);
  const reset = (): void => { fold(new Set()); select(home); };
  const toggle = (): void => {
    const next = new Set(folded);
    if (folded.has(chosen)) next.delete(chosen);
    else next.add(chosen);
    fold(next);
  };
  const hasChildren = current.links.some((link) => link.from === chosen && (link.kind === 'parent' || (link.kind === 'guardian' && view !== 'blood')));
  const found = showDirectory ? [...register.values()].filter((kin) => {
    if (group === 'clan' && (me?.clan === null || kin.person.clan !== me?.clan)) return false;
    if (group === 'roles' && !roles.has(kin.person.id) && !order.has(kin.person.id)) return false;
    if (group === 'mentor' && !teachers.has(kin.person.id) && !pupils.has(kin.person.id)) return false;
    if (group === 'tree' && !layout.positions.has(kin.person.id)) return false;
    if (group.startsWith('branch:') && (!kin.insider || kin.person.branch !== group.slice(7))) return false;
    return kin.person.name.includes(query.trim());
  }) : [];
  const rank = order.get(chosen);
  const exact = knows(person);
  const dead = current.dated && person.died !== null;
  const talents = exact ? SKILLS.filter((key) => talentKnown(person, key)).map((key) => SKILL[key] + TALENTS[person.talent[key]]) : [];
  const familyEvents = history.filter((event) => {
    const involved = event.who.includes(chosen);
    if (event.type === 'couple_formed' || event.type === 'couple_ended') return involved || (clan !== null && event.who.some((id) => world.people[id]?.clan === clan));
    if (event.type.startsWith('clan_')) return clan !== null && (event.data.clan === clan || event.data.other === clan);
    if (event.type.startsWith('branch_')) return involved || (clan !== null && event.who.some((id) => world.people[id]?.clan === clan));
    return false;
  }).reverse();
  const life = history.filter((event) => event.who.includes(chosen)).slice(-8).reverse();
  const portrait = (kin: Kin, size: number) => kin.dated
    ? <Portrait person={kin.person} size={size} crop="head" seen={sees(kin.person)} exact={knows(kin.person)} />
    : <span class="tree-unknown" aria-label="容貌不详">？</span>;
  const nameButton = (id: number) => <button key={id} type="button" class={`person${id === me?.id ? ' self' : ''}`} onClick={() => locate(id)}>{names.person(id)}</button>;
  const side = (kin: Kin, relation: string) => {
    const self = kin.person.id === me?.id;
    const role = title(kin);
    return <>
      <span class="tree-identity">
        {portrait(kin, 40)}
        <span><b class={self ? 'tree-self' : ''}>{kin.person.name}</b><small>{age(kin)}</small></span>
      </span>
      <small>{self ? '自己' : relation} {label(kin)}{role && (view === 'blood' || view === 'relations') ? `，${role}` : ''}</small>
    </>;
  };
  return <Section title="族谱" id="tree" aside={<>
    <Tabs label="族谱视图" value={view} options={VIEWS} onChange={switchTo} />
    <Explain title="族谱">
      <p>点名字把人移到当中，图里只画近几代。拖动画布，双指开合可缩放。名单能查到图外的人和已折叠的支系。查找时按向下键进入名单，只有一个结果时按回车就能定位。在名单里按退出键回到查找框。</p>
      <p>亲子画实线，监护画虚线，现有伴侣画双线。血脉图只连亲子。外族的家事，只有亲历或传开的才记下。</p>
      <p>画布内用方向键选人，同时按住上档键可平移。加减号缩放，数字零居中，起始键回到开头。</p>
    </Explain>
  </>}>
    <div class="tree-search">
      <input ref={searchBox} aria-label="按姓名查找族谱" type="search" placeholder="按姓名查找" value={query}
        onInput={(event) => {
          const value = event.currentTarget.value;
          search(value);
          if (value.trim()) showList(true);
          showMore(PAGE);
        }}
        onKeyDown={(event) => {
          if (event.isComposing || !showDirectory) return;
          if (event.key === 'Escape') {
            event.preventDefault();
            closeDirectory();
          } else if (event.key === 'ArrowDown' && found.length) {
            event.preventDefault();
            results.current?.querySelector('button')?.focus();
          } else if (event.key === 'Enter' && query.trim() && found.length === 1) {
            event.preventDefault();
            locate(found[0].person.id);
          }
        }} />
      <button type="button" class="button" aria-expanded={showDirectory} onClick={() => showDirectory ? closeDirectory() : showList(true)}>{showDirectory ? '收起名单' : '名单'}</button>
      <Button onClick={reset}>{me ? '回到自己' : '回到起点'}</Button>
    </div>
    {showDirectory && <div class="tree-directory" role="group" aria-label="族谱名单" onKeyDown={(event) => {
      if (event.isComposing || event.key !== 'Escape' || !(event.target instanceof HTMLButtonElement)) return;
      event.preventDefault();
      closeDirectory();
      searchBox.current?.focus();
    }}>
      <Select label="名单范围" value={group} onChange={(value) => { filter(value); showMore(PAGE); }} options={[
        ['', '全部已知人物'], ['tree', '图中人物'], ['roles', '族中职分与接手顺位'],
        ...(me ? [['mentor', '我的师徒'] as const] : []),
        ...(me?.clan ? [['clan', '本族'] as const] : []),
        ...branches.map((item) => [`branch:${item.id}`, item.name] as const),
      ]} />
      <p aria-live="polite">{found.length ? `共 ${found.length} 人` : '没有查到此人。'}</p>
      <ul ref={results}>{found.slice(0, limit).map((kin) => <li key={kin.person.id}><button type="button" onClick={() => locate(kin.person.id)}>
        {side(kin, layout.positions.get(kin.person.id)?.relation ?? '图外')}
      </button></li>)}</ul>
      {found.length > limit && <Button onClick={() => showMore(limit + PAGE)}>再看 {Math.min(found.length - limit, PAGE)} 人</Button>}
    </div>}
    <span class="hidden" id="tree-keys">方向键选人，上档键和方向键平移，加减号缩放。</span>
    <div class="tree-stage" ref={stage}>
      <TreeCanvas layout={layout} chosen={chosen} select={select} home={reset} folded={folded.has(chosen)} fold={hasChildren ? toggle : undefined} blood={view === 'blood'}
        card={(node) => side(register.get(node.id)!, node.relation)} />
      <div class="tree-detail" role="region" aria-label="所选人物">
        <div class="tree-head">
          {portrait(current, 56)}
          <div aria-live="polite"><h3>{person.name}</h3><small>{age(current)} {title(current)}</small></div>
          <Button onClick={() => set({ person: chosen })}>人物卡</Button>
        </div>
        <p>{branch(current) ?? names.clan(person.clan)}，{dead ? `殁于${monthText(person.died!)}` : place(person)}</p>
        <Facts items={[
          ['伤病', sees(person) && !dead ? healthText(person) : '不详'],
          ['天赋', talents.join('、') || '尚不清楚'],
          ['血脉', [bloodline(person), blood(person)].filter(Boolean).join('，')],
          ...(me && person.id !== me.id ? [['接手', rank ? `默认第 ${rank} 位${world.player.heir === chosen ? '，已指定' : ''}` : '未列入已知顺位'] as const] : []),
        ]} />
        {view === 'relations' && me && me.id !== chosen && <p>你对对方的好感 {sim.relation(me.id, chosen).affection}，信任 {sim.relation(me.id, chosen).trust}。{sees(person) ? `对方对你的好感 ${sim.relation(chosen, me.id).affection}，信任 ${sim.relation(chosen, me.id).trust}。` : '对方的心意不详。'}</p>}
        <div class="tree-kin">
          {current.links.length === 0 ? <p class="muted">亲缘不详。</p> : current.links.map((link) => <span key={`${link.kind}-${link.from}-${link.to}`}>{kinName(link, chosen)} {nameButton(otherEnd(link, chosen))}</span>)}
        </div>
        {me && chosen !== me.id && !dead && <TreeActions key={chosen} person={person} register={register} rank={rank} near={sees(person)} />}
        <details><summary>生平</summary><EventList events={life} empty="尚无可查的生平记载。" /></details>
      </div>
    </div>
    <div class="tree-index">
      <strong>{LABELS[view]}</strong>
      {view === 'family' && <span>{clan ? `${names.clan(clan)}，有 ${branches.filter((item) => item.clan === clan).length} 支分家。` : '仅列已知亲缘。'}从名单可查各支族人。</span>}
      {view === 'blood' && <span>只连有记载的亲生父母与子女。血脉与血继按所知列出。</span>}
      {view === 'power' && <>
        <span>接手人继续你的故事。族长主理宗家，家督掌管分家。</span>
        <div class="tree-kin">{[...roles].filter(([id]) => (clan !== null && register.get(id)!.person.clan === clan) || roles.get(id)?.includes('接手人')).map(([id, titles]) =>
          <span key={id}>{titles.join('、')} {nameButton(id)}</span>)}</div>
      </>}
      {view === 'relations' && <>
        <span>{me ? '图中好感与信任是你对各人的心意。' : '图中好感与信任是所选人物对各人的心意。'}</span>
        {me && <div class="tree-kin">{[...teachers, ...pupils].map((id) => <span key={id}>{teachers.has(id) ? '师父' : '弟子'} {nameButton(id)}</span>)}</div>}
      </>}
    </div>
    <details class="tree-records"><summary>家族记事（{familyEvents.length}）</summary>
      <EventList events={familyEvents.slice(0, records)} empty="暂无可查的联姻、分家或族中大事。" />
      {familyEvents.length > records && <Button onClick={() => showRecords(records + 10)}>更早的记事</Button>}
    </details>
  </Section>;
}

function TreeActions({ person, register, rank, near }: { person: Person; register: Register; rank?: number; near: boolean }): JSX.Element {
  const { me, world, sim } = useSight();
  const [skill, choose] = useState<Skill>('taijutsu');
  const { id } = person;
  return <details class="tree-actions">
    <summary>互动与传承</summary>
    {near ? <>
      <div class="actions">
        <Do command={{ type: 'spendTime', target: id }}>一起消磨时间</Do>
        <PartnerOffer person={person} register={register} />
      </div>
      <Select label="指点或拜师" value={skill} options={SKILLS.map((item) => [item, SKILL[item]] as const)} onChange={choose} />
      <small>向{person.name}求教，{lessonTerms(sim, person, me!)}</small>
      <div class="actions">
        <Do command={{ type: 'teach', student: id, skill }}>指点{SKILL[skill]}</Do>
        <Do command={{ type: 'requestLesson', teacher: id, skill }}>拜师学{SKILL[skill]}</Do>
      </div>
      <MentorActions id={id} />
    </> : <p class="muted">要与对方同在一地，才能往来、指点、拜师或结为伴侣。</p>}
    {rank ? world.player.heir === id
      ? <Do command={{ type: 'setHeir', heir: null }} confirm="恢复按默认顺序接手？">撤销指定</Do>
      : <Do command={{ type: 'setHeir', heir: id }} confirm={`指定${person.name}接手你的故事？`}>指定继承人</Do>
      : <p class="muted">只能指定接手顺位中的人。</p>}
  </details>;
}
