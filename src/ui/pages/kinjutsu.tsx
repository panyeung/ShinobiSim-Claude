import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { backlashChance, battle, burnCost, captivesFor, corpsesFor, KIN, KIN_ARTS, knowsKin, lifted, masterProblem, ownFor, permitted, primed, proficiency, shadesFor, stealChance, takeChance, transferable } from '../../engine/systems/kinjutsu';
import { present } from '../../engine/sim';
import { KIN_IDS, type KinBoon, type KinId } from '../../engine/types';
import type { Person } from '../model';
import { monthText, percent } from '../text';
import { Do, Explain, Section, Select, useWorld } from '../parts';

const HARM = { kinDrain: '夺元术', kinTransfer: '移寿术', kinSubstitute: '替命术' } as const;

/** 夺元、移寿、替命的对象：镇民、身边的俘虏和自己人。 */
function Victim({ me, type }: { me: Person; type: keyof typeof HARM }): JSX.Element {
  const { sim } = useWorld();
  const [picked, setPicked] = useState(-1);
  const people = [...captivesFor(sim, me), ...ownFor(sim, me)].slice(0, 30);
  const victim = people.find((item) => item.id === picked);
  const options: [number, string][] = [[-1, '掳一名镇民'], ...people.map((item): [number, string] => [item.id, `${item.name}（${item.captive === null ? '自己人' : '俘虏'}）`])];
  return (
    <>
      <Select label="对象" value={victim?.id ?? -1} options={options} onChange={setPicked} />
      {type === 'kinTransfer' && <small>能挪来 {transferable(sim, victim)} 个月。</small>}
      <Do command={{ type, victim: victim?.id ?? null }} tone="bad" confirm={`对${victim === undefined ? '一名镇民' : victim.name}施${HARM[type]}？对方会死。`}>施术</Do>
    </>
  );
}

/** 尸傀：没有时挑遗体，有了写还剩几成，可以收起。 */
function Puppet({ me }: { me: Person }): JSX.Element {
  const { sim, world } = useWorld();
  const [picked, setPicked] = useState(-1);
  const puppet = me.kin?.puppet;
  if (puppet !== undefined) {
    const on = me.kin?.armed?.includes('puppet') === true;
    return (
      <>
        <small>眼下的尸傀是{world.people[puppet.body].name}，还剩 {puppet.wear}%。真打时打得重 {puppet.dealt}%、挨得轻 {puppet.taken}%。</small>
        <Do command={{ type: 'kinArm', art: 'puppet', on: !on }}>{on ? '收起尸傀' : '让尸傀随战'}</Do>
      </>
    );
  }
  const bodies = corpsesFor(sim, me).slice(0, 30);
  const body = bodies.find((item) => item.id === picked) ?? bodies[0];
  if (body === undefined) return <small>此地没有半年内的遗体。</small>;
  return (
    <>
      <Select label="遗体" value={body.id} options={bodies.map((item) => [item.id, item.name] as const)} onChange={setPicked} />
      <Do command={{ type: 'kinRaise', body: body.id }} tone="bad" confirm={`把${body.name}做成尸傀？对方的亲友知道了会结仇。`}>施术</Do>
    </>
  );
}

const BOONS: readonly (readonly [KinBoon, string])[] = [['talk', '问话'], ['teach', '传一招'], ['fight', '代打下一场']];

/** 唤魂：挑死者、所求和活祭。 */
function Summon({ me }: { me: Person }): JSX.Element {
  const { sim, world } = useWorld();
  const [picked, setPicked] = useState(-1);
  const [boon, setBoon] = useState<KinBoon>('talk');
  const [victimId, setVictim] = useState(-1);
  const shades = shadesFor(sim, me).slice(0, 30);
  const shade = shades.find((item) => item.id === picked) ?? shades[0];
  const people = [...captivesFor(sim, me), ...ownFor(sim, me)].slice(0, 30);
  const victim = people.find((item) => item.id === victimId);
  const waiting = me.kin?.shade !== undefined && me.kin.shade.until >= world.month;
  if (shade === undefined) return <small>手里没有哪位死者的遗物。亲人、同族、师父和经手过的文物才算。</small>;
  return (
    <>
      {waiting && <small>{world.people[me.kin!.shade!.body].name}的魂等着替你打下一场。</small>}
      <Select label="死者" value={shade.id} options={shades.map((item) => [item.id, item.name] as const)} onChange={setPicked} />
      <Select label="所求" value={boon} options={BOONS} onChange={setBoon} />
      <Select label="活祭" value={victim?.id ?? -1} options={[[-1, '掳一名镇民'], ...people.map((item): [number, string] => [item.id, `${item.name}（${item.captive === null ? '自己人' : '俘虏'}）`])]} onChange={setVictim} />
      <Do command={{ type: 'kinSummon', body: shade.id, boon, victim: victim?.id ?? null }} tone="bad" confirm={`献上${victim === undefined ? '一名镇民' : victim.name}唤回${shade.name}？活祭会死。`}>唤魂</Do>
    </>
  );
}

