import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { academyAt, BOUNTY, confrontChance, explorationOdds, heldBy, lacking, meets, power, primeOf, SCROLL, scrollSpent, slotFree, stage, tending } from '../../engine/systems/supernatural';
import { ENTRY_COST, gateProvince } from '../../engine/systems/realms';
import { courtingMonths, COURTING, OFFERING, offered, offeringPlace, patronProvince } from '../../engine/systems/pacts';
import type { PathDef } from '../../engine/content';
import type { HolderRef } from '../model';
import type { Creature, Realm, Ruin } from '../../engine/types';
import { askText, CAPABILITY, CREATURE_GOAL, grantsText, monthText, pactText, percent, RESOURCE, RUIN_STATUS } from '../text';
import { Picture } from '../picture';
import { SummonSection } from './summons';
import { Do, Explain, Facts, Fold, PersonLink, Section, Select, Tabs, usePageGroup, useWorld } from '../parts';
import { PageHead } from '../page-head';

const PROVENANCE: Record<string, string> = { recorded: '自遗迹出土', recovered: '自封存处取回', granted: '灵界所赐', inherited: '继承', gifted: '受赠', lost: '下落不明', destroyed: '毁坏' };

const GROUPS = [
  { id: 'power', label: '异力与契约', sections: ['power', 'paths', 'summons', 'pacts'] },
  { id: 'explore', label: '遗迹与异兽', sections: ['ruins', 'creatures'] },
  { id: 'realms', label: '灵界', sections: ['realms'] },
  { id: 'artifacts', label: '文物', sections: ['artifacts'] },
] as const;

