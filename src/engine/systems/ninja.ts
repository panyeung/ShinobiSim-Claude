import { combatXp, type Sim } from '../sim';
import { COMBAT_SKILLS, type Person } from '../types';

/** 忍者等级，和六种资格分开，见 docs/TALENT.md。0 是没有等级。 */
export const NINJA = { genin: 1, chunin: 2, jonin: 3 } as const;
/** 满这个年纪、最拿手的战技练到入门，就是下忍。 */
export const NINJA_AGE = 144;
export const GENIN_XP = 100;
/** 中忍、上忍要的实力与实绩。数值由长期模拟定出。 */
export const NINJA_POWER = [0, 0, 2200, 3500];
export const NINJA_DEEDS = [0, 0, 5, 12];

/** 实力：最拿手的战技，另两项的四分之一，再加属性与查克拉。 */
export function ninjaPower(person: Person): number {
  const best = Math.max(...COMBAT_SKILLS.map((skill) => person.skills[skill]));
  const body = Math.floor((person.attr.str + person.attr.agi + person.attr.foc) / 3);
  const chakra = Math.floor((person.volume + person.control) / 2);
  return Math.min(3000, best) + Math.floor((combatXp(person) - best) / 4) + Math.floor(body / 10) + Math.floor(chakra / 10);
}

/** 离下一级还差多少：年纪（月）、最拿手战技的经验、实力、实绩。没有下一级时为 null。 */
export function nextNinja(person: Person, age: number): { rank: number; age: number; skill: number; power: number; deeds: number } | null {
  if (person.ninja >= NINJA.jonin) return null;
  const rank = person.ninja + 1;
  const short = (need: number, have: number): number => Math.max(0, need - have);
  if (rank === NINJA.genin) return { rank, age: short(NINJA_AGE, age), skill: short(GENIN_XP, Math.max(...COMBAT_SKILLS.map((skill) => person.skills[skill]))), power: 0, deeds: 0 };
  return { rank, age: 0, skill: 0, power: short(NINJA_POWER[rank], ninjaPower(person)), deeds: short(NINJA_DEEDS[rank], person.deeds) };
}

/** 开局与旧存档里已经长大的人，按打熬过的战技折算实绩。 */
export function settleDeeds(person: Person, age: number): void {
  person.deeds = age < NINJA_AGE ? 0 : Math.floor(combatXp(person) / 60);
}

/** 此人够得上的等级。只升不降。 */
export function ninjaRankFor(person: Person, age: number): number {
  let rank = person.ninja;
  if (rank === 0 && age >= NINJA_AGE && COMBAT_SKILLS.some((skill) => person.skills[skill] >= GENIN_XP)) rank = NINJA.genin;
  if (rank === 0) return 0;
  while (rank < NINJA.jonin && ninjaPower(person) >= NINJA_POWER[rank + 1] && person.deeds >= NINJA_DEEDS[rank + 1]) rank += 1;
  return rank;
}

/**
 * 开局与旧存档里的忍者各有来历，不能都从下忍算起：按实力排，前一成是上忍，其后三成是中忍。
 * 实绩一并补到这一级的门槛。
 */
export function seedRanks(people: readonly Person[], ageOf: (person: Person) => number): void {
  for (const person of people) person.ninja = ninjaRankFor(person, ageOf(person));
  const ninja = people.filter((person) => person.ninja > 0 && ageOf(person) >= SEED_AGE).sort((a, b) => ninjaPower(b) - ninjaPower(a) || a.id - b.id);
  ninja.forEach((person, index) => {
    const rank = index * 10 < ninja.length ? NINJA.jonin : index * 10 < ninja.length * 4 ? NINJA.chunin : NINJA.genin;
    person.ninja = Math.max(person.ninja, rank);
    person.deeds = Math.max(person.deeds, NINJA_DEEDS[person.ninja]);
  });
}
/** 中忍与上忍只从成年人里排。 */
const SEED_AGE = 216;

export function ninjaMonth(sim: Sim): void {
  for (const person of sim.living) {
    const rank = ninjaRankFor(person, sim.age(person));
    if (rank === person.ninja) continue;
    person.ninja = rank;
    if (rank > NINJA.genin || sim.isPlayer(person)) sim.emit('promoted', [person.id], { rank }, sim.isPlayer(person) ? 2 : 1);
  }
}
