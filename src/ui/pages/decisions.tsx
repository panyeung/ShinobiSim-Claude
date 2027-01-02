import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { DecisionTraceState } from '../../store/service';
import { decisionActionText, decisionBlockedText, decisionEvidenceText, decisionGateText, decisionPlanText, decisionStepText, decisionStopText } from '../decision-text';
import { errorText, service } from '../store';
import { monthText } from '../text';
import { watchedLabel } from '../watched';
import { Button, Explain, Facts, Fold, Section, Select, useWorld } from '../parts';

const STORE = 'shinobi-decision-person:';

function readPerson(branch: string): number | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORE + branch) ?? 'null');
    return typeof value === 'number' && Number.isInteger(value) ? value : null;
  } catch {
    return null;
  }
}

function savePerson(branch: string, id: number | null): void {
  try {
    if (id === null) localStorage.removeItem(STORE + branch);
    else localStorage.setItem(STORE + branch, JSON.stringify(id));
  } catch { /* 偏好不可用也能继续观察。 */ }
}

/** 开发诊断面板：只读内存里已经提交的决定记录，不重新计算，也不改世界。 */
export function DecisionDiagnostics(): JSX.Element {
  const { world, game, names } = useWorld();
  const branch = game.branch.key;
  const living = world.people.filter((person) => person.died === null);
  const [selected, setSelected] = useState<number | null>(() => {
    const stored = readPerson(branch);
    return stored !== null && world.people[stored] !== undefined ? stored : null;
  });
  const [state, setState] = useState<DecisionTraceState | null>(null);
  const [pickedMonth, setPickedMonth] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const load = async (): Promise<void> => {
      try {
        const next = selected === null
          ? await service.trackDecision(null, branch, true)
          : await service.getDecisionTrace(selected, branch, true).then((current) =>
            current.person === selected && current.branch === branch ? current : service.trackDecision(selected, branch, true));
        if (!live) return;
        setState(next);
        setError(null);
      } catch (caught) {
        if (live) setError(errorText(caught));
      }
    };
    void load();
    return () => { live = false; };
  }, [branch, selected, game]);

  const refresh = async (): Promise<void> => {
    try {
      setState(await service.getDecisionTrace(selected, branch, true));
      setError(null);
    } catch (caught) {
      setError(errorText(caught));
    }
  };

  const clear = async (): Promise<void> => {
    try {
      setState(await service.clearDecisionTrace(branch, true));
      setPickedMonth(null);
      setError(null);
    } catch (caught) {
      setError(errorText(caught));
    }
  };

  const pickPerson = (value: number): void => {
    const person = value < 0 ? null : value;
    if (person === selected) return;
    setSelected(person);
    setState(null);
    setPickedMonth(null);
    setError(null);
    savePerson(branch, person);
  };

  const traces = state?.traces ?? [];
  const view = traces.find((item) => item.month === pickedMonth) ?? traces.at(-1) ?? null;
  return (
    <Section title="决策观察" id="decisions" aside={<Explain title="决策观察">
      <p>仅供开发诊断。选择一位人物后，推进时间会记下当次决定看到的线索、候选分数、受阻原因和实际选择。记录只放在内存里，最多三十二次，不写入世界、存档、事件或导出文件，也不改变推演结果。</p>
    </Explain>}>
      {error !== null && <p class="error" role="alert">{error}</p>}
      <Select<number> label="要观察哪个人物" value={selected ?? -1} options={[[-1, '不跟踪'] as const, ...living.map((person) => [person.id, watchedLabel(world, person, living, (item) => names.place(item.loc))] as const)]} onChange={pickPerson} hint="只跟踪选中的人物。换人、清除、切换分支、重开或关闭开发诊断都会清空旧记录。" />
      <div class="actions">
        <Button onClick={() => void refresh()}>重新读取</Button>
        <Button onClick={() => void clear()} disabled={traces.length === 0}>清除记录</Button>
      </div>
      {traces.length === 0 || view === null ? (state === null && error === null ? <p class="muted">正在读取记录。</p> : <p class="muted">未记录。{selected === null ? '先选一位要观察的人物，' : ''}再推进时间；观察器不会为显示重新计算，也不会追溯已经发生的决定。</p>) : <>
        {traces.length > 1 && <Select<number> label="查看哪一次决定" value={view.month} options={[...traces].reverse().map((item) => [item.month, `${monthText(item.month)}：${item.action === null ? (item.stop === null ? '没有行动' : '中断') : decisionActionText(names, item.action)}`] as const)} onChange={setPickedMonth} />}
        <Facts items={[
          ['选人与时点', `${names.person(view.person)}，${monthText(view.month)}`],
          ['当前计划', decisionPlanText(names, view.plan)],
          ['手头的事', decisionStepText(view.step)],
          ['下次复查', view.review === null ? '没有计划' : monthText(view.review)],
          ['实际选择', view.action === null ? '没有行动' : decisionActionText(names, view.action)],
          ['中断或受阻', view.stop === null ? (view.blocked.length === 0 ? '没有受阻' : '见下') : decisionStopText(view.stop)],
        ]} />
        <Fold id="decision-trace" title="决定详情">
          <h3>行动排名</h3>
          {view.choices.length === 0 ? <p class="muted">没有可选行动。</p> : <ol class="rows">{view.choices.map((choice, index) => (
            <li key={index}><span>{decisionActionText(names, choice.action)}{choice.chosen ? '（本次采纳）' : ''}</span><small>分数 {choice.score}</small></li>
          ))}</ol>}
          <h3>受阻原因</h3>
          {view.stop !== null && <p>{decisionStopText(view.stop)}</p>}
          {view.blocked.length === 0 ? (view.stop === null && <p class="muted">没有受阻的行动。</p>) : <ul class="rows">{view.blocked.map((item, index) => (
            <li key={index}><span>{decisionBlockedText(item)}</span></li>
          ))}</ul>}
          <h3>改道依据</h3>
          {view.previousPlan !== null && decisionPlanText(names, view.previousPlan) !== decisionPlanText(names, view.plan) && <p>决定前：{decisionPlanText(names, view.previousPlan)}</p>}
          {view.evidence.length === 0 ? <p class="muted">这次没有用到寻医线索。</p> : <ul class="rows">{view.evidence.map((note, index) => (
            <li key={index}><span>{decisionEvidenceText(names, note)}</span></li>
          ))}</ul>}
          {view.gates.length > 0 && <><h3>随机抽取</h3><ul class="rows">{view.gates.map((gate, index) => (
            <li key={index}><span>{decisionGateText(gate)}</span></li>
          ))}</ul></>}
        </Fold>
      </>}
    </Section>
  );
}
