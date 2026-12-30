import type { JSX } from 'preact';
import { APPROACHES, caseOf, counterpart, opOf, ruledNation, SPY, SPY_AIMS, STAGE_NAMES, stepOdds, turnedOf } from '../../engine/systems/espionage';
import { contractOf } from '../../engine/systems/contracts';
import { SPY_AIMS_IDS, SPY_APPROACHES, type SpyAim } from '../../engine/types';
import type { Person } from '../model';
import { Do, Explain, PersonLink, Section, useWorld } from '../parts';

const percent = (bp: number): string => `${Math.round(bp / 100)}%`;

/** 眼下这一桩潜入：走到哪一步、能怎么走。 */
function Operation({ me }: { me: Person }): JSX.Element | null {
  const { world, sim, names } = useWorld();
  const op = opOf(world, me.id);
  if (op === undefined) return null;
  const town = names.settlement(op.settlement);
  if (op.blown === true) {
    return (
      <div class="block">
        <p class="banner">你在{town}败露了。不拿主意就推进时间，会当作逃跑。</p>
        <div class="actions">
          <Do command={{ type: 'spyBlown', how: 'fight' }} tone="bad">打出去</Do>
          <Do command={{ type: 'spyBlown', how: 'flee' }}>逃</Do>
          <Do command={{ type: 'spyBlown', how: 'yield' }} confirm="束手就擒？会被关起来。">束手就擒</Do>
        </div>
      </div>
    );
  }
  return (
    <div class="block">
      <p>{town}，打算{SPY_AIMS[op.aim]}。第 {op.stage + 1} 步「{STAGE_NAMES[op.stage]}」，暴露度 <strong>{op.exposure}</strong>。到 100 败露；每在当地过一个月涨 {SPY.linger}。</p>
      <ul class="rows">{SPY_APPROACHES.filter((id) => APPROACHES[id].stage === op.stage).map((id) => (
        <li key={id}>
          <span>{APPROACHES[id].name}<small>{APPROACHES[id].desc}成算 {percent(stepOdds(sim, me, op, id))}，耗体力 {SPY.energy * (id === 'labor' ? 2 : 1)}。</small></span>
          <Do command={{ type: 'spyStep', approach: id }}>{APPROACHES[id].name}</Do>
        </li>
      ))}</ul>
      <div class="actions"><Do command={{ type: 'spyAbort' }} confirm="放弃这一趟？短时间内不能再来。">放弃撤回</Do></div>
    </div>
  );
}

function Offer({ me }: { me: Person }): JSX.Element | null {
  const { world } = useWorld();
  const offer = world.spying?.offer;
  if (offer === undefined) return null;
  const nation = world.nations.find((item) => item.id === offer.nation)?.name ?? '别国';
  if (me.nation === null || offer.nation === me.nation) return null;
  return (
    <div class="block">
      <p class="banner"><PersonLink id={offer.person} />私下找到你，想让你替{nation}递消息。答应了就是双面间谍。</p>
      <div class="actions">
        <Do command={{ type: 'turnAnswer', accept: true }} confirm={`替${nation}做事？败露会被本国关押，甚至处死。`} tone="bad">应下</Do>
        <Do command={{ type: 'turnAnswer', accept: false }}>回绝</Do>
      </div>
    </div>
  );
}

/** 能在脚下开始的潜入：合约要去的镇子排在前面。 */
function Starts({ me, onlyContract }: { me: Person; onlyContract: boolean }): JSX.Element | null {
  const { world, sim, names } = useWorld();
  const contract = contractOf(sim, me.id);
  const wanted = contract?.goal.kind === 'infiltrate' && !contract.goal.done ? contract.goal.settlement : null;
  const towns = world.settlements.filter((town) => town.province === me.loc && me.captive === null
    && world.nations.find((item) => item.members.includes(town.id))?.id !== me.nation && (!onlyContract || town.id === wanted));
  if (world.spying?.op !== undefined || me.nation === null || towns.length === 0) return null;
  return (
    <ul class="rows">{towns.map((town) => (
      <li key={town.id}>
        <span>{names.settlement(town.id)}<small>{town.id === wanted ? '合约要摸清这里的底细。' : '别国的镇子。'}</small></span>
        <span class="actions">{(town.id === wanted ? (['intel'] as SpyAim[]) : [...SPY_AIMS_IDS]).map((aim) => (
          <Do key={aim} command={{ type: 'spyStart', settlement: town.id, aim }}>潜入{SPY_AIMS[aim]}</Do>
        ))}</span>
      </li>
    ))}</ul>
  );
}

