import type { JSX } from 'preact';
import { useMemo } from 'preact/hooks';
import { energyCap } from '../../engine/sim';
import { INTENSE_ENERGY, TRAIN_ENERGY } from '../../engine/systems/activity';
import type { Skill } from '../model';
import { Do, EventList, Fold, Realm, Stitches, useWorld } from '../parts';
import { useStore } from '../store';
import { monthText, realmOf, SKILL, trainingText } from '../text';
import { ContinuousPractice } from './practice';
import { trainingEstimate, trainingReport } from '../training';

/** 只读已存入当前分支的月结。读档后仍可回查，重新安排不沿用上一次的成果。 */
export function TrainingReport({ history = false }: { history?: boolean }): JSX.Element | null {
  const { events, me, world } = useWorld();
  const { report } = useStore();
  const id = me?.id;
  const records = useMemo(() => id === undefined ? [] : events.filter((event) => event.type === 'training_month' && event.who[0] === id).slice(-24).reverse(), [events, id]);
  if (me === null || records.length === 0) return null;
  const last = records[0];
  const summary = trainingReport(world, last, report);
  const total = summary?.total ?? null;
  return <>
    {summary !== null && <div class="training-result" role="status">
      <strong>{monthText(last.month)} {summary.fresh ? '上次修习结算' : '结算'}</strong>
      <p>{trainingText(last)}</p>
      {total !== null && <p>本次推进共练 {total.months} 个月，经验 +{total.xp}，消耗 {total.energy} 能量、{total.coins} 钱。</p>}
    </div>}
    {history && <Fold id="training-log" title={`最近的修习记录（${records.length}）`}><EventList events={records} /></Fold>}
  </>;
}

export function TrainingOptions({ skill, months }: { skill: Skill; months: number }): JSX.Element {
  const { me: self, sim, game } = useWorld();
  const me = self!;
  const active = me.activity?.kind === 'train' && !me.activity.squad ? me.activity : null;
  const xp = me.skills[skill];
  const { next, from, progress } = realmOf(xp);
  const gap = next === undefined ? 0 : next[1] - xp;
  const option = (intense: boolean) => {
    const { gain, months: eta } = trainingEstimate(sim, me, skill, intense, gap);
    const mode = intense ? '苦修' : '修习';
    const same = active?.skill === skill && active.intense === intense && active.total === months;
    const done = `已安排${SKILL[skill]}${mode}，共 ${months} 个月，尚未结算。`;
    return <Do command={{ type: 'train', skill, months, intense }} tone={intense ? undefined : 'main'} done={done}
      unavailable={same ? '已安排，过一个月看进展。' : undefined}
      confirm={active === null ? undefined : `停下当前安排，改为${SKILL[skill]}${mode} ${months} 个月？`}>
      {mode}，每月预计经验 +{gain}，能量 −{intense ? INTENSE_ENERGY : TRAIN_ENERGY}{intense && '，钱币 −1'}{eta !== null && `，约 ${eta} 个月到${next[0]}`}
    </Do>;
  };
  return <>
    <div class="training-skill">
      <strong>{SKILL[skill]}</strong><Realm skill={SKILL[skill]} xp={xp} />
      {next === undefined ? <span>已到化境，累计经验 {xp}</span> : <span>本境经验 {xp - from}/{next[1] - from}（{progress}%），距{next[0]}还差 {gap}</span>}
    </div>
    {active !== null && <div class="actions training-plan">
      <div><strong>{SKILL[active.skill]}{active.intense ? '苦修' : '修习'}</strong>
        {active.left === active.total ? ` 已安排，共 ${active.total} 个月，尚未结算。` : ` 已练 ${active.total - active.left}/${active.total} 个月，剩 ${active.left} 个月。`}
        <Stitches left={active.left} total={active.total} />
      </div>
      <Do command={{ type: 'cancelActivity' }} confirm="停下这次修习？" done="已停下，不再按原计划修习。">停下</Do>
    </div>}
    <TrainingReport history />
    <p>能量 {me.energy}/{energyCap(me)}，钱币 {me.coins}。每月先自然恢复至多 100 能量，再结算修习。</p>
    <div class="actions training-options">{option(false)}{option(true)}</div>
    <ContinuousPractice key={`${game.branch.key}/${me.id}`} skill={skill} months={months} />
    <p class="muted">{sim.allowedXp(me, skill, gap) < gap ? '成年前的经验上限达不到下一境，暂时无法估算月数。' : '按眼下的状态估算，只计实际练习的月份。'}</p>
  </>;
}
