import { POTIONS, potionsHeld } from '../../engine/systems/apothecary';
import { POTION_IDS } from '../../engine/types';
import { squadLedBy } from '../../engine/systems/squad';
import { placeOf } from '../../engine/systems/rankings';
import { BOARDS } from '../../engine/types';
import { BOARD_NAME, type Part } from '../text';
import { artsOf, MED_ARTS } from '../../engine/systems/medicine';
import { NINJA } from '../../engine/systems/ninja';
import { MentorActions } from './mentor';
import { beastName, hostedBy } from '../../engine/systems/tailed';
import { atLarge, bountyOf, rogueOf } from '../../engine/systems/rogue';
import { naturesText } from '../text';
import { bloodText } from '../blood-text';
import type { JSX } from 'preact';
import { ransomPrice } from '../../engine/systems/captivity';
import { useMemo, useRef, useState } from 'preact/hooks';
import { ATTRS, AXES, CHAKRA_TRAITS, RELATION_DIMENSIONS, SKILLS, type Person, type Skill } from '../../engine/types';
import { MARRIAGE_AGE, ageOf, effective, energyCap, inRealm, present, rankOf, traveling, vitalityCap } from '../../engine/sim';
import { chakraMax, geneCap } from '../../engine/systems/chakra';
import { COURT, partnerGap } from '../../engine/systems/courtship';
import { check } from '../../engine/commands';
import { familyRegister, kinName, knownCloseKin, otherEnd, type Register } from '../family-tree';
import { heldBy } from '../../engine/systems/supernatural';
import { treatmentChance, treatmentOptions } from '../../engine/systems/health';
import { lifeDef, lifeOption } from '../../engine/life';
import { kageTitle } from '../../engine/systems/kage';
import { CareSection, ailmentText, lifespanText } from './care';
import { beliefOf } from '../../engine/systems/beliefs';
import { annalsText, biography, biographyText, lived } from '../biography';
import { poster } from '../poster';
import { look } from '../portrait';
import { Portrait } from '../doll';
import { TalkLine } from '../lines-view';
import { faceUrl } from '../images';
import { attempt, download, say, set } from '../store';
import { ageText, gapText, ATTR, AXIS, CHAKRA, confidenceText, fill, healthText, level, monthText, percent, RANK, RELATION, renownText, SKILL, activityText, plain } from '../text';
import { Button, Dialog, Do, EventList, Facts, Meter, PersonLink, Section, Select, Sentence, Tabs, useWorld, Realm } from '../parts';
import { lessonOptions, lessonTerms } from './person-lessons';
import { bodyKnown, gradeOfCap, talentKnown, TALENTS } from '../../engine/systems/talent';
import { NINJA_RANK } from '../text';
import { nextNinja } from '../../engine/systems/ninja';

/** 自己离下一级还差什么。 */
function NextRank({ person, age }: { person: Person; age: number }): JSX.Element | null {
  const next = nextNinja(person, age);
  if (next === null) return null;
  const short = [
    next.age > 0 && `年纪还小 ${next.age} 个月`,
    next.skill > 0 && `忍术、体术、幻术里要有一项再练 ${next.skill} 点经验`,
    next.power > 0 && `实力差 ${next.power}`,
    next.deeds > 0 && `实绩差 ${next.deeds} 件`,
  ].filter((item) => item !== false);
  return <p class="muted">离{NINJA_RANK[next.rank]}{short.length === 0 ? '只差过一个月评定。' : `还差：${short.join('，')}。`}{next.rank > 1 && '实力靠练战技和实战长，办成合约、真打一场都算实绩。'}</p>;
}

// 赶路者经过一省时不算见面。同地的俘虏仍可见，保留赎人和释放入口。
const together = (me: Person, person: Person): boolean =>
  person.died === null && person.loc === me.loc && !traveling(me) && !traveling(person);

