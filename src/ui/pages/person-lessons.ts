import type { TechniqueDef } from '../../engine/content';
import type { Content } from '../../engine/registry';
import type { Sim } from '../../engine/sim';
import { teachable } from '../../engine/systems/activity';
import type { Person, Skill } from '../../engine/types';

/** 老师在指定技能下能指名教给学生的招式。 */
export function lessonOptions(sim: Sim, content: Content, teacher: Person, student: Person, lesson: Skill): TechniqueDef[] {
  return content.techniques.filter((item) => teachable(sim, teacher, student, lesson, item.id));
}
