/** 秘传限本族的规矩，见 docs/SECRETS.md。只放判断与暴露，追究在 secrets.ts。 */
import type { TechniqueDef } from '../content';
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

/** 嫁娶进门的人：自己没有本族血脉，伴侣有。 */
function marriedIn(sim: Sim, person: Person, clan: string, bloodline: string): boolean {
  if (inLine(sim.w.people, person, bloodline)) return false;
  const couple = sim.w.couples.find((item) => item.a === person.id || item.b === person.id);
  if (couple === undefined) return false;
  const partner = sim.person(couple.a === person.id ? couple.b : couple.a);
  return partner.clan === clan && inLine(sim.w.people, partner, bloodline);
}

/** 生在本族、从小就能学的人。 */
export function bornTo(sim: Sim, person: Person, clan: { id: string; bloodline: string }): boolean {
  return person.clan === clan.id && !marriedIn(sim, person, clan.id, clan.bloodline);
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
