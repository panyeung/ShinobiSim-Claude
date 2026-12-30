import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { ADULT } from '../../engine/sim';
import { gangOf, gangsOf, hireCost, stateOf, AIM_TEXT, aimOf, blackGoodPrice, fencePrice, intelPrice, JOB_TEXT, marketAt, orderPrice, scrollPrice, UNDERGROUND } from '../../engine/systems/underground';
import { owned, GEAR } from '../../engine/systems/gear';
import { GOODS, goodsHere } from '../../engine/systems/supply';
import { KIN_ARTS, knowsKin } from '../../engine/systems/kinjutsu';
import { KIN_IDS, type Gang, type GangJob } from '../../engine/types';
import type { Person } from '../model';
import { monthText } from '../text';
import { Picture } from '../picture';
import { HUNT, huntParty, isWild } from '../../engine/systems/beast-hunt';
import { power } from '../../engine/systems/supernatural';
import { beastName, hasSeal, huntOdds, wildAt } from '../../engine/systems/tailed';
import { act } from '../store';
import { Do, PersonLink, Section, Select, useWorld } from '../parts';

/** 首页：人在黑市城镇时的买卖。 */
export function BlackMarket({ me }: { me: Person }): JSX.Element | null {
  const { world, sim, names } = useWorld();
  const [seek, setSeek] = useState(-1);
  const [mark, setMark] = useState(-1);
  const [job, setJob] = useState<'kill' | 'kidnap'>('kill');
  const at = marketAt(sim, me.loc);
  if (at === undefined || me.captive !== null || sim.age(me) < UNDERGROUND.age) return null;
  const { town, gang } = at;
  const others = sim.living.filter((person) => person.id !== me.id && sim.age(person) >= ADULT);
  const wanted = others.find((person) => person.id === seek) ?? others[0];
  const targets = others.filter((person) => gang === undefined || !gang.members.includes(person.id));
  const target = targets.find((person) => person.id === mark) ?? targets[0];
  const mine = world.underground?.orders.find((item) => item.client === me.id);
  return (
    <Section title={`${town.name}黑市`}>
      <Picture kind="organizations" id="black-market" />
      <p class="muted">{gang === undefined ? '眼下没有组织管着这处黑市，不抽成，也没人接单。' : `${gang.name}管着这处黑市，每笔买卖抽一成。`}在这里做买卖不犯法。</p>
      <h3>销赃</h3>
      {owned(me).length === 0 ? <p class="muted">身上没有能出手的装备。</p> : (
        <div class="actions">{[...new Set(owned(me))].map((item) => <Do key={item} command={{ type: 'blackSell', item }}>卖{GEAR[item].name}（{fencePrice(sim, me, item)} 钱）</Do>)}</div>
      )}
      <h3>走私材料</h3>
      <div class="actions">{goodsHere(sim).map((good) => <Do key={good} command={{ type: 'blackBuy', good }}>买{GOODS[good].name}（{blackGoodPrice(sim, town, good)} 钱）</Do>)}</div>
      <p class="muted">走私货从产地来，禁运和断路拦不住，价钱比正经买卖贵一半。</p>
      <h3>禁术卷轴</h3>
      <div class="actions">{KIN_IDS.filter((art) => !knowsKin(me, art)).map((art) => <Do key={art} command={{ type: 'blackScroll', art }} tone="bad" confirm={`买下${KIN_ARTS[art].name}的卷轴并学会它？${KIN_ARTS[art].price}`}>{KIN_ARTS[art].name}（{scrollPrice(sim, town, art)} 钱）</Do>)}</div>
      <p class="muted">读通过禁卷的中忍以上才看得懂。</p>
      {wanted !== undefined && <>
        <h3>打听行踪</h3>
        <Select label="打听谁" value={wanted.id} options={others.map((person) => [person.id, person.name] as const)} onChange={setSeek} />
        <div class="actions"><Do command={{ type: 'blackIntel', target: wanted.id }}>打听（{intelPrice(sim, town)} 钱）</Do></div>
      </>}
      {gang !== undefined && <>
        <h3>下单</h3>
        {mine !== undefined ? <p>已经下了一张{JOB_TEXT[mine.kind]}单，目标<PersonLink id={mine.target} />，{monthText(mine.expires)}前办不成退钱。</p> : target !== undefined && <>
          <Select label="要什么" value={job} options={[['kill', JOB_TEXT.kill], ['kidnap', JOB_TEXT.kidnap]] as const} onChange={setJob} />
          <Select label="目标" value={target.id} options={targets.map((person) => [person.id, `${person.name}（${names.place(person.loc)}）`] as const)} onChange={setMark} />
          <div class="actions"><Do command={{ type: 'blackOrder', job, target: target.id }} tone="bad" confirm={`下单${JOB_TEXT[job]}${target.name}？事情漏出去，对方会记你的仇。`}>下单（{orderPrice(sim, town, job, target)} 钱）</Do></div>
        </>}
      </>}
    </Section>
  );
}

