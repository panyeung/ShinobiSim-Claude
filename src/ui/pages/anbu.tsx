import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { ANBU, ANBU_KIND, captainOf, memberOf, missionAt, offerOf, recruitProblem, ruledBy, targets, unitOf } from '../../engine/systems/anbu';
import type { AnbuKind, AnbuMission } from '../../engine/types';
import type { Person } from '../model';
import { monthText } from '../text';
import { Picture } from '../picture';
import { Do, PersonLink, Section, Select, useWorld } from '../parts';

/** 密令下的目标在哪里：暗部有自己的耳目。 */
function Mission({ me, slot, mission }: { me: Person; slot: number; mission: AnbuMission }): JSX.Element {
  const { world, names } = useWorld();
  const target = world.people[mission.target];
  return (
    <li>
      <span>{ANBU_KIND[mission.kind]}：<PersonLink id={mission.target} /><small>{target.loc === me.loc ? '就在你所在的地方。' : `目标在${names.place(target.loc)}，要赶过去。`}酬金 {ANBU.pay[mission.kind]} 钱。</small></span>
      <Do command={{ type: 'anbuExecute', slot }} tone={mission.kind === 'kill' || mission.kind === 'hunt' ? 'bad' : 'main'} confirm={mission.kind === 'kill' ? `暗杀${target.name}？身份可能因此露出去。` : undefined}>动手</Do>
    </li>
  );
}

/** 首页：邀请、密令与密令簿。 */
export function AnbuHome({ me }: { me: Person }): JSX.Element | null {
  const { world, sim } = useWorld();
  const offer = offerOf(sim, me);
  const member = memberOf(sim, me.id);
  if (member === undefined) {
    if (offer === undefined) return null;
    return (
      <Section title="暗部的邀请">
        <Picture kind="organizations" id="anbu" />
        <p class="banner">某影派人来问你愿不愿进暗部。进去以后身份保密，会接到密令。</p>
        <div class="actions">
          <Do command={{ type: 'anbuAnswer', accept: true }} tone="main">应下</Do>
          <Do command={{ type: 'anbuAnswer', accept: false }}>回绝</Do>
        </div>
      </Section>
    );
  }
  const order = missionAt(sim, me, -1);
  const board = world.anbu?.board?.person === me.id ? world.anbu.board.missions : [];
  const captain = captainOf(sim, member.nation);
  return (
    <Section title="暗部">
      <Picture kind="organizations" id="anbu" />
      <p>暴露值 {member.exposure}{member.exposure >= ANBU.suspect ? '，已经有人起疑' : ''}。到 100 身份公开。{captain !== undefined && <>队长是<PersonLink id={captain.id} />。</>}</p>
      {order !== undefined && <>
        <h3>给你的密令</h3>
        <ul class="rows"><Mission me={me} slot={-1} mission={order} /></ul>
        <p class="muted">{monthText(world.anbu!.order!.expires)}前要办完。推掉或拖过期限，某影记一笔；一年内 {ANBU.refusals} 次逐出暗部。</p>
        <div class="actions"><Do command={{ type: 'anbuRefuse' }} confirm="推掉这道密令？某影对你的信任会下降。">推掉</Do></div>
      </>}
      <h3>密令簿</h3>
      {board.length === 0 ? <p class="muted">这个月没有可挑的。</p> : <ul class="rows">{board.map((mission, index) => <Mission key={`${mission.kind}${mission.target}`} me={me} slot={index} mission={mission} />)}</ul>}
      <p class="muted">每月办一桩，花 {ANBU.energy} 点能量。挑密令簿里的不办也没有代价。</p>
      <div class="actions"><Do command={{ type: 'anbuQuit' }} confirm="退出暗部？某影对你的信任会下降。">退出暗部</Do></div>
    </Section>
  );
}