function Art({ me, id }: { me: Person; id: KinId }): JSX.Element {
  const { sim } = useWorld();
  const art = KIN_ARTS[id];
  const nation = sim.w.nations.find((item) => item.id === me.nation);
  const known = knowsKin(me, id);
  const master = sim.living.filter((person) => person.loc === me.loc && present(person) && masterProblem(sim, me, person, id) === null)[0];
  return (
    <li>
      <span><strong>{art.name}</strong>（{art.grade} 级禁术{lifted(nation, id) ? '，本国已解禁' : '，本国封禁'}）<small>{art.desc}</small><small>代价：{art.price}{id === 'burn' && known && `眼下每场折寿 ${burnCost(me)} 个月。`}</small>
        {known && <small>熟练度 {proficiency(me, id)}。每次反噬的可能 {percent(backlashChance(me, id))}。{id === 'mutual' && `带走对手的成算 ${percent(takeChance(me))}。`}{id === 'ritual' && me.kin?.charge !== undefined && me.kin.charge >= sim.w.month && `眼下蓄着一击，${monthText(me.kin.charge)}前的下一场真打会放出来。`}</small>}
      </span>
      {known ? <span class="actions">
        {id === 'drain' && <Victim me={me} type="kinDrain" />}
        {id === 'transfer' && <Victim me={me} type="kinTransfer" />}
        {id === 'substitute' && <Victim me={me} type="kinSubstitute" />}
        {id === 'wither' && <Do command={{ type: 'kinWither' }} tone="bad" confirm="耗功力换寿：要养半年伤，忍术经验和查克拉量都会减。">施术</Do>}
        {id === 'ritual' && <>
          <Do command={{ type: 'kinRitual', own: false }} tone="bad" confirm={`布阵要三条人命：先用身边的俘虏，不够的掳镇民。`}>用俘虏和镇民布阵</Do>
          <Do command={{ type: 'kinRitual', own: true }} tone="bad" confirm={`布阵要三条人命：先用身边的自己人（${ownFor(sim, me).slice(0, KIN.ritualVictims).map((item) => item.name).join('、')}），不够的掳镇民。`}>用自己人布阵</Do>
        </>}
        {id === 'puppet' && <Puppet me={me} />}
        {id === 'summon' && <Summon me={me} />}
        {battle(id) && (me.kin?.armed?.includes(id) === true
          ? <Do command={{ type: 'kinArm', art: id, on: false }}>收起（真打时不再动用）</Do>
          : <Do command={{ type: 'kinArm', art: id, on: true }} tone="bad" confirm={id === 'mutual' ? '打开以后，在野外真打中被打倒就会引爆，人一定会死。' : '打开以后，每场野外真打都会动用，每场都折寿。'}>真打时动用</Do>)}
        <Do command={{ type: 'kinPractice', art: id }} confirm={`修炼${art.name}？有反噬的风险。`}>修炼</Do>
      </span> : <span class="actions">
        <Do command={{ type: 'kinStudy', art: id }}>照卷轴学</Do>
        {master !== undefined && <Do command={{ type: 'kinMaster', art: id, master: master.id }}>向{master.name}学，束脩 {KIN.fee} 钱</Do>}
      </span>}
    </li>
  );
}

/** 修行页：封印书库和自己会的禁术。中忍以下只在已经会禁术时看得到。 */
export function KinSection({ me }: { me: Person }): JSX.Element | null {
  const { content, sim, names } = useWorld();
  const nation = sim.w.nations.find((item) => item.id === me.nation);
  if (me.kin === undefined && (nation === undefined || me.ninja < KIN.rank)) return null;
  const capital = nation === undefined ? null : content.get('settlements', nation.capital);
  const open = permitted(sim, me);
  return (
    <Section title="禁术" id="kinjutsu" aside={<Explain title="禁术">
      <p>{capital === null ? '封印书库在本国国都。' : `封印书库在${names.settlement(nation!.capital)}。`}上忍得某影信任可以求准；解禁的术中忍就能借阅。没有准许也能潜进去，被抓要受伤、丢名声。卷轴要读通禁卷才看得懂（学问经验要 {KIN.scholarship}）。每次反噬的可能和代价见各术下方。</p>
    </Explain>}>
      <p>{primed(sim, me) ? '你读得懂禁术卷轴。' : `你还没读通禁卷，要在书库里读，学问经验要 ${KIN.scholarship}。`}{open && '眼下可以进书库。'}</p>
      <div class="actions">
        {!open && <>
          <Do command={{ type: 'kinRequest' }}>向某影求准</Do>
          <Do command={{ type: 'kinSteal' }} tone="bad" confirm={`潜入书库？成算 ${percent(stealChance(me))}，失手会受伤、丢名声。`}>潜入书库</Do>
        </>}
        {!primed(sim, me) && <Do command={{ type: 'kinRead' }}>读禁卷</Do>}
      </div>
      <ul class="rows">{KIN_IDS.map((id) => <Art key={id} me={me} id={id} />)}</ul>
    </Section>
  );
}

/** 天下页：受控角色当某影时管本国禁单。 */
export function KinBanPanel({ me }: { me: Person | null }): JSX.Element | null {
  const { sim } = useWorld();
  const nation = sim.w.nations.find((item) => item.ruler === me?.id);
  if (me === null || nation === undefined) return null;
  return (
    <Section title={`${nation.name}禁单`} id="kinban">
      <p class="muted">解禁的术，本国中忍以上不用求准就能进书库借阅。</p>
      <ul class="rows">{KIN_IDS.map((id) => (
        <li key={id}><span>{KIN_ARTS[id].name}：{lifted(nation, id) ? '已解禁' : '封禁'}</span>
          <Do command={{ type: 'kinBan', art: id, allow: !lifted(nation, id) }}>{lifted(nation, id) ? '封禁' : '解禁'}</Do>
        </li>
      ))}</ul>
    </Section>
  );
}
