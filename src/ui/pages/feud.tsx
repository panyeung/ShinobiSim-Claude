import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { FEUD, liveChallenge, myCandidates, prospect } from '../../engine/systems/feud';
import type { Person } from '../model';
import { BOARD_NAME, monthText } from '../text';
import { Do, PersonLink, Section, useWorld } from '../parts';

const RAID = { rob: '带人来抢你', kidnap: '带人来绑你', kill: '带人来取你性命', suppress: '奉官府之命带人来剿', takeover: '带人来抢地盘' };

/** 有人找上门决斗，或有人请受控角色助阵。 */
export function Challenged({ me }: { me: Person }): JSX.Element | null {
  const { sim } = useWorld();
  const [picked, setPicked] = useState<number[]>([]);
  const live = liveChallenge(sim);
  if (live === null || live.me.id !== me.id) return null;
  const { challenge, from, to } = live;
  if (challenge.board !== undefined) {
    const how = challenge.board === 'medicine' ? '比救治' : challenge.board === 'craft' ? '比打造' : '切磋';
    return (
      <Section title="有人要争名次">
        <p><PersonLink id={from.id} />为{BOARD_NAME[challenge.board]}榜的名次，要同你{how}。</p>
        <ul class="roads">
          <li><Do command={{ type: 'answerChallenge', accept: true, helpers: [] }}>应下</Do><span>赢的一方在这张榜上加分。</span></li>
          <li><Do command={{ type: 'answerChallenge', accept: false, helpers: [] }}>不比</Do><span>名声掉一点。</span></li>
        </ul>
        <p class="muted">到 {monthText(challenge.expires)}还没有答复，按不比算。</p>
      </Section>
    );
  }
  const roster = (ids: readonly number[]): JSX.Element[] => ids.map((id) => <span key={id}>、<PersonLink id={id} /></span>);
  const deadly = challenge.mode === 'hostile';
  const due = <p class="muted">到 {monthText(challenge.expires)}还没有答复，按{to.id === me.id ? '避开' : '推辞'}算。</p>;
  if (to.id !== me.id) {
    const [asker, foe] = challenge.side === 0 ? [from, to] : [to, from];
    const [mine, theirs] = challenge.side === 0 ? [challenge.ours, challenge.theirs] : [challenge.theirs, challenge.ours];
    return (
      <Section title="请你助阵">
        <p><PersonLink id={asker.id} />要同<PersonLink id={foe.id} />动手，自忖敌不过，请你帮忙。</p>
        <p>这一边：<PersonLink id={asker.id} />{roster(mine)}。对面：<PersonLink id={foe.id} />{roster(theirs)}。</p>
        <ul class="roads">
          <li><Do command={{ type: 'answerChallenge', accept: true, helpers: [] }}>去帮忙</Do><span>真刀真枪，可能负伤、被俘或丧命。对方记你这份情。</span></li>
          <li><Do command={{ type: 'answerChallenge', accept: false, helpers: [] }}>推辞</Do><span>对方会少信你几分。</span></li>
        </ul>
        {due}
      </Section>
    );
  }
  const able = myCandidates(sim);
  const helpers = picked.filter((id) => able.some((item) => item.person.id === id));
  const cost = helpers.filter((id) => able.find((item) => item.person.id === id)!.paid).length * FEUD.price;
  const foes = [from, ...challenge.ours.map((id) => sim.person(id))];
  const share = (ids: readonly number[]): number => prospect(sim, me, [me, ...ids.map((id) => sim.person(id))], foes);
  const toggle = (id: number): void => setPicked(helpers.includes(id) ? helpers.filter((item) => item !== id) : [...helpers, id].slice(-FEUD.helpers));
  return (
    <Section title={deadly ? '有人找上门' : '有人邀你切磋'}>
      <p><PersonLink id={from.id} />{challenge.raid !== undefined ? RAID[challenge.raid.job] : challenge.hunt === true ? '接了榜来拿你' : deadly ? '找你决斗' : '要同你切磋'}{challenge.ours.length > 0 && <>，还带着{challenge.ours.map((id, index) => <span key={id}>{index > 0 ? '、' : ''}<PersonLink id={id} /></span>)}</>}。</p>
      {able.length > 0 && (
        <fieldset>
          <legend>叫帮手（至多 {FEUD.helpers} 人{cost > 0 && `，工钱共 ${cost}`}）</legend>
          {able.slice(0, 8).map((item) => (
            <label key={item.person.id} class="row">
              <input type="checkbox" checked={helpers.includes(item.person.id)} onChange={() => toggle(item.person.id)} />
              <span>{item.person.name}{item.paid ? `（雇，${FEUD.price} 钱）` : '（有交情）'}</span>
            </label>
          ))}
        </fieldset>
      )}
      {deadly && <p>按你的估计，己方分量占 {share(helpers)}%{helpers.length > 0 && `，独自应战是 ${share([])}%`}。</p>}
      <ul class="roads">
        <li><Do command={{ type: 'answerChallenge', accept: true, helpers }}>应战</Do><span>按你定的章法交手。{deadly ? '可能负伤、被俘或丧命。' : '点到为止。'}</span></li>
        <li><Do command={{ type: 'answerChallenge', accept: false, helpers: [] }}>避开</Do><span>{challenge.raid !== undefined ? '脱身要看运气，脱不了身就得交手。' : challenge.hunt === true ? '脱身要看运气，隐匿中把握更大；脱不了身就得交手。' : '这次不打，对方的怨气还在。'}</span></li>
      </ul>
      {due}
    </Section>
  );
}
