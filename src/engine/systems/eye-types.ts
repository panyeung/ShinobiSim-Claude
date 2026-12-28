import type { Area } from '../types';

export const EYE_SCHOOLS = ['attack', 'guard', 'illusion', 'space'] as const;
export type EyeSchool = (typeof EYE_SCHOOLS)[number];

/** 一双眼的独有能力，就是打斗里多出来的一招。内容在 content/eyes。 */
export interface EyeArtDef {
  id: string; name: string; school: EyeSchool; desc: string; skill: 'ninjutsu' | 'taijutsu' | 'genjutsu';
  energy: number; hit: number; power: number; distances: number[]; area: Area; effect?: 'guard' | 'bind' | 'close' | 'withdraw';
}
