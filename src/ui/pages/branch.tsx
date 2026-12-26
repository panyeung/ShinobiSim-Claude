import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { BRANCH, branchesOf, branchOf, mainHeir, membersOf } from '../../engine/systems/branch';
import { ageOf, ADULT } from '../../engine/sim';
import type { Branch } from '../../engine/types';
import type { Person } from '../model';
import { monthText } from '../text';
import { Do, PersonLink, Section, Select, useWorld } from '../parts';

const MARK: Record<Branch['marks'][number], string> = { people: `人丁满 ${BRANCH.peopleMark}`, generations: '三代同堂' };

/** 一族里分出去的支系。外人看不到别族的内情，只列自己这一族。 */
export function BranchSection({ me }: { me: Person }): JSX.Element | null {
  const { world, sim, names } = useWorld();
  const [picked, setGuest] = useState<number | null>(null);
  if (me.clan === null) return null;
  const clan = me.clan;
  const branches = branchesOf(sim, clan);
  const mine = branchOf(sim, me);
  const head = mine?.head === me.id;
  const leader = world.clans.find((item) => item.id === clan)?.leader ?? null;
  const heir = mainHeir(sim, clan, leader);
  const guests = head ? sim.living.filter((person) => person.clan === clan && person.branch === null && person.id !== leader && ageOf(world, person) >= ADULT) : [];
  const guest = guests.find((person) => person.id === picked) ?? guests[0];
  return (
    <Section title="支系">
      <p class="muted">分出去的一支仍姓本族的姓，血脉与秘传不变，家督另立，按继承顺序相传。族长位子空出来时，名声比宗家继承人高出 {BRANCH.takeoverMargin} 的家督会带全支归宗、入主宗家。每族最多 {BRANCH.perClan} 支。</p>
      {branches.length === 0 ? <p class="muted">本族还没有分过家。</p> : <ul class="rows">{branches.map((branch) => (
        <li key={branch.id}><span><strong>{branch.name}</strong><small>本家在{names.settlement(branch.seat)}，立于{monthText(branch.founded)}{branch.marks.length > 0 && `，${branch.marks.map((mark) => MARK[mark]).join('，')}`}</small></span><span>家督 <PersonLink id={branch.head} />，名声 {sim.person(branch.head).renown}，在世 {membersOf(sim, branch).length} 人</span></li>
      ))}</ul>}
      {heir?.id === me.id && branches.map((branch) => {
        const other = sim.person(branch.head);
        const short = me.renown + BRANCH.takeoverMargin - other.renown;
        return <p key={branch.id}>你是宗家继承人。{branch.name}的家督名声 {other.renown}，你的名声 {me.renown}。{short > 0 ? `对方再多 ${short} 名声，就会在族长空缺时取代你。` : `对方已经高出你 ${BRANCH.takeoverMargin}，族长一空缺就会取代你。`}</p>;
      })}
      {head && mine.claim !== null && (
        <>
          <p>宗家空出了族长的位子，你的名声够得上。{monthText(mine.claim)}之前可以答复。</p>
          <div class="row">
            <Do command={{ type: 'claimClan', accept: true }} tone="main" confirm="全支归宗，由你做族长。">入主宗家</Do>
            <Do command={{ type: 'claimClan', accept: false }}>推辞</Do>
          </div>
        </>
      )}
      {head && heir !== undefined && <p class="muted">宗家继承人<PersonLink id={heir.id} />名声 {heir.renown}，你的名声 {me.renown}。</p>}
      {head && (
        <>
          <p class="muted">可以邀仍在宗家的族人入支，对方要是你的子女，或信任你到 {BRANCH.inviteTrust}。同族的伴侣和未成年子女随行。</p>
          {guest !== undefined && (
            <div class="row">
              <Select label="邀请" value={guest.id} options={guests.map((person) => [person.id, person.name] as const)} onChange={setGuest} />
              <Do command={{ type: 'inviteBranch', target: guest.id }}>邀入支系</Do>
            </div>
          )}
          <Do command={{ type: 'dissolveBranch' }} tone="bad" confirm="整支回到宗家，支系的名号不再保留。">归宗</Do>
        </>
      )}
      {mine === undefined && (
        <>
          <p class="muted">年满二十五岁、不是族长，本族在世满 {BRANCH.playerClan} 人时可以分家：就在当前镇子安家，花 {BRANCH.cost} 钱，你和后代、同族伴侣一起走，宗家继承人留下。族长信任你就是和分，否则两边结怨。</p>
          <Do command={{ type: 'foundBranch' }} confirm="自立一支。">分家</Do>
        </>
      )}
    </Section>
  );
}
