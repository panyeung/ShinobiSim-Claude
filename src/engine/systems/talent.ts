import type { Attr, ChakraTrait, Person, Skill } from '../types';
import { ATTRS, CHAKRA_TRAITS } from '../types';
import { clamp } from '../util';

/**
 * 天赋分八档，见 docs/TALENT.md。七项技能的天赋只管修习快慢，记在 talent 里；
 * 力量、敏捷、专注与查克拉两项的天赋是能练到的上限，记在基因里，字母由上限推算。
 */
export const TALENTS = ['F', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS'] as const;
export const AVERAGE = TALENTS.indexOf('B');
/** 各档在人群中的占比（千分之）。 */
const SHARE = [50, 150, 300, 280, 150, 50, 17, 3];
/** 各档的修习速度（万分比）。 */
export const PACE = [5000, 7000, 8500, 10000, 11500, 13000, 15000, 17500];
/** 各档上限的起点；本档到下一档之间均匀取值。 */
const CAP_FROM = [2400, 3200, 4000, 4800, 5600, 6400, 7200, 8000, 8800];
/** 与父母相比高低几档（百分之）：低两档到高两档。 */
const DRIFT = [5, 20, 50, 20, 5];

type Roll = (bound: number) => number;

function pick(roll: Roll, weights: readonly number[]): number {
  let left = roll(weights.reduce((a, b) => a + b, 0));
  return weights.findIndex((weight) => (left -= weight) < 0);
}

/** 没有父母的人按人群占比抽；有父母的在两人中间上下浮动。parents 是父母的档位。 */
export function rollGrade(roll: Roll, parents: readonly number[]): number {
  if (parents.length === 0) return pick(roll, SHARE);
  const sum = parents[0] + (parents[1] ?? parents[0]);
  const middle = Math.floor((sum + roll(2)) / 2);
  return clamp(middle + pick(roll, DRIFT) - 2, 0, TALENTS.length - 1);
}

export const capValue = (roll: Roll, grade: number): number => CAP_FROM[grade] + roll(CAP_FROM[grade + 1] - CAP_FROM[grade]);
/** 自定角色选了某一档时的上限：本档中间。 */
export const midCap = (grade: number): number => Math.floor((CAP_FROM[grade] + CAP_FROM[grade + 1]) / 2);
export const gradeOfCap = (cap: number): number => {
  let grade = 0;
  while (grade < TALENTS.length - 1 && cap >= CAP_FROM[grade + 1]) grade += 1;
  return grade;
};

export type Trait = Attr | ChakraTrait;
export const geneCap = (person: Person, trait: Trait): number => Math.floor((person.genes[trait][0] + person.genes[trait][1]) / 2);

/** 出生时的属性是上限的几成（万分比）。 */
const BIRTH_SHARE = 4000;
/** 不练也会随年纪长到上限的这一成数，到十六岁为止。 */
const GROWN_SHARE = 8000;
const GROWN_AGE = 192;

export function newbornAttr(cap: number): number {
  return Math.floor((cap * BIRTH_SHARE) / 10000);
}

/** 长身体：每个月添一点，只补到上限的七成。 */
export function mature(person: Person, age: number): void {
  if (age > GROWN_AGE) return;
  for (const attr of ATTRS) {
    const cap = geneCap(person, attr);
    const step = Math.ceil((cap * (GROWN_SHARE - BIRTH_SHARE)) / 10000 / GROWN_AGE);
    person.attr[attr] = Math.max(person.attr[attr], Math.min(Math.floor((cap * GROWN_SHARE) / 10000), person.attr[attr] + step));
  }
}

/** 开局、迁入与自定角色里已经长大的人：按年纪与打熬过的战技定当前值。 */
export function settleBody(person: Person, age: number): void {
  const grown = Math.min(GROWN_AGE, age);
  const trained = Math.min(2000, person.skills.ninjutsu + person.skills.taijutsu + person.skills.genjutsu);
  const share = age < GROWN_AGE
    ? BIRTH_SHARE + Math.floor(((GROWN_SHARE - BIRTH_SHARE) * grown) / GROWN_AGE)
    : 8500 + Math.floor((1500 * trained) / 2000);
  for (const attr of ATTRS) person.attr[attr] = Math.floor((geneCap(person, attr) * share) / 10000);
}

/** 一个月修习各战技长多少：[力量, 敏捷, 专注]。 */
const BODY: Partial<Record<Skill, readonly [number, number, number]>> = { taijutsu: [40, 30, 0], ninjutsu: [0, 20, 30], genjutsu: [0, 0, 40] };
export const FIGHT_BODY = 20;

export function growBody(person: Person, gain: readonly [number, number, number]): void {
  ATTRS.forEach((attr, index) => {
    person.attr[attr] = Math.max(person.attr[attr], Math.min(geneCap(person, attr), person.attr[attr] + gain[index]));
  });
}
export const bodyGain = (skill: Skill): readonly [number, number, number] | undefined => BODY[skill];

/**
 * 天赋要练过一阵才看得出来：技能练到这么多经验，属性与查克拉则要三项战技合起来够数。
 * 听课也长经验，经老师带过自然就看出来了。
 */
const SEEN_SKILL = 60;
const SEEN_BODY = 100;
export const talentKnown = (person: Person, skill: Skill): boolean => person.skills[skill] >= SEEN_SKILL;
export const bodyKnown = (person: Person): boolean => person.skills.ninjutsu + person.skills.taijutsu + person.skills.genjutsu >= SEEN_BODY;

export const TRAITS: readonly Trait[] = [...ATTRS, ...CHAKRA_TRAITS];
