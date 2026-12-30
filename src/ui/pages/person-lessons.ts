import type { TechniqueDef } from '../../engine/content';
import type { Content } from '../../engine/registry';
import type { Sim } from '../../engine/sim';
import { mayInherit } from '../../engine/systems/clan-art';
import { bodyReady } from '../../engine/systems/grade';
import { needXp } from '../../engine/systems/nature';
import type { Person, Skill } from '../../engine/types';

/** 老师在指定技能下能指名教给学生的招式。 */
function options(sim: Sim, content: Content, teacher: Person, student: Person, lesson: Skill): TechniqueDef[] {
  return content.techniques.filter((item) => item.skill === lesson && teacher.techniques.includes(item.id) && !student.techniques.includes(item.id)
    && needXp(student, item) <= student.skills[lesson] && bodyReady(student, item) && mayInherit(sim, student, item));
}

/** 指名传授给对方的候选。 */
export function teachOptions(sim: Sim, content: Content, teacher: Person, student: Person, lesson: Skill): TechniqueDef[] {
  return options(sim, content, teacher, student, lesson);
}

/** 指名向对方求教的候选。 */
export function askOptions(sim: Sim, content: Content, teacher: Person, student: Person, lesson: Skill): TechniqueDef[] {
  return options(sim, content, teacher, student, lesson);
}
