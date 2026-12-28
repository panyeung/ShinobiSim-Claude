import type { Person } from '../types';

/** 是不是这一族的血脉：自己或先人生来就带着本族血脉。嫁娶进门和收养的人不算。 */
export function inLine(people: readonly Person[], person: Person, bloodline: string, depth = 4): boolean {
  if (person.bloodline === bloodline) return true;
  return depth > 0 && person.parents.some((id) => people[id] !== undefined && inLine(people, people[id], bloodline, depth - 1));
}
