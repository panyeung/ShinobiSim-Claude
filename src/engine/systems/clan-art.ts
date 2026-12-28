/** 秘传限本族的规矩，见 docs/SECRETS.md。只放判断与暴露，追究在 secrets.ts。 */
import type { ClanDef, TechniqueDef } from '../content';
import type { Sim } from '../sim';
import type { Person } from '../types';
import { inLine } from './lineage';

/** 要特殊体质才练得成的秘传：没有本族血脉的人怎么学都不成。 */
export const BODY_ARTS: readonly string[] = ['t10', 't11', 'tf1', 'te1'];

export const clanOfArt = (sim: Sim, technique: TechniqueDef) => (technique.clan === null ? undefined : sim.c.clans.find((item) => item.id === technique.clan));

export const hasBody = (sim: Sim, person: Person, technique: TechniqueDef): boolean => {
  const clan = clanOfArt(sim, technique);
  return clan === undefined || !BODY_ARTS.includes(technique.id) || inLine(sim.w.people, person, clan.bloodline);
};

/**
 * 生在本族、从小就能学的人。只看自己的来历，不看和谁成家：带本族血脉，或自己与父母里有人姓本族的姓，
 * 或父母眼下在本族。父母后来被别家拉走，孩子的来历不变。嫁娶进门的人这几样都不沾。
 */
export function bornTo(sim: Sim, person: Person, clan: Pick<ClanDef, 'id' | 'surname' | 'bloodline'>): boolean {
  if (person.clan !== clan.id) return false;
  const parents = person.parents.flatMap((id) => sim.w.people[id] ?? []);
  return [person, ...parents].some((item) => item.surname === clan.surname) || parents.some((item) => item.clan === clan.id) || inLine(sim.w.people, person, clan.bloodline);
}

/** 嫁娶或收养进了这一族：要族长点头才学得到秘传。 */
export function joined(sim: Sim, person: Person, clan: string): boolean {
  const couple = sim.w.couples.find((item) => item.a === person.id || item.b === person.id);
  const partner = couple === undefined ? undefined : sim.person(couple.a === person.id ? couple.b : couple.a);
  return person.clan === clan || partner?.clan === clan || person.guardians.some((id) => sim.w.people[id]?.clan === clan);
}

/** 家里教、师父传、自己练出来这几条路走不走得通。 */
export function mayInherit(sim: Sim, person: Person, technique: TechniqueDef): boolean {
  const clan = clanOfArt(sim, technique);
  return clan === undefined || (bornTo(sim, person, clan) && hasBody(sim, person, technique));
}

export function expose(sim: Sim, thief: Person, clan: string): void {
  const entry = thief.stolen?.find((item) => item.clan === clan);
  if (entry === undefined || entry.exposed !== undefined) return;
  entry.exposed = sim.w.month;
  sim.fame(thief, -80);
  for (const other of sim.living) if (other.clan === clan && other.id !== thief.id) sim.relate(other.id, thief.id, { rivalry: 2000, trust: -2000 });
  sim.emit('secret_exposed', [thief.id], { clan }, sim.isPlayer(thief) ? 3 : 2);
}
