import { present, rankOf, traveling, type Sim } from '../engine/sim';
import { beliefOf } from '../engine/systems/beliefs';
import { topDoctor } from '../engine/systems/health';
import { medicalFame } from '../engine/systems/medicine';
import type { Belief, Person } from '../engine/types';

// 赶路者经过一省时不算见面。同地的俘虏仍可见，保留赎人和释放入口。
export const together = (me: Person, person: Person): boolean =>
  person.died === null && person.loc === me.loc && !traveling(me) && !traveling(person);

interface DoctorLead {
  id: number;
  rank: number;
  place: string;
  evidence: Belief | null;
}

/** 全知沿用名医榜。角色只能认出眼前的医师，远方只按消息找，不用实际生死或是否在途筛选。 */
export function doctorLeads(sim: Sim, me: Person, all: boolean): DoctorLead[] {
  const here = present(me);
  const seen = sim.living.filter(other => other.id !== me.id && (all || (here && other.loc === me.loc)) && present(other) && topDoctor(other))
    .sort((a, b) => medicalFame(b) - medicalFame(a) || a.id - b.id)
    .map(other => ({ id: other.id, rank: rankOf(other, 'healer'), place: other.loc, evidence: null }));
  if (all || seen.length >= 4) return seen.slice(0, 4);

  const reports: (DoctorLead & { evidence: Belief })[] = [];
  for (const evidence of me.beliefs) {
    if (evidence.topic !== 'location' || evidence.confidence < 1000 || !sim.w.provinces.includes(evidence.value)) continue;
    const id = Number(evidence.subject);
    if (id === me.id || beliefOf(me, 'alive', evidence.subject)?.value === 'no') continue;
    const doctor = sim.w.people[id];
    if (!doctor || together(me, doctor) || !topDoctor(doctor)) continue;
    reports.push({ id, rank: rankOf(doctor, 'healer'), place: evidence.value, evidence });
  }
  reports.sort((a, b) => b.evidence.confidence - a.evidence.confidence || b.evidence.learned - a.evidence.learned || a.id - b.id);
  return [...seen, ...reports].slice(0, 4);
}

/** null 表示无法查访，与在场却找不到医师分开。 */
export function nearbyHealers(sim: Sim, me: Person, all: boolean): Person[] | null {
  if (!all && !present(me)) return null;
  return sim.living.filter(other => other.id !== me.id && other.loc === me.loc && present(other) && rankOf(other, 'healer') > 0)
    .sort((a, b) => rankOf(b, 'healer') - rankOf(a, 'healer') || a.id - b.id).slice(0, 4);
}
