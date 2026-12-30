import type { Belief, PopCause, Settlement } from '../../engine/types';
import { priceIndex, type PriceKind } from '../../engine/systems/prices';
import type { JSX } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { findPath, present } from '../../engine/sim';
import { ratesOf } from '../../engine/systems/economy';
import { beliefOf } from '../../engine/systems/beliefs';
import type { Province } from '../../engine/content';
import { confidenceText, CREATURE_GOAL, monthText, RESOURCE, RUIN_STATUS, spanText } from '../text';
import { Picture } from '../picture';
import { placed } from '../map-layout';
import { Do, Facts, PersonLink, Section, useFocus, useWorld } from '../parts';
import { PageHead } from '../page-head';
import { LoreLink } from './lore';
import { OfficeBid } from './office';
import { SchoolPanel } from './school';
import { HospitalPanel } from './hospital';
import { treatment } from '../../engine/systems/customs';
import { TREATMENT_TEXT } from '../text';

/** 两点之间按月数落针：一针一个月。 */
function stitches(a: Province, b: Province, months: number): { x1: number; y1: number; x2: number; y2: number }[] {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const length = Math.hypot(dx, dy);
  const [ux, uy] = [dx / length, dy / length];
  const [from, to] = [36, length - 36];
  const step = (to - from) / months;
  const gap = Math.min(16, step * 0.3);
  return Array.from({ length: months }, (_, index) => {
    const [s, e] = [from + index * step + gap / 2, from + (index + 1) * step - gap / 2];
    return { x1: a.x + ux * s, y1: a.y + uy * s, x2: a.x + ux * e, y2: a.y + uy * e };
  });
}

const PRICE_KINDS: [PriceKind, string][] = [['food', '粮价'], ['materials', '材料装备'], ['labor', '人工'], ['medicine', '诊金']];

const POP_CAUSE: Record<PopCause, string> = { fed: '粮足', hunger: '缺粮', war: '打仗', fever: '疫病' };

/** 现在多少人，上一季怎么变的。 */
const populationText = (town: Settlement): string => town.trend === undefined || town.trend.delta === 0 ? String(town.population)
  : `${town.population}（上季 ${town.trend.delta > 0 ? '+' : '−'}${Math.abs(town.trend.delta)}：${town.trend.causes.map((cause) => POP_CAUSE[cause]).join('、')}）`;

export function StitchMap({ provinces: listed, routes, marks = {}, chosen = null, here = null, onRoad = false, path = [], onChoose }: {
  provinces: readonly Province[]; routes: readonly { id: string; a: string; b: string; months: number }[]; marks?: Record<string, string>; chosen?: string | null; here?: string | null; onRoad?: boolean; path?: readonly string[]; onChoose?: (id: string) => void;
}): JSX.Element {
  const provinces = useMemo(() => placed(listed, routes), [listed, routes]);
  const at = (id: string): Province => provinces.find((item) => item.id === id)!;
  // 窄屏上版图比屏幕宽，打开时先滚到自己所在的那一省。
  const frame = useRef<HTMLDivElement>(null);
  const left = Math.min(60, ...provinces.map((item) => item.x - 70));
  const width = Math.max(720, Math.max(...provinces.map((item) => item.x)) + 70 - left);
  useEffect(() => {
    const box = frame.current;
    const spot = provinces.find((item) => item.id === (here ?? chosen));
    if (box === null || spot === undefined) return;
    box.scrollLeft = ((spot.x - left) * box.scrollWidth) / width - box.clientWidth / 2;
  }, [provinces, here]);
  // 画框随版图大小走，四周留出圆圈与字的位置。
  const top = Math.min(40, ...provinces.map((item) => item.y - 45));
  const height = Math.max(444, Math.max(...provinces.map((item) => item.y)) + 80 - top);
  const onPath = (a: string, b: string): boolean => path.some((id, index) => index > 0 && ((id === a && path[index - 1] === b) || (id === b && path[index - 1] === a)));
  return (
    <div class="map-scroll" ref={frame}><svg class="map" viewBox={`${left} ${top} ${width} ${height}`} style={width > 800 ? { minWidth: `${Math.round(width * 0.62)}px` } : undefined} role="group" aria-label="各省与道路">
      {routes.map((route) => (
        <g key={route.id} class={`route${onPath(route.a, route.b) ? ' on' : ''}`}><title>{`${at(route.a).name}到${at(route.b).name}，${route.months} 个月`}</title>
          {stitches(at(route.a), at(route.b), route.months).map((line, index) => <line key={index} {...line} />)}</g>
      ))}
      {provinces.map((item) => (
        <g key={item.id} class={`province${chosen === item.id ? ' chosen' : ''}${here === item.id ? ' here' : ''}`} transform={`translate(${item.x} ${item.y})`}
          {...(onChoose === undefined ? {} : { role: 'button', tabindex: 0, 'aria-pressed': chosen === item.id, 'aria-label': `${item.name}${here === item.id ? onRoad ? '，行至这一带' : '，你在这里' : ''}`, onClick: () => onChoose(item.id), onKeyDown: (event: KeyboardEvent) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onChoose(item.id); } } })}>
          <circle r="26" />
          <path class="glyph" d={GLYPH[item.id] ?? GLYPH.other} />
          <text y="46">{item.name}</text>
          {marks[item.id] !== undefined && <text class="mark" y="62">{marks[item.id]}</text>}
        </g>
      ))}
    </svg></div>
  );
}

