import type { TechniqueDef } from '../../engine/content';
import type { Content } from '../../engine/registry';
import type { Sim } from '../../engine/sim';
import { lessonFee, teachable, teachingMonths } from '../../engine/systems/activity';
import type { Person, Skill } from '../../engine/types';

export function lessonTerms(sim: Sim, teacher: Person, student: Person): string {
  const fee = lessonFee(sim, teacher, student);
  const cost = fee === 0 ? '免学费' : `开课时付学费 ${fee} 钱`;
  const short = fee > student.coins ? `，还差 ${fee - student.coins} 钱` : '';
  return `学 ${teachingMonths(sim, teacher)} 个月，${cost}${short}。`;
}

/** 老师在指定技能下能指名教给学生的招式。 */
export function lessonOptions(sim: Sim, content: Content, teacher: Person, student: Person, lesson: Skill): TechniqueDef[] {
  return content.techniques.filter((item) => teachable(sim, teacher, student, lesson, item.id));
}
