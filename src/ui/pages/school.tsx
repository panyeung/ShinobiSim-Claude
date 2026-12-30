/** 忍校：地图页每个定居点里的一栏。规则见 docs/SCHOOL.md。 */
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { chiefOf, pupilsOf, SCHOOL, schoolAt, schoolFor, schoolPolicy, seatsOf, taughtAt, teacherProblem } from '../../engine/systems/school';
import { SCHOOL_FUNDS, SCHOOL_SKILLS, type SchoolFund, type SchoolSkill } from '../../engine/types';
import { Do, PersonLink, Select, useWorld } from '../parts';
import { SCHOOL_FUND, SKILL } from '../text';

export function SchoolPanel({ settlement, here }: { settlement: string; here: boolean }): JSX.Element | null {
  const { sim, me, names, all } = useWorld();
  const school = schoolAt(sim, settlement);
  const chief = me !== null && chiefOf(sim, settlement)?.id === me.id;
  const nation = sim.nationOf(settlement);
  const ruler = me !== null && nation !== undefined && nation.ruler === me.id && nation.capital === settlement;
  const [pick, setPick] = useState(0);
  if (school === undefined) {
    return chief ? (
      <details class="office">
        <summary>办忍校</summary>
        <p class="muted">花粮食 {SCHOOL.food}、材料 {SCHOOL.materials}。办起来以后本地 6 岁以上的孩子都能进，老师的月俸从本地钱库出。</p>
        <Do command={{ type: 'schoolFound', settlement }}>建忍校</Do>
      </details>
    ) : null;
  }
  const mine = me !== null && school.teachers.includes(me.id);
  if (!all && !here && !chief && !ruler && !mine) return null;
  const policy = schoolPolicy(sim, school);
  const terms = SCHOOL.fund[policy.fund];
  const subjects = taughtAt(sim, school);
  const enrolled = here && me !== null && me.ninja === 0 && sim.age(me) >= SCHOOL.enter && sim.age(me) < SCHOOL.graduate && schoolFor(sim, me.loc) === school;
  const candidates = chief ? sim.living.filter((person) => teacherProblem(sim, settlement, person) === null) : [];
  const chosen = candidates.find((person) => person.id === pick) ?? candidates[0];
  return (
    <details class="office">
      <summary>忍校</summary>
      <p>主修{SKILL[school.major]}，在读 {pupilsOf(sim, school).length} 人，{SCHOOL_FUND[policy.fund]}拨款，{policy.war ? '备战（11 岁毕业）' : '平时（12 岁毕业）'}。</p>
      <p>老师 {school.teachers.length} / {seatsOf(sim, school)}（月俸 {terms.salary}）：{school.teachers.length === 0 ? <span class="muted">还没有，孩子学不到东西</span> : <span class="people">{school.teachers.map((id) => <PersonLink key={id} id={id} />)}</span>}</p>
      <p class="muted">{subjects.length === 0 ? '眼下没有开得了的课。' : `开得了的课：${subjects.map((skill) => SKILL[skill]).join('、')}。`}老师某门本事满 {SCHOOL.teacherXp} 经验才教得了那一门。</p>
      {enrolled && <p>{school.teachers.length === 0 ? '你在这里挂着名，可还没有老师。' : '你正在这里上学，每个月都会长一些本事。'}</p>}
      {mine ? <Do command={{ type: 'schoolQuit' }} confirm="辞去教职？">辞去教职</Do> : here && !chief && <Do command={{ type: 'schoolApply', settlement }}>应聘任教</Do>}
      {chief && <>
        <div class="actions">
          {SCHOOL_SKILLS.map((skill: SchoolSkill) => <Do key={skill} command={{ type: 'schoolMajor', settlement, skill }} tone={skill === school.major ? 'main' : 'plain'}>主修{SKILL[skill]}</Do>)}
        </div>
        <ul class="rows">{school.teachers.map((id) => <li key={id}><PersonLink id={id} /><Do command={{ type: 'schoolDismiss', settlement, teacher: id }} confirm={`辞退${names.person(id)}？`}>辞退</Do></li>)}</ul>
        {chosen !== undefined && <div class="row">
          <Select label="人选" value={String(chosen.id)} options={candidates.map((person) => [String(person.id), names.person(person.id)] as const)} onChange={(id: string) => setPick(Number(id))} />
          <Do command={{ type: 'schoolHire', settlement, teacher: chosen.id }}>聘请</Do>
        </div>}
        {!mine && <Do command={{ type: 'schoolApply', settlement }}>自己任教</Do>}
        <Do command={{ type: 'schoolClose', settlement }} tone="bad" confirm="关掉忍校？老师散去，学生停课。">关掉忍校</Do>
      </>}
      {ruler && <>
        <h4>全国方针</h4>
        <p class="muted">拨款越高，席位和月俸越多；中、高档由国都钱库给外地忍校贴钱。备战时孩子提前一年毕业、战技学得快，但不教医术，合法性每月下降 {SCHOOL.warCost}。</p>
        <div class="actions">
          {SCHOOL_FUNDS.map((fund: SchoolFund) => <Do key={fund} command={{ type: 'schoolPolicy', policy: { fund, war: policy.war } }} tone={fund === policy.fund ? 'main' : 'plain'}>{SCHOOL_FUND[fund]}拨款</Do>)}
          <Do command={{ type: 'schoolPolicy', policy: { fund: policy.fund, war: !policy.war } }}>{policy.war ? '改回平时' : '转入备战'}</Do>
        </div>
      </>}
    </details>
  );
}