/** 每省一个刺子纹样，线条走向取自地形。由内容写成的省都用最后这一个。 */
const GLYPH: Record<string, string> = {
  p1: 'M-14 8q4-14 7 0M-4 10q4-20 8 0M7 8q4-14 7 0', p2: 'M-15-6q7.5-7 15 0t15 0M-15 3q7.5-7 15 0t15 0M-15 12q7.5-7 15 0t15 0',
  p3: 'M-15-10L-3 12M15-10L3 12M-9-10L0 6L9-10', p4: 'M-15 10L-4-11L3 2L8-6L15 10M-8-3L-4 0L0-4', p5: 'M-15 10h30M-12 4h24M-8-2h16M-4-8h8',
  p6: 'M-15 8q8-10 15-2t15-4M-15 0q8-10 15-2t15-4M8-12a4 4 0 1 0 .1 0', p7: 'M-8 6v-9a8 8 0 0 1 16 0v9zM-12 6h24M0 6v5', p8: 'M-15-9h16v19M1-3l7 3M1 4l12 5M8-10l4 3 4-3',
  other: 'M-13 0L0-13L13 0L0 13zM-6 0L0-6L6 0L0 6z',
};
// 五大国版图的省按地形借用自带八省的纹样。
for (const [kind, ids] of Object.entries({ p1: ['pf3'], p2: ['ps1'], p3: ['pe1', 'pe3', 'ps2'], p4: ['pe2'], p5: ['pt1', 'pt2'], p6: ['pf1', 'pf2'], p7: ['ps3'], p8: ['pt3'] })) for (const id of ids) GLYPH[id] = GLYPH[kind];

