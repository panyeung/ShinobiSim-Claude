import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { accepts, eloquence, foeOf, liveMission, liveOffer, passOdds, PEACE, termsProblem } from '../../engine/systems/envoys';
import { warOf } from '../../engine/systems/civics';
import { REASONS } from '../../engine/reasons';
import type { Nation, PeaceTerms } from '../../engine/types';
import type { Person } from '../model';
import { Do, Section, Select, useWorld } from '../parts';

/** 一份条件用中文说出来；payer 是出让方的国名。 */
function termsText(terms: PeaceTerms, payer: string, town: string | null): string {
  const items = [
    ...(terms.coins > 0 ? [`赔款 ${terms.coins} 钱`] : []),
    ...(terms.town ? [town === null ? '割让一座城' : `割让${town}`] : []),
    ...(terms.vassal ? ['称附庸'] : []),
  ];
  return `${items.length === 0 ? '双方不赔不割' : `${payer}${items.join('、')}`}${terms.captives ? '，交还俘虏' : ''}，停战 ${terms.years} 年`;
}

/** 近况页：等受控角色答复的和议与差事。 */
export function Parleys({ me }: { me: Person }): JSX.Element | null {
  const { world, sim } = useWorld();
  const name = (id: string): string => world.nations.find((item) => item.id === id)?.name ?? '';
  const offer = liveOffer(sim);
  const mission = liveMission(sim);
  const mine = offer !== null && offer.own.ruler === me.id ? offer : null;
  const job = mission !== null && mission.person.id === me.id ? mission : null;
  if (mine === null && job === null) return null;
  return (
    <Section title="和谈">
      {mine !== null && (
        <>
          <p>{mine.from.name}送来和议：{termsText(mine.offer.terms, name(mine.offer.terms.payer), null)}。</p>
          <div class="actions">
            <Do command={{ type: 'answerPeace', accept: true }} confirm="照这个条件议和？">应下</Do>
            <Do command={{ type: 'answerPeace', accept: false }}>回绝</Do>
          </div>
        </>
      )}
      {job !== null && (
        <>
          <p>{job.own.name}要你{job.mission.role === 'envoy' ? '出使' : '护送使节前往'}{job.foe.name}，条件是：{termsText(job.mission.terms, name(job.mission.terms.payer), null)}。</p>
          <p class="muted">路上约 {PEACE.ambushBP / 100}% 会遇袭，遇上了脱身的把握约 {Math.round(passOdds(job.person, job.mission.role) / 100)}%。{job.mission.role === 'envoy' && `以你的名声和口才，能多争 ${eloquence(job.person)} 分。`}花 {PEACE.energy} 能量。</p>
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
  const problem = termsProblem(sim, war, terms);
  const willing = problem === null && accepts(sim, war, foe, terms);
  const check = (label: string, on: boolean, change: (value: boolean) => void): JSX.Element => (
    <label><input type="checkbox" checked={on} onChange={(event) => change((event.target as HTMLInputElement).checked)} />{label}</label>
  );
  return (
    <div class="block">
      <h3>和谈条件</h3>
      <div class="row">
        <Select label="谁出让" value={gives ? 'us' : 'them'} options={[['them', foe.name], ['us', own.name]] as const} onChange={(value) => setGives(value === 'us')} />
        <Select label="赔款" value={coins} options={[0, 5, 10, 20, 30].map((value) => [value, `${value} 钱`] as const)} onChange={setCoins} />
        <Select label="停战" value={years} options={[1, 2, 3, 4, 5].map((value) => [value, `${value} 年`] as const)} onChange={setYears} />
        {check('割让前线城镇', town, setTown)}
        {check('称附庸', vassal, setVassal)}
        {check('交还俘虏', captives, setCaptives)}
      </div>
      <p class="muted">{termsText(terms, payer.name, null)}。{problem !== null ? (REASONS as Record<string, string>)[problem] : willing ? '对方现在肯应。' : '对方不肯。'}</p>
      <div class="actions"><Do command={{ type: 'peaceTerms', terms }} confirm={`照这个条件与${foe.name}议和？`}>按条件议和</Do></div>
    </div>
  );
}
