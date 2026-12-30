import { fiveMap } from '../../engine/realm';
import { gearPrice, resalePrice } from '../../engine/systems/gear';
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { masterOf, monthsSaved, secrets, WORKSHOP, workshopOf } from '../../engine/systems/workshop';
import { craftRank, edgesFor, lineRank, lineStats, LINE_GOOD, LINE_NAME, rareNeed, RANK_NAMES, RANKS, bidOpen, bidPay, commissions, craftersFor, masterChance, MASTER_XP, orderCost, RECIPES, selfFee, shortOfStock } from '../../engine/systems/crafting';
import { interruptible } from '../../engine/systems/activity';
import { ARM_NAME, GEAR, MAKE_NAME, makeOf, movesOf, namedOf, owned } from '../../engine/systems/gear';
import { GOODS, held, originsOf, priceAt, sellPrice, sourceAt, stockOf, SUPPLY, goodsHere } from '../../engine/systems/supply';
import { masteryBP, present } from '../../engine/sim';
import { ARMS, CRAFT_LINES, EDGES, GEAR_IDS, type Edge, type Make, type GearId } from '../../engine/types';
import { percent } from '../text';
import type { Sim } from '../../engine/sim';
import type { Person } from '../model';
import { Check, Do, Explain, Fold, PersonLink, NumberField, Section, Select, TextField, useWorld } from '../parts';
import { Picture } from '../picture';
import { problem } from '../store';

const EDGE_HINT: Record<Edge, string> = { keen: '伤得重，难打中', light: '兵器好打中但伤得轻，护具不拖身手但挡得少', sturdy: '能挡，更重' };

const names = (ids: readonly GearId[]): string => ids.map((id) => GEAR[id].name).join('、') || '无';

const shortHere = (sim: Sim, me: Person, id: GearId): boolean => {
  const town = sim.mainSettlement(me.loc);
  return town !== undefined && shortOfStock(town, id);
};

/** 开工缺哪几样：手艺、料钱。 */
function lacking(sim: Sim, me: Person, id: GearId): string {
  const need = RECIPES[id];
  return [
    me.skills.craft < need.xp ? `手艺经验 ${me.skills.craft}/${need.xp}` : '',
    lineRank(sim, me, need.line) < need.rank ? `${LINE_NAME[need.line]}${RANKS[need.rank]}` : '',
    held(me, LINE_GOOD[need.line]) < rareNeed(id) ? `${GOODS[LINE_GOOD[need.line]].name}一份` : '',
    me.coins < selfFee(sim, me, id) ? `钱 ${me.coins}/${selfFee(sim, me, id)}` : '',
      ].filter(Boolean).join('，');
}

/** 有人上门定做时的一问。近况页和本页都用。 */
export function BidSection(): JSX.Element | null {
  const { sim } = useWorld();
  const { bid } = sim.w;
  if (bid === undefined || !bidOpen(sim)) return null;
  const pay = bidPay(sim, sim.person(bid.client), bid.item);
  return (
    <Section title="上门定做" id="bid">
      <p>{sim.person(bid.client).name}想请你打一件{GEAR[bid.item].name}。交货时你得 {pay.wage} 钱，要做 {RECIPES[bid.item].months} 个月。</p>
      <Do command={{ type: 'answerBid', accept: true }} tone="main">应下</Do>
      <Do command={{ type: 'answerBid', accept: false }} tone="plain">回绝</Do>
    </Section>
  );
}

function Naming({ id, current }: { id: string; current: string }): JSX.Element {
  const [name, setName] = useState(current);
  return (
    <>
      <TextField label="名器的名字（只能定一次）" value={name} max={8} onChange={setName} />
      <Do command={{ type: 'nameWork', artifact: id, name }}>定名</Do>
    </>
  );
}

