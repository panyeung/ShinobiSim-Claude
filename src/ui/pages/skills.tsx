import { holds, homeOf } from '../../engine/realm';
import { BLOOD } from '../../engine/systems/blood';
import { bloodNote } from '../blood-text';
import type { TechniqueDef } from '../../engine/content';
import { needXp, provinceNature, techniqueNature } from '../../engine/systems/nature';
import { NATURE, naturesText } from '../text';
import type { JSX } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { CAREERS, SKILLS, type Skill } from '../../engine/types';
import { present, rankOf } from '../../engine/sim';
import { INTENSE_ENERGY, monthlyXp, TRAIN_ENERGY } from '../../engine/systems/activity';
import { GearCraft, GearWear } from './gear';
import { EyeSection, SecretSection } from './secrets';
import { WaySection } from './ways';
import { SquadSection } from './squad';
import { KinSection } from './kinjutsu';
import { PupilSection } from './mentor';
import { lessonTerms } from './person-lessons';
import { controlBars, controlShort, shortHit, techniqueCost, usesChakra } from '../../engine/systems/chakra';
import { CONTROL_NEED, gradeOf, picksUp } from '../../engine/systems/grade';
import { COMBO, combosOf, drillMonths, drillProblem, inTune, teamsOf } from '../../engine/systems/combo';
import { careerXp, RANK_MONTHS, RANK_TAUGHT, RANK_XP } from '../../engine/systems/careers';
import { ATTR, AREA, percent, RANK, realmOf, SKILL } from '../text';
import { Do, Explain, Fold, NumberField, Observer, PersonLink, Realm, Section, Select, Tabs, usePageGroup, useWorld } from '../parts';
import { problem } from '../store';
import { PageHead } from '../page-head';
import { groupTodo, summarize } from '../todo';
import { Picture } from '../picture';
import { ATTR_NEED, attrsFor, bodyReady, controlRequired } from '../../engine/systems/grade';
import { talentKnown, TALENTS } from '../../engine/systems/talent';

const DISTANCE = ['贴身', '近处', '远处'];

const GROUPS = [
  { id: 'practice', label: '修炼', sections: ['train', 'skills', 'squad', 'mentor'] },
  { id: 'moves', label: '招式', sections: ['techniques', 'combos', 'ways', 'eyes', 'secrets', 'kinjutsu', 'kinban'] },
  { id: 'gear', label: '装备', sections: ['gear', 'drill'] },
  { id: 'craft', label: '打造', sections: ['careers', 'shop-own', 'goods', 'bid', 'forge', 'work'] },
] as const;
type Group = (typeof GROUPS)[number]['id'];