function Send({ nation, agent }: { nation: string; agent: number }): JSX.Element {
  const { sim } = useWorld();
  const [kind, setKind] = useState<AnbuKind>('spy');
  const found = targets(sim, nation, kind).filter((person) => person.id !== agent).slice(0, 20);
  const [picked, setPicked] = useState(-1);
  const target = found.find((person) => person.id === picked) ?? found[0];
  return (
    <div class="block">
      <Select label="任务" value={kind} options={(Object.keys(ANBU_KIND) as AnbuKind[]).map((key) => [key, ANBU_KIND[key]] as const)} onChange={setKind} />
      {target === undefined ? <p class="muted">眼下没有这类任务的目标。</p> : <>
        <Select label="目标" value={target.id} options={found.map((person) => [person.id, person.name] as const)} onChange={setPicked} />
        <div class="actions"><Do command={{ type: 'anbuSend', person: agent, kind, target: target.id }} tone="main">派出</Do></div>
      </>}
    </div>
  );
}

/** 天下页：自己这一国的暗部。报名、某影管人都在这里。 */
export function AnbuPanel({ me }: { me: Person | null }): JSX.Element | null {
  const { world, sim } = useWorld();
  const [recruitId, setRecruit] = useState(-1);
  const [agentId, setAgent] = useState(-1);
  if (me === null || me.nation === null) return null;
  const nation = world.nations.find((item) => item.id === me.nation);
  if (nation === undefined) return null;
  const kage = ruledBy(sim, me.id)?.id === nation.id;
  const member = memberOf(sim, me.id);
  const unit = unitOf(sim, nation.id).map((item) => ({ ...item, who: sim.person(item.person) }));
  const captain = captainOf(sim, nation.id);
  const free = kage ? sim.living.filter((person) => person.nation === nation.id && recruitProblem(sim, me, person) === null).slice(0, 30) : [];
  const chosen = free.find((person) => person.id === recruitId) ?? free[0];
  const hands = unit.filter((item) => item.person !== me.id);
  const agent = hands.find((item) => item.person === agentId) ?? hands[0];
  return (
    <Section title={`${nation.name}暗部`} id="anbu">
      <Picture kind="organizations" id="anbu" />
      {!kage && member === undefined && <>
        <p>某影直属的面具部队。中忍以上、年满十八可以报名，和队长过手撑住就收。上忍若得某影信任，也可能有人上门来请。</p>
        <div class="actions"><Do command={{ type: 'anbuApply' }} tone="main">报名暗部</Do></div>
      </>}
      {(kage || member !== undefined) && (unit.length === 0 ? <p class="muted">眼下队里没有人。</p> : (
        <ul class="rows">{unit.map((item) => (
          <li key={item.person}>
            <span><PersonLink id={item.person} /><small>{item.person === captain?.id ? '队长，' : ''}{monthText(item.since)}入队{kage || item.person === me.id ? `，暴露值 ${item.exposure}` : ''}。</small></span>
            {kage && <span class="actions">
              {item.person !== captain?.id && <Do command={{ type: 'anbuCaptain', person: item.person }}>任为队长</Do>}
              <Do command={{ type: 'anbuDismiss', person: item.person }} confirm={`把${item.who.name}撤出暗部？`}>撤下</Do>
            </span>}
          </li>
        ))}</ul>
      ))}
      {kage && <>
        <div class="actions">
          <Do command={{ type: 'anbuDirect', on: world.anbu?.direct !== true }}>{world.anbu?.direct === true ? '交给队长安排' : '改为亲自下令'}</Do>
        </div>
        <p class="muted">{world.anbu?.direct === true ? '眼下由你亲自下令，队员没有命令就不出动。' : '眼下由队长补人、派任务。'}酬金从国库出。</p>
        {chosen !== undefined && <>
          <Select label="招入" value={chosen.id} options={free.map((person) => [person.id, person.name] as const)} onChange={setRecruit} />
          <div class="actions"><Do command={{ type: 'anbuRecruit', person: chosen.id }}>招入暗部</Do></div>
        </>}
        {agent !== undefined && <>
          <h3>亲自派任务</h3>
          <Select label="队员" value={agent.person} options={hands.map((item) => [item.person, item.who.name] as const)} onChange={setAgent} />
          <Send nation={nation.id} agent={agent.person} />
          <div class="actions"><Do command={{ type: 'rootProbe', person: agent.person }}>让这名队员查根</Do></div>
        </>}
      </>}
    </Section>
  );
}