/** 稀有材料：身上几份、本地行情、产地、采集、扩矿和禁运。 */
function Goods(): JSX.Element | null {
  const { game, sim, me } = useWorld();
  if (me === null) return null;
  const town = present(me) ? sim.mainSettlement(me.loc) : undefined;
  const chief = sim.w.offices.filter((item) => item.holder === me.id).map((item) => item.settlement);
  const own = sim.w.nations.find((item) => item.ruler === me.id);
  return (
    <Section title="材料与药材" id="goods" aside={<Explain title="材料与药材">
      <p>每季从产地出货，商队运往缺货的地方。存货少、打仗或禁运时价钱上涨。玄铁打兵器护具，火硝做机关，灵木做傀儡，寒玉制卷轴；四种药材治重症、配药配毒，主事扩产场就是开药园。{fiveMap(sim.w) ? '各大国另有一样特产，运到没有存货的地方能卖好价。' : ''}</p>
    </Explain>}>
      <Fold id="goods-list" title={`各种材料（${goodsHere(sim).length} 种）`} ready={goodsHere(sim).filter((good) => problem(game, { type: 'buyGood', good }) === null || problem(game, { type: 'sellGood', good }) === null).length}><ul class="rows">{goodsHere(sim).map((good) => (
        <li key={good}>
          <span>{GOODS[good].name}<small> 身上 {held(me, good)} 份，产自{originsOf(sim, good).map((item) => item.name).join('、') || '别处'}。{town === undefined ? '' : `本地存 ${stockOf(town, good)} 份，买价 ${priceAt(sim, town, good)}，卖价 ${sellPrice(sim, town, good)}。`}</small></span>
          {town !== undefined && stockOf(town, good) > 0 && <Do command={{ type: 'buyGood', good }}>买一份</Do>}
          {held(me, good) > 0 && <Do command={{ type: 'sellGood', good }}>卖一份</Do>}
          {sourceAt(sim, me, good) !== undefined && <Do command={{ type: 'gather', good }}>去采（{SUPPLY.gatherMonths} 个月）</Do>}
          {originsOf(sim, good).filter((item) => chief.includes(item.id)).map((item) => (
            <Do key={item.id} command={{ type: 'openMine', settlement: item.id, good }}>扩{item.name}的产场（村库 {SUPPLY.mineCoins} 钱、{SUPPLY.mineMaterials} 料）</Do>
          ))}
        </li>
      ))}</ul></Fold>
      {own !== undefined && (
        <ul class="rows">{sim.w.nations.filter((item) => item.id !== own.id).map((item) => {
          const on = (own.embargo ?? []).includes(item.id);
          return <li key={item.id}><span>{item.name}<small>{on ? ' 正在禁运' : ''}</small></span><Do command={{ type: 'embargo', nation: item.id, on: !on }}>{on ? '解除禁运' : '禁运'}</Do></li>;
        })}</ul>
      )}
      {problem(game, { type: 'buyGood', good: 'iron' }) === 'GOODS_FULL' && <p class="muted">身上存不下更多玄铁了。</p>}
    </Section>
  );
}