/** 组合忍术：练成了的写和谁，没练成的写清还缺什么。 */
function Combos(): JSX.Element | null {
  const { content, sim, me: self, names } = useWorld();
  const me = self!;
  const list = combosOf(sim).filter((combo) => combo.clan === null || combo.clan === me.clan);
  if (list.length === 0) return null;
  const nearby = present(me) ? sim.living.filter((person) => person.id !== me.id && person.loc === me.loc && present(person)) : [];
  const art = (id: string): string => content.get('techniques', id).name;
  const warmth = (id: number): number => Math.min(sim.relation(me.id, id).trust, sim.relation(id, me.id).trust);
  return (
    <Section title="组合忍术" id="combos" aside={<Explain title="组合忍术">
      <p>两三人各出一招，合练成队才放得出。同行、赠礼、一起修炼和切磋都能攒信任。练成后在交锋页的“章法”里，把“出手”的技法选成它。</p>
      <p>合练时每人相关的力量、敏捷或专注要达到 {ATTR_NEED.B}。</p>
    </Explain>}>
      <p class="muted">彼此信任要到 {COMBO.trust}；合练 {COMBO.months} 个月，队里有人早就练成过只要 {COMBO.again} 个月；相关属性要到 {ATTR_NEED.B}。</p>
      <ul class="rows">{list.map((combo) => {
        const teams = teamsOf(sim, me.id).filter((team) => team.combo === combo.id);
        const mine = combo.roles.filter((role) => me.techniques.includes(role));
        // 每个同伴位置要的招式；自己占掉会的那一项。
        const rest = [...combo.roles];
        if (mine.length > 0) rest.splice(rest.indexOf(mine[0]), 1);
        const candidates = nearby.filter((person) => rest.some((role) => person.techniques.includes(role)) && (combo.clan === null || person.clan === combo.clan))
          .sort((a, b) => warmth(b.id) - warmth(a.id) || a.id - b.id).slice(0, 4);
        const groups = combo.roles.length === 2 ? candidates.map((person) => [person]) : candidates.flatMap((a, i) => candidates.slice(i + 1).map((b) => [a, b]));
        const ready = groups.filter((group) => drillProblem(sim, combo, [me, ...group]) === null).slice(0, 3);
        return (
          <li key={combo.id}>
            <span><strong>{combo.name}</strong>（{combo.roles.map(art).join('、')}{combo.clan !== null && `，${names.clan(combo.clan)}秘传`}）<small>{combo.desc}</small>
              {teams.map((team) => <small key={team.members.join('-')}>已练成，同队：{team.members.filter((id) => id !== me.id).map((id) => <PersonLink key={id} id={id} />)}</small>)}
              {mine.length === 0 && <small>你还不会{[...new Set(combo.roles)].map(art).join('或')}。</small>}
              {mine.length > 0 && teams.length === 0 && candidates.length === 0 && <small>{present(me) ? `此地没有会${[...new Set(rest)].map(art).join('或')}的${combo.clan !== null ? '本族' : ''}同伴。` : '到场后才能找同伴合练。'}</small>}
              {mine.length > 0 && teams.length === 0 && candidates.map((person) => <small key={person.id}><PersonLink id={person.id} />会{[...new Set(rest.filter((role) => person.techniques.includes(role)))].map(art).join('、')}，你对对方的信任 {sim.relation(me.id, person.id).trust}，对方对你 {sim.relation(person.id, me.id).trust}{inTune(sim, me.id, person.id) ? '，够了' : `，要到 ${COMBO.trust}`}</small>)}
            </span>
            {ready.map((group) => <Do key={group.map((person) => person.id).join('-')} command={{ type: 'rehearse', combo: combo.id, partners: group.map((person) => person.id) }}>与{group.map((person) => person.name).join('、')}合练 {drillMonths(sim, combo, [me, ...group])} 个月</Do>)}
          </li>
        );
      })}</ul>
    </Section>
  );
}