export function MysteryPage(): JSX.Element {
  const { world, content, sim, me, names, all } = useWorld();
  const spend = me === null ? [] : world.settlements.filter((item) => sim.can(me, 'spend', item.id));
  const [payer, setPayer] = useState('');
  const from = spend.some((item) => item.id === payer) ? payer : spend[0]?.id ?? (me === null ? world.settlements[0] : offeringPlace(sim, me)).id;
  /** 有权动用当地存量的，进灵界由公中出材料；其余的人自己花钱买。 */
  const publicCost = (province: string): boolean => { const payer = sim.mainSettlement(province); return me !== null && payer !== undefined && sim.can(me, 'spend', payer.id); };
  const here = (province: string): boolean => me !== null && me.loc === province;
  const holder = (ref: HolderRef): JSX.Element | string => (ref.kind === 'person' ? <PersonLink id={ref.id} /> : ref.kind === 'ruin' ? names.ruin(ref.id) : ref.kind === 'spoils' ? '胜者手边' : '无');
  const own = me === null ? [] : heldBy(sim, me.id);
  const pact = me === null ? undefined : world.pacts.find((item) => item.partner === me.id);
  const inside = me === null ? undefined : world.realms.find((item) => item.visitor === me.id);
  const awake = me === null ? undefined : world.awakenings.find((item) => item.person === me.id);
  const patrons = content.pacts.flatMap((kind) => [...world.creatures, ...world.ruins, ...world.realms].filter((item) => patronProvince(sim, kind.id, item.id) !== null && here(patronProvince(sim, kind.id, item.id)!)).map((item) => ({ kind, patron: item.id })));
  const artifacts = world.artifacts.filter((item) => item.forged === undefined && (all || (item.holder.kind === 'person' && item.holder.id === me?.id)));
  const STAGES = ['刚有些动静', '渐渐有了回应', '越来越清晰', '只差一线'];
  /** 守着的进展；不说百分比。 */
  const progress = (item: PathDef): string => {
    if (item.needs === 'forbidden' && scrollSpent(sim, me!)) return '禁卷反噬过你，此生不会再有结果。';
    const at = stage(sim, me!, item);
    if (at === null) return '';
    return `眼下：${STAGES[at]}${tending(sim, me!, item) ? '，正在一点点靠近。' : '，可这阵子断了，正在慢慢淡下去。'}`;
  };
  const scroll = world.knowledge.find((item) => item.id === SCROLL.knowledge);
  /** 自带的三条路：要什么、有没有、去哪里找。 */
  const trail = (needs: NonNullable<PathDef['needs']>, missing: boolean): string => {
    const have = missing ? '还没有' : '已有';
    if (needs === 'insight') {
      const holding = world.ruins.filter((item) => item.status !== 'collapsed' && item.held !== null && content.get('artifacts', item.held).capability === 'insight');
      return `要持有具「洞见」之力的文物（${have}）。${holding.length === 0 ? '遗迹里已经没有这样的东西，只能从持有的人手里得来。' : `传说${holding.map((item) => `${names.ruin(item.id)}（${names.place(item.province)}）`).join('、')}里藏着。先探开封印，再去取；失手会负伤。`}`;
    }
    if (needs === 'beast_bond') return `要立有兽契（${have}）。没有主事之权也能立约：到异兽所在之地，连着 ${COURTING.months} 个月私下供奉（每月 ${OFFERING} 文），它若没被你伤过就肯来谈。立约后仍是每月 ${OFFERING} 文，付不起算失约，三次毁约。`;
    const towns = world.institutions.filter((item) => item.blueprint === 'academy' && item.status === 'active').map((item) => names.settlement(item.settlement));
    return `要读懂禁卷（${have}）。${scroll?.status !== 'known' ? '世上还没有人读通它，要等学院研究出来。' : towns.length === 0 ? '眼下没有一处学院开着。' : `到有学院的地方（${towns.join('、')}）可以求读：学问经验至少 ${SCROLL.scholarship}，付 ${SCROLL.fee} 文，读完压力大增；抄本有限，可能要从别人手里收回来给你。`}`;
  };
  const { group, select } = usePageGroup('mystery', GROUPS, 'power', { paths: 'power' });
  const ruinRow = (ruin: Ruin): JSX.Element => {
    const def = content.get('ruins', ruin.id);
    const seen = all || here(ruin.province);
    const [calm, bold] = [explorationOdds(sim, ruin, false), explorationOdds(sim, ruin, true)];
    return (
      <li key={ruin.id}><Picture kind="ruins" id={ruin.id} /><span><strong>{def.name}</strong>，{names.place(ruin.province)}<small>{def.desc}</small>
        {seen ? <small>{RUIN_STATUS[ruin.status]}，已探索 {ruin.explorations}/6 次。谨慎：得手 {percent(calm.success)}，负伤 {percent(calm.wound)}。大胆：得手 {percent(bold.success)}，负伤 {percent(bold.wound)}，且伤势更重</small> : <small>要到当地才看得清。</small>}</span>
        {here(ruin.province) && <span class="actions"><Do command={{ type: 'explore', ruin: ruin.id, bold: false }}>谨慎探索</Do><Do command={{ type: 'explore', ruin: ruin.id, bold: true }}>大胆探索</Do></span>}</li>
    );
  };
  const creatureRow = (creature: Creature): JSX.Element => {
    const def = content.get('creatures', creature.id);
    const seen = all || here(creature.province);
    const grudge = me !== null && creature.memory.some((item) => item.person === me.id && (item.kind === 'attacked' || item.kind === 'broken' || item.kind === 'driven_off'));
    return (
      <li key={creature.id}><Picture kind="creatures" id={creature.id} /><span><strong>{def.name}</strong><small>{def.desc}</small>
        <small>{!creature.alive ? '已死' : seen ? `在${names.place(creature.province)}，${CREATURE_GOAL[creature.goal]}${creature.target === null ? '' : `：${names.person(creature.target)}`}${grudge ? '。它记得你' : ''}${me !== null && creature.goal === 'hunt' && creature.target !== me.id && here(creature.province) ? '。这时赶走它，能护住被追的人' : ''}` : '不知去向'}</small></span>
        {creature.alive && me !== null && here(creature.province) && <span class="actions"><Do command={{ type: 'confront', creature: creature.id, slay: false }}>驱赶（成算 {percent(confrontChance(sim, me, creature))}）</Do><Do command={{ type: 'confront', creature: creature.id, slay: true }} tone="bad" confirm="它一旦死去，就永远不会回来。">猎杀</Do></span>}</li>
    );
  };
  const realmRow = ({ realm, gate }: { realm: Realm; gate: string }): JSX.Element => {
    const def = content.get('realms', realm.id);
    return (
      <li key={realm.id}><Picture kind="realms" id={realm.id} /><span><strong>{def.name}</strong><small>{def.desc}</small><small>入口在{names.ruin(def.ruin)}（{names.place(gate)}），{all || here(gate) ? realm.open ? '已开启' : '未开启' : '情况不明'}{all && realm.visitor !== null && <>，<PersonLink id={realm.visitor} />在其中</>}</small></span>
        {here(gate) && <Do command={{ type: 'enterRealm', realm: realm.id }} confirm="里面可能困住你几个月，也可能伤到经络。">进入，{publicCost(gate) ? `公中出${RESOURCE.materials}` : `自己出${RESOURCE.coins}`} {ENTRY_COST}</Do>}</li>
    );
  };
  const localRuins = world.ruins.filter((ruin) => here(ruin.province));
  const farRuins = world.ruins.filter((ruin) => !here(ruin.province));
  const localCreatures = world.creatures.filter((creature) => !creature.alive || here(creature.province));
  const farCreatures = world.creatures.filter((creature) => creature.alive && !here(creature.province));
  const realmRows = world.realms.map((realm) => ({ realm, gate: gateProvince(sim, realm) }));
  const localRealms = realmRows.filter(({ gate }) => here(gate));
  const farRealms = realmRows.filter(({ gate }) => !here(gate));
  return (
    <>
      <PageHead page="mystery" />
      <div class="subtabs group-tabs mystery-tabs"><Tabs label="秘境分组" value={group} options={GROUPS.map((item) => [item.id, item.label] as const)} onChange={select} /></div>
      {group === 'power' && <>
      {me !== null && (
        <Section title="你身上的异力" id="power">
          <Facts items={[
            ['加成', percent(power(sim, me))], ['文物', own.length === 0 ? '无' : own.map((item) => names.artifact(item.id)).join('、')],
            ['契约', pact === undefined ? '无' : `与${names.patron(pact.patron)}的${names.pact(pact.kind)}，到${monthText(pact.until)}${pact.breaches > 0 ? `，已失约 ${pact.breaches} 次` : ''}`],
            ['觉醒', awake === undefined ? '尚未觉醒' : `${names.path(awake.path)}${awake.active ? awake.wear >= primeOf(content.get('paths', awake.path)) ? '，正在衰退' : '' : '，力量已逝'}`],
          ]} />
          {awake === undefined && <ul class="plain ways">{content.paths.map((item) => {
            const missing = lacking(sim, me, item);
            const full = !slotFree(sim, item.id, true);
            return (
              <li key={item.id}>{item.name}：{item.desc}
                {item.needs !== undefined && <small>{trail(item.needs, !meets(sim, me, item))}觉醒得异力，鼎盛 {primeOf(item)} 个月后衰退，力量终会消失；一生只能觉醒一次。{item.needs === 'beast_bond' ? '要守着兽契按时供奉，守得越久越近，一般三到五年见分晓；从没欠过的兽契到期会自己续上。' : item.needs === 'forbidden' ? '读过之后要留在有学院的地方揣摩，守得越久越近，一般五到十年见分晓。见分晓时禁卷认不认人各半：不认的，读过的字全忘、身受重伤，此生再读不进。' : ''}{item.needs === 'beast_bond' || item.needs === 'forbidden' ? '中断了会慢慢回落。' : ''}</small>}
                {progress(item) !== '' && <small><strong>{progress(item)}</strong></small>}
                {item.asks !== undefined && <small>要{item.asks.map((ask) => `${askText(ask, names.thing)}（${missing.includes(ask) ? '还没有' : '已有'}）`).join('，')}。觉醒后{grantsText(item.grants!)}，{primeOf(item)} 个月后衰退。{missing.length === 0 && !full ? '你都有了，只等时机。' : ''}</small>}
                {full && <small>你的前人还在世，这条路要等此人身后才会再开。</small>}</li>
            );
          })}</ul>}
          {academyAt(sim, me.loc) !== undefined && scroll?.status === 'known' && !scroll.carriers.includes(me.id) && !scrollSpent(sim, me) && <Do command={{ type: 'studyScroll' }} confirm={`付 ${SCROLL.fee} 文，读完压力大增；抄本有限，可能从别人手里收回来给你。日后禁卷认不认你各半，不认的会遭反噬。`}>研读禁卷</Do>}
          {pact !== undefined && pact.own === true && pact.kind === 'beast_bond' && <Do command={{ type: 'setRenew', renew: pact.lapses === true }}>{pact.lapses === true ? '到期自动续约：已关，点此打开' : '到期自动续约：开着，点此关掉'}</Do>}
          {pact !== undefined && <Do command={{ type: 'breakPact' }} tone="bad" confirm="毁约会被对方记住。">毁约</Do>}
          {inside !== undefined && <div class="now"><div><strong>你在{names.realm(inside.id)}中</strong><span>已 {inside.inside} 个月，通过试炼 {inside.passes} 次，失败 {inside.fails} 次。失败三次会被驱逐；第三次通过时可能得到馈赠。</span></div><Do command={{ type: 'leaveRealm' }}>离开灵界</Do></div>}
        </Section>
      )}
      <SummonSection me={me} />
      {me !== null && (
        <Section title="立约" id="pacts">
          {patrons.length === 0 ? <p class="muted">此地没有可以立约的对象。生物要在「寻找立约之人」时才肯谈，遗迹与灵界要先开启。</p> : (
            <>
              {spend.length === 0 && <p class="muted">你无权动用公中存量，只能自己供奉：每月 {OFFERING} 文，身上没钱算失约，三次毁约。立约前要在当地连着供奉 {COURTING.months} 个月；立过约的异兽认得你，再立只要供一回。</p>}
              {spend.length === 0 && pact === undefined && <ul class="rows">{[...new Set(patrons.map(({ patron }) => patron))].map((patron) => <li key={`offer-${patron}`}><span><strong>{names.patron(patron)}</strong><small>已连着供奉 {offered(sim, me, patron)} 个月，要 {courtingMonths(sim, me, patron)} 个月</small></span><Do command={{ type: 'offering', patron }}>供奉 {OFFERING} 文</Do></li>)}</ul>}
              {spend.length > 0 && <Select label="由哪里供奉" value={from} options={spend.map((item) => [item.id, item.name] as const)} onChange={setPayer} />}
              <ul class="rows">{patrons.map(({ kind, patron }) => <li key={kind.id + patron}><span><strong>{names.patron(patron)}的{kind.name}</strong><small>{kind.desc}每月供奉{spend.length > 0 ? `${RESOURCE[kind.resource]} ${kind.tithe}` : `${OFFERING} 文`}，为期 {kind.term} 个月。守约时{pactText(kind)}</small></span><Do command={{ type: 'offerPact', kind: kind.id, patron, settlement: from }}>立约</Do></li>)}</ul>
            </>
          )}
        </Section>
      )}
      </>}
      {group === 'explore' && <>
      <Section title="遗迹" id="ruins" aside={<Explain title="遗迹">
        <p>先打开封印，才能取出封存之物。每处遗迹最多承受六次探索，此后会坍塌。</p>
        {me !== null && <p>探遗迹有收获、赶走异兽，当地镇子给赏钱 {BOUNTY.pay} 钱，猎杀给 {BOUNTY.pay * 2} 钱。镇库要留 {BOUNTY.reserve} 钱周转，余钱不够时少给或不给。</p>}
      </Explain>}>
        <p class="muted">每次探索耗费 200 能量。</p>
        {localRuins.length === 0 ? <p class="muted">此地没有遗迹。</p> : <ul class="rows">{localRuins.map(ruinRow)}</ul>}
        {farRuins.length > 0 && <Fold id="ruins-far" title={`别处的遗迹（${farRuins.length} 处）`}><ul class="rows">{farRuins.map(ruinRow)}</ul></Fold>}
      </Section>
      <Section title="传说生物" id="creatures">
        {localCreatures.length === 0 ? <p class="muted">此地没有传说生物。</p> : <ul class="rows">{localCreatures.map(creatureRow)}</ul>}
        {farCreatures.length > 0 && <Fold id="creatures-far" title={`别处的传说生物（${farCreatures.length} 只）`}><ul class="rows">{farCreatures.map(creatureRow)}</ul></Fold>}
      </Section>
      </>}
      {group === 'realms' && (
        <Section title="灵界" id="realms">
          {localRealms.length === 0 ? <p class="muted">此地没有灵界入口。</p> : <ul class="rows">{localRealms.map(realmRow)}</ul>}
          {farRealms.length > 0 && <Fold id="realms-far" title={`别处的灵界（${farRealms.length} 处）`}><ul class="rows">{farRealms.map(realmRow)}</ul></Fold>}
        </Section>
      )}
      {group === 'artifacts' && (
        <Section title="文物" id="artifacts" aside={<Explain title="文物">
          <p>你只清楚自己手中的文物。</p>
        </Explain>}>
          {artifacts.length === 0 ? <p class="muted">没有文物。</p> : artifacts.map((item) => {
            const def = content.get('artifacts', item.id);
            return (
              <details key={item.id}><summary><strong>{def.name}</strong>，{CAPABILITY[def.capability]}，加成 {percent(def.band)}，{item.status === 'intact' ? <>在{holder(item.holder)}</> : item.status === 'lost' ? '下落不明' : '已毁'}</summary>
                <Picture kind="artifacts" id={item.id} /><p>{def.desc}</p><ol class="plain">{item.provenance.map((entry, index) => <li key={index}>{monthText(entry.month)}：{PROVENANCE[entry.kind]}，{holder(entry.to)}</li>)}</ol></details>
            );
          })}
        </Section>
      )}
    </>

  );
}
