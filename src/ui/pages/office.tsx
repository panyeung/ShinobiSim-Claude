/** 争取当主事：地图页每个定居点里的一栏，以及位子不稳时的提醒。 */
import type { JSX } from 'preact';
import { independenceProblem, RISE } from '../../engine/systems/rise';
import { reasonText } from '../../engine/reasons';
import { bidProblem, incumbentScore, OFFICE, officeScore, supportersOf } from '../../engine/systems/office';
import { Do, PersonLink, useWorld } from '../parts';

function Backers({ ids }: { ids: number[] }): JSX.Element {
  return ids.length === 0 ? <span class="muted">还没有</span> : <span class="people">{ids.map((id) => <PersonLink key={id} id={id} />)}</span>;
}

/** 带着这一地脱离本国。国都和与国主同族时不提。 */
function Independence({ settlement }: { settlement: string }): JSX.Element | null {
  const { sim, me, names } = useWorld();
  const nation = sim.nationOf(settlement);
  if (me === null || nation === undefined || nation.capital === settlement || me.clan === null || me.clan === nation.clan || nation.ruler === me.id) return null;
  const problem = independenceProblem(sim, me, settlement);
  const ruler = nation.ruler === null ? '国主' : names.person(nation.ruler);
  return (
    <>
      <h4>带着{names.settlement(settlement)}自立</h4>
      <p class="muted">另立一国，你做某影。从此没有{nation.name}的援军和调拨，也不在它的盟约里；{ruler}和家人会记恨你。两国休战 {RISE.truce / 12} 年，之后可能开战。</p>
      <p class="muted">要有：原国至少还剩 {RISE.remain} 处定居点、本国合法性低于 {RISE.legitimacy}（眼下 {nation.legitimacy}）、名声 {RISE.renown}、当地支持者 {RISE.supporters} 人。</p>
      {problem !== null && <p class="muted">眼下不行：{reasonText(problem)}。</p>}
      <Do command={{ type: 'declareIndependence', settlement }} tone="bad" confirm={`带着${names.settlement(settlement)}脱离${nation.name}？不能反悔。`}>自立</Do>
    </>
  );
}

/** 默认收起：不想走这条路的人看不到多余的东西。 */
export function OfficeBid({ settlement }: { settlement: string }): JSX.Element | null {
  const { world, sim, me, names } = useWorld();
  const holder = world.offices.find((item) => item.settlement === settlement)?.holder ?? null;
  if (me === null || holder === null || sim.settlement(settlement).province !== me.loc) return null;
  const mine = holder === me.id;
  if (!mine && world.offices.some((item) => item.holder === me.id)) return null;
  const backers = supportersOf(sim, me, me.loc).map((person) => person.id);
  const score = officeScore(sim, me, settlement, backers.length);
  const theirs = incumbentScore(sim, sim.person(holder), settlement);
  const problem = mine ? null : bidProblem(sim, me, settlement);
  return (
    <details class="office">
      <summary>{mine ? '主事之位' : '争取主事'}</summary>
      <p>支持者 {backers.length} 人（自荐至少要 {OFFICE.supporters} 人，每人加 {OFFICE.supporterScore} 分）：<Backers ids={backers} /></p>
      <p class="muted">当地人对你的信任与好感够深，就算支持你。多与人往来、授课、做成事情都能积累。</p>
      {mine ? <><p>旁人要胜过你，评分须高于 {theirs}。</p><Independence settlement={settlement} /></> : (
        <>
          <p>行政经验 {me.skills.administration} / {OFFICE.skill}，名声 {me.renown} / {OFFICE.renown}</p>
          <p>你的评分 {score}，现任{names.person(holder)} {theirs}（含现任的 {OFFICE.incumbent} 分）。{score > theirs ? '现在自荐能接任。' : `现在自荐会落选，还差 ${theirs - score + 1} 分。`}</p>
          <p class="muted">评分看行政、行政职业、出身、年资、野心、名声和支持者。落选后 {OFFICE.cooldown} 个月内不能再试。</p>
          <Do command={{ type: 'seekOffice', settlement }} tone={score > theirs ? 'main' : 'plain'}
            confirm={score > theirs && problem === null ? `接任${names.settlement(settlement)}主事？` : '这次会落选，仍要自荐？'}>自荐主事</Do>
        </>
      )}
    </details>
  );
}

export function OfficeWarning(): JSX.Element | null {
  const { world, me, names } = useWorld();
  const shaken = me === null ? [] : world.offices.filter((item) => item.holder === me.id && item.threat !== undefined);
  if (shaken.length === 0) return null;
  return (
    <>
      {shaken.map((item) => {
        const left = item.threat! + OFFICE.warning - world.month;
        return <p key={item.settlement} class="warn" role="status">有人渐渐能胜过你，{names.settlement(item.settlement)}的主事之位不稳。{left > 0 ? `${left} 个月后对方才可能出面，` : '对方随时可能出面，'}在地图页可以看到你的支持者。</p>;
      })}
    </>
  );
}