export function MapPage(): JSX.Element {
  const { world, content, sim, me, names, all } = useWorld();
  const focus = useFocus('provinces');
  const [chosen, choose] = useState<string>(focus ?? (me !== null && me.loc.startsWith('p') ? me.loc : 'p1'));
  const here = me !== null && me.loc.startsWith('p') ? me.loc : null;
  // 赶路时坐标跟着路段变化，停下或到达后才看得见当地实况。
  const journey = me?.activity?.kind === 'travel' ? me.activity : null;
  const local = me !== null && here === chosen && present(me);
  const seen = all || local;
  const source = (belief: Belief): string => `${monthText(belief.learned)}${belief.source === 'witness' ? '亲眼所见' : `听${names.person(belief.source)}说`}，${confidenceText(belief)}`;
  const province = content.get('provinces', chosen);
  const route = journey !== null || here === null || here === chosen ? null : findPath(content, here, chosen);
  const path = journey === null ? route?.path : journey.path.slice(journey.leg - 1);
  const settlements = sim.local(chosen);
  const ruins = world.ruins.filter((item) => item.province === chosen);
  const creatures = world.creatures.filter((item) => item.alive && item.province === chosen);
  const people = sim.living.filter((person) => person.loc === chosen && person.id !== me?.id && present(person));
  const marks = Object.fromEntries(content.provinces.map((item) => [item.id, sim.local(item.id).map((entry) => sim.nationOf(entry.id)?.name).filter((name, index, list) => name !== undefined && list.indexOf(name) === index).join('、')]).filter(([, name]) => name !== ''));
  return (
    <>
      <PageHead page="map" />
      <StitchMap provinces={content.provinces} routes={content.routes} marks={marks} chosen={chosen} here={here} onRoad={journey !== null} path={path} onChoose={choose} />
      <p class="caption">一针是一个月的路程。{here === null ? '' : journey === null ? `你在${names.place(here)}。`
        : `行至${names.place(here)}一带，前往${names.place(journey.path.at(-1))}还需 ${spanText(journey.left)}。想改道，先在近况里停下。`}</p>
      <Section title={province.name} aside={<span class="muted">{province.terrain}<LoreLink about={`provinces:${chosen}`} name={province.name} /></span>}>
        <Picture kind="places" id={chosen} />
        <p class="prose">{province.desc}</p>
        {route !== null && <div class="actions"><Do command={{ type: 'travel', to: chosen }} tone="main">动身前往，{route.months} 个月</Do><span class="muted">途经{route.path.slice(1).map(names.place).join('、')}</span></div>}
        {settlements.length === 0 && <p class="muted">没有定居点。</p>}
        {settlements.map((item) => {
          const holder = world.offices.find((office) => office.settlement === item.id)?.holder ?? null;
          const rates = ratesOf(sim, item.id);
          const known = me === null ? undefined : beliefOf(me, 'office', item.id);
          return (
            <div key={item.id} class="block">
              <h3>{item.name}<small>{sim.nationOf(item.id)?.name ?? '无主之地'}</small></h3>
              {seen ? (
                <Facts items={[['人口', populationText(item)], [RESOURCE.food, `${item.stock.food}（每月 +${rates.foodMade} −${rates.foodUsed}）`], [RESOURCE.materials, `${item.stock.materials}（每月 +${rates.materialsMade} −${rates.materialsUsed}）`], [RESOURCE.coins, item.stock.coins],
                  ['主事', holder === null ? '空缺' : <PersonLink id={holder} />], ...(world.underground?.markets.some((entry) => entry.settlement === item.id) ? [['黑市', '有'] as [string, string]] : []), ['机构', world.institutions.filter((entry) => entry.settlement === item.id).map((entry) => names.blueprint(entry.blueprint)).join('、') || '无']]} />
              ) : <p class="muted">{known === undefined ? '你不清楚那里的近况。' : `${known.value === '' ? '主事空缺' : `${names.person(Number(known.value))}主事`}（${source(known)}）。`}</p>}
              {me !== null && (() => {
                const nation = sim.nationOf(item.id);
                const how = nation === undefined ? 'native' : treatment(sim, nation, me);
                return how === 'native' ? null : <p class="muted">待你：{TREATMENT_TEXT[how]}</p>;
              })()}
              {seen && item.books !== undefined && <p class="muted">村库上一季：委托抽成 {item.books.commission}，物产 {item.books.industry}，居民税 {item.books.tax}，国库拨款 {item.books.grant}；发俸禄 {item.books.stipend}，维护 {item.books.upkeep}，上缴 {item.books.remit}。</p>}
              {seen && <p class="muted">行情（底价 100）：{PRICE_KINDS.map(([kind, name]) => `${name} ${priceIndex(sim, item, kind)}`).join('，')}。</p>}
              {(local || (me !== null && holder === me.id)) && <OfficeBid settlement={item.id} />}
              <SchoolPanel settlement={item.id} here={local} />
              <HospitalPanel settlement={item.id} here={local} />
            </div>
          );
        })}
        {ruins.map((ruin) => {
          const belief = me === null ? undefined : beliefOf(me, 'ruin', ruin.id);
          return <p key={ruin.id}>此地有遗迹「{names.ruin(ruin.id)}」，{seen ? RUIN_STATUS[ruin.status] : belief === undefined ? '情况不明' : `据说${RUIN_STATUS[belief.value]}（${source(belief)}）`}。</p>;
        })}
        {seen && creatures.map((creature) => <p key={creature.id}>{names.creature(creature.id)}正在此地，{CREATURE_GOAL[creature.goal]}。</p>)}
        {seen && <><h3>在此地的人</h3>{people.length === 0 ? <p class="muted">没有别人。</p> : <p class="people">{people.map((person) => <PersonLink key={person.id} id={person.id} />)}</p>}</>}
      </Section>
    </>
  );
}