export function SkillsPage(): JSX.Element {
  const { game, world, content, sim, me, names } = useWorld();
  const [skill, setSkill] = useState<Skill>('taijutsu');
  const [months, setMonths] = useState(6);
  const summary = useMemo(() => summarize(sim, content, me), [sim, content, me]);
  const { group, select } = usePageGroup('skills', GROUPS, 'practice');
  if (me === null) return <><PageHead page="skills" /><Section title="修行"><Observer /></Section></>;
  const nearby = present(me) ? sim.living.filter((person) => person.id !== me.id && person.loc === me.loc && present(person) && person.skills[skill] >= content.rules.teacherMinXp) : [];
  const known = content.techniques.filter((item) => me.techniques.includes(item.id));
  const ahead = content.techniques.filter((item) => !me.techniques.includes(item.id) && (item.clan === null || item.clan === me.clan || holds(world, me.nation, homeOf(item) ?? '')) && (item.blood === undefined || (me.fused !== null && item.blood === me.blood))).sort((a, b) => needXp(me, a) - needXp(me, b));
  const here = provinceNature(content, me.loc);
  const natureName = (item: TechniqueDef): string => { const nature = techniqueNature(item); return item.blood !== undefined ? BLOOD[item.blood].name : nature === null ? '无' : NATURE[nature]; };
  const teachers = nearby.filter((person) => person.skills[skill] > me.skills[skill]).sort((a, b) => b.skills[skill] - a.skills[skill]).slice(0, 8);
  // 眼下就能指名求教的：此地有人会，自己的经验也够。
  const askable = content.techniques.filter((item) => item.skill === skill && !me.techniques.includes(item.id) && needXp(me, item) <= me.skills[skill] && bodyReady(me, item))
    .flatMap((item) => nearby.filter((person) => person.techniques.includes(item.id)).sort((a, b) => sim.relation(b.id, me.id).trust - sim.relation(a.id, me.id).trust).slice(0, 3).map((teacher) => ({ item, teacher })));
  const qualifiable = CAREERS.filter((id) => problem(game, { type: 'qualify', career: id }) === null).length;
  const counts: Partial<Record<Group, number>> = { craft: groupTodo(summary, 'skills', 'craft') };
  return (
    <>
      <PageHead page="skills" />
      <div class="subtabs group-tabs"><Tabs label="修行分组" value={group} options={GROUPS.map((item) => [item.id, item.label] as const)} onChange={select} counts={counts} /></div>
      {group === 'practice' && <><Section title="修行" id="train" aside={<Explain title="修行">
        <p>每个人天生有自己的查克拉属性，属性相合的忍术学得快、打得重。火克风，风克雷，雷克土，土克水，水克火。</p>
      </Explain>}>
        <div class="row">
          <Select label="技能" value={skill} options={SKILLS.map((item) => [item, `${SKILL[item]}，${realmOf(me.skills[item]).name}`] as const)} onChange={setSkill} />
          <NumberField label="月数" value={months} min={1} max={24} onChange={setMonths} />
        </div>
        <div class="actions">
          <Do command={{ type: 'train', skill, months, intense: false }} tone="main">修习，每月经验 +{monthlyXp(sim, me, skill)}，能量 −{TRAIN_ENERGY}</Do>
          <Do command={{ type: 'train', skill, months, intense: true }}>苦修，每月经验 +{monthlyXp(sim, me, skill, true)}，能量 −{INTENSE_ENERGY}，钱币 −1</Do>
        </div>
        <p class="muted">你的查克拉属性是{naturesText(me.natures)}。{here === null ? '' : `此地利于${NATURE[here]}遁：属性相同的人修忍术更快，使出来也更重。`}</p>
        {bloodNote(sim, me) !== null && <p class="muted">{bloodNote(sim, me)}</p>}
        <h3>此地能教你{SKILL[skill]}的人</h3>
        {teachers.length === 0 ? <p class="muted">{present(me) ? '这里暂时没有合适的老师。去别处看看，或者自己琢磨。' : '到场后才能找人求教。'}</p> : (
          <ul class="rows">{teachers.map((teacher) => <li key={teacher.id}>
            <span><PersonLink id={teacher.id} /> <Realm skill={SKILL[skill]} xp={teacher.skills[skill]} />{rankOf(teacher, 'teacher') > 0 && `，${RANK[rankOf(teacher, 'teacher')]}教师`}<small>{lessonTerms(sim, teacher, me)}</small></span>
            <Do command={{ type: 'requestLesson', teacher: teacher.id, skill }}>请求授课</Do>
          </li>)}</ul>
        )}
        {askable.length > 0 && <><h3>可以指名求教的招式</h3><ul class="rows">{askable.map(({ item, teacher }) => <li key={`${item.id}-${teacher.id}`}>
          <span>{item.name}（{gradeOf(item)} 级）<PersonLink id={teacher.id} /><small>{lessonTerms(sim, teacher, me)}</small></span>
          <Do command={{ type: 'requestLesson', teacher: teacher.id, skill, technique: item.id }}>求教</Do>
        </li>)}</ul></>}
      </Section>
      <Section title="技能">
        <table class="table"><thead><tr><th>技能</th><th>天赋</th><th>境界</th></tr></thead>
          <tbody>{SKILLS.map((item) => <tr key={item}><td>{SKILL[item]}</td><td>{talentKnown(me, item) ? TALENTS[me.talent[item]] : '未知'}</td><td><Realm skill={SKILL[item]} xp={me.skills[item]} /></td></tr>)}</tbody></table>
      </Section>
      <SquadSection />
      <PupilSection />
      </>}
      {group === 'moves' && <>
      <Section title="技法" id="techniques" aside={<Explain title="技法">
        <p>学不合自己属性的忍术要多五成经验，使出来也弱一些。</p>
        <p>忍术与幻术的控制不到要求时，B、C 级照样能用，只是更费查克拉、更难打中；A、S 级使不出。</p>
      </Explain>}>
        <div class="scroll"><table class="table wide"><thead><tr><th>已领会</th><th>级别</th><th>属性</th><th>技能</th><th>控制要求</th><th>耗费</th><th>命中</th><th>威力</th><th>距离</th><th>部位</th></tr></thead>
          <tbody>{known.map((item) => <tr key={item.id}><td title={item.desc}>{item.name}</td><td>{gradeOf(item)}</td><td>{natureName(item)}</td><td>{SKILL[item.skill]}</td><td>{usesChakra(item) ? CONTROL_NEED[gradeOf(item)] : '不限'}{controlShort(me, item) > 0 && <small>还差 {controlShort(me, item)}{controlBars(me, item) && '，使不出'}</small>}</td><td>{usesChakra(item) ? `查克拉 ${techniqueCost(me, item)}，能量 ${item.energy}` : `能量 ${item.energy}`}</td><td>{item.hit >= 0 ? '+' : '−'}{percent(Math.abs(item.hit))}{shortHit(me, item) > 0 && <small>控制不足再减 {percent(shortHit(me, item))}</small>}</td><td>{item.power >= 0 ? '+' : '−'}{Math.abs(item.power)}</td><td>{item.distances.map((value) => DISTANCE[value]).join('、')}</td><td>{AREA[item.area]}</td></tr>)}</tbody></table></div>
        {ahead.length > 0 && <Fold id="techniques-ahead" title={`尚未领会（${ahead.length} 招）`}><ul class="plain">{ahead.map((item) => <li key={item.id}>{item.name}（{gradeOf(item)} 级{techniqueNature(item) !== null && `，${natureName(item)}遁`}）：{SKILL[item.skill]}经验达到 {needXp(me, item)}{ATTR_NEED[gradeOf(item)] > 0 && attrsFor(item).length > 0 && `，${attrsFor(item).map((attr) => ATTR[attr]).join('与')}达到 ${ATTR_NEED[gradeOf(item)]}`}{controlRequired(item) && (item.skill === 'ninjutsu' || item.skill === 'genjutsu') && `，查克拉控制达到 ${CONTROL_NEED[gradeOf(item)]}`}{picksUp(item, me.clan) || homeOf(item) !== null ? '' : '后，请师父传授，或在修习中久练自悟'}{homeOf(item) !== null ? '，本国秘术' : item.clan !== null && `，${names.clan(item.clan)}秘传`}</li>)}</ul></Fold>}
      </Section>
      <Combos />
      <WaySection me={me} />
      <EyeSection me={me} />
      <SecretSection me={me} />
      <KinSection me={me} />
      </>}
      {group === 'gear' && <GearWear />}
      {group === 'craft' && <>
      <Section title="职业资格" id="careers" aside={<Explain title="职业资格">
        <p>最多三种。需要在颁发机构所在的省份申请。</p>
      </Explain>}>
        <Fold id="careers-list" title="各职业与升级条件" ready={qualifiable}>
        <ul class="rows">{CAREERS.map((id) => {
          const def = content.get('careers', id);
          const held = me.careers.find((item) => item.career === id);
          const rank = held?.rank ?? 0;
          const next = rank + 1;
          const issuers = world.institutions.filter((item) => item.blueprint === def.blueprint && item.status === 'active');
          return (
            <li key={id}><Picture kind="careers" id={id} />
              <span><strong>{def.name}</strong>{rank > 0 && `，${RANK[rank]}`}<small>{def.desc}</small>
                {next <= 3 && <small>升{RANK[next]}：经验 {careerXp(sim, me, id)}/{RANK_XP[next]}{RANK_MONTHS[next] > 0 && `，任满 ${world.month - held!.since}/${RANK_MONTHS[next]} 个月`}{id === 'teacher' && RANK_TAUGHT[next] > 0 && `，教过 ${me.taught}/${RANK_TAUGHT[next]} 次`}。{issuers.length === 0 ? `现在没有运作中的${names.blueprint(def.blueprint)}` : `可在${[...new Set(issuers.map((item) => names.settlement(item.settlement)))].join('、')}申请`}</small>}</span>
              <Do command={{ type: 'qualify', career: id }}>申请</Do>
            </li>
          );
        })}</ul>
        </Fold>
      </Section>
      <GearCraft />
      </>}
    </>
  );
}
