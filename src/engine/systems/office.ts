/** 争取当主事：自荐、比分与取代。见 docs/OFFICE.md。 */
import { FIGHT_BOARDS, RANKINGS, rankTier } from './rankings';
import { ADULT, present, type Sim } from '../sim';
import type { Office, Person } from '../types';

export const OFFICE = {
  /** 自荐的门槛：行政经验、名声、当地支持者人数。 */
  skill: 600,
  renown: 20,
  supporters: 3,
  /** 某人对你的信任与好感合计到这个数，就算支持你。 */
  warmth: 1000,
  /** 评分里每名支持者加多少，最多算几人。 */
  supporterScore: 100,
  supporterCap: 10,
  /** 现任多占的分。 */
  incumbent: 300,
  /** 落选或被取代后，多少个月内不能再自荐。 */
  cooldown: 12,
  /** 受控角色当主事时，旁人的评分差到这么多以内就提醒；提醒满这么多个月，旁人才能取代。 */
  margin: 200,
  warning: 6,
  /** 旁人里有这么大野心的才会自荐；够格且必胜时每月的机会。 */
  ambition: 6000,
  npcBP: 100,
} as const;

/** 在当地、对此人信任与好感够深的成年人。 */
export function supportersOf(sim: Sim, person: Person, province: string): Person[] {
  return sim.living.filter((other) => {
    if (other.id === person.id || other.loc !== province || !present(other) || sim.age(other) < ADULT) return false;
    const { trust, affection } = sim.relation(other.id, person.id);
    return trust + affection >= OFFICE.warmth;
  });
}

/** 主事的评分，补缺与自荐用同一个：行政、资历、出身、野心、名声，加支持者。 */
export function officeScore(sim: Sim, person: Person, settlement: string, supporters?: number): number {
  const at = sim.settlement(settlement);
  const backing = supporters ?? supportersOf(sim, person, at.province).length;
  const tier = rankTier(sim, person, FIGHT_BOARDS);
  return (tier === 2 ? RANKINGS.officeWorld : tier === 1 ? RANKINGS.officeNation : 0) + person.skills.administration * 2 + (person.careers.some((item) => item.career === 'administrator') ? 500 : 0)
    + (person.clan === (sim.nationOf(at.id)?.clan ?? null) ? 100 : 0) + Math.min(400, Math.floor(sim.age(person) / 2)) + Math.floor(person.temper.ambition / 20) + Math.trunc(person.renown / 2)
    + OFFICE.supporterScore * Math.min(OFFICE.supporterCap, backing);
}

export const incumbentScore = (sim: Sim, holder: Person, settlement: string): number => officeScore(sim, holder, settlement) + OFFICE.incumbent;

const seatOf = (sim: Sim, settlement: string): Office | undefined => sim.w.offices.find((item) => item.settlement === settlement);
const holds = (sim: Sim, person: Person): boolean => sim.w.offices.some((office) => office.holder === person.id);
const cooling = (sim: Sim, person: Person): boolean => (sim.w.bidCooldown[person.id] ?? -1) > sim.w.month;

export function bidProblem(sim: Sim, person: Person, settlement: string): string | null {
  const office = seatOf(sim, settlement);
  if (office === undefined) return 'INVALID_VALUE';
  const { province } = sim.settlement(settlement);
  if (sim.age(person) < ADULT) return 'TOO_YOUNG';
  if (person.loc !== province) return 'NOT_HERE';
  if (sim.w.rogues?.some((item) => item.person === person.id)) return 'WANTED_HERE';
  if (holds(sim, person)) return 'OFFICE_HELD';
  if (office.holder === null) return 'OFFICE_VACANT';
  if (cooling(sim, person)) return 'OFFICE_COOLDOWN';
  if (person.skills.administration < OFFICE.skill) return 'SKILL_TOO_LOW';
  if (person.renown < OFFICE.renown) return 'OFFICE_RENOWN';
  if (supportersOf(sim, person, province).length < OFFICE.supporters) return 'OFFICE_SUPPORT';
  return null;
}

/** 按眼下的评分自荐：高过现任就接任，否则落选。结果不靠运气。 */
export function bid(sim: Sim, person: Person, settlement: string): void {
  const office = seatOf(sim, settlement)!;
  const holder = sim.person(office.holder!);
  const won = officeScore(sim, person, settlement) > incumbentScore(sim, holder, settlement);
  const [winner, loser] = won ? [person, holder] : [holder, person];
  sim.relate(loser.id, winner.id, { rivalry: 2500, trust: -500 });
  sim.w.bidCooldown[loser.id] = sim.w.month + OFFICE.cooldown;
  const weight = sim.isPlayer(person) || sim.isPlayer(holder) ? 3 : 2;
  if (!won) {
    sim.emit('office_refused', [person.id, holder.id], { settlement }, weight);
    return;
  }
  office.holder = person.id;
  delete office.threat;
  sim.w.delegations = sim.w.delegations.filter((item) => item.settlement !== settlement || item.from !== holder.id);
  sim.emit('office_taken', [person.id, holder.id], { settlement }, weight);
}

/** 旁人里此刻够格、评分高过 floor 的有心人，分高的在前。 */
function challengers(sim: Sim, settlement: string, floor: number): Person[] {
  const { province } = sim.settlement(settlement);
  return sim.living
    .filter((person) => person.loc === province && person.temper.ambition >= OFFICE.ambition && person.renown >= OFFICE.renown && person.skills.administration >= OFFICE.skill
      && !sim.isPlayer(person) && present(person) && bidProblem(sim, person, settlement) === null)
    .map((person) => ({ person, score: officeScore(sim, person, settlement) }))
    .filter((item) => item.score > floor)
    .sort((a, b) => b.score - a.score || a.person.id - b.person.id)
    .map((item) => item.person);
}

/** 旁人按同样的规则自荐，每月全世界至多一次。受控角色的位子要先提醒满几个月。 */
export function bidsMonth(sim: Sim): void {
  let done = false;
  for (const office of sim.w.offices) {
    if (office.holder === null || !sim.isPlayer(sim.person(office.holder))) {
      delete office.threat;
      if (office.holder === null || done) continue;
    }
    const holder = sim.person(office.holder!);
    const mine = sim.isPlayer(holder);
    const score = incumbentScore(sim, holder, office.settlement);
    if (mine) {
      const [near] = challengers(sim, office.settlement, score - OFFICE.margin);
      if (near !== undefined && office.threat === undefined) {
        office.threat = sim.w.month;
        sim.emit('office_threatened', [holder.id, near.id], { settlement: office.settlement }, 3);
      } else if (near === undefined && office.threat !== undefined && challengers(sim, office.settlement, score - 2 * OFFICE.margin).length === 0) {
        delete office.threat;
      }
      if (done || office.threat === undefined || sim.w.month - office.threat < OFFICE.warning) continue;
    }
    const [rival] = challengers(sim, office.settlement, score);
    if (rival === undefined || !sim.chance('bid', OFFICE.npcBP)) continue;
    bid(sim, rival, office.settlement);
    done = true;
  }
}
