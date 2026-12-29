import type { JSX } from 'preact';
import { atLarge, backup, bandOf, bandProblem, bountyOf, CAUSE_TEXT, ROGUE, rogueOf, shadowOdds } from '../../engine/systems/rogue';
import { contractOf } from '../../engine/systems/contracts';
import { squadJoined, squadLedBy } from '../../engine/systems/squad';
import type { Person } from '../model';
import { monthText, percent } from '../text';
import { Do, Explain, PersonLink, Section, useWorld } from '../parts';

/** 榜上的叛忍，谁都能接。 */
export function BountyBoard({ me }: { me: Person | null }): JSX.Element {
  const { world, sim, all, names } = useWorld();
  const nation = (id: string): string => world.nations.find((item) => item.id === id)?.name ?? '';
  return (
    <Section title="悬赏簿" id="bounty" aside={<Explain title="悬赏簿">
      <p>榜上的人谁打赢谁领：擒住后带回发榜国交给某影领全额，当场格杀领七成。钱由发榜国国都的库房出。</p>
    </Explain>}>
      {world.rogues.length === 0 ? <p class="muted">眼下榜上没有人。</p> : (
        <ul class="rows">{world.rogues.map((entry) => {
          const person = world.people[entry.person];
          const near = me !== null && person.id !== me.id && person.loc === me.loc;
          return (
            <li key={entry.person}>
              <span>
                <PersonLink id={entry.person} />
                <small>{nation(entry.from)}发榜，{CAUSE_TEXT[entry.cause]}，{monthText(entry.since)}起。{entry.jailed !== undefined ? '已经归案服刑。' : `赏金 ${bountyOf(sim, entry)} 钱。${person.id === me?.id ? '' : near ? '就在你所在的地方。' : all ? `现在在${names.place(person.loc)}。` : '行踪不明。'}`}{entry.band !== undefined && bandOf(sim, entry.person).length > 0 && `与 ${bandOf(sim, entry.person).length} 人结伙。`}</small>
              </span>
            </li>
          );
        })}</ul>
      )}
    </Section>
  );
}

/** 叛忍自己能做的事。 */
export function Outlaw({ me }: { me: Person }): JSX.Element | null {
  const { world, sim } = useWorld();
  const entry = rogueOf(sim, me.id);
  if (entry === undefined) {
    if (world.warned === undefined) return null;
    return <Section title="通缉在即"><p class="banner">你的名声太坏。{monthText(world.warned + ROGUE.grace)}以后名声还在 {ROGUE.infamy} 以下，本国就发榜通缉。办成合约能挽回名声。</p></Section>;
  }
  if (entry.jailed !== undefined) return <Section title="服刑"><p>你正在服刑，到 {monthText(entry.jailed + ROGUE.term)}刑满。也可以试着逃。</p></Section>;
  const price = ROGUE.atonement * bountyOf(sim, entry);
  const mates = bandOf(sim, me.id);
  const near = world.rogues.map((item) => world.people[item.person]).filter((person) => person.id !== me.id && person.loc === me.loc && bandProblem(sim, me, person) !== 'PARTNER_UNAVAILABLE' && atLarge(sim, person.id));
  return (
    <Section title="叛忍">
      <p>你在{world.nations.find((item) => item.id === entry.from)?.name}的榜上，赏金 {bountyOf(sim, entry)} 钱。同一处有人接榜，会先找上门来，避开的把握是 {percent(entry.lying === true ? ROGUE.evadeHiddenBP : ROGUE.evadeBP)}。</p>
      {mates.length > 0 && <p>同伙：{mates.map((mate, index) => <span key={mate.id}>{index > 0 ? '、' : ''}<PersonLink id={mate.id} /></span>)}。此刻身边能动手的有 {backup(sim, me).length} 人。</p>}
      <div class="actions">
        <Do command={{ type: 'shadowWork' }} tone="main">做一桩黑活（成算 {percent(shadowOdds(me))}）</Do>
        <Do command={{ type: 'lieLow', on: entry.lying !== true }}>{entry.lying === true ? '不再隐匿' : '隐匿行踪'}</Do>
        <Do command={{ type: 'seekRefuge' }} confirm="投靠当地这一国？原本国的悬赏仍在。收税的国要交十文。">投靠当地</Do>
        <Do command={{ type: 'atone' }} confirm={`交 ${price} 钱赎罪金，重归本国？`}>交赎罪金（{price} 钱）</Do>
        {(entry.band === undefined ? near : []).map((person) => <Do key={person.id} command={{ type: 'joinBand', other: person.id }}>与{person.name}结伙</Do>)}
        {mates.length > 0 && <Do command={{ type: 'leaveBand' }}>离开同伙</Do>}
      </div>
      <p class="muted">黑活每月一次，只能在本国之外的镇子做，得手最多 {ROGUE.shadowPay} 钱，失手受伤。隐匿时不能做黑活。名声要高于 {ROGUE.infamy} 才能赎罪。</p>
    </Section>
  );
}

/** 叛逃前列清要丢掉什么。 */
export function DefectButton({ me }: { me: Person }): JSX.Element | null {
  const { world, sim } = useWorld();
  const nation = world.nations.find((item) => item.id === me.nation);
  if (nation === undefined || me.ninja < 1 || rogueOf(sim, me.id) !== undefined) return null;
  const lost = [`${nation.name}的归属`, ...world.offices.filter((item) => item.holder === me.id).map((item) => `${sim.settlement(item.settlement).name}主事之位`),
    ...(contractOf(sim, me.id) !== undefined ? ['手上的合约'] : []), ...(squadLedBy(sim, me.id) !== undefined || squadJoined(sim, me.id) !== undefined ? ['小队'] : [])];
  return (
    <div class="actions">
      <Do command={{ type: 'defect' }} tone="bad" confirm={`叛逃后会丢掉：${lost.join('、')}。本国发榜悬赏，有人会来拿你，本国的合约不再给你，要重归只能交赎罪金。确定叛逃？`}>叛逃离开{nation.name}</Do>
    </div>
  );
}
