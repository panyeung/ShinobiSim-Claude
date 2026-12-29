/** 培养：人物页的指点、修行页的弟子、近况页的突破时刻。规则见 docs/MENTOR.md。 */
import type { JSX } from 'preact';
import { bondOf, bondsOf, guides, MENTOR } from '../../engine/systems/mentor';
import { SKILLS, type BreakthroughChoice } from '../../engine/types';
import { Do, Explain, PersonLink, Section, useWorld } from '../parts';
import { BREAKTHROUGH, monthText, SKILL } from '../text';
import type { Person } from '../model';

/** 对这个人能做的培养。 */
export function MentorActions({ id }: { id: number }): JSX.Element | null {
  const { sim, me, names } = useWorld();
  if (me === null) return null;
  const pupil = sim.person(id);
  if (!guides(sim, me, pupil) || sim.age(pupil) < MENTOR.minAge || sim.age(pupil) >= MENTOR.maxAge) return null;
  const bond = bondOf(sim, id);
  const mine = bond?.mentor === me.id;
  return (
    <details class="office">
      <summary>培养{mine ? `（${SKILL[bond!.skill]}${bond!.heir === true ? '，嫡传' : ''}）` : ''}</summary>
      <p class="muted">定了方向，对方自己修习这一门多学{MENTOR.focusBonus}%。陪练占两人一个月，对方学得快一倍，你自己练不了。</p>
      <div class="actions">
        {SKILLS.map((skill) => <Do key={skill} command={{ type: 'setFocus', pupil: id, skill }} tone={mine && bond!.skill === skill ? 'main' : 'plain'}>主攻{SKILL[skill]}</Do>)}
      </div>
      {mine && <div class="actions">
        <Do command={{ type: 'accompany', pupil: id }} tone="main">陪练一个月</Do>
        {bond!.heir !== true && <Do command={{ type: 'takeHeir', pupil: id }} confirm={`收${names.person(id)}为嫡传弟子？一次只能有一人。`}>收为嫡传弟子</Do>}
        <Do command={{ type: 'dropPupil', pupil: id }} confirm={`不再指点${names.person(id)}？`}>不再指点</Do>
      </div>}
    </details>
  );
}

export function PupilSection(): JSX.Element | null {
  const { sim, me } = useWorld();
  const pupils = bondsOf(sim).filter((bond) => bond.mentor === me!.id);
  const own = bondOf(sim, me!.id);
  if (pupils.length === 0 && own === undefined) return null;
  return (
    <Section title="培养" id="mentor" aside={<Explain title="培养">
      <p>在对方的人物页里陪练、改方向或收为嫡传。嫡传弟子陪练时可能学到你的招式；你去世后承你的衣钵，也能接手扮演。</p>
    </Explain>}>
      {own !== undefined && <p><PersonLink id={own.mentor} />在指点你的{SKILL[own.skill]}{own.heir === true && '，你是嫡传弟子'}。</p>}
      {pupils.length > 0 && <ul class="rows">{pupils.map((bond) => <li key={bond.pupil}><PersonLink id={bond.pupil} />：{SKILL[bond.skill]}{bond.heir === true && '（嫡传）'}</li>)}</ul>}
    </Section>
  );
}

/** 近况页：等着回应的突破时刻。 */
export function BreakthroughCall({ me }: { me: Person }): JSX.Element | null {
  const { world, sim } = useWorld();
  const moment = world.breakthrough;
  if (moment === undefined || (moment.pupil !== me.id && moment.mentor !== me.id)) return null;
  const own = moment.pupil === me.id;
  const skill = bondOf(sim, moment.pupil)?.skill;
  const temper = sim.person(moment.pupil).temper;
  return (
    <Section title="突破时刻">
      <p>{own ? <>你{BREAKTHROUGH[moment.kind]}，<PersonLink id={moment.mentor} />看着你。</> : <><PersonLink id={moment.pupil} />{BREAKTHROUGH[moment.kind]}。</>}
        {skill !== undefined && `这一回若走对了路，${SKILL[skill]}能更进一层。`}</p>
      <p class="muted">{own ? '想想自己是哪一种人。' : `对方的性情：野心 ${temper.ambition}，谨慎 ${temper.caution}，恻隐 ${temper.empathy}，好奇 ${temper.curiosity}。`}到 {monthText(moment.expires)}没有回应就过去了。</p>
      <div class="actions">
        {([['push', '逼一把'], ['talk', '坐下来开解'], ['wait', '让对方自己悟']] as const).map(([choice, label]) =>
          <Do key={choice} command={{ type: 'breakthrough', choice: choice as BreakthroughChoice }}>{own && choice === 'wait' ? '自己想明白' : label}</Do>)}
      </div>
    </Section>
  );
}
