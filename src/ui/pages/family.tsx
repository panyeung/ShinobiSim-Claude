import { bloodMatch } from '../blood-text';
import type { JSX } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { COURT, partnerGap } from '../../engine/systems/courtship';
import { childrenOf, closeKin, partnerOf } from '../../engine/systems/family';
import { heirsOf } from '../../engine/systems/death';
import { isElder, wishChoices, wishTarget } from '../../engine/systems/legacy';
import { ageOf, MARRIAGE_AGE, present } from '../../engine/sim';
import type { Person } from '../model';
import { ageText, gapText, monthText, wishParts } from '../text';
import type { Wish } from '../../engine/types';
import { Picture } from '../picture';
import { Check, Do, Explain, Observer, PersonLink, Section, Select, Sentence, Tabs, usePageGroup, useWorld } from '../parts';
import { PageHead } from '../page-head';
import { groupTodo, summarize } from '../todo';
import { act } from '../store';
import { LoreLink } from './lore';
import { BranchSection } from './branch';
import { ClanSection } from './clan';

const GROUPS = [
  { id: 'kin', label: '家人', sections: ['tree', 'partner'] },
  { id: 'legacy', label: '继承', sections: ['legacy', 'last'] },
  { id: 'clan', label: '族中', sections: ['clan', 'branch', 'council'] },
  { id: 'others', label: '各家', sections: ['clans', 'bloodlines'] },
] as const;
type Group = (typeof GROUPS)[number]['id'];

