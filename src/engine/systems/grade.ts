import type { TechniqueDef } from '../content';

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
export const CONTROL_NEED: Record<Grade, number> = { D: 0, C: 1500, B: 2500, A: 4000, S: 5500 };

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
