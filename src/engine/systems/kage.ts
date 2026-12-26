/** 某影：一国之首的称号与推举。见 docs/KAGE.md。 */
import { ADULT, combatXp, inRealm, type Sim } from '../sim';
import type { Nation, Person } from '../types';
import { CUSTOMS } from './customs';

export const KAGE = {
  /** 掌国家族族长以外的人，名声与本领都到这个数才能被推举。 */
  renown: 40,
  skill: 2500,
  /** 评分：名声，加本领除以这个数，加出身。 */
  skillDivisor: 50,
  heirBonus: 100,
  lineageBonus: 20,
} as const;

export const kageTitle = (sim: Sim, nation: Nation): string => `${sim.settlement(nation.capital).name.slice(0, 2)}影`;

/** 掌国家族现任族长。 */
const heirOf = (sim: Sim, nation: Nation): number | null => sim.w.clans.find((clan) => clan.id === nation.clan)?.leader ?? null;

export interface Standing { heir: boolean; eligible: boolean; renown: number; skill: number; score: number }

export function kageStanding(sim: Sim, nation: Nation, person: Person): Standing {
  const heir = heirOf(sim, nation) === person.id;
  const skill = Math.max(combatXp(person), person.skills.administration);
  const leaders = sim.w.clans.map((clan) => clan.leader);
  const lineage = person.bloodline !== null || person.parents.some((parent) => leaders.includes(parent));
  const resident = !inRealm(person) && nation.members.some((id) => sim.settlement(id).province === person.loc);
  const eligible = person.died === null && !sim.w.rogues?.some((item) => item.person === person.id) && (heir || (person.captive === null && sim.age(person) >= ADULT && resident
    && person.renown >= KAGE.renown && skill >= KAGE.skill
    && !sim.w.nations.some((other) => other !== nation && other.ruler === person.id)));
  const rule = nation.customs.succession;
  const birth = heir ? (rule === 'heir' ? CUSTOMS.heirBonus : rule === 'merit' ? 0 : KAGE.heirBonus) : lineage && rule !== 'merit' ? KAGE.lineageBonus : 0;
  const score = person.renown + Math.floor(skill / (rule === 'merit' ? CUSTOMS.meritDivisor : KAGE.skillDivisor)) + birth;
  return { heir, eligible, renown: person.renown, skill, score };
}

/** 空缺时推举：够格者里评分最高的当选，同分取年长者。没有别人够格就是族长。 */
export function electKage(sim: Sim, nation: Nation): number | null {
  const ranked = sim.living.map((person) => ({ person, standing: kageStanding(sim, nation, person) })).filter(({ standing }) => standing.eligible)
    .sort((a, b) => b.standing.score - a.standing.score || a.person.born - b.person.born || a.person.id - b.person.id);
  return ranked[0]?.person.id ?? null;
}

/** 推举并记进编年史。 */
export function seatKage(sim: Sim, nation: Nation): void {
  nation.ruler = electKage(sim, nation);
  if (nation.ruler === null) return;
  sim.emit('kage_named', [nation.ruler], { title: kageTitle(sim, nation), nation: nation.name }, 3);
}