/** 「角色所知」视角下，能否直接看到此人。 */
export function useSight() {
  const view = useWorld();
  const { me, all, world, names, events } = view;
  const past = useMemo(() => lived(events), [events]);
  /** 自己，或自己曾经走完的一生。 */
  const knows = (person: Person): boolean => all || me === null || person.id === me.id || (person.died !== null && past.has(person.id));
  const sees = (person: Person): boolean => knows(person) || (me !== null && together(me, person));
  const place = (person: Person): string => {
    if (sees(person)) return person.died !== null ? '已故' : traveling(person) ? `旅途中，${names.place(person.loc)}一带` : names.place(person.loc);
    const death = me === null ? undefined : beliefOf(me, 'alive', String(person.id));
    if (death?.value === 'no') return `据说已故（${confidenceText(death)}）`;
    const belief = me === null ? undefined : beliefOf(me, 'location', String(person.id));
    return belief === undefined ? '下落不明' : `据说在${names.place(belief.value)}（${confidenceText(belief)}，${monthText(belief.learned)}）`;
  };
  return { ...view, world, sees, knows, place };
}

const hasPartner = (register: Register, id: number) => register.get(id)?.links.some(link => link.kind === 'partner');

/** 外族的婚姻和未查明的近亲，不经拒绝提示泄露。 */
export function PartnerOffer({ person, register }: { person: Person; register: Register }): JSX.Element {
  const { game, me, all } = useWorld();
  const command = { type: 'proposePartner', target: person.id } as const;
  const code = check(game.world, game.content, command);
  const hidden = !all && me !== null && (
    (code === 'PARTNERSHIP_KINSHIP' && !knownCloseKin(register, me.id, person.id)) ||
    (code === 'ALREADY_PARTNERED' && !hasPartner(register, me.id) && !hasPartner(register, person.id)) ||
    code === 'PARTNERSHIP_DECLINED'
  );
  return <Do command={command} unavailable={hidden ? '眼下不宜结为伴侣' : undefined} confirm={`向${person.name}提出结为伴侣？`}>结为伴侣</Do>;
}