/** 工坊、师门和秘传。 */
function Shop(): JSX.Element | null {
  const { game, sim, me } = useWorld();
  const [who, setWho] = useState('');
  const [what, setWhat] = useState<GearId>('blade');
  if (me === null) return null;
  const shop = workshopOf(sim, me.id);
  const master = masterOf(sim, me.id);
  const known = secrets(sim).filter((entry) => entry.holders.includes(me.id));
  const around = sim.living.filter((person) => person.id !== me.id && person.loc === me.loc);
  const masters = around.filter((person) => problem(game, { type: 'joinWorkshop', master: person.id }) === null);
  const pupils = around.filter((person) => problem(game, { type: 'takeApprentice', target: person.id }) === null);
  return (
    <Section title="工坊与秘传" id="shop-own" aside={<Explain title="工坊与秘传">
      <p>匠人以上可以开坊（{WORKSHOP.coins} 钱、镇库 {WORKSHOP.materials} 料）。徒弟不限人数，每 {WORKSHOP.helpers} 个在场的帮手省一个月；铺子多接一倍的上门活，工钱按当地税率交村库。家族锻造坊里打理的人也互相帮工。</p>
    </Explain>}>
      {shop === undefined && <Do command={{ type: 'openWorkshop' }}>开一间工坊（{WORKSHOP.coins} 钱、镇库 {WORKSHOP.materials} 料）</Do>}
      {shop !== undefined && (
        <>
          <p>你的工坊在{sim.settlement(shop.town).name}，徒弟 {shop.apprentices.length} 人，眼下开工能省 {monthsSaved(sim, me)} 个月。</p>
          <ul class="rows">{shop.apprentices.map((id) => <li key={id}><PersonLink id={id} /><Do command={{ type: 'dismissApprentice', target: id }}>辞退</Do></li>)}</ul>
          {pupils.length > 0 && <ul class="rows">{pupils.slice(0, 6).map((person) => <li key={person.id}><PersonLink id={person.id} /><Do command={{ type: 'takeApprentice', target: person.id }}>收为徒弟</Do></li>)}</ul>}
          <Do command={{ type: 'closeWorkshop' }} tone="plain">关掉铺子</Do>
        </>
      )}
      {master !== undefined && <p>你在<PersonLink id={master.owner} />的铺子里学艺。<Do command={{ type: 'leaveWorkshop' }} tone="plain">离开师门</Do></p>}
      {master === undefined && shop === undefined && masters.length > 0 && (
        <ul class="rows">{masters.slice(0, 4).map((person) => <li key={person.id}><PersonLink id={person.id} /><Do command={{ type: 'joinWorkshop', master: person.id }}>拜师学艺</Do></li>)}</ul>
      )}
      {craftRank(sim, me) >= 2 && (
        <>
          <Select label="琢磨哪一样的秘传" value={what} options={GEAR_IDS.filter((id) => GEAR[id].kind !== 'tool').map((id) => [id, GEAR[id].name] as const)} onChange={setWhat} />
          <Do command={{ type: 'deviseSecret', item: what }}>创秘传（一份稀有材料）</Do>
        </>
      )}
      {known.length > 0 && (
        <>
          <p>会的秘传：{known.map((entry) => `「${entry.name}」（${GEAR[entry.item].name}）`).join('、')}。打这一样时做法的短处全免，出名器的机会也高些。只传徒弟和自己的孩子。</p>
          <Select label="传给" value={who} options={[['', '先选人'] as const, ...around.filter((person) => shop?.apprentices.includes(person.id) === true || person.parents.includes(me.id)).map((person) => [String(person.id), person.name] as const)]} onChange={setWho} />
          {who !== '' && known.map((entry) => <Do key={entry.id} command={{ type: 'passSecret', secret: entry.id, target: Number(who) }}>传「{entry.name}」</Do>)}
        </>
      )}
    </Section>
  );
}

