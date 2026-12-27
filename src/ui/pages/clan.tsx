import type { JSX } from 'preact';
import { clanSource, GOODS, SUPPLY } from '../../engine/systems/supply';
import { GOOD_IDS } from '../../engine/types';
import { useState } from 'preact/hooks';
import { allyClan, CLANWAR, clanWarOf, fighters } from '../../engine/systems/clanwar';
import { HOUSE, heirlooms, retainers } from '../../engine/systems/house';
import { candidates, CLAN, clanState, contender, guestOf, houseOf, meritOf, membersOf, odds, clanRank, unpopular, type Rank } from '../../engine/systems/clan';
import type { Person } from '../model';
import { INDUSTRY_NAME, monthText } from '../text';
import { budgetOf, buildCost, ESTATE, industriesOf, tieOf, yieldOf } from '../../engine/systems/estate';
import { INDUSTRIES, type ClanBudget } from '../../engine/types';
import { Check, Do, PersonLink, Section, Select, useWorld } from '../parts';
import { act } from '../store';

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
        <Found me={me} />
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
      <Estate me={me} house={house} rank={rank} />
      <War me={me} house={house} rank={rank} />
      {guest && <Do command={{ type: 'leaveClanGuest' }} tone="bad" confirm="离开这一家，族功清零。">告辞</Do>}
    </Section>
  );
}

const EFFECT = { clinic: '靠医术，族里请医看得更多、好得更快', herbs: '靠医术', forge: '靠手艺', dojo: '靠体术，后辈修行长得更快', caravan: '靠政务，和别家处得好坏也算数' } as const;
const SPEND: Record<keyof ClanBudget, string> = { stipend: '发月例（族长三、长老二、骨干一）', training: '供后辈修行', healing: '给伤员请医', gear: '给骨干配刀' };

/** 族库、产业和往来。族人都看得到，动手要看身份。 */
function Estate({ me, house, rank }: { me: Person; house: string; rank: Rank }): JSX.Element {
  const { content, sim, names } = useWorld();
  const [picked, setHand] = useState<number | null>(null);
  const state = clanState(sim, house)!;
  const leads = rank === 'leader';
  const budget = budgetOf(state);
  const hands = leads ? membersOf(sim, house).filter((person) => person.died === null && sim.age(person) >= 216) : [];
  const hand = hands.find((person) => person.id === picked) ?? hands[0];
  return (
    <>
      <h3>族库 {state.purse?.coins ?? 0} 钱</h3>
      {rank !== 'member' || me.coins > 0 ? <div class="actions">{[5, 20].map((amount) => <Do key={amount} command={{ type: 'donateClan', amount }}>捐 {amount} 钱</Do>)}</div> : null}
      <p class="muted">每季结算，按本村税率纳税。捐一钱记一点族功。</p>
      {leads && hand !== undefined && <Select label="人手" value={hand.id} options={hands.map((person) => [person.id, person.name] as const)} onChange={setHand} />}
      <ul class="rows">{INDUSTRIES.map((kind) => {
        const found = industriesOf(state).find((item) => item.kind === kind);
        const cost = buildCost(state, kind);
        return (
          <li key={kind}>
            <span><strong>{INDUSTRY_NAME[kind]}</strong><small>{found === undefined ? '还没有' : `${found.level} 级，每季约 ${yieldOf(sim, state, found)} 钱`}，{EFFECT[kind]}</small>
              {found !== undefined && found.staff.length > 0 && <small>打理：{found.staff.map((id) => names.person(id)).join('、')}</small>}</span>
            <span class="actions">
              {(leads || rank === 'elder') && cost !== null && <Do command={{ type: 'buildIndustry', kind }}>{leads ? '' : '提议'}{found === undefined ? '建' : '升级'}（{cost} 钱）</Do>}
              {leads && found !== undefined && hand !== undefined && <Do command={{ type: 'staffIndustry', kind, target: hand.id }}>{found.staff.includes(hand.id) ? '撤下' : '派去'}</Do>}
            </span>
          </li>
        );
      })}</ul>
      {leads && (Object.keys(SPEND) as (keyof ClanBudget)[]).map((key) => <Check key={key} label={SPEND[key]} hint="" value={budget[key]} onChange={(on) => void act({ type: 'setClanBudget', budget: { ...budget, [key]: on } }, on ? '照办。' : '停了这一项。')} />)}
      <h3>矿场与林场</h3>
      <p class="muted">只能开在本族所在国控制的产地，每级每季多出一份货，货款归族库。</p>
      <ul class="rows">{GOOD_IDS.map((good) => {
        const source = clanSource(sim, house, good);
        const level = state.mines?.[good] ?? 0;
        return <li key={good}><span>{GOODS[good].name}<small> {source === undefined ? '本国没有产地' : `${source.name}，${level} 级`}</small></span>
          {leads && source !== undefined && level < SUPPLY.mineMax && <Do command={{ type: 'clanMine', good }}>扩一级（族库 {SUPPLY.mineCoins} 钱）</Do>}</li>;
      })}</ul>
      <h3>各家往来</h3>
      <ul class="rows">{content.clans.filter((clan) => clan.id !== house).map((clan) => {
        const tie = tieOf(sim, house, clan.id);
        return <li key={clan.id}><span><strong>{clan.name}</strong><small>{tie >= ESTATE.friendly ? '交好' : tie <= ESTATE.hostile ? '交恶' : '平常'}（{tie}）</small></span>
          {leads && <span class="actions"><Do command={{ type: 'clanGift', clan: clan.id }}>送礼（{ESTATE.gift} 钱）</Do><Do command={{ type: 'clanSabotage', clan: clan.id }} tone="bad" confirm={`花 ${ESTATE.sabotageCost} 钱坏对方生意，约 ${ESTATE.sabotageBP / 100}% 得手；失手会结怨并丢名声。`}>使绊子</Do></span>}</li>;
      })}</ul>
    </>
  );
}

