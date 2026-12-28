import type { Person, World } from './model';
import { ageOf } from '../engine/sim';
import { faceOf, fileId, nearestStage, stageOf, type ImageKindId } from './image-spec';

/** content/images/ 里实际有的图。只记下网址，用到时才下载。 */
const FILES = import.meta.glob<string>('../../content/images/**/*.webp', { eager: true, query: '?url', import: 'default' });
const URLS = new Map(Object.entries(FILES).map(([path, url]) => [path.split('/images/')[1].replace(/\.webp$/, ''), url]));

const SETS: Record<string, string[]> = {};
for (const path of URLS.keys()) {
  const [kind, set, stage] = path.split('/');
  if (kind === 'people' && stage !== undefined) (SETS[set] ??= []).push(stage);
}

export const imageUrl = (kind: ImageKindId, id: string): string | null => URLS.get(`${kind}/${fileId(id)}`) ?? null;
/** 画像还少时，玩家自己那一个总有脸，哪怕与别人重样。 */
function spare(world: World, person: Person): string | null {
  const sets = Object.keys(SETS).sort();
  if (sets.length === 0) return null;
  const set = sets[person.id % sets.length];
  const stage = nearestStage(stageOf(ageOf(world, person)), SETS[set]);
  return stage === null ? null : `${set}/${stage}`;
}
export function faceUrl(world: World, person: Person): string | null {
  const face = faceOf(world, person, SETS) ?? (person.id === world.player.id ? spare(world, person) : null);
  return face === null ? null : imageUrl('people', face);
}
