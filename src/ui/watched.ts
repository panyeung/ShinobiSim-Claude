import { ageOf, present } from '../engine/sim';
import type { Person, World } from '../engine/types';
import { together } from './sight';
import { ageText } from './text';

/** 当前视角可见的在世人物，排除当前主角：角色所知只见同地，全知见所有在场的人。 */
export function watchedCandidates(world: World, me: Person | null, all = false): Person[] {
  const player = world.player.id;
  return world.people.filter((person) => {
    if (person.id === player || (me !== null && person.id === me.id)) return false;
    if (person.died !== null || !present(person)) return false;
    return all || (me !== null && together(me, person));
  });
}

/** 本机记下的关注目标要按当前世界重新核对可见性，不合格视为未关注。 */
export function watchedOf(world: World, me: Person | null, all: boolean, stored: number | null): number | null {
  if (stored === null) return null;
  return watchedCandidates(world, me, all).some((person) => person.id === stored) ? stored : null;
}

/** 同名的人用年龄与所在作可读区分；不输出内部编号。 */
export function watchedLabel(world: World, person: Person, list: readonly Person[], place: (person: Person) => string): string {
  if (list.filter((other) => other.name === person.name).length <= 1) return person.name;
  return `${person.name}（${ageText(ageOf(world, person))}，${place(person)}）`;
}

const PREFIX = 'shinobi-watched:';
const keyOf = (branch: string): string => PREFIX + branch;

export function readWatched(branch: string): number | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(keyOf(branch)) ?? 'null');
    return typeof value === 'number' && Number.isInteger(value) ? value : null;
  } catch {
    return null;
  }
}

export function saveWatched(branch: string, id: number | null): void {
  try {
    if (id === null) localStorage.removeItem(keyOf(branch));
    else localStorage.setItem(keyOf(branch), JSON.stringify(id));
  } catch { /* 偏好不可用也能继续推进。 */ }
}

export function clearWatched(branch: string): void {
  try { localStorage.removeItem(keyOf(branch)); } catch { /* 偏好不可用不阻塞存档操作。 */ }
}
