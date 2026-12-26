import type { Content } from '../registry';
import type { TechniqueDef } from '../content';
import { bloodDamage } from './blood';
import { NATURES, type Nature, type Person, type Strategy } from '../types';

/**
 * 五种查克拉属性。忍术可以带属性；人天生一种，少数两种。地形决定一处地方利于哪一种，
 * 国都所在的地形就是一国的底色。系数都在这里。
 */
/** 左克右：火克风、风克雷、雷克土、土克水、水克火。 */
export const BEATS: Record<Nature, Nature> = { fire: 'wind', wind: 'thunder', thunder: 'earth', earth: 'water', water: 'fire' };
const TERRAIN: Record<string, Nature> = { 草原: 'wind', 河岸: 'water', 山谷: 'earth', 雪山: 'water', 丘陵: 'thunder', 荒漠: 'fire', 沼泽: 'water', 海崖: 'water', 沙洲: 'water', 荒山: 'earth' };
/** 打仗时一国底色带来的长短处：哪种情形下占便宜，哪种吃亏。 */
export interface Stance { attacking: boolean; plan: Strategy; months: number }
export const NATION_WAR: Record<Nature, { good: string; bad: string; strong: (at: Stance) => boolean; weak: (at: Stance) => boolean }> = {
  wind: { good: '长于速攻和袭扰', bad: '守土弱', strong: (at) => at.plan === 'assault' || at.plan === 'harass', weak: (at) => !at.attacking },
  water: { good: '长于防守和固守', bad: '远征弱', strong: (at) => !at.attacking || at.plan === 'hold', weak: (at) => at.attacking },
  fire: { good: '长于速攻', bad: '不耐久战', strong: (at) => at.plan === 'assault', weak: (at) => at.months >= LONG_WAR },
  earth: { good: '长于守土', bad: '速攻和袭扰慢', strong: (at) => !at.attacking, weak: (at) => at.plan === 'assault' || at.plan === 'harass' },
  thunder: { good: '长于袭扰', bad: '守土弱', strong: (at) => at.plan === 'harass', weak: (at) => !at.attacking },
};
/** 打满这么多个月算久战。 */
const LONG_WAR = 6;
/** 占便宜或吃亏时兵力的百分比，以及上阵的人多或少几分功力。 */
export const NATION_EDGE = { strength: 10, fighter: 400 };
/** 占便宜记一，吃亏记负一，两样都有或都没有记零。 */
export const nationEdge = (nature: Nature | null, at: Stance): number =>
  (nature === null ? 0 : Number(NATION_WAR[nature].strong(at)) - Number(NATION_WAR[nature].weak(at)));

/** 自带招式的属性。写在这里而不写进内置招式表，免得改变内置内容的指纹、让旧存档打不开。 */
const BUILT_IN: Record<string, Nature> = { t05: 'fire', t12: 'fire', t15: 'wind' };
/** 伤害修正（百分点），相加后一起乘。 */
export const NATURE_DAMAGE = { foreign: -15, home: 10, hostile: -10, counter: 15 };
/** 修习忍术的快慢（百分数）。 */
export const NATURE_TRAINING = { home: 120, hostile: 90 };
/** 不合自身属性的招式，要多这么多经验才学得会（百分数）。家族秘传不受此限。 */
export const FOREIGN_XP = 150;
/** 生来有两种属性的百分比。 */
export const SECOND_NATURE = 8;

export const terrainNature = (terrain: string): Nature | null => TERRAIN[terrain] ?? null;
export const provinceNature = (content: Pick<Content, 'provinces'>, province: string): Nature | null =>
  terrainNature(content.provinces.find((item) => item.id === province)?.terrain ?? '');
export const techniqueNature = (technique: TechniqueDef): Nature | null => technique.nature ?? BUILT_IN[technique.id] ?? null;

/** 有父母时多半随父母，其次随出生地；没有父母时多半随出生地。少数人有两种。 */
export function bornNatures(roll: (bound: number) => number, parents: readonly Pick<Person, 'natures'>[], place: Nature | null): Nature[] {
  const inherited = parents.flatMap((parent) => parent.natures);
  const any = (): Nature => NATURES[roll(NATURES.length)];
  const share = roll(100);
  const first = inherited.length > 0
    ? share < 60 ? inherited[roll(inherited.length)] : share < 85 && place !== null ? place : any()
    : share < 60 && place !== null ? place : any();
  if (roll(100) >= SECOND_NATURE) return [first];
  const second = NATURES.filter((item) => item !== first)[roll(NATURES.length - 1)];
  return [first, second];
}

/** 此人学会这一招需要的经验。 */
export function needXp(person: Pick<Person, 'natures'>, technique: TechniqueDef): number {
  const nature = techniqueNature(technique);
  if (nature === null || technique.clan !== null || person.natures.includes(nature)) return technique.minXp;
  return Math.floor((technique.minXp * FOREIGN_XP) / 100);
}

/** 水火不容：利水之地火系受制，利火之地水系受制。 */
const hostile = (place: Nature | null, nature: Nature): boolean => (place === 'water' && nature === 'fire') || (place === 'fire' && nature === 'water');

/** 这一招在此地、对此人使出来的伤害是平常的百分之几。相克按对手的第一属性算。 */
export function natureDamage(person: Pick<Person, 'natures'>, technique: TechniqueDef, place: Nature | null, defender?: Pick<Person, 'natures'>): number {
  if (technique.blood !== undefined) return bloodDamage(technique, place, hostile, BEATS, NATURE_DAMAGE, defender);
  const nature = techniqueNature(technique);
  if (nature === null) return 100;
  let rate = 100;
  if (!person.natures.includes(nature)) rate += NATURE_DAMAGE.foreign;
  if (place === nature) rate += NATURE_DAMAGE.home;
  else if (hostile(place, nature)) rate += NATURE_DAMAGE.hostile;
  const other = defender?.natures[0];
  if (other !== undefined && BEATS[nature] === other) rate += NATURE_DAMAGE.counter;
  if (other !== undefined && BEATS[other] === nature) rate -= NATURE_DAMAGE.counter;
  return rate;
}

/** 在此地修习忍术的快慢。 */
export function natureTraining(person: Pick<Person, 'natures'>, place: Nature | null): number {
  if (place === null) return 100;
  if (person.natures.includes(place)) return NATURE_TRAINING.home;
  return person.natures.every((nature) => hostile(place, nature)) ? NATURE_TRAINING.hostile : 100;
}
