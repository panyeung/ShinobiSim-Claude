import type { JSX } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { supplies } from '../../store/practice';
import type { GoodId, Skill } from '../../engine/types';
import { GOODS } from '../../engine/systems/supply';
import { TRAIN_ENERGY, INTENSE_ENERGY } from '../../engine/systems/activity';
import { contractOf } from '../../engine/systems/contracts';
import { errandOf } from '../../engine/systems/errands';
import { treatmentOptions } from '../../engine/systems/health';
import { Button, Check, Modal, NumberField, Select, useWorld } from '../parts';
import { newPlan, nextPractice, reached, rememberPlan, storedPlan, speeds, type PracticePlan, type PracticeStep } from '../practice';
import { getState, practiceStep, savePrefs, set, useStore } from '../store';
import { monthText, percent, REALMS, realmOf, SKILL } from '../text';

export function ContinuousPractice({ skill, months }: { skill: Skill; months: number }): JSX.Element {
  const { game, world, me } = useWorld();
  const { busy } = useStore();
  const [open, show] = useState<{ plan: PracticePlan; saved: boolean } | null>(null);
  const key = game.branch.key;
  const draft = storedPlan(key, world);
  return <>
    <div class="actions practice-entry">
      <Button disabled={busy !== null} onClick={() => show({ plan: newPlan(skill, months), saved: false })}>连续修习</Button>
      {draft && <Button disabled={busy !== null} onClick={() => show({ plan: draft, saved: true })}>查看上次的{SKILL[draft.skill]}计划</Button>}
      <small>按月数或境界推进，遇事停下。</small>
    </div>
    {open && me && <PracticeDialog key={`${key}/${me.id}`} initial={open.plan} savedDraft={open.saved} storage={key} close={() => show(null)} />}
  </>;
}

function describe(step: PracticeStep, name: (id: number) => string): string {
  const order = step.command;
  switch (order.type) {
    case 'train': return `${order.intense ? '苦修' : '修习'}一个月，消耗 ${order.intense ? INTENSE_ENERGY : TRAIN_ENERGY} 能量`;
    case 'rest': return '休养一个月，能量够用后再练';
    case 'pursueContract': return '做完已接的本地差事，占一个月';
    case 'accompany': return `陪${name(order.pupil)}修习一个月，消耗 ${TRAIN_ENERGY} 能量`;
    case 'buyGood': return `向当地城镇买一份${GOODS[order.good].name}，当月办妥`;
    case 'seekCare': return `请${name(order.healer)}诊治，失败也会收取诊金并损失二十点生命`;
  }
}

