import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { foundProblem, offerFor, recruitOdds, recruitProblem, ROOT, ROOT_AIM, rootOf, sides, targets } from '../../engine/systems/root';
import type { RootAim } from '../../engine/types';
import type { Person } from '../model';
import { percent } from '../text';
import { Picture } from '../picture';
import { Do, PersonLink, Section, Select, useWorld } from '../parts';

/** 首页：有人来招。 */
export function RootHome({ me }: { me: Person }): JSX.Element | null {
  const { sim, world } = useWorld();
  const offer = offerFor(sim, me);
  if (offer === undefined) return null;
  const root = world.roots!.find((item) => item.nation === offer.nation)!;
  return (
    <Section title="暗中的招揽">
      <Picture kind="organizations" id="root" />
      <p class="banner"><PersonLink id={root.leader} />暗中来问你愿不愿入根。这一伙{ROOT_AIM[root.aim]}。下个月不答就当作回绝。</p>
      <div class="actions">
        <Do command={{ type: 'rootAnswer', reply: 'join' }} tone="main">入伙</Do>
        <Do command={{ type: 'rootAnswer', reply: 'refuse' }}>回绝</Do>
        <Do command={{ type: 'rootAnswer', reply: 'inform' }} tone="bad" confirm="向某影告发？招你的人会记下这笔仇。">告发</Do>
      </div>
      <p class="muted">想做内应就先入伙，看清了人再告发。</p>
    </Section>
  );
}

function Leader({ me }: { me: Person }): JSX.Element {
  const { sim } = useWorld();
  const root = rootOf(sim, me.id)!;
  const [recruitId, setRecruit] = useState(-1);
  const [targetId, setTarget] = useState(-1);
  const near = sim.living.filter((person) => recruitProblem(sim, me, person) === null).slice(0, 30);
  const chosen = near.find((person) => person.id === recruitId) ?? near[0];
  const marks = targets(sim, root).slice(0, 20);
  const mark = marks.find((person) => person.id === targetId) ?? marks[0];
  const force = sides(sim, root);
  return (
    <>
      {chosen === undefined ? <p class="muted">身边眼下没有能招的人。招人要在同一处，对方得是本国中忍以上，每月一次。</p> : <>
        <Select label="招揽" value={chosen.id} options={near.map((person) => [person.id, person.name] as const)} onChange={setRecruit} />
        <div class="actions"><Do command={{ type: 'rootRecruit', person: chosen.id }}>招揽（把握 {percent(recruitOdds(sim, root, chosen))}）</Do></div>
      </>}
      {mark !== undefined && <>
        <Select label="暗杀" value={mark.id} options={marks.map((person) => [person.id, person.name] as const)} onChange={setTarget} />
        <div class="actions"><Do command={{ type: 'rootAssassinate', target: mark.id }} tone="bad" confirm={`亲手暗杀${mark.name}？根的暴露会大涨。`}>动手</Do></div>
      </>}
      {root.aim === 'seize' && <>
        <p class="muted">政变要你身在国都，至少 {ROOT.coupMembers} 人能到场。眼下我方 {force.ours.length} 人，某影一方 {force.theirs.length} 人。输了全员上叛忍榜。除掉某影后照常推举，评分够高也能当选。</p>
        <div class="actions"><Do command={{ type: 'rootCoup' }} tone="bad" confirm="现在起兵夺位？输了全员通缉。">发动政变</Do></div>
      </>}
    </>
  );
}

/** 天下页：自己的根。别人的根看不到。 */
export function RootPanel({ me }: { me: Person | null }): JSX.Element | null {
  const { sim } = useWorld();
  const [aim, setAim] = useState<RootAim>('seize');
  if (me === null || me.nation === null) return null;
  const root = rootOf(sim, me.id);
  if (root === undefined) {
    const problem = foundProblem(sim, me);
    // 够不上的人不显示；本国已经有根也不说破。
    if (problem !== null && problem !== 'ROOT_EXISTS') return null;
    return (
      <Section title="根" id="root">
        <Picture kind="organizations" id="root" />
        <p>瞒着某影拉起自己的人手，最多 {ROOT.cap} 人。行事会涨暴露，到 100 全员通缉。</p>
        <Select label="所图" value={aim} options={(Object.keys(ROOT_AIM) as RootAim[]).map((key) => [key, ROOT_AIM[key]] as const)} onChange={setAim} />
        <div class="actions"><Do command={{ type: 'rootFound', aim }} tone="bad">拉起根</Do></div>
      </Section>
    );
  }
  const leading = root.leader === me.id;
  return (
    <Section title="根" id="root">
      <Picture kind="organizations" id="root" />
      <p>{ROOT_AIM[root.aim]}。暴露值 {root.exposure}，到 100 全员通缉。</p>
      <ul class="rows">{root.members.map((id) => <li key={id}><span><PersonLink id={id} />{id === root.leader && <small>首领。</small>}</span></li>)}</ul>
      {leading && <Leader me={me} />}
      <div class="actions">
        {!leading && <Do command={{ type: 'rootInform' }} tone="bad" confirm="向某影告发？根的首领会记下这笔仇。">向某影告发</Do>}
        <Do command={{ type: 'rootQuit' }} confirm={leading ? '散掉根？' : '退出根？'}>{leading ? '散伙' : '退出'}</Do>
      </div>
    </Section>
  );
}