export function FamilyPage(): JSX.Element {
  const { world, content, sim, me, names, all } = useWorld();
  // 退隐时默认交给指定的继承人。
  const [picked, setSuccessor] = useState<number | null>(null);
  const successor = picked ?? world.player.heir ?? -1;
  const [named, setNamed] = useState<number | null>(null);
  const [wished, setWished] = useState<string | null>(null);
  const summary = useMemo(() => summarize(sim, content, me), [sim, content, me]);
  const { group, select } = usePageGroup('family', GROUPS, 'kin', { bloodlines: 'clans' });
  const clans = (
    <Section title="各大家族" id="clans">
      <ul class="rows">{content.clans.map((clan) => {
        const leader = world.clans.find((item) => item.id === clan.id)?.leader ?? null;
        const members = sim.living.filter((person) => person.clan === clan.id).length;
        return <li key={clan.id}><Picture kind="clans" id={clan.id} /><span><strong>{clan.name}</strong><small>{clan.desc}</small><small>血脉：{clan.bloodline === '' ? '无' : names.bloodline(clan.bloodline)}，秘传：{names.technique(clan.technique)}</small></span><span>{all || clan.id === me?.clan ? <>族长 {leader === null ? '空缺' : <PersonLink id={leader} />}，在世 {members} 人</> : <span class="muted">外人不知内情</span>}{world.clans.find((item) => item.id === clan.id)?.house === undefined && <LoreLink about={`clans:${clan.id}`} name={clan.name} />}</span></li>;
      })}</ul>
    </Section>
  );
  if (me === null) return <><PageHead page="family" /><Section title="家族"><Observer /></Section>{clans}</>;
  const partner = partnerOf(sim, me.id);
  const couple = world.couples.find((item) => item.a === me.id || item.b === me.id);
  const children = childrenOf(sim, me.id);
  const grandparents = me.parents.flatMap((id) => sim.person(id).parents);
  const siblings = world.people.filter((person) => person.id !== me.id && person.parents.some((id) => me.parents.includes(id)));
  const grandchildren = children.flatMap((child) => childrenOf(sim, child.id));
  const everyHeir = heirsOf(sim, me.id);
  const heirs = everyHeir.slice(0, 6);
  const { heir, will, charge } = world.player;
  const elder = isElder(sim, me);
  const key = (wish: Wish | null): string => (wish === null ? '' : `${wish.kind}:${wishTarget(wish)}`);
  const choices = elder ? wishChoices(sim, me) : [];
  const chosen = choices.find((wish) => key(wish) === (wished ?? key(will))) ?? null;
  const label = (wish: Wish): string => wishParts(names, wish.kind, wishTarget(wish)).map((part) => (typeof part === 'string' ? part : names.person((part as { person: number }).person))).join('');
  const said = (wish: Wish): JSX.Element => <Sentence parts={wishParts(names, wish.kind, wishTarget(wish))} />;
  const relation = (person: Person): string => {
    const [mine, theirs] = [sim.relation(me.id, person.id), sim.relation(person.id, me.id)];
    return `好感 ${mine.affection}/${theirs.affection}，信任 ${mine.trust}/${theirs.trust}`;
  };
  const suitors = partner !== null ? [] : sim.living.filter((person) => person.id !== me.id && person.loc === me.loc && present(person) && ageOf(world, person) >= 216 && partnerOf(sim, person.id) === null && !closeKin(sim, me, person)).sort((a, b) => sim.relation(b.id, me.id).affection - sim.relation(a.id, me.id).affection).slice(0, 8);
  const row = (title: string, ids: readonly number[]): JSX.Element => <div class="generation"><h3>{title}</h3>{ids.length === 0 ? <p class="muted">无</p> : <ul>{[...new Set(ids)].map((id) => {
    const person = sim.person(id);
    return <li key={id} class={person.died === null ? '' : 'gone'}><PersonLink id={id} /><small>{ageText(ageOf(world, person))}{person.died !== null && '，已故'}</small></li>;
  })}</ul>}</div>;
  const counts: Partial<Record<Group, number>> = { clan: groupTodo(summary, 'family', 'clan') };
  return (
    <>
      <PageHead page="family" />
      <div class="subtabs group-tabs"><Tabs label="家族分组" value={group} options={GROUPS.map((item) => [item.id, item.label] as const)} onChange={select} counts={counts} /></div>
      {group === 'kin' && <>
        <Section title="族谱" id="tree">
          <div class="tree">{row('祖辈', grandparents)}{row('父母', me.parents)}{row('同辈', [me.id, ...siblings.map((item) => item.id)])}{row('子女', children.map((item) => item.id))}{row('孙辈', grandchildren.map((item) => item.id))}</div>
        </Section>
        {ageOf(world, me) >= MARRIAGE_AGE && <Section title="伴侣" id="partner" aside={<Explain title="伴侣">
          <p>双方好感达到 3000、信任达到 2000、都年满十八岁且不是近亲，才会答应。往来、送礼、结伴练功每月只能挑一样：礼物花 {COURT.giftCost} 钱添好感，送得越多越不顶用；练功耗 {COURT.trainEnergy} 能量，长信任。对方也是单身成年、年纪相仿时，往来和练功添的好感多四分之三。</p>
          <p>本地没有可相看的人时，可以从外省请一位单身的人来，一年最多一次。对方只是来认识你；一年不来往就回去了。钱不够也能请，算欠媒人情：来人对你生分些，下一次要等两年。</p>
        </Explain>}>
          {partner !== null && couple !== undefined ? (
            <>
              <p><PersonLink id={partner} />，自{monthText(couple.since)}起与你相伴。{couple.due !== null && `你们的孩子预计在${monthText(couple.due)}出生。`}</p>
              <Do command={{ type: 'endPartner' }} tone="bad" confirm="真的要分开吗？">分开</Do>
            </>
          ) : (
            <>
              <p class="muted">双方好感达到 3000、信任达到 2000、都年满十八岁且不是近亲，才会答应。礼物 {COURT.giftCost} 钱，练功耗 {COURT.trainEnergy} 能量。</p>
              {suitors.length === 0 ? <p class="muted">此地没有合适的人，可以托人说媒。</p> : <ul class="rows">{suitors.map((person) => <li key={person.id}><span><PersonLink id={person.id} /><small>{relation(person)}（你对他人／他人对你）</small><small>{gapText(partnerGap(sim, me.id, person.id))}</small>{bloodMatch(sim, me, person) !== null && <small>{bloodMatch(sim, me, person)}</small>}</span><span class="actions"><Do command={{ type: 'spendTime', target: person.id }}>一起消磨时间</Do><Do command={{ type: 'giveGift', target: person.id }}>送礼（{COURT.giftCost} 钱）</Do><Do command={{ type: 'trainTogether', target: person.id }}>结伴练功</Do><Do command={{ type: 'proposePartner', target: person.id }}>结为伴侣</Do></span></li>)}</ul>}
              <div class="actions"><Do command={{ type: 'matchmake' }} confirm={me.coins < COURT.matchCost ? '钱不够，先欠媒人一份人情？来人会生分些，下回要等两年。' : `花 ${COURT.matchCost} 钱托人说媒？`}>托人说媒（{me.coins < COURT.matchCost ? '赊账' : `${COURT.matchCost} 钱`}）</Do></div>
            </>
          )}
          <Check label="愿意要孩子" hint="有伴侣、双方都愿意且同在一地时，孩子才会到来。" value={me.willing} onChange={(willing) => void act({ type: 'setWilling', willing }, willing ? '你愿意要孩子。' : '你暂时不想要孩子。')} />
        </Section>}
      </>}
      {group === 'legacy' && <>
        <Section title="继承" id="legacy" aside={<Explain title="继承">
          <p>你去世后，故事由排在最前的在世者接着走；指定了继承人则由对方接着走。早做指定，可以换掉默认的顺序。</p>
          <p>年满四十岁或重病时，可以把故事交给年满十二岁的继承人，自己以普通人的身份继续生活。</p>
        </Explain>}>
          <p>你去世后，故事由{heir === null ? '排在最前的在世者' : '指定的继承人'}继续：</p>
          {heir !== null && <p><PersonLink id={heir} />（已指定）</p>}
          {heirs.length === 0 ? <p class="muted">没有人可以继承。你去世后将成为旁观者。</p> : <ol class="heirs">{heirs.map((person) => <li key={person.id}><PersonLink id={person.id} /><small>{ageText(ageOf(world, person))}</small></li>)}</ol>}
          <h3>退隐</h3>
          <div class="row">
            <Select label="交给" value={successor} options={[[-1, '无人，改为旁观'] as const, ...everyHeir.map((person) => [person.id, person.name] as const)]} onChange={setSuccessor} />
            <Do command={{ type: 'retire', successor: successor === -1 ? null : successor }} confirm="退隐后不能再操控此人。">退隐</Do>
          </div>
        </Section>
        <Section title="身后事" id="last" aside={<Explain title="身后事">
          <p>年满四十岁或重病时，可以指定继承人、立下遗愿。接手的人办成了，会添名声、解心结。</p>
          <p>指定继承人后，接手操控、文物和往事的就是对方；钱仍先归伴侣。晚年教人只要一半时间，还可以在对方的页面指名传一招。</p>
        </Explain>}>
          {charge !== null && <p>你身上的遗愿（{names.person(charge.from)}所托）：{said(charge.wish)}。</p>}
          {!elder ? <p class="muted">年满四十岁或重病时，可以指定继承人、立下遗愿。</p> : (
            <>
              <div class="row">
                <Select label="继承人" value={named ?? heir ?? -1} options={[[-1, '按继承顺序'] as const, ...everyHeir.map((person) => [person.id, person.name] as const)]} onChange={setNamed} />
                <Do command={{ type: 'setHeir', heir: (named ?? heir ?? -1) === -1 ? null : named ?? heir }}>指定</Do>
              </div>
              <p>{will === null ? '还没有立遗愿。' : <>已立遗愿：{said(will)}。</>}</p>
              <div class="row">
                <Select label="遗愿" value={key(chosen)} options={[['', '不立'] as const, ...choices.map((wish) => [key(wish), label(wish)] as const)]} onChange={setWished} />
                <Do command={{ type: 'setWill', wish: chosen }}>立下</Do>
              </div>
            </>
          )}
        </Section>
      </>}
      {group === 'clan' && <>
        <ClanSection me={me} />
        <BranchSection me={me} />
      </>}
      {group === 'others' && clans}
    </>
  );
}
