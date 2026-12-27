import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { ADULT } from '../../engine/sim';
import { gangsOf, AIM_TEXT, aimOf, blackGoodPrice, fencePrice, intelPrice, JOB_TEXT, marketAt, orderPrice, scrollPrice, UNDERGROUND } from '../../engine/systems/underground';
import { owned, GEAR } from '../../engine/systems/gear';
import { GOODS } from '../../engine/systems/supply';
import { KIN_ARTS, knowsKin } from '../../engine/systems/kinjutsu';
import { GOOD_IDS, KIN_IDS, type GangOrder } from '../../engine/types';
import type { Person } from '../model';
import { monthText } from '../text';
import { Do, PersonLink, Section, Select, useWorld } from '../parts';

/** 首页：人在黑市城镇时的买卖。 */
export function BlackMarket({ me }: { me: Person }): JSX.Element | null {
  const { world, sim, names } = useWorld();
  const [seek, setSeek] = useState(-1);
  const [mark, setMark] = useState(-1);
  const [job, setJob] = useState<GangOrder['kind']>('kill');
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
      <p class="muted">{gang === undefined ? '眼下没有组织管着这处黑市，不抽成，也没人接单。' : `${gang.name}管着这处黑市，每笔买卖抽一成。`}在这里做买卖不犯法。</p>
      <h3>销赃</h3>
      {owned(me).length === 0 ? <p class="muted">身上没有能出手的装备。</p> : (
        <div class="actions">{[...new Set(owned(me))].map((item) => <Do key={item} command={{ type: 'blackSell', item }}>卖{GEAR[item].name}（{fencePrice(sim, me, item)} 钱）</Do>)}</div>
      )}
      <h3>走私材料</h3>
      <div class="actions">{GOOD_IDS.map((good) => <Do key={good} command={{ type: 'blackBuy', good }}>买{GOODS[good].name}（{blackGoodPrice(sim, town, good)} 钱）</Do>)}</div>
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

/** 天下页：黑市在哪里，眼下有哪些组织。 */
export function GangBoard(): JSX.Element {
  const { world, sim, names } = useWorld();
  const markets = world.underground?.markets ?? [];
  return (
    <Section title="地下组织与黑市">
      {markets.length > 0 && <p>黑市：{markets.map((item) => {
        const owner = gangsOf(sim).find((gang) => gang.id === item.gang);
        return `${names.settlement(item.settlement)}（${owner === undefined ? '无人管' : owner.name}）`;
      }).join('、')}。人到了就能买卖。</p>}
      {gangsOf(sim).length === 0 ? <p class="muted">眼下没听说有成气候的组织。</p> : (
        <ul class="rows">{gangsOf(sim).map((gang) => (
          <li key={gang.id}>
            <span>
              <strong>{gang.name}</strong>
              <small>头目<PersonLink id={gang.leader} />，{gang.members.length} 人，落脚{names.place(gang.base)}，{AIM_TEXT[aimOf(sim, gang)]}。{monthText(gang.founded)}起。</small>
            </span>
          </li>
        ))}</ul>
      )}
      <p class="muted">组织会抢劫、绑架，作案被认出的人上悬赏簿。做大的靠打赢或出钱吞并别的组织。</p>
    </Section>
  );
}