/** 修行页“装备”组：身上穿戴、买卖和兵器熟练。 */
export function GearWear(): JSX.Element | null {
  const { game, sim, me } = useWorld();
  const [to, setTo] = useState('');
  const [months, setMonths] = useState(6);
  if (me === null) return null;
  const spare = owned({ ...me, gear: { worn: [], pouch: [], spare: me.gear.spare } });
  const kinds = [...new Set(owned(me))];
  const around = sim.living.filter((person) => person.id !== me.id && person.loc === me.loc);
  const buyable = GEAR_IDS.filter((id) => problem(game, { type: 'buyGear', item: id }) === null).length;
  return (
    <>
      <Section title="武器与护具" id="gear" aside={<Explain title="武器与护具">
        <p>只有真打才用得上。带弓的一方让交手从远处开始；护具只挡自己护住的部位。</p>
      </Explain>}>
        <p>身上：{me.gear.worn.map((id) => { const make = makeOf(sim, me, id); return `${GEAR[id].name}${make === undefined ? '' : `（${MAKE_NAME[make.edge]}${make.fine ? '精品' : ''}）`}`; }).join('、') || '无'}。忍具袋：{names(me.gear.pouch)}。备用：{names(spare)}。</p>
        {kinds.length === 0 ? <p class="muted">手上还没有装备。</p> : (
          <>
            <Select label="送给" value={to} options={[['', '先选人'] as const, ...around.map((person) => [String(person.id), person.name] as const)]} onChange={setTo} />
            <ul class="rows">{kinds.map((id) => (
              <li key={id}>
                <Picture kind="gear" id={id} />
                <span>{GEAR[id].name}</span>
                {(me.gear.spare[id] ?? 0) > 0 && <Do command={{ type: 'equip', item: id }}>换上</Do>}
                {(me.gear.worn.includes(id) || me.gear.pouch.includes(id)) && <Do command={{ type: 'unequip', item: id }}>取下</Do>}
                <Do command={{ type: 'sellGear', item: id }}>卖掉（{resalePrice(sim, me, id)} 钱）</Do>
                {to !== '' && <Do command={{ type: 'giveGear', item: id, to: Number(to) }}>送出</Do>}
              </li>
            ))}</ul>
          </>
        )}
        <Fold id="shop" title="买装备" ready={buyable}>
        <ul class="rows">{GEAR_IDS.filter((id) => !GEAR[id].craftOnly).map((id) => <li key={id}><Picture kind="gear" id={id} /><span>{GEAR[id].name}<small> {GEAR[id].desc}</small></span><Do command={{ type: 'buyGear', item: id }}>{gearPrice(sim, me, id)} 钱</Do></li>)}</ul>
        </Fold>
      </Section>
      <Section title="兵器熟练" id="drill">
        <NumberField label="月数" value={months} min={1} max={24} onChange={setMonths} />
        <ul class="rows">{ARMS.map((arm) => <li key={arm}><span>{ARM_NAME[arm]}<small> 熟练 {percent(masteryBP(me.arms[arm]))}</small></span><Do command={{ type: 'drill', arm, months }}>操练</Do></li>)}</ul>
        <p>眼下使得出：{movesOf(sim, me).map((item) => item.name).join('、') || '没有兵器招式'}。</p>
      </Section>
    </>
  );
}