export function PersonSheet({ id }: { id: number }): JSX.Element | null {
  const { world, content, sim, me, names, events, all, sees, knows, place } = useSight();
  const [lesson, setLesson] = useState<Skill>('taijutsu');
  const [secret, setSecret] = useState('');
  const [wanted, setWanted] = useState('');
  const [scope, setScope] = useState<'known' | 'shared'>('known');
  const past = useRef<HTMLDivElement>(null);
  const person = world.people[id];
  const register = useMemo(() => familyRegister(world, events, all, sees).register, [world, events, all]);
  const kin = register.get(id);
  const [tab, setTab] = useState<'facts' | 'story'>(person !== undefined && person.died !== null ? 'story' : 'facts');
  if (person === undefined) return null;
  const self = me?.id === id;
  const seen = sees(person);
  const exact = knows(person);
  const dated = kin?.dated ?? seen;
  const dead = dated && person.died !== null;
  const relations = (name: string): JSX.Element | string => {
    const links = kin?.links.filter((link) => kinName(link, id) === name) ?? [];
    if (!links.length) return all && name !== '父母' ? '无' : '不详';
    return <span class="people">{links.map((link) => <PersonLink key={otherEnd(link, id)} id={otherEnd(link, id)} />)}</span>;
  };
  const close = (): void => set({ person: null });
  const near = me !== null && !self && present(me) && together(me, person);
  const office = world.offices.find((item) => item.holder === id);
  // 先筛选再截取，避免近来的公开大事挤掉更早的共同经历。
  const history = events.filter((event) => event.who.includes(id) && (
    (me !== null && event.who.includes(me.id)) || (scope === 'known' && (exact || event.weight === 3))
  )).slice(-40).reverse();
  // 别人的选择只有牵涉到你时才知道。
  const marks = person.life.filter((mark) => mark.from === null && (exact || (me !== null && mark.other === me.id)));
  const passable = me === null || self ? [] : lessonOptions(sim, content, me, person, lesson);
  const askable = me === null || self ? [] : lessonOptions(sim, content, person, me, lesson);
  const relation = me === null || self ? null : { mine: sim.relation(me.id, id), theirs: sim.relation(id, me.id) };
  const reign = world.nations.find((item) => item.ruler === id);
  const awake = world.awakenings.find((item) => item.person === id && item.active);
  // 上一次结榜的名次是公开的：榜上是天下榜就写天下，否则写本国。
  const ranked = person.died !== null ? [] : BOARDS.flatMap((board) => {
    const at = placeOf(sim, person, board);
    return at.world > 0 ? [`天下${BOARD_NAME[board]}第 ${at.world}`] : at.nation > 0 ? [`本国${BOARD_NAME[board]}第 ${at.nation}`] : [];
  });

  return (
    <Dialog title={person.name} onClose={close}>
      {exact && <Tabs label="看什么" value={tab} options={[['facts', '资料'], ['story', '小传']]} onChange={setTab} />}
      {exact && tab === 'story' ? <Story person={person} /> : <>
      <div class="with-doll">{dated && <Portrait person={person} size={132} seen={seen} exact={exact} />}
      <Facts items={[
        ['年龄', dated ? `${ageText(ageOf(world, person))}${dead ? '（已故）' : ''}` : '不详'],
        ...(!seen || dead ? [] : [['预计寿命', lifespanText(world, person)] as const]),
        ['家族', `${names.clan(person.clan)}${kin?.insider ? world.branches.find((item) => item.id === person.branch)?.name.slice(names.clan(person.clan).length) ?? '' : ''}`],
        ['归属', seen ? (world.nations.find((item) => item.id === person.nation)?.name ?? '无') : '不清楚'],
        ...(hostedBy(sim, id) !== undefined ? [['人柱力', `${beastName(hostedBy(sim, id)!.id)}${exact ? `，驯服度 ${hostedBy(sim, id)!.tame}` : ''}`] as const] : []),
        ...(rogueOf(sim, id) !== undefined ? [['悬赏', `${world.nations.find((item) => item.id === rogueOf(sim, id)!.from)?.name ?? ''}通缉，${rogueOf(sim, id)!.jailed === undefined ? `赏金 ${bountyOf(sim, rogueOf(sim, id)!)} 钱` : '服刑中'}`] as const] : []),
        ['所在', place(person)],
        ['正在', seen ? (person.captive !== null ? '被囚' : inRealm(person) ? '在灵界中' : activityText(names, person.activity)) : '不清楚'],
        ['职业', person.careers.length === 0 ? '无资格' : person.careers.map((item) => `${RANK[item.rank]}${names.career(item.career)}`).join('、')],
        ['名声', exact ? `${renownText(person.renown)}（${person.renown}）` : renownText(person.renown)],
        ['伤病', seen ? healthText(person) : '不清楚'],
        ...(reign !== undefined && (seen || me === null) ? [['称号', `${reign.name}的${kageTitle(sim, reign)}`] as const] : []),
        ...(office !== undefined && (seen || me === null) ? [['职务', `主事${names.settlement(office.settlement)}`] as const] : []),
        ...(ranked.length > 0 ? [['榜上', ranked.join('、')] as const] : []),
        ...(awake !== undefined && seen ? [['觉醒', names.path(awake.path)] as const] : []),
        ...(person.bloodline !== null && seen ? [['血脉', names.bloodline(person.bloodline)] as const] : []),
        ...(seen ? [['属性', naturesText(person.natures)] as const] : []),
        ...(bloodText(sim, all ? null : me, person) !== null ? [['血继', bloodText(sim, all ? null : me, person)!] as const] : []),
        ...(person.traits.length > 0 && seen ? [['特征', person.traits.map((trait) => content.traits.find((item) => item.id === trait)?.name ?? trait).join('、')] as const] : []),
        ...(exact ? [['钱币', String(person.coins)] as const, ['文物', heldBy(sim, id).map((item) => names.artifact(item.id)).join('、') || '无'] as const] : []),
      ]} /></div>

      <TalkLine person={person} />
      {near && (
        <Section title="你可以">
          <div class="actions">
            <Do command={{ type: 'spendTime', target: id }} tone="main">一起消磨时间</Do>
            {ageOf(world, me!) >= MARRIAGE_AGE && ageOf(world, person) >= MARRIAGE_AGE && <>
              <Do command={{ type: 'giveGift', target: id }}>送礼（{COURT.giftCost} 钱）</Do>
              <Do command={{ type: 'trainTogether', target: id }}>结伴练功</Do>
              <PartnerOffer person={person} register={register} />
            </>}
            {person.ninja === NINJA.genin && me!.ninja >= NINJA.chunin && <Do command={{ type: 'squadInvite', target: id }}>收进小队</Do>}
            {me!.ninja === NINJA.genin && person.ninja >= NINJA.chunin && <Do command={{ type: 'squadAsk', leader: id }}>请求拜入小队</Do>}
            <Do command={{ type: 'fight', mode: 'sparring', objective: 'defeat', allies: [], enemies: [id] }}>切磋一场</Do>
            {person.captive !== null && <Do command={{ type: 'release', captive: id }}>释放</Do>}
            {person.captive !== null && atLarge(sim, id) && <Do command={{ type: 'handOver', captive: id }}>交人领赏</Do>}
            {person.captive !== null && person.captive.by !== me!.id && <Do command={{ type: 'ransom', captive: id }} confirm={`出 ${ransomPrice(sim, person)} 钱替${person.name}赎身？`}>赎人（{ransomPrice(sim, person)} 钱）</Do>}
          </div>
          <MentorActions id={id} />
          {POTION_IDS.some((item) => potionsHeld(me!, item) > 0) && <div class="actions">{POTION_IDS.filter((item) => potionsHeld(me!, item) > 0).map((item) => <Do key={item} command={{ type: 'usePotion', potion: item, target: id }} confirm={POTIONS[item].harm ? `给${person.name}下${POTIONS[item].name}？被发觉会结仇。` : undefined}>{POTIONS[item].harm ? `下${POTIONS[item].name}` : `给对方用${POTIONS[item].name}`}</Do>)}</div>}
          {squadLedBy(sim, me!.id) !== undefined && squadLedBy(sim, me!.id)!.medic === undefined && rankOf(person, 'healer') > 0 && <div class="actions"><Do command={{ type: 'squadMedic', medic: id }}>请对方随队当医忍</Do></div>}
          {rankOf(me!, 'healer') > 0 && MED_ARTS.some((item) => item.tier === 1 && (artsOf(person).includes(item.id) || artsOf(me!).includes(item.id))) && (
            <div class="actions">
              {MED_ARTS.filter((item) => item.tier === 1 && artsOf(person).includes(item.id) && !artsOf(me!).includes(item.id)).map((item) => <Do key={item.id} command={{ type: 'studyArt', art: item.id, master: id }}>拜师学{item.name}</Do>)}
              {MED_ARTS.filter((item) => item.tier === 1 && artsOf(me!).includes(item.id) && !artsOf(person).includes(item.id) && rankOf(person, 'healer') > 0).map((item) => <Do key={item.id} command={{ type: 'teachArt', student: id, art: item.id }}>传授{item.name}</Do>)}
            </div>
          )}
          {!hasPartner(register, id) && !hasPartner(register, me!.id) && ageOf(world, person) >= MARRIAGE_AGE && ageOf(world, me!) >= MARRIAGE_AGE && !knownCloseKin(register, id, me!.id) && <p class="muted">{gapText(partnerGap(sim, me!.id, id))}。</p>}
          <p class="muted">向{person.name}求教要{lessonTerms(sim, person, me!)}同队，或对方对你的信任加上你的名声满一千，可免学费。</p>
          <div class="row">
            <Select label="技能" value={lesson} options={SKILLS.map((skill) => [skill, SKILL[skill]] as const)} onChange={setLesson} />
            <Select label="指名求教" value={askable.some((item) => item.id === wanted) ? wanted : ''} options={[['', '不指名'] as const, ...askable.map((item) => [item.id, item.name] as const)]} onChange={setWanted} />
            <Do command={{ type: 'requestLesson', teacher: id, skill: lesson, ...(askable.some((item) => item.id === wanted) ? { technique: wanted } : {}) }}>请求授课</Do>
            <Select label="指名传授" value={passable.some((item) => item.id === secret) ? secret : ''} options={[['', '不指名'] as const, ...passable.map((item) => [item.id, item.name] as const)]} onChange={setSecret} />
            <Do command={{ type: 'teach', student: id, skill: lesson, ...(passable.some((item) => item.id === secret) ? { technique: secret } : {}) }}>教对方</Do>
          </div>
          {heldBy(sim, me!.id).length > 0 && <div class="actions">{heldBy(sim, me!.id).map((item) => <Do key={item.id} command={{ type: 'giveArtifact', artifact: item.id, to: id }} confirm={`把${names.artifact(item.id)}送出去？`}>赠送{names.artifact(item.id)}</Do>)}</div>}
        </Section>
      )}
      {self && <CareSection sim={sim} me={person} />}
      {me !== null && near && rankOf(me, 'healer') > 0 && treatmentOptions(person).length > 0 && (
        <Section title="医治">
          <div class="actions">
            {treatmentOptions(person).map(({ target }) => (
              <Do key={target} command={{ type: 'treat', patient: id, target }}>
                {ailmentText(target)}（成算 {percent(treatmentChance(me, person, target))}）
              </Do>
            ))}
          </div>
        </Section>
      )}

      {exact && (
        <Section title="能力">
          <Meter label="生命" value={person.vitality} max={vitalityCap(person)} warn={person.vitality < 400} />
          <Meter label="能量" value={person.energy} max={energyCap(person)} />
          <Meter label="查克拉" value={person.chakra} max={chakraMax(person)} />
          <p>忍者等级：{person.ninja === 0 ? '无' : NINJA_RANK[person.ninja]}</p>
          {person.id === me?.id && <NextRank person={person} age={ageOf(world, person)} />}
          {ATTRS.map((attr) => <Meter key={attr} label={`${ATTR[attr]}（天赋${bodyKnown(person) ? TALENTS[gradeOfCap(geneCap(person, attr))] : '未知'}）`} value={effective(person, attr)} max={10000} />)}
          {CHAKRA_TRAITS.map((trait) => <Meter key={trait} label={`${CHAKRA[trait]}（天赋${bodyKnown(person) ? TALENTS[gradeOfCap(geneCap(person, trait))] : '未知'}）`} value={person[trait]} max={geneCap(person, trait)} />)}
          <p class="muted">查克拉量决定存得下多少、忍术与幻术打得多重；控制决定耗费多少、打得多准。修忍术主要长查克拉量，修幻术与医术主要长控制，实战两样都长，长到天生的上限为止。力量、敏捷、专注靠修习战技和实战长上去。天赋要练过一阵才看得出来。</p>
          <table class="table"><thead><tr><th>技能</th><th>天赋</th><th>境界</th></tr></thead>
            <tbody>{SKILLS.map((skill) => <tr key={skill}><td>{SKILL[skill]}</td><td>{talentKnown(person, skill) ? TALENTS[person.talent[skill]] : '未知'}</td><td><Realm skill={SKILL[skill]} xp={person.skills[skill]} /></td></tr>)}</tbody></table>
        </Section>
      )}
      {(exact || (relation !== null && relation.mine.trust >= 1500)) && (
        <Section title="性情">
          <ul class="plain">{AXES.map((axis) => {
            const value = person.temper[axis];
            return <li key={axis}>{AXIS[axis][2]}：{value >= 6500 ? AXIS[axis][1] : value <= 3500 ? AXIS[axis][0] : '不偏不倚'}{exact && `（${value}）`}</li>;
          })}</ul>
        </Section>
      )}
      {relation !== null && (
        <Section title="你们之间" aside={<Button onClick={() => {
          setScope('shared');
          past.current?.focus();
          past.current?.scrollIntoView({ block: 'start' });
        }}>看共同经历</Button>}>
          <table class="table"><thead><tr><th /><th>你对{person.name}</th><th>{person.name}对你</th></tr></thead>
            <tbody>{RELATION_DIMENSIONS.map((key) => <tr key={key}><td>{RELATION[key]}</td><td>{level(relation.mine[key])}（{relation.mine[key]}）</td><td>{all || seen ? `${level(relation.theirs[key])}（${relation.theirs[key]}）` : '不清楚'}</td></tr>)}</tbody></table>
        </Section>
      )}
      <Section title="亲人">
        <Facts items={[
          ['父母', relations('父母')], ['监护人', relations('监护人')], ['伴侣', relations('伴侣')],
          ['子女', relations('子女')], ['受监护人', relations('受监护人')],
        ]} />
      </Section>
      {marks.length > 0 && (
        <Section title="走过的岔路">
          <ol class="marks">{marks.map((mark) => (
            <li key={`${mark.event}${mark.month}`}>
              <b>{ageText(mark.month - person.born)}</b>
              <span>{lifeDef(content, mark.event)!.title}：<Sentence parts={fill(lifeOption(content, mark.event, mark.option)!.past, { me: { person: id }, other: mark.other === null ? undefined : { person: mark.other }, thing: names.thing(mark.about) })} /></span>
            </li>
          ))}</ol>
        </Section>
      )}
      <div class="person-history" ref={past} tabIndex={-1} role="group" aria-label="生平记录">
        <Section title="生平" aside={relation !== null && (
          <Tabs label="生平范围" value={scope} options={[['known', '所知往事'], ['shared', '共同经历']]} onChange={setScope} />
        )}>
          <EventList events={history} empty={scope === 'shared' ? '还没有记下两人共同经历的事。' : '你对此人的过去一无所知。'} />
        </Section>
      </div>
      </>}
    </Dialog>
  );
}

