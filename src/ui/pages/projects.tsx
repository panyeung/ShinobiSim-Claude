import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { nameOk, openProblem, PROJECT, PROJECTS, projectsOf, SLOTS, type ProjectDef, type ProjectGroup } from '../../engine/systems/projects';
import { reasonText } from '../../engine/reasons';
import { PROJECT_IDS, type ProjectRun } from '../../engine/types';
import type { Person } from '../model';
import { set } from '../store';
import { spanText } from '../text';
import { Button, Do, Explain, Section, Stitches, TextField, useWorld } from '../parts';

const GROUPS: readonly ProjectGroup[] = ['闭关修炼', '远游探险', '经营培育'];

/** 项目里等着拿主意的事。 */
function Ask({ run }: { run: ProjectRun }): JSX.Element | null {
  if (run.ask === undefined) return null;
  const event = PROJECTS[run.id].events[run.ask.event];
  return (
    <>
      <p class="prose">{event.body}</p>
      <div class="actions">
        <Do command={{ type: 'answerProject', project: run.id, bold: false }} tone="main">{event.safe}</Do>
        <Do command={{ type: 'answerProject', project: run.id, bold: true }}>{event.bold}</Do>
      </div>
      <p class="muted">不拿主意就推进时间，会照「{event.safe}」办。冒险成了收获更多，落空了收获减少{PROJECTS[run.id].hurts ? '，还可能受伤' : ''}。</p>
    </>
  );
}

function Running({ run }: { run: ProjectRun }): JSX.Element {
  const { me } = useWorld();
  const def = PROJECTS[run.id];
  const paused = def.occupies && me!.activity?.kind !== 'project';
  return (
    <div class="block">
      <div class="now">
        <div>
          <strong>{def.name}{run.name === undefined ? '' : `「${run.name}」`}</strong>
          <Stitches left={def.months - run.done} total={def.months} />
          <span>还差 {spanText(def.months - run.done)}，眼下收获 {run.quality}%。{paused && '现在停着，手上空下来、伤好一些就接着做。'}</span>
        </div>
        <div class="actions"><Do command={{ type: 'abandonProject', project: run.id }} confirm="放弃后按进度给一部分收获，花掉的钱不退。" tone="bad">放弃</Do></div>
      </div>
      <Ask run={run} />
    </div>
  );
}

/** 近况页：正在做的项目和要拿的主意。 */
export function ProjectHome({ me }: { me: Person }): JSX.Element | null {
  const { sim } = useWorld();
  const mine = projectsOf(sim).running.filter((run) => run.person === me.id);
  if (mine.length === 0) return null;
  return (
    <Section title="长期项目" aside={<Button tone="plain" onClick={() => set({ page: 'projects' })}>全部项目</Button>}>
      {mine.map((run) => <Running key={run.id} run={run} />)}
    </Section>
  );
}

function Row({ def, me }: { def: ProjectDef; me: Person }): JSX.Element {
  const { sim } = useWorld();
  const [name, setName] = useState('');
  const problem = openProblem(sim, me, def.id);
  const named = def.id === 'create';
  return (
    <li>
      <span>{def.name}<small>{spanText(def.months)}，{def.cost === 0 ? '不花钱' : `花 ${def.cost} 钱`}。{def.gain}。</small></span>
      {problem === 'PROJECT_RUNNING' ? <small>正在做</small> : (
        <span class="do">
          {named && problem === null && <TextField label="招式名字" value={name} max={8} onChange={setName} hint={nameOk(sim, name) ? undefined : reasonText('PROJECT_NAME')} />}
          <Do command={{ type: 'startProject', project: def.id, ...(named ? { name } : {}) }} tone="main">开始</Do>
        </span>
      )}
    </li>
  );
}

export function ProjectsPage(): JSX.Element {
  const { sim, me, names } = useWorld();
  if (me === null) return <Section title="长期项目"><p class="muted">旁观时不能开项目。</p></Section>;
  const held = projectsOf(sim);
  const shops = held.shops.filter((item) => item.owner === me.id);
  const net = held.nets.find((item) => item.owner === me.id);
  return (
    <>
      <ProjectHome me={me} />
      {(shops.length > 0 || net !== undefined) && (
        <Section title="开成的产业">
          {shops.map((shop) => <p key={shop.town}>{names.settlement(shop.town)}的铺子，每季进账至多 {shop.income} 钱。</p>)}
          {net !== undefined && <p>情报网每 {spanText(net.income)}送来一份底细。</p>}
        </Section>
      )}
      {GROUPS.map((group) => (
        <Section key={group} title={group} aside={group === '闭关修炼' ? <Explain title="长期项目">
          <p>安排一次，推进时间就往前做。闭关和远游占着人，同时只能做 {SLOTS.character} 个；经营在后台进行，同时能做 {SLOTS.background} 个。</p>
          <p>每隔几个月会有一件事要拿主意，时间会停下来。重伤、被俘、应了军令会让占着人的项目停下，缓过来接着做。进度不到 {PROJECT.abandonLeast}% 就放弃，什么也拿不到。</p>
        </Explain> : undefined}>
          <ul class="rows">{PROJECT_IDS.map((id) => PROJECTS[id]).filter((def) => def.group === group).map((def) => <Row key={def.id} def={def} me={me} />)}</ul>
        </Section>
      ))}
    </>
  );
}
