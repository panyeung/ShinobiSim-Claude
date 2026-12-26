import type { TechniqueDef } from '../content';
import type { Attr, Person, Skill } from '../types';

/**
 * 招式分 D、C、B、A、S 五级，由领会门槛与厉害程度推算，取高的一个，不记在存档和模组里。
 */
export const GRADES = ['D', 'C', 'B', 'A', 'S'] as const;
export type Grade = (typeof GRADES)[number];

/** 各级的起点：领会门槛。 */
const XP_FROM: Record<Grade, number> = { D: 0, C: 200, B: 450, A: 800, S: 1200 };
/** 各级的起点：厉害程度。 */
const STRENGTH_FROM: Record<Grade, number> = { D: -Infinity, C: 35, B: 50, A: 65, S: 80 };
/** 忍术与幻术要使得顺手，查克拉控制至少要到这里。 */
export const CONTROL_NEED: Record<Grade, number> = { D: 0, C: 1500, B: 2500, A: 4000, S: 5000 };

/** 一招有多厉害：威力加命中。 */
export const strength = ({ power, hit }: Pick<TechniqueDef, 'power' | 'hit'>): number => power + hit / 10;

/** 这一级起要有人教；D、C 级练到门槛自己就会。 */
const TAUGHT_FROM = GRADES.indexOf('B');

export const needsTeacher = (technique: Pick<TechniqueDef, 'minXp' | 'power' | 'hit'>): boolean => GRADES.indexOf(gradeOf(technique)) >= TAUGHT_FROM;

/** 练到门槛能否直接领会。本族的秘传是家里从小教的，不必另拜师。 */
export const picksUp = (technique: TechniqueDef, clan: string | null): boolean =>
  technique.clan === null ? !needsTeacher(technique) : technique.clan === clan;

/** 没有师父时，修习一个月自悟出这一级招式的机会（万分之）。 */
export const INSIGHT_BP: Record<Grade, number> = { D: 0, C: 0, B: 70, A: 40, S: 25 };
/** 世上已无人会的招式，自悟的机会乘这个数，免得失传。S 级够格的人少，要乘得多些。 */
export const LOST_INSIGHT: Record<Grade, number> = { D: 1, C: 1, B: 5, A: 5, S: 40 };

export function gradeOf(technique: Pick<TechniqueDef, 'minXp' | 'power' | 'hit'>): Grade {
  const value = strength(technique);
  return [...GRADES].reverse().find((grade) => technique.minXp >= XP_FROM[grade] || value >= STRENGTH_FROM[grade])!;
}

/** 这一级起，查克拉控制不够就学不会也使不出。 */
export const controlRequired = (technique: Pick<TechniqueDef, 'minXp' | 'power' | 'hit'>): boolean => GRADES.indexOf(gradeOf(technique)) >= GRADES.indexOf('A');

/** 学各级招式要的属性。上限只有 C 档的人练满了能到 A 级，S 级要更高的天赋。 */
export const ATTR_NEED: Record<Grade, number> = { D: 0, C: 1800, B: 2800, A: 3600, S: 4800 };
const TECHNIQUE_ATTRS: Partial<Record<Skill, readonly Attr[]>> = { ninjutsu: ['foc', 'agi'], taijutsu: ['str', 'agi'], genjutsu: ['foc'] };
export const attrsFor = (technique: Pick<TechniqueDef, 'skill'>): readonly Attr[] => TECHNIQUE_ATTRS[technique.skill] ?? [];

/** 属性与查克拉控制够不够学这一招；技能经验另算。学会以后不会因为受伤忘掉。 */
export function bodyReady(person: Person, technique: TechniqueDef): boolean {
  if (technique.blood !== undefined && (person.blood !== technique.blood || person.fused === null)) return false;
  const need = ATTR_NEED[gradeOf(technique)];
  if (attrsFor(technique).some((attr) => person.attr[attr] < need)) return false;
  return !(technique.skill === 'ninjutsu' || technique.skill === 'genjutsu') || !controlRequired(technique) || person.control >= CONTROL_NEED[gradeOf(technique)];
}
