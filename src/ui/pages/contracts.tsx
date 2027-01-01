import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { contractOf } from '../../engine/systems/contracts';
import { destination, jobOdds, postingKey, postings } from '../../engine/systems/jobs';
import { errandOf } from '../../engine/systems/errands';
import { findPath, present } from '../../engine/sim';
import { deliveryRoute, patrolNote } from './contract-route';
import type { Command, Contract, Permission } from '../model';
import { contractText, demandText, goalText, monthText, percent, PERMISSION, plain, payNote } from '../text';
import { BountyBoard, Outlaw } from './rogue';
import { JobLine } from '../lines-view';
import { advance, set, useStore } from '../store';
import { Button, Check, Do, Explain, NumberField, Observer, PersonLink, Section, Select, Sentence, useFocus, useWorld } from '../parts';
import { PageHead } from '../page-head';

export function ContractsPage(): JSX.Element {
  const { world, sim, me, names, all } = useWorld();
  const { busy } = useStore();
  const focus = useFocus();
  useEffect(() => {
    if (focus === undefined) return undefined;
    const anchor = focus.includes(':') ? focus.slice(0, focus.indexOf(':')) : focus;
    const timer = setTimeout(() => document.getElementById(anchor)?.scrollIntoView(), 50);
    return () => clearTimeout(timer);
  }, []);
  if (me === null && !all) return <><PageHead page="contracts" /><Section title="合约"><Observer /></Section></>;
  const own = me === null ? undefined : contractOf(sim, me.id);
  const local = (item: Contract): boolean => me !== null && present(me) && (sim.settlement(item.issuer).province === me.loc || (item.goal.kind === 'deliver' && sim.settlement(item.goal.from).province === me.loc));
  const delivery = (item: Contract): string => me !== null && present(me) ? deliveryRoute(sim, me.loc, item) : '';
  // 发布方能找到自己的未接合约，不必打开全览；别的单不会因此多露出。
  const canWithdraw = (item: Contract): boolean => me !== null && sim.can(me, 'contract', item.issuer);
  const open = world.contracts.filter((item) => item.taker === null && (all || local(item) || canWithdraw(item)));
  return (
    <>
      <PageHead page="contracts" />
      {me !== null && <Outlaw me={me} />}
      <Section title="合约" id="contracts" aside={<Explain title="合约">
        <p>酬金在完成时付清。特别的合约由各地的实情引出，头两个月没有旁人来抢。</p>
      </Explain>}>
        {own !== undefined && <p class="banner">你正在履行{names.settlement(own.issuer)}的合约：<Sentence parts={contractText(names, own)} />，{monthText(own.deadline)}到期。{delivery(own)}{me !== null && own.goal.kind === 'patrol' && patrolNote(sim, me)}回到「近况」继续。</p>}
        {open.length === 0 ? (
          <>
            <p class="muted">{!all && me !== null && !present(me) ? '到场后才能查看当地的合约。' : '这里暂时没有人发布合约。推进一个月再看，或者去别处。'}</p>
            <div class="actions"><Button tone="main" disabled={busy !== null} onClick={() => void advance(1)}>过一个月再看</Button><Button onClick={() => set({ page: 'map' })}>打开地图</Button></div>
          </>
        ) : (
          <ul class="rows">{open.map((item) => {
            const route = me === null || !present(me) || item.goal.kind === 'deliver' ? null : findPath(sim.c, me.loc, destination(sim, item));
            const transport = delivery(item);
            const needs = demandText(names, item.goal);
            const odds = me === null ? null : jobOdds(sim, me, item);
            return (
              <li key={item.id}>
                <span>
                  <strong>{names.settlement(item.issuer)}</strong>：<Sentence parts={contractText(names, item)} />
                  <JobLine contract={item} />
                  {transport !== '' && <small>{transport}</small>}
                  <small>酬金 {item.reward}{payNote(sim, item.issuer, item.reward, me)}，{monthText(item.deadline)}到期{route !== null && route.months > 0 && `，路程 ${route.months} 个月`}{item.goal.kind === 'errand' && `，要忙 ${errandOf(sim, item.goal).months} 个月`}{odds !== null && `，你办成的把握 ${percent(odds)}`}{needs !== '' && `。需要${needs}`}</small>
                  {me !== null && item.goal.kind === 'patrol' && <small>{patrolNote(sim, me)}</small>}
                </span>
                {me !== null && (
                  <span class="actions">
                    <Do command={{ type: 'withdrawContract', contract: item.id }} confirm={`撤回${names.settlement(item.issuer)}发布的这份合约？托管的钱币与货物会原样退回。`}>撤回</Do>
                    <Do command={{ type: 'acceptContract', contract: item.id }}>接下</Do>
                  </span>
                )}
              </li>
            );
          })}</ul>
        )}
      </Section>
      <BountyBoard me={me} />
      {me !== null && <Governance />}
    </>
  );
}