function Story({ person }: { person: Person }): JSX.Element {
  const { world, content, names, events } = useWorld();
  const bio = useMemo(() => biography(names, events, person), [names, events, person]);
  const choices = bio.thread.filter((item) => item === 'choice').length;
  const copy = (): void => {
    const done = navigator.clipboard?.writeText([biographyText(names, bio), ...(bio.annals.length > 0 ? ['', '大事年表', annalsText(names, bio)] : [])].join('\n')) ?? Promise.reject(new Error('不支持'));
    done.then(() => say('小传的文字已复制。'), () => say('浏览器不允许复制。请直接选中文字，或保存成图片。', 'bad'));
  };
  const save = (): void => void attempt('画成图片', async () => {
    const paragraphs = [...bio.paragraphs, ...(bio.verdict.length > 0 ? [bio.verdict] : [])].map((parts) => plain(names.world, parts));
    download(`${bio.name}的小传.png`, await poster({ ...bio, paragraphs, footer: '忍者编年史', doll: look(world, content, person, { seen: true, exact: true }), face: faceUrl(world, person) }), 'image/png');
  });
  const named = (parts: Part[]): Part[] => parts.map((part) => (typeof part === 'object' && part.person === person.id ? person.name : part));
  return (
    <article class="story">
      <div class="with-doll"><Portrait person={person} size={96} seen exact /><div class="story-head">
      <p class="muted">{bio.years}</p>
      <div class="thread" role="img" aria-label={`一生 ${bio.thread.length} 年，其中 ${choices} 年做过重要的选择`}>{bio.thread.map((kind, index) => <i key={index} class={kind} />)}</div>
      <p class="legend">一针是一年。直针记下做过选择的年份，斜针记下往事重来的年份。</p>
      </div></div>
      {bio.paragraphs.map((parts, index) => <p key={index}><Sentence parts={named(parts)} /></p>)}
      {bio.verdict.length > 0 && <><h3>评语</h3><p><Sentence parts={named(bio.verdict)} /></p></>}
      {bio.annals.length > 0 && <><h3>大事年表</h3>
        <ol class="annals">{bio.annals.map(({ year, age, lines }) => (
          <li key={year}><b>{year} 年<small>{age} 岁</small></b><span>{lines.map((parts, index) => <Sentence key={index} parts={named(parts)} />)}</span></li>
        ))}</ol></>}
      <div class="actions"><Button tone="main" onClick={save}>保存成图片</Button><Button onClick={copy}>复制文字</Button></div>
    </article>
  );
}