const AIMS = (Object.keys(AIM_TEXT) as (keyof typeof AIM_TEXT)[]).map((id) => [id, AIM_TEXT[id]] as const);
const SPLITS = [[100, '赚到的全分'], [50, '分一半'], [0, '一文不分，全存公账']] as const;
const JOBS = [['rob', JOB_TEXT.rob], ['kidnap', JOB_TEXT.kidnap], ['kill', JOB_TEXT.kill]] as const;

/** 首页：入了伙的人的任务簿；当头目的经营。 */
export function MyGang({ me }: { me: Person }): JSX.Element | null {
  const { world, sim, names } = useWorld();
  const gang = gangOf(sim, me.id);
  const [pick, setPick] = useState(-1);
  const [job, setJob] = useState<GangJob>('rob');
  const [mark, setMark] = useState(-1);
  if (gang === undefined) return null;
  const duty = world.underground?.duty;
  const head = gang.leader === me.id;
  const mates = gang.members.filter((id) => id !== me.id).map((id) => sim.person(id));
  const nearby = sim.living.filter((person) => person.id !== me.id && person.loc === me.loc && gangOf(sim, person.id) === undefined && sim.age(person) >= UNDERGROUND.age);
  const newcomer = nearby.find((person) => person.id === pick) ?? nearby[0];
  const marks = sim.living.filter((person) => !gang.members.includes(person.id) && sim.age(person) >= UNDERGROUND.age);
  const target = marks.find((person) => person.id === mark) ?? marks[0];
  const jobLine = (kind: GangJob, id: number): JSX.Element => <>{JOB_TEXT[kind]}<PersonLink id={id} />（{names.place(sim.person(id).loc)}）</>;
  return (
    <Section title={`${gang.name}的任务簿`}>
      <Picture kind="organizations" id="gangs" />
      <p>{head ? '你是头目。' : <>头目<PersonLink id={gang.leader} />。</>}{gang.members.length} 人，落脚{names.place(gang.base)}，公账 {gang.coins} 钱。每月分账，留 {UNDERGROUND.reserve} 钱底子。</p>
      {duty?.order !== undefined && <>
        <p><strong>头目下了命令：</strong>{jobLine(duty.order.kind, duty.order.target)}，{monthText(duty.order.expires)}前办。</p>
        <div class="actions">
          <Do command={{ type: 'gangJob', slot: -1 }} tone="bad">照办</Do>
          <Do command={{ type: 'gangRefuse' }} confirm="推掉这道命令？一年里推三次会被逐出。">推掉</Do>
        </div>
      </>}
      <h3>可接的活</h3>
      {(duty?.board.length ?? 0) === 0 ? <p class="muted">这个月没有现成的活。下个月再看。</p> : (
        <ul class="rows">{duty!.board.map((item, slot) => (
          <li key={item.target}>
            <span>{jobLine(item.kind, item.target)}</span>
            <Do command={{ type: 'gangJob', slot }} tone="bad">动手</Do>
          </li>
        ))}</ul>
      )}
      <p class="muted">要同目标在一地才能动手，身边的同伙帮手。做成了钱进公账，被认出来上悬赏簿。</p>
      <GangHunt gang={gang} me={me} />
      {head && <>
        <h3>经营</h3>
        <Select label="宗旨" value={gang.aim ?? 'idle'} options={AIMS} onChange={(aim) => void act({ type: 'gangManage', aim })} />
        <Select label="分账" value={gang.split ?? 100} options={SPLITS} onChange={(split) => void act({ type: 'gangManage', split })} />
        <Select label="老巢" value={gang.base} options={world.provinces.map((id) => [id, names.place(id)] as const)} onChange={(base) => void act({ type: 'gangManage', base })} />
        <p class="muted">宗旨选争地盘，手下会去抢老巢所在的黑市。</p>
        {newcomer !== undefined && <>
          <Select label="招谁入伙" value={newcomer.id} options={nearby.map((person) => [person.id, person.name] as const)} onChange={setPick} />
          <div class="actions"><Do command={{ type: 'gangRecruit', person: newcomer.id }}>招入伙</Do></div>
        </>}
        {target !== undefined && <>
          <Select label="派什么活" value={job} options={JOBS} onChange={setJob} />
          <Select label="对谁下手" value={target.id} options={marks.map((person) => [person.id, `${person.name}（${names.place(person.loc)}）`] as const)} onChange={setMark} />
          <div class="actions"><Do command={{ type: 'gangSend', job, target: target.id }} tone="bad">派手下去</Do></div>
        </>}
        <ul class="rows">{mates.map((person) => (
          <li key={person.id}>
            <span><PersonLink id={person.id} /></span>
            <Do command={{ type: 'gangExpel', person: person.id }} confirm={`把${person.name}逐出去？`}>逐出</Do>
          </li>
        ))}</ul>
      </>}
      <div class="actions">
        {!head && <Do command={{ type: 'gangAttack', gang: gang.id }} tone="bad" confirm="向头目动手？打赢了你接任。">夺头目之位</Do>}
        <Do command={{ type: 'gangLeave' }} confirm={`退出${gang.name}？`}>退伙</Do>
      </div>
    </Section>
  );
}