type Change = (patch: Partial<PracticePlan>) => void;
function Permissions({ plan, change }: { plan: PracticePlan; change: Change }): JSX.Element {
  const { sim, me: self, world } = useWorld();
  const me = self!;
  const job = contractOf(sim, me.id);
  const pupils = (world.bonds ?? []).filter(item => item.mentor === me.id && !item.heir && world.people[item.pupil].loc === me.loc && world.people[item.pupil].died === null);
  const mild = treatmentOptions(me).some(t => t.severity === 1 && (t.target === 'fever' || t.target.startsWith('injury:')));
  return <details class="practice-policy">
    <summary>授权、风险与暂停</summary>
    <div class="checks">
      <Check label="允许修习" value={plan.train} onChange={train => change({ train })} />
      <Check label="能量不足时休养" value={plan.rest} onChange={rest => change({ rest })} />
      <Check label="跨入新境界暂停" value={plan.onRealm} onChange={onRealm => change({ onRealm })} />
      <Check label="获得新资格时暂停" value={plan.onQualification} onChange={onQualification => change({ onQualification })} />
    </div>
    <h3>可选代办</h3>
    <p class="muted">每件只办一次，依次在修习前办理。不会接新合约、出远门或替你做重大决定。</p>
    {job?.goal.kind === 'errand' ? <Check label={`先做差事「${errandOf(sim, job.goal).title}」`} value={plan.work} onChange={work => change({ work })} />
      : <small>工作只限已接下的本地单月差事。</small>}
    {mild || plan.care ? <Check label="就近求医一次" hint="只治轻伤或轻微热病，先看把握，再看诊金。" value={plan.care} onChange={care => change({ care })} />
      : <small>有轻伤或轻微热病时可选就近求医。</small>}
    <div class="row">
      <Select<string> label="日常采购" value={plan.good ?? ''} options={[['', '不采购'], ...supplies.map(g => [g, `${GOODS[g].name}一份`] as const)]}
        onChange={value => change({ good: value === '' ? null : value as GoodId })} />
      <Select<number> label="陪练一个月" value={plan.pupil ?? -1} options={[[-1, '不教导'], ...pupils.map(b => [b.pupil, world.people[b.pupil].name] as const)]}
        onChange={id => change({ pupil: id === -1 ? null : id })} />
    </div>
    <div class="row">
      <NumberField label="最高失败率（%）" min={0} max={100} value={plan.risk / 100} onChange={value => change({ risk: value * 100 })} />
      <Select label="通知" value={plan.detailed ? 'all' : 'important'} options={[[ 'all', '逐步显示' ], [ 'important', '只看重要消息' ]]} onChange={value => change({ detailed: value === 'all' })} />
    </div>
    <small>风险上限只用于已授权的日常差事与求医。遇到决定、重伤、交锋、婚育、继承和重大突破都会停下。</small>
  </details>;
}

const practiceGoal = (plan: PracticePlan): string => plan.realm === null ? `练满 ${plan.months} 个月` : `练到${REALMS[plan.realm][0]}`;