/** 近况页：只在有事等着拿主意时出现。 */
export function SpyHome({ me }: { me: Person }): JSX.Element | null {
  const { world, sim } = useWorld();
  const contract = contractOf(sim, me.id);
  const here = contract?.goal.kind === 'infiltrate' && !contract.goal.done && sim.settlement(contract.goal.settlement).province === me.loc && me.captive === null;
  const mine = caseOf(world, me.id);
  if (opOf(world, me.id) === undefined && world.spying?.offer === undefined && mine === undefined && !here) return null;
  return (
    <Section title={mine === undefined ? '潜入与暗线' : '间谍案'} id="spy-now">
      {mine !== undefined && <p class="banner">你以间谍罪被{world.nations.find((item) => item.id === mine.nation)?.name}关押。{mine.doomed === undefined ? '可以逃、赎身或认输，也可能被换回去。' : '已经判了死罪，下个月行刑，赶紧逃、赎身或认输。'}</p>}
      <Offer me={me} />
      <Operation me={me} />
      {here && <Starts me={me} onlyContract />}
    </Section>
  );
}

/** 情报页：潜入、反间、双面间谍，当某影时发落在押的人。 */
export function SpyPanel({ me }: { me: Person }): JSX.Element {
  const { world, sim } = useWorld();
  const turned = turnedOf(world, me.id);
  const nationName = (id: string): string => world.nations.find((item) => item.id === id)?.name ?? '别国';
  const found = (world.spying?.found ?? []).map((id) => world.people[id]).filter((person) => person.loc === me.loc);
  const ruled = ruledNation(sim, me);
  const prisoners = ruled === undefined ? [] : (world.spying?.cases ?? []).filter((item) => item.nation === ruled.id);
  return (
    <>
      <Section title="潜入" id="infiltrate" aside={<Explain title="潜入">
        <p>下忍以上可以潜入脚下的别国镇子，分混入、取信、下手、撤离四步。偷到情报或烧掉粮仓回本国领赏。当地的结界和感知忍者会让每一步更难。</p>
      </Explain>}>
        <Offer me={me} />
        <Operation me={me} />
        <Starts me={me} onlyContract={false} />
      </Section>
      <Section title="反间" id="counterspy" aside={<Explain title="反间">
        <p>别国会往各处安插人。在本国的镇子查一查，感知和幻术越高越容易查出来。</p>
      </Explain>}>
        <div class="actions"><Do command={{ type: 'spySweep' }} tone="main">查探本地（耗体力 {SPY.sweepEnergy}）</Do></div>
        {found.length > 0 && <ul class="rows">{found.map((person) => (
          <li key={person.id}>
            <span><PersonLink id={person.id} /><small>是{nationName(person.nation ?? '')}派来的。</small></span>
            <span class="actions">
              <Do command={{ type: 'spySuspect', target: person.id, how: 'arrest' }} tone="bad">亲手拿下</Do>
              <Do command={{ type: 'spySuspect', target: person.id, how: 'report' }}>报给守卫</Do>
            </span>
          </li>
        ))}</ul>}
      </Section>
      {turned !== undefined && <Section title="双面间谍" id="turned">
        <p>你暗地里替{nationName(turned.nation)}做事，接头的是<PersonLink id={turned.handler} />。本国对你的疑心 <strong>{turned.exposure}</strong>（满分 100），每月回落 {SPY.decay}。</p>
        <div class="actions">
          <Do command={{ type: 'turnPass' }} tone="bad">递一次情报（得 {SPY.turnedPay} 钱）</Do>
          <Do command={{ type: 'turnLeave', confess: true }} confirm="向本国坦白，并把接头的人交出去？">反水坦白</Do>
          <Do command={{ type: 'turnLeave', confess: false }} confirm="就此断了往来？">收手</Do>
        </div>
      </Section>}
      {prisoners.length > 0 && <Section title="在押间谍" id="prisoners" aside={<Explain title="在押间谍">
        <p>不发落就一直关着。放人在交锋页的俘虏里。</p>
      </Explain>}>
        <ul class="rows">{prisoners.map((item) => (
          <li key={item.person}>
            <span><PersonLink id={item.person} /><small>{nationName(item.from)}的人。{counterpart(world, item) === undefined ? `可以让对方出 ${SPY.ransom} 钱赎回。` : '对方也扣着我们的人，可以交换。'}</small></span>
            <span class="actions">
              <Do command={{ type: 'spyVerdict', target: item.person, how: 'exchange' }}>交换</Do>
              <Do command={{ type: 'spyVerdict', target: item.person, how: 'execute' }} tone="bad" confirm={`处死${world.people[item.person].name}？`}>处死</Do>
            </span>
          </li>
        ))}</ul>
      </Section>}
    </>
  );
}
