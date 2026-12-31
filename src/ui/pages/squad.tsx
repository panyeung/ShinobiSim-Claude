import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { COMBAT_SKILLS, type Skill } from '../../engine/types';
import { roomOf, squadJoined, squadLedBy } from '../../engine/systems/squad';
import { NINJA } from '../../engine/systems/ninja';
import { Do, Explain, PersonLink, Section, Select, useWorld } from '../parts';
import { monthText, NINJA_RANK, SKILL } from '../text';
import type { Person } from '../model';

/** 近况页：等答复的师徒之约。 */
export function SquadCall({ me }: { me: Person }): JSX.Element | null {
  const { world } = useWorld();
  const offer = world.squadOffer;
  if (offer === undefined || (offer.kind === 'invite' ? offer.to : offer.from) !== me.id) return null;
  return (
    <Section title="师徒之约">
      <p><PersonLink id={offer.kind === 'invite' ? offer.from : offer.to} />{offer.kind === 'invite' ? '想收你进自己的小队。' : '想拜你为师，进你的小队。'}</p>
      <p class="muted">到 {monthText(offer.expires)}还没有答复，按推辞算。</p>
      <div class="actions">
        <Do command={{ type: 'squadAnswer', accept: true }} tone="main">答应</Do>
        <Do command={{ type: 'squadAnswer', accept: false }}>推辞</Do>
      </div>
    </Section>
  );
}

/** 修行页：自己带的或所在的小队。 */
export function SquadSection(): JSX.Element | null {
  const { sim, me: self } = useWorld();
  const me = self!;
  const [skill, setSkill] = useState<Skill>('taijutsu');
  const led = squadLedBy(sim, me.id);
  const joined = squadJoined(sim, me.id);
  const squad = led ?? joined;
  if (squad === undefined && me.ninja === 0) return null;
  const member = (id: number): JSX.Element => {
    const person = sim.person(id);
    return <span><PersonLink id={id} />（{NINJA_RANK[person.ninja]}{person.captive !== null && '，被俘中'}{person.loc !== sim.person(squad!.leader).loc && '，不在一处'}）<small>对队长的信任 {sim.relation(id, squad!.leader).trust}</small></span>;
  };
  return (
    <Section title="小队" id="squad" aside={<Explain title="小队">
      <p>中忍带两人，上忍带三人。中忍、上忍能带下忍组成小队：一起合练、出合约，决斗时彼此相帮。徒弟升了中忍就出师。同在一地的队员跟着你赶路，护送、巡逻、追捕时同去：护送更稳、巡逻更少遇险，酬金队长拿一半、队员均分另一半。队友决斗时白帮忙，队内授课不收钱。</p>
      <p>巡逻有队员随行，遇险时才能先撤。先撤保住全队平安，但会失约。硬拼能交差，队长会受伤，队员也可能受伤。</p>
    </Explain>}>
      {squad === undefined && <p class="muted">{me.ninja >= NINJA.chunin ? '在下忍的人物页可以收徒，愿意的下忍也会来拜。中忍带两人，上忍带三人。' : '下忍可以在中忍、上忍的人物页请求拜入小队，也会有人来收。'}</p>}
      {squad !== undefined && <>
        <p>队长：<PersonLink id={squad.leader} />{led !== undefined && roomOf(sim, me) > 0 && <small>还能再收 {roomOf(sim, me)} 人</small>}</p>
        <ul class="rows">{squad.members.map((item) => <li key={item.id}>{member(item.id)}{led !== undefined && <Do command={{ type: 'squadDismiss', member: item.id }} confirm={`让${sim.person(item.id).name}离队？`}>让对方离队</Do>}</li>)}</ul>
        {squad.medic !== undefined && <p>随队医忍：<PersonLink id={squad.medic} />{led !== undefined && <Do command={{ type: 'squadMedic', medic: null }} confirm="请医忍离队？">请对方离队</Do>}</p>}
        {led !== undefined && squad.medic === undefined && <p class="muted">可以在医师的人物页请对方随队当医忍。有医忍同去，队员受伤一个月就好。</p>}
      </>}
      {led !== undefined && <>
        <div class="row">
          <Select label="合练" value={skill} options={COMBAT_SKILLS.map((item) => [item, SKILL[item]] as const)} onChange={setSkill} />
          <Do command={{ type: 'squadDrill', skill }}>带队合练一个月</Do>
        </div>
        <Do command={{ type: 'squadCaution', on: led.cautious !== true }}>{led.cautious === true ? '遇险时：先撤护住队员（改为硬拼）' : '遇险时：硬拼（改为先撤护住队员）'}</Do>
      </>}
      {joined !== undefined && <Do command={{ type: 'squadLeave' }} confirm="退出这支小队？">退出小队</Do>}
    </Section>
  );
}