/** 没有家族的人自立门户。 */
function Found({ me }: { me: Person }): JSX.Element {
  const { sim, names } = useWorld();
  const [picked, setArt] = useState<string | null>(null);
  const arts = heirlooms(sim, me);
  const art = picked ?? arts.at(-1) ?? '';
  const follow = retainers(sim, me);
  return (
    <>
      <h3>自立门户</h3>
      <p class="muted">年满二十五岁、名声 {HOUSE.renown} 以上，出 {HOUSE.cost} 钱作新家族库，定一招家传，至少 {HOUSE.followers} 人肯跟。眼下肯跟你的：{follow.length === 0 ? '没有人' : follow.map((person) => person.name).join('、')}。</p>
      {arts.length > 0 && <Select label="家传" value={art} options={arts.map((id) => [id, names.technique(id)] as const)} onChange={setArt} />}
      <Do command={{ type: 'foundClan', technique: art }} confirm={`以${me.surname}为姓立一家。`}>立家</Do>
    </>
  );
}

/** 盟约与族战。族长做主，族人可以出阵。 */
function War({ me, house, rank }: { me: Person; house: string; rank: Rank }): JSX.Element {
  const { content, sim, names } = useWorld();
  const leads = rank === 'leader';
  const war = clanWarOf(sim, house);
  const ally = allyClan(sim, house);
  return (
    <>
      <h3>盟约与族战</h3>
      <p class="muted">交情到 {CLANWAR.ally} 可以结盟，盟家在族战里出人帮忙。坏到 {CLANWAR.hostile} 可以开战，出 {CLANWAR.cost} 钱，每三个月一阵，赢家分走对方一半族库、拆掉一级产业。</p>
      <p>{ally === undefined ? '本族没有盟友。' : `盟友：${names.clan(ally)}。`}{leads && ally !== undefined && <Do command={{ type: 'clanAllyEnd' }} tone="bad" confirm="毁约会结怨。">毁约</Do>}</p>
      {war !== undefined ? (
        <>
          <p>{names.clan(war.a)}对{names.clan(war.b)}的族战，已打 {war.rounds} 阵，开战方胜负差 {war.score}。本族出阵 {fighters(sim, war, house).length} 人。</p>
          {me.clan === house && <Do command={{ type: 'clanFight' }}>{war.joined === true ? '退出阵列' : '出阵'}</Do>}
          {leads && <Do command={{ type: 'clanPeace' }} confirm={`赔 ${CLANWAR.tribute} 钱求和。`}>求和（{CLANWAR.tribute} 钱）</Do>}
        </>
      ) : leads && <ul class="rows">{content.clans.filter((clan) => clan.id !== house).map((clan) => <li key={clan.id}><span><strong>{clan.name}</strong></span><span class="actions"><Do command={{ type: 'clanAlly', clan: clan.id }}>结盟</Do><Do command={{ type: 'clanWar', clan: clan.id }} tone="bad" confirm="开族战。">开战</Do></span></li>)}</ul>}
    </>
  );
}