/** 当头目挑一头身边的野外尾兽下手；手下在头目起意时随队。 */
function GangHunt({ gang, me }: { gang: Gang; me: Person }): JSX.Element | null {
  const { sim, names } = useWorld();
  const [keep, setKeep] = useState(-1);
  if (!hasSeal(sim)) return null;
  const head = gang.leader === me.id;
  const party = huntParty(sim, gang, me);
  const beasts = head ? wildAt(sim, me.loc) : (sim.w.beasts ?? []).filter((item) => item.id === gang.hunt?.beast);
  const target = sim.w.beasts?.find((item) => item.id === gang.hunt?.beast);
  if (!head && !isWild(target)) return null;
  return (
    <>
      <h3>猎尾兽</h3>
      {isWild(target) && <p>头目盯上了{names.place(target.province)}的{beastName(target.id)}。{!head && `人到了就能随队，${HUNT.wait} 个月后他们自己动手。不去也没事。`}</p>}
      {head && beasts.length === 0 && <p class="muted">要人到野外尾兽出没的地方才能动手。</p>}
      {beasts.length > 0 && <p class="muted">队伍是你和身边至多 {HUNT.party - 1} 名同伙。队里没人会锁灵印时，公账出 {HUNT.scroll} 钱从黑市弄残卷。打输了会重伤，可能丧命。</p>}
      {head && beasts.length > 0 && <Select label="到手以后" value={keep} options={[[-1, '卖给出价最高的国家'], ...party.map((person) => [person.id, `封给${person.name}`] as const)]} onChange={setKeep} />}
      <div class="actions">{beasts.map((beast) => (
        <Do key={beast.id} command={{ type: 'gangHunt', beast: beast.id, keep: head && keep >= 0 ? keep : null }} tone="bad" confirm={`对${beastName(beast.id)}动手？把握约 ${Math.round(huntOdds(beast, party, (person) => power(sim, person)) / 100)}%。`}>猎{beastName(beast.id)}</Do>
      ))}</div>
    </>
  );
}

/** 首页：组织开价卖尾兽给受控的某影。 */
export function BeastOffer({ me }: { me: Person }): JSX.Element | null {
  const { world } = useWorld();
  const sale = world.underground?.sale;
  if (sale === undefined || world.nations.find((nation) => nation.id === sale.nation)?.ruler !== me.id) return null;
  return (
    <Section title="有人兜售尾兽">
      <p>{world.underground!.gangs.find((gang) => gang.id === sale.gang)?.name}开价 {sale.price} 钱卖{beastName(sale.beast)}，买下就封给本国最得力的忍者。{monthText(sale.expires)}前答复。</p>
      <div class="actions">
        <Do command={{ type: 'gangBuyBeast', accept: true }} confirm="出国库的钱买下？">买下（{sale.price} 钱）</Do>
        <Do command={{ type: 'gangBuyBeast', accept: false }} confirm="回绝的话他们会卖给别国。">回绝</Do>
      </div>
    </Section>
  );
}

