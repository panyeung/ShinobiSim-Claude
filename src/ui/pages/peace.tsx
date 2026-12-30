import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { accepts, eloquence, foeOf, liveMission, liveOffer, passOdds, PEACE, termsProblem } from '../../engine/systems/envoys';
import { frontline, nationById, warOf } from '../../engine/systems/civics';
import type { Sim } from '../../engine/sim';
import type { Nation, PeaceTerms } from '../../engine/types';
import type { Person } from '../model';
import { Check, Do, Section, Select, useWorld } from '../parts';

/** 一份条件用中文说出来。 */
function termsText(sim: Sim, terms: PeaceTerms): string {
  const payer = nationById(sim, terms.payer);
  const items = [
    ...(terms.coins > 0 ? [`赔款 ${terms.coins} 钱`] : []),
    ...(terms.town ? [payer.members.length < 2 ? '割让一座城' : `割让${frontline(sim, payer).name}`] : []),
    ...(terms.vassal ? ['称附庸'] : []),
  ];
  return `${items.length === 0 ? '双方不赔不割' : `${payer.name}${items.join('、')}`}${terms.captives ? '，互还平日扣下的俘虏' : ''}，停战 ${terms.years} 年`;
}

/** 近况页：等受控角色答复的和议与差事。 */
export function Parleys({ me }: { me: Person }): JSX.Element | null {
  const { sim } = useWorld();
  const offer = liveOffer(sim);
  const mission = liveMission(sim);
  const mine = offer !== null && offer.own.ruler === me.id ? offer : null;
  const job = mission !== null && mission.person.id === me.id ? mission : null;
  if (mine === null && job === null) return null;
  return (
    <Section title="和谈">
      <p>请在本月答复，进入下个月就作废。</p>
      {mine !== null && (
        <>
          <p>{mine.from.name}送来和议：{termsText(sim, mine.offer.terms)}。</p>
          <div class="actions">
            <Do key={JSON.stringify(mine.offer)} command={{ type: 'answerPeace', accept: true }} confirm={`应下${mine.from.name}的和议？${termsText(sim, mine.offer.terms)}。`}>应下</Do>
            <Do command={{ type: 'answerPeace', accept: false }}>回绝</Do>
          </div>
        </>
      )}
      {job !== null && (
        <>
          <p>{job.own.name}要你{job.mission.role === 'envoy' ? '出使' : '护送使节前往'}{job.foe.name}，条件是：{termsText(sim, job.mission.terms)}。</p>
          <p class="muted">路上约 {PEACE.ambushBP / 100}% 会遇袭，遇上了脱身的把握约 {Math.round(passOdds(job.person, job.mission.role) / 100)}%。{job.mission.role === 'envoy' && eloquence(job.person) > 0 && `以你的名声和口才，能多争 ${eloquence(job.person)} 分，一钱赔款算一分。`}动身花 {PEACE.energy} 能量，推掉不花。谈成后名声最多增加 {PEACE.renown[job.mission.role]}。</p>
          <div class="actions">
            <Do command={{ type: 'peaceMission', choice: 'go' }}>动身</Do>
            <Do command={{ type: 'peaceMission', choice: 'decline' }}>推掉</Do>
          </div>
        </>
      )}
    </Section>
  );
}

/** 天下页：当某影的自己开条件。 */
export function TermsForm({ own }: { own: Nation }): JSX.Element | null {
  const { sim } = useWorld();
  const [gives, setGives] = useState(false);
  const [coins, setCoins] = useState(0);
  const [town, setTown] = useState(false);
  const [vassal, setVassal] = useState(false);
  const [captives, setCaptives] = useState(true);
  const [years, setYears] = useState(2);
  const war = warOf(sim, own.id);
  if (war === undefined) return null;
  const foe = foeOf(sim, war, own.id);
  const payer = gives ? own : foe;
  const terms: PeaceTerms = { payer: payer.id, coins, town, vassal, captives, years };
  const summary = termsText(sim, terms);
  const willing = termsProblem(sim, war, terms) === null && accepts(sim, war, foe, terms);
  return (
    <section class="block" aria-label="和谈条件">
      <h4>和谈条件</h4>
      <div class="row">
        <Select label="谁出让" value={gives ? 'us' : 'them'} options={[['them', foe.name], ['us', own.name]] as const} onChange={(value) => setGives(value === 'us')} />
        <Select label="赔款" value={coins} options={Array.from({ length: PEACE.coins + 1 }, (_, value) => [value, `${value} 钱`] as const)} onChange={setCoins} />
        <Select label="停战" value={years} options={[1, 2, 3, 4, 5].map((value) => [value, `${value} 年`] as const)} onChange={setYears} />
      </div>
      <div class="actions">
        <Check label="割让前线城镇" value={town} onChange={setTown} />
        <Check label="称附庸" value={vassal} onChange={setVassal} />
        <Check label="互还平日扣下的俘虏" value={captives} onChange={setCaptives} />
      </div>
      <p class="muted">{summary}。{willing && '对方现在肯应。'}阵上俘去的人，停战时一律放还。</p>
      <div class="actions">
        <Do key={JSON.stringify([war.id, terms, summary])} command={{ type: 'peaceTerms', terms }} confirm={`与${foe.name}议和？${summary}。`}>按条件议和</Do>
      </div>
    </section>
  );
}