/** 修行页“打造”组：工坊、材料、上门定做、名器和打造与定做。 */
export function GearCraft(): JSX.Element | null {
  const { game, sim, me } = useWorld();
  const [what, setWhat] = useState<GearId>('blade');
  const [edge, setEdge] = useState<'' | Edge>('');
  const [fine, setFine] = useState(false);
  // 这一样用不上的做法就当没选。
  const makeFor = (id: GearId): { make?: Make } => (edge !== '' && edgesFor(id).includes(edge) ? { make: { edge, ...(fine ? { fine: true as const } : {}) } } : {});
  if (me === null) return null;
  const held = namedOf(sim, me);
  const orders = commissions(sim).filter((job) => job.client === me.id || job.crafter === me.id);
  // 手头有别的事时整张单子都开不了工，只说一次，不在每一行重复。
  const busy = !interruptible(me);
  const own = me.activity?.kind === 'forge' && !orders.some((job) => job.crafter === me.id) ? me.activity : null;
  const works = sim.w.artifacts.filter((item) => item.forged?.namer === me.id);
  return (
    <>
      <Shop />
      <Goods />
      <BidSection />
      {works.map((item) => <Section key={item.id} title="你经手的名器" id={`work-${item.id}`}><p>{GEAR[item.forged!.item].name}</p><Naming id={item.id} current={item.forged!.name} /></Section>)}
      <Section title="打造与定做" id="forge" aside={<Explain title="打造与定做">
        <p>四门手艺各练各的。高阶成品、精品和名器要本门的稀有材料。机关、傀儡和卷轴铺子里不卖。忍具不分做法，护具没有锋利。下面开工和下单都按这个做法。</p>
      </Explain>}>
        {held.length > 0 && <p>手上的名器：{held.map((item) => `「${item.forged!.name}」${GEAR[item.forged!.item].name}（${sim.person(item.forged!.maker).name}打造）`).join('、')}。名器拿在手上就当这件装备用。</p>}
        {orders.map((job) => <p key={job.crafter}>{job.crafter === me.id ? `正在替${sim.person(job.client).name}打${GEAR[job.item].name}。` : `已请${sim.person(job.crafter).name}打${GEAR[job.item].name}，交货时付工钱 ${job.wage}。`}</p>)}
        {own !== null && <p>正在给自己打{GEAR[own.item].name}，还要 {own.left} 个月。</p>}
        <ul class="rows">{CRAFT_LINES.map((line) => { const rank = lineRank(sim, me, line); const stats = lineStats(me, line); return <li key={line}><span>{LINE_NAME[line]}：{RANK_NAMES[rank]}<small> 经验 {stats.xp}，打成 {stats.works} 件{rank < 3 ? `。到${RANK_NAMES[rank + 1]}要经验 ${RANKS[rank + 1].xp}、打成 ${RANKS[rank + 1].works} 件` : ''}</small></span></li>; })}</ul>
        <Select label="做法" value={edge} options={[['', '寻常'] as const, ...EDGES.map((id) => [id, `${MAKE_NAME[id]}：${EDGE_HINT[id]}`] as const)]} onChange={(value) => setEdge(value as '' | Edge)} />
        {edge !== '' && <Check label="做精品（本门名匠以上，加一份本门稀有材料，短处减半）" value={fine} onChange={setFine} />}
        <Fold id="forging" title="自己打" ready={GEAR_IDS.filter((id) => problem(game, { type: 'forge', item: id }) === null).length}>
          <p class="muted">只付料钱，用镇上的材料。手艺经验到 {MASTER_XP} 以后，兵器、护具和傀儡有机会成为名器{masterChance(me) > 0 ? `，你现在每件 ${percent(masterChance(me))}` : ''}。</p>
          {busy && <p class="muted">手头有事，做完或停下才能开新活。</p>}
          <ul class="rows">{GEAR_IDS.map((id) => <li key={id}><Picture kind="gear" id={id} /><span>{GEAR[id].name}<small> {GEAR[id].desc}{RECIPES[id].months} 个月，料钱 {selfFee(sim, me, id)}，材料 {RECIPES[id].materials}{shortHere(sim, me, id) ? `。镇库缺料，另付 ${RECIPES[id].materials} 钱、多 1 个月` : ''}{lacking(sim, me, id) === '' ? '' : `。还缺：${lacking(sim, me, id)}`}</small></span>{!busy && <Do command={{ type: 'forge', item: id, ...makeFor(id) }}>开工</Do>}</li>)}</ul>
        </Fold>
        <Fold id="commission" title="请匠人打">
          <Select label="要打什么" value={what} options={GEAR_IDS.map((id) => [id, GEAR[id].name] as const)} onChange={setWhat} />
          <p class="muted">下单扣料钱 {orderCost(sim, me, what).fee}，交货付工钱 {orderCost(sim, me, what).wage}。匠人出了事，料钱退回。</p>
          {craftersFor(sim, me, what).length === 0 ? <p class="muted">附近没有做得了的匠人。</p> : (
            <ul class="rows">{craftersFor(sim, me, what).slice(0, 4).map((person) => <li key={person.id}><span>{person.name}</span><Do command={{ type: 'commission', item: what, crafter: person.id, ...makeFor(what) }}>下单</Do></li>)}</ul>
          )}
        </Fold>
      </Section>
    </>
  );
}