/** 一个组织能拿它怎么办。 */
function GangActions({ gang, me }: { gang: Gang; me: Person }): JSX.Element {
  const { world, sim, names } = useWorld();
  const [job, setJob] = useState<GangJob>('rob');
  const [mark, setMark] = useState(-1);
  const ruled = world.nations.find((nation) => nation.ruler === me.id);
  const member = gang.members.includes(me.id);
  const foreign = ruled === undefined ? [] : sim.living.filter((person) => person.nation !== null && person.nation !== ruled.id && !gang.members.includes(person.id) && sim.age(person) >= UNDERGROUND.age);
  const target = foreign.find((person) => person.id === mark) ?? foreign[0];
  const home = ruled !== undefined && stateOf(sim, gang)?.id === ruled.id;
  return (
    <details>
      <summary>打交道</summary>
      {!member && <div class="actions">
        <Do command={{ type: 'gangJoin', gang: gang.id }}>入伙</Do>
        <Do command={{ type: 'gangAttack', gang: gang.id }} tone="bad" confirm={`打上${gang.name}的门去？打赢头目这一伙就散，你另有组织就归你。`}>打上门去</Do>
        {ruled === undefined && <Do command={{ type: 'gangReport', gang: gang.id }}>向官府告发</Do>}
      </div>}
      {ruled !== undefined && !member && <>
        {home && <div class="actions">
          <Do command={{ type: 'gangSuppress', gang: gang.id }} tone="bad" confirm={`出兵清剿${gang.name}？军费 ${UNDERGROUND.suppressCost} 钱。`}>清剿</Do>
          {gang.patron === ruled.id
            ? <Do command={{ type: 'gangTolerate', gang: gang.id, on: false }}>不再收钱放任</Do>
            : <Do command={{ type: 'gangTolerate', gang: gang.id, on: true }}>收钱放任（每月 {UNDERGROUND.tribute} 钱）</Do>}
        </div>}
        {target !== undefined && <>
          <Select label="暗中雇他们做什么" value={job} options={JOBS} onChange={setJob} />
          <Select label="对付谁" value={target.id} options={foreign.map((person) => [person.id, `${person.name}（${names.place(person.loc)}）`] as const)} onChange={setMark} />
          <div class="actions"><Do command={{ type: 'gangHire', gang: gang.id, job, target: target.id }} tone="bad" confirm="出国库的钱暗中雇人？败露了会丢名声，两国结怨。">雇（{hireCost(job)} 钱）</Do></div>
        </>}
      </>}
    </details>
  );
}

/** 天下页：黑市在哪里，眼下有哪些组织。 */
export function GangBoard(): JSX.Element {
  const { world, sim, names } = useWorld();
  const player = world.player.id;
  const me = player === null ? undefined : sim.person(player);
  const acting = me !== undefined && me.died === null && me.captive === null && sim.age(me) >= UNDERGROUND.age ? me : undefined;
  const markets = world.underground?.markets ?? [];
  return (
    <Section title="地下组织与黑市" id="underground">
      <Picture kind="organizations" id="gangs" />
      {markets.length > 0 && <p>黑市：{markets.map((item) => {
        const owner = gangsOf(sim).find((gang) => gang.id === item.gang);
        return `${names.settlement(item.settlement)}（${owner === undefined ? '无人管' : owner.name}）`;
      }).join('、')}。人到了就能买卖。</p>}
      {gangsOf(sim).length === 0 ? <p class="muted">眼下没听说有成气候的组织。</p> : (
        <ul class="rows">{gangsOf(sim).map((gang) => (
          <li key={gang.id}>
            <span>
              <strong>{gang.name}</strong>
              <small>头目<PersonLink id={gang.leader} />，{gang.members.length} 人，落脚{names.place(gang.base)}，{AIM_TEXT[aimOf(sim, gang)]}。{monthText(gang.founded)}起。{gang.patron !== undefined && '官府收钱不管。'}{gang.hunt !== undefined && `正盯着${beastName(gang.hunt.beast)}。`}</small>
              {acting !== undefined && <GangActions gang={gang} me={acting} />}
            </span>
          </li>
        ))}</ul>
      )}
      {acting !== undefined && gangOf(sim, acting.id) === undefined && (
        <div class="actions"><Do command={{ type: 'gangFound' }} confirm={`拉起自己的组织？要垫 ${UNDERGROUND.foundCost} 钱，这里得有两个肯跟你干的人。`}>自立组织</Do></div>
      )}
      <p class="muted">组织会抢劫、绑架，作案被认出的人上悬赏簿。做大的靠打赢或出钱吞并别的组织。</p>
    </Section>
  );
}