function PracticeDialog({ initial, savedDraft, storage, close }: { initial: PracticePlan; savedDraft: boolean; storage: string; close: () => void }): JSX.Element {
  const { game, me: self, sim, world, names } = useWorld();
  const me = self!;
  const [plan, update] = useState(initial);
  const [previous, clearPrevious] = useState(() => savedDraft ? null : storedPlan(storage, world));
  const [replace, confirmReplace] = useState(false);
  const pendingReplacement = previous !== null && !replace;
  const [speed, pace] = useState<number>(1);
  const [running, run] = useState(false);
  const [sending, send] = useState(false);
  const [message, notify] = useState(initial.elapsed || initial.spent ? '上次的计划已暂停。请核对目标并重新授权代办和预算。' : '');
  const [receipt, record] = useState('');
  const busy = useRef(false);
  const ownsDraft = useRef(savedDraft);
  const discard = useRef(false);
  const alive = useRef(true);
  const timer = useRef<number | undefined>(undefined);
  const play = useRef(false);
  const complete = reached(world, plan) && (plan.elapsed > 0 || plan.trained > 0) && !!message;
  const next = nextPractice(sim, plan);
  const mode = plan.intense ? '苦修' : '修习';
  const goal = practiceGoal(plan);
  const change: Change = patch => { update({ ...plan, ...patch }); notify(''); };
  const pause = () => {
    play.current = false;
    window.clearTimeout(timer.current);
    run(false);
    if (busy.current) getState().busy?.cancel?.();
    notify(busy.current ? '正在停下，核对最后一次保存。' : '已暂停。');
  };
  const finish = (discard: boolean) => {
    if (busy.current) return;
    if ((discard || complete) && ownsDraft.current && storedPlan(storage, getState().game?.world ?? world)) rememberPlan(storage, null);
    close();
  };
  const tick = async () => {
    if (!alive.current || busy.current || getState().busy || getState().game !== game || document.hidden) return;
    const step = nextPractice(sim, plan);
    if (typeof step === 'string') {
      pause();
      notify(step);
      return;
    }
    busy.current = true;
    send(true);
    let saved;
    try {
      saved = await practiceStep({ key: game.branch.key, id: me.id, revision: world.revision, command: step.command, budget: plan.budget, risk: plan.risk }, plan);
    } catch {
      play.current = false;
      if (alive.current) {
        run(false);
        notify('本次结算异常，请重新打开存档核对进度。');
      }
      return;
    } finally {
      busy.current = false;
      if (alive.current) send(false);
    }
    if (!alive.current) return;
    if (discard.current) {
      if (saved && !saved.result.cancelled) ownsDraft.current = true;
      finish(true);
      return;
    }
    if (!saved) {
      pause();
      notify(getState().notice?.text ?? '本次安排没有保存，请核对存档。');
      return;
    }
    const { outcome, result } = saved;
    if (!result.cancelled) ownsDraft.current = true;
    if (!result.cancelled) {
      clearPrevious(null);
      update(outcome.plan);
      const gained = outcome.plan.xp - plan.xp;
      record(`${describe(step, id => names.person(id))}。经验 +${gained}，花费 ${outcome.plan.spent - plan.spent} 钱。`);
    }
    if (result.world.player.duel || result.world.player.id !== me.id) { close(); return; }
    if (outcome.message || !play.current) {
      play.current = false;
      run(false);
      notify(outcome.message ?? '已停在最近一次结算。');
    }
  };
  // 只在上一次写入结束后排下一次。换档、关闭窗口和切到后台都会撤下计时器。
  useLayoutEffect(() => {
    alive.current = true;
    const visibility = () => { if (document.hidden && (play.current || busy.current)) pause(); };
    document.addEventListener('visibilitychange', visibility);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      alive.current = play.current = false;
      window.clearTimeout(timer.current);
      if (busy.current) getState().busy?.cancel?.();
    };
  }, []);
  useLayoutEffect(() => {
    if (!running || sending || !play.current) return;
    if (typeof next === 'string') { pause(); notify(next); return; }
    timer.current = window.setTimeout(() => { if (play.current) void tick(); }, 1000 / speed);
    return () => window.clearTimeout(timer.current);
  }, [running, sending, plan, game, speed]);
  const start = (single: boolean) => {
    if (busy.current || play.current || pendingReplacement || typeof next === 'string') return;
    play.current = !single;
    run(!single);
    notify('');
    void tick();
  };
  const editing = !running && !sending;
  const status = running ? '推进中' : sending ? '结算中' : complete ? '目标已达' : plan.elapsed > 0 ? '已停下' : '准备';
  return <Modal className="practice-dialog" title="连续修习" onCancel={() => editing ? finish(false) : pause()}>
    <div class="dialog-body">
      <header><h2>连续修习</h2>{editing ? <Button tone="plain" onClick={() => finish(false)}>关闭</Button>
        : <Button tone="main" onClick={pause}>暂停</Button>}</header>
      <div class="practice-ledger">
        <div class="actions"><strong>{SKILL[plan.skill]}{mode}，{goal}</strong><span>{status}</span></div>
        <progress aria-label="连续修习进度" max={plan.realm === null ? plan.months : REALMS[plan.realm][1]} value={plan.realm === null ? plan.trained : me.skills[plan.skill]} />
        <p>{monthText(world.month)}，{me.name}。已过 {plan.elapsed} 个月，修习 {plan.trained} 个月，休养 {plan.rested} 个月。</p>
        <p>经验 +{plan.xp}，花费 {plan.spent} 钱。能量 {me.energy}，手头 {me.coins} 钱。</p>
        {plan.detailed && receipt && <small>{receipt}</small>}
      </div>
      <div class="actions practice-speeds" role="group" aria-label="推进速度">
        {speeds.map(value => <button key={value} type="button" class="button" aria-pressed={value === speed} onClick={() => pace(value)}>{value}×</button>)}
        <small>只改变等待时间。</small>
      </div>
      {editing && !complete && <>
        <div class="row">
          {plan.trained >= 24 ? <small>已练满二十四个月，可继续按境界修习。</small> :
            <Select label="修习目标" value={plan.realm === null ? 'months' : 'realm'} options={[[ 'months', '指定月数' ], [ 'realm', '指定境界' ]]}
              onChange={choice => change(choice === 'months' ? { realm: null, months: Math.max(plan.months, plan.trained + 1) }
                : { realm: Math.min(REALMS.length - 1, REALMS.findIndex(([name]) => name === realmOf(me.skills[plan.skill]).name) + 1) })} />}
          {plan.realm === null ? <NumberField label="修习月数" value={plan.months} min={Math.max(plan.trained + 1, 1)} max={24} onChange={months => change({ months })} />
            : <Select label="目标境界" value={plan.realm} options={REALMS.slice(1).map(([name, xp], i) => [i + 1, `${name}，${xp} 经验`] as const)} onChange={realm => change({ realm })} />}
        </div>
        <div class="row">
          <Select label="方式" value={plan.intense ? 'hard' : 'normal'} options={[[ 'normal', '普通修习' ], [ 'hard', '苦修，每月一钱' ]]} onChange={value => change({ intense: value === 'hard' })} />
          <NumberField label="剩余预算（钱）" value={plan.budget} min={0} max={999} onChange={budget => change({ budget })} />
        </div>
        <Permissions plan={plan} change={change} />
        {previous && <Check label={`替换上次的${SKILL[previous.skill]}计划`} value={replace} onChange={confirmReplace}
          hint={`原目标是${practiceGoal(previous)}，已练 ${previous.trained} 个月。新计划第一次保存后才会替换，已有经验保留。`} />}
      </>}
      <div role="status" class="practice-feedback">
        {message && <p><strong>{message}</strong></p>}
        {typeof next === 'string' ? next !== message && (!message || !next.startsWith(message)) && <p>{next}</p> :
          <p>下一步，{describe(next, id => names.person(id))}，需 {next.cost} 钱{next.risk > 0 && `，失败率 ${percent(next.risk)}`}。</p>}
      </div>
      {editing && !complete && <small>开始后会推进世界时间。休养、工作和陪练另计月份。预算只管计划花费，日常收支照常结算。</small>}
      <div class="actions practice-controls">
        {editing && !complete && <>
          <Button tone="main" disabled={pendingReplacement || typeof next === 'string'} onClick={() => start(false)}>{plan.elapsed ? '继续推进' : '开始推进'}</Button>
          <Button disabled={pendingReplacement || typeof next === 'string'} onClick={() => start(true)}>单步</Button>
        </>}
        {editing && typeof next === 'string' && next !== '已达到目标。' &&
          <Button onClick={() => { finish(false); savePrefs({ homeTab: 'todo' }); set({ page: 'home', focus: 'decisions' }); }}>查看近况</Button>}
        {editing && <Button tone={complete ? 'main' : 'plain'} onClick={() => finish(true)}>{complete ? '查看结果' : '取消计划'}</Button>}
        {!editing && <Button onClick={() => {
          pause();
          if (busy.current) discard.current = true;
          else finish(true);
        }}>取消计划</Button>}
      </div>
    </div>
  </Modal>;
}

/** 近况可以直接重新核对计划，仍由原来的窗口逐项授权。 */
export function ResumePractice(): JSX.Element | null {
  const { game, me, world } = useWorld();
  const { busy } = useStore();
  const [plan, open] = useState<PracticePlan | null>(null);
  const key = game.branch.key;
  const draft = storedPlan(key, world);
  if (!me) return null;
  return <>
    {draft && <div class="practice-next">
      <div><strong>{SKILL[draft.skill]}{draft.intense ? '苦修' : '修习'}计划</strong>
        <p>{draft.realm === null ? '已练 ' + draft.trained + ' 个月，还需 ' + (draft.months - draft.trained) + ' 个月。' : '下一目标，' + REALMS[draft.realm][0] + '。'}已过 {draft.elapsed} 个月。</p>
      </div>
      <Button disabled={busy !== null} onClick={() => open(draft)}>{reached(world, draft) ? '查看修习成果' : '继续修习'}</Button>
    </div>}
    {plan && <PracticeDialog initial={plan} savedDraft storage={key} close={() => open(null)} />}
  </>;
}
