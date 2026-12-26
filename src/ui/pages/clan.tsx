import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { candidates, CLAN, clanState, contender, guestOf, houseOf, meritOf, membersOf, odds, clanRank, unpopular, type Rank } from '../../engine/systems/clan';
import type { Person } from '../model';
import { monthText } from '../text';
import { Do, PersonLink, Section, Select, useWorld } from '../parts';

const RANK: Record<Rank, string> = { leader: '族长', elder: '长老', core: '骨干', member: '族人' };
const percent = (value: number): string => `${Math.round(value / 100)}%`;

/** 受控角色在族里的地位。没有家族时列出可以投靠的人家。 */
export function ClanSection({ me }: { me: Person }): JSX.Element {
  const { content, sim, names } = useWorld();
  const [picked, setBacked] = useState<number | null>(null);
  const house = houseOf(sim, me);
  if (house === null) {
    return (
      <Section title="投靠">
        <p class="muted">没有家族的人可以投到一家门下做客卿，照样攒族功，最高升到长老。和族人成婚后算本族人，才能争族长。</p>
        <ul class="rows">{content.clans.map((clan) => <li key={clan.id}><span><strong>{clan.name}</strong><small>{clan.desc}</small></span><span class="actions"><Do command={{ type: 'joinClanGuest', clan: clan.id }}>投靠</Do></span></li>)}</ul>
      </Section>
    );
  }
  const state = clanState(sim, house)!;
  const rank = clanRank(sim, me)!;
  const guest = guestOf(sim, me.id) !== undefined;
  const merit = meritOf(sim, me.id);
  const elders = state.elders ?? [];
  const contest = state.contest;
  const listed = contest === undefined ? [] : candidates(sim, state);
  const others = rank === 'elder' ? membersOf(sim, house).filter((person) => person.id !== state.leader && !elders.includes(person.id)).sort((a, b) => meritOf(sim, b.id) - meritOf(sim, a.id)).slice(0, 8) : [];
  const backed = others.find((person) => person.id === (picked ?? state.backed)) ?? others[0];
  return (
    <Section title="族中地位">
      <p>{names.clan(house)}{guest ? '客卿' : ''}，身份是<strong>{RANK[rank]}</strong>，族功 {merit}。
        {rank === 'member' && `族功满 ${CLAN.core} 且是中忍以上算骨干。`}
        {(rank === 'core' || rank === 'member') && `族功满 ${CLAN.elder}，长老有空位时进推举。`}</p>
      <p class="muted">完成合约、指点或带出本族后辈都记族功。骨干以上可以指点本族的后辈。</p>
      {state.leader !== null && <p>族长 <PersonLink id={state.leader} /></p>}
      <h3>长老会（{elders.length}/{CLAN.seats}）</h3>
      {elders.length === 0 ? <p class="muted">长老席空着。</p> : <ul class="rows">{elders.map((id) => {
        const elder = sim.person(id);
        return <li key={id}><span><PersonLink id={id} /><small>族功 {meritOf(sim, id)}</small></span>{rank === 'core' && <span class="actions"><Do command={{ type: 'challengeElder', target: id }} confirm={`胜算约 ${percent(odds(sim, me, elder))}。输了要扣 ${CLAN.challengeLoss} 族功，还结下嫌隙。`}>挑战</Do></span>}</li>;
      })}</ul>}
      {!guest && (rank === 'core' || rank === 'elder' || rank === 'leader') && <Do command={{ type: 'askClanArt' }}>请授本族秘传</Do>}
      {backed !== undefined && (
        <>
          <p class="muted">长老可以力荐一人，下次推举时算他一份。</p>
          <div class="row">
            <Select label="力荐" value={backed.id} options={others.map((person) => [person.id, person.name] as const)} onChange={setBacked} />
            <Do command={{ type: 'backElder', target: backed.id }}>{state.backed === backed.id ? '已力荐' : '力荐'}</Do>
          </div>
        </>
      )}
      {contest !== undefined && (
        <>
          <h3>族长之争</h3>
          <p>{monthText(contest.until)}长老会推举。眼下由{state.leader !== null && <PersonLink id={state.leader} />}代行。</p>
          <ul class="rows">{listed.map((person) => <li key={person.id}><span><PersonLink id={person.id} /><small>名声 {person.renown}，族功 {meritOf(sim, person.id)}</small></span>{rank === 'elder' && <span class="actions"><Do command={{ type: 'voteLeader', target: person.id }}>{contest.vote === person.id ? '已投' : '投这一票'}</Do></span>}</li>)}</ul>
          {contender(sim, me, house) && contest.stand !== true && <Do command={{ type: 'standLeader' }} tone="main" confirm="出面争族长。">出面争族长</Do>}
        </>
      )}
      {contest === undefined && contender(sim, me, house) && state.leader !== null && unpopular(sim, state, me.id) && (
        <Do command={{ type: 'forceLeader' }} tone="bad" confirm={`多数长老更信你。胜算约 ${percent(odds(sim, me, sim.person(state.leader)))}。无论成败，名声都要扣 ${CLAN.forceRenown}；败了还要丢掉长老之位。`}>逼族长让位</Do>
      )}
      {guest && <Do command={{ type: 'leaveClanGuest' }} tone="bad" confirm="离开这一家，族功清零。">告辞</Do>}
    </Section>
  );
}
