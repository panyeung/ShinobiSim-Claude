import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { BRANCH, branchesOf, branchOf, choices, claimMargin, COUNCIL, councilRole, mainHeir, membersOf, motionMoot, odds, type Choice } from '../../engine/systems/branch';
import { ageOf, ADULT } from '../../engine/sim';
import type { Branch } from '../../engine/types';
import type { Person } from '../model';
import { monthText } from '../text';
import { Do, Explain, PersonLink, Section, Select, useWorld } from '../parts';

const MARK: Record<Branch['marks'][number], string> = { people: `人丁满 ${BRANCH.peopleMark}`, generations: '三代同堂' };

const CHOICE: Record<Choice, [label: string, hint: string]> = {
  dissuade: ['劝住', '成了，本族几年内不再提分家；不成，对方记恨你。看对方多信你，也看两人名声高低。'],
  vouch: [`出面担保（${COUNCIL.vouch} 钱）`, '必定和和气气地分出去，对方欠你人情。'],
  follow: ['跟着走', '带着同族伴侣和未成年子女入那一支，族长会记你一笔。'],
  stay: ['不过问', `约 ${COUNCIL.stayBP / 100}% 会走，和不和气看族长信不信他；否则念头就此放下。`],
  approve: ['准许', '和气分家，对方记你的好。'],
  forbid: ['不准', '对方作罢或硬走，都会记恨你。看对方多信你。'],
  agree: ['赞成归宗', '那一支的人回到宗家，名号不再保留。'],
  keep: ['劝留', '成了，支系照旧，本族几年内不再提归宗。看对方多信你，也看两人名声高低。'],
  yield: ['让位', '对方全支归宗做族长，欠你一份大人情。'],
  contest: ['力争', '赢了你做族长，输了对方入主；两人从此有隙。看名声高低和宗家成年人更信谁。'],
  backHeir: ['拥宗家继承人', '对方要高出更多名声才能入主；对方记恨你。'],
  backHead: ['拥支系家督', '对方更容易入主；宗家继承人记恨你。'],
  neutral: ['两不相帮', '谁也不得罪，按原来的名声见分晓。'],
};

/** 等受控角色表态的族议；没有则什么也不显示。 */
export function Council({ me }: { me: Person }): JSX.Element | null {
  const { world, sim, names } = useWorld();
  const { motion } = world.council;
  if (motion === null || motion.player !== me.id || motionMoot(sim, motion)) return null;
  const other = sim.person(motion.person);
  const branch = world.branches.find((item) => item.id === motion.branch);
  const role = councilRole(sim, motion);
  const who = <PersonLink id={other.id} />;
  const lead = world.clans.find((item) => item.id === motion.clan)?.leader ?? null;
  const fallback = motion.kind === 'split' ? '按不过问办' : motion.kind === 'return' ? '按赞成办' : role === 'heir' ? '对方照旧入主宗家' : '按两不相帮办';
  return (
    <Section title={motion.kind === 'split' ? '族议：有人要分家' : motion.kind === 'return' ? '族议：有一支要归宗' : '族议：争宗家'} id="council">
      {motion.kind === 'split' && <p>{who}打算带着一房人分出{names.clan(motion.clan)}。{role === 'leader' ? '你是族长，这事要你点头。' : '族里想听听你的意思。'}对方名声 {other.renown}，你 {me.renown}。</p>}
      {motion.kind === 'return' && <p>{branch!.name}人丁单薄，家督{who}想收了名号回宗家。</p>}
      {motion.kind === 'claim' && role === 'heir' && <p>{branch!.name}的家督{who}名声 {other.renown}，盖过了你的 {me.renown}，要入主宗家。眼下由你代行族长。</p>}
      {motion.kind === 'claim' && role === 'member' && lead !== null && <p>{branch!.name}的家督{who}（名声 {other.renown}）要入主宗家，眼下由<PersonLink id={lead} />（名声 {sim.person(lead).renown}）代行族长。对方要高出 {claimMargin(sim, motion, motion.stand)} 名声才能坐上去，现在高出 {other.renown - sim.person(lead).renown}。</p>}
      {motion.stand !== null ? <p class="muted">你已经表过态（{CHOICE[motion.stand][0]}），{monthText(motion.expires)}见分晓。</p> : (
        <>
          <ul class="roads">{choices(sim, motion).map((choice) => {
            const chance = odds(sim, motion, choice);
            const margin = choice === 'backHeir' || choice === 'backHead' ? `需要高出 ${claimMargin(sim, motion, choice)}。` : '';
            return (
              <li key={choice}>
                <Do command={{ type: 'council', choice }}>{CHOICE[choice][0]}</Do>
                <span>{chance !== null && `把握约 ${Math.round(chance / 100)}%。`}{margin}{CHOICE[choice][1]}</span>
              </li>
            );
          })}</ul>
          <p class="muted">到 {monthText(motion.expires)}还没有答复，{fallback}。</p>
        </>
      )}
    </Section>
  );
}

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
    <>
    <Council me={me} />
    <Section title="支系" id="branch" aside={<Explain title="支系">
      <p>分出去的一支仍姓本族的姓，血脉与秘传不变，家督另立，按继承顺序相传。族长位子空出来时，名声比宗家继承人高出 {BRANCH.takeoverMargin} 的家督会带全支归宗、入主宗家。每族最多 {BRANCH.perClan} 支。</p>
    </Explain>}>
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
    </>
  );
}