/** 主事或受托者能做的事；没有权限时整段不出现。 */
export function Governance(): JSX.Element | null {
  const { world, sim, me, names } = useWorld();
  const own = world.settlements.filter((item) => (['spend', 'contract'] as const).some((permission) => sim.can(me!, permission, item.id)));
  const [settlement, setSettlement] = useState(own[0]?.id ?? '');
  const [kind, setKind] = useState<Contract['goal']['kind']>('patrol');
  const [chosen, setChosen] = useState('');
  const [province, setProvince] = useState('p1');
  const [from, setFrom] = useState(world.settlements[0].id);
  const [resource, setResource] = useState<'food' | 'materials' | 'coins'>('food');
  const [quantity, setQuantity] = useState(10);
  const [reward, setReward] = useState(3);
  const [months, setMonths] = useState(12);
  const [to, setTo] = useState(world.settlements[1].id);
  const [deputy, setDeputy] = useState(-1);
  const [granted, setGranted] = useState<Permission[]>(['contract']);
  if (own.length === 0) return null;
  const at = own.some((item) => item.id === settlement) ? settlement : own[0].id;
  const others = world.settlements.filter((item) => item.id !== at);
  const source = others.some((item) => item.id === from) ? from : others[0].id;
  const target = others.some((item) => item.id === to) ? to : others[0].id;
  const provinces = sim.c.provinces.filter((item) => item.id !== sim.settlement(at).province).map((item) => [item.id, item.name] as const);
  const away = provinces.some(([id]) => id === province) ? province : provinces[0][0];
  const every = postings(sim, sim.settlement(at));
  const kinds = [...new Set(every.map((item) => item.goal.kind))];
  const offers = every.filter((item) => item.goal.kind === kind);
  const offer = offers.find((item) => postingKey(item.goal) === chosen) ?? offers[0];
  const task = ({ goal, reward, months }: (typeof every)[number]): string => goal.kind === 'errand'
    ? `${names.errand(goal.errand)}${goal.province === sim.settlement(at).province ? '' : `，去${names.place(goal.province)}`}`
    : plain(world, contractText(names, { id: '', issuer: at, goal, reward, escrow: reward, created: world.month, deadline: world.month + months, taker: null }));
  // 由实情引出的有市价和最短的期限，填得再低也按那个数。
  const [pay, term] = offer === undefined ? [reward, months] : [Math.max(reward, offer.reward), Math.max(months, offer.least)];
  const create: Command = {
    type: 'createContract', settlement: at, reward: pay, months: term,
    goal: offer !== undefined ? offer.goal as Extract<Command, { type: 'createContract' }>['goal'] : kind === 'deliver' ? { kind, resource: resource === 'materials' ? 'materials' : 'food', quantity, from: source } : { kind: kind === 'courier' ? 'courier' : 'patrol', province: kind !== 'courier' ? sim.settlement(at).province : away },
  };
  const adults = sim.living.filter((person) => person.id !== me!.id && sim.age(person) >= 192 && (person.loc === me!.loc || person.clan === me!.clan));
  const stock = sim.settlement(at).stock;
  const mine = world.delegations.filter((item) => item.from === me!.id);
  return (
    <Section title="治理" id="governance">
      <Select label="定居点" value={at} options={own.map((item) => [item.id, item.name] as const)} onChange={setSettlement} hint={`粮食 ${stock.food}，材料 ${stock.materials}，钱币 ${stock.coins}`} />
      <h3>发布合约</h3>
      <div class="row">
        <Select label="种类" value={['patrol', 'courier', 'deliver'].includes(kind) || offer !== undefined ? kind : 'patrol'} options={[['patrol', '巡逻本地'], ['courier', '送信'], ['deliver', '买进物资'], ...kinds.map((item) => [item, item === 'errand' ? '本地的差事' : goalText(names, { kind: item })] as const)]} onChange={setKind} />
        {offer !== undefined && <Select label="要办的事" value={postingKey(offer.goal)} options={offers.map((item) => [postingKey(item.goal), task(item)] as const)} onChange={setChosen} hint={`市价 ${offer.reward}${offer.goal.kind === 'escort' ? '，货物从本地存量里出' : ''}`} />}
        {kind === 'courier' && <Select label="送往" value={away} options={provinces} onChange={setProvince} />}
        {kind === 'deliver' && <><Select label="向谁买" value={source} options={others.map((item) => [item.id, item.name] as const)} onChange={setFrom} /><Select label="物资" value={resource === 'materials' ? 'materials' : 'food'} options={[['food', '粮食'], ['materials', '材料']]} onChange={setResource} /><NumberField label="数量" value={quantity} min={1} max={50} onChange={setQuantity} /></>}
        <NumberField label="酬金" value={pay} min={offer?.reward ?? 1} max={20} onChange={setReward} />
        <NumberField label="期限（月）" value={term} min={offer?.least ?? 1} max={24} onChange={setMonths} />
        <Do command={create}>发布</Do>
      </div>
      <h3>调拨存量</h3>
      <div class="row">
        <Select label="调往" value={target} options={others.map((item) => [item.id, item.name] as const)} onChange={setTo} />
        <Select label="物资" value={resource} options={[['food', '粮食'], ['materials', '材料'], ['coins', '钱币']]} onChange={setResource} />
        <NumberField label="数量" value={quantity} min={1} max={500} onChange={setQuantity} />
        <Do command={{ type: 'transfer', from: at, to: target, resource, amount: quantity }}>调拨</Do>
      </div>
      <h3>委托他人</h3>
      {adults.length === 0 ? <p class="muted">眼下没有可以托付的成年人。</p> : (
        <div class="row">
          <Select label="交给" value={deputy} options={adults.map((person) => [person.id, person.name] as const)} onChange={setDeputy} />
          {(Object.keys(PERMISSION) as Permission[]).map((item) => <Check key={item} label={PERMISSION[item]} value={granted.includes(item)} onChange={(on) => setGranted(on ? [...granted, item] : granted.filter((entry) => entry !== item))} />)}
          <Do command={{ type: 'delegate', to: deputy, settlement: at, permissions: granted, months }}>委托 {months} 个月</Do>
        </div>
      )}
      {mine.length > 0 && <ul class="rows">{mine.map((item) => <li key={item.id}><span><PersonLink id={item.to} /> 代理{names.settlement(item.settlement)}：{item.permissions.map((entry) => PERMISSION[entry]).join('、')}，到{monthText(item.until)}</span><Do command={{ type: 'revoke', delegation: item.id }}>收回</Do></li>)}</ul>}
    </Section>
  );
}
