/** 人物归属哪一国。见 docs/NATIONALITY.md。不用任何随机。 */
import { ADULT, present, type Sim } from '../sim';
import type { Person, Settlement } from '../types';
import { CUSTOMS } from './customs';
import { dropStrays as leaveAnbu } from './anbu';
import { dropStrays as leaveRoots } from './root';

/** 此省归哪一国：看当地最大的镇子。 */
export function nationAt(sim: Sim, province: string): string | undefined {
  const town = sim.mainSettlement(province);
  return town === undefined ? undefined : sim.nationOf(town.id)?.id;
}

/** 逝者会保留故国的记录。孩子只随仍存在的国家，否则按出生地。 */
export function birthNation(sim: Sim, parents: readonly Person[], province: string): string | null {
  return parents.find((parent) => parent.nation !== null && sim.w.nations.some((nation) => nation.id === parent.nation))?.nation ?? nationAt(sim, province) ?? null;
}

/** 开局按各人所在的省定归属。 */
export function settleHomes(sim: Sim): void {
  for (const person of sim.living) person.nation = nationAt(sim, person.loc) ?? null;
}

/** 对这个镇子来说是不是外来人。以后各国对待外来人的规矩从这里接。 */
export function isForeigner(sim: Sim, person: Person, settlement: Settlement['id']): boolean {
  return person.nation !== sim.nationOf(settlement)?.id;
}

/** 有职分、领着家族或在小队里的人，归属不会悄悄改变。 */
export function bound(sim: Sim, person: Person): boolean {
  const { w } = sim;
  return w.offices.some((office) => office.holder === person.id) || w.nations.some((nation) => nation.ruler === person.id)
    || w.clans.some((clan) => clan.leader === person.id)
    || (w.squads ?? []).some((squad) => squad.leader === person.id || squad.members.some((member) => member.id === person.id));
}

function change(sim: Sim, person: Person, nation: string): void {
  person.nation = nation;
  delete person.settling;
  leaveAnbu(sim);
  leaveRoots(sim);
  if (sim.isPlayer(person)) sim.emit('nationality_changed', [person.id], { name: sim.w.nations.find((item) => item.id === nation)!.name }, 2);
}

export function homeMonth(sim: Sim): void {
  for (const person of sim.living) {
    // 赶路时不算离开，也不算住下。
    if (!present(person) || sim.w.rogues?.some((item) => item.person === person.id)) continue;
    const here = nationAt(sim, person.loc);
    if (here === undefined || here === person.nation) {
      delete person.settling;
    } else if (person.settling?.nation !== here) {
      person.settling = { nation: here, since: sim.w.month };
    } else if (sim.w.month - person.settling.since >= CUSTOMS.settleIn[sim.w.nations.find((item) => item.id === here)!.customs.outsiders] && !bound(sim, person)) {
      change(sim, person, here);
    }
  }
}

/** 一处地方分出去自立时，住在那里的原国人改属新国。 */
export function splitHomes(sim: Sim, from: string, created: string): void {
  for (const person of sim.living) if (person.nation === from && nationAt(sim, person.loc) === created) person.nation = created;
  leaveAnbu(sim);
  leaveRoots(sim);
}

/** 一国消亡后，原国人改属脚下的国家，不在任何国境内的没有归属。 */
export function releaseHomes(sim: Sim, gone: string): void {
  for (const person of sim.living) {
    if (person.nation === gone) person.nation = nationAt(sim, person.loc) ?? null;
    if (person.settling?.nation === gone) delete person.settling;
  }
}

export function naturalizeProblem(sim: Sim, person: Person): string | null {
  const here = nationAt(sim, person.loc);
  if (here === undefined) return 'NOT_HERE';
  if (here === person.nation) return 'ALREADY_NATIONAL';
  if (sim.age(person) < ADULT) return 'TOO_YOUNG';
  if (sim.w.rogues?.some((item) => item.person === person.id)) return 'WANTED_HERE';
  if (bound(sim, person)) return 'HOME_BOUND';
  if (sim.w.wars.some((war) => (war.aggressor === here && war.defender === person.nation) || (war.defender === here && war.aggressor === person.nation))) return 'HOME_AT_WAR';
  const rule = sim.w.nations.find((item) => item.id === here)!.customs.outsiders;
  if (rule === 'closed') return 'OUTSIDER_SHUT';
  return rule === 'tax' && person.coins < CUSTOMS.entryFee ? 'INSUFFICIENT_COINS' : null;
}

/** 收税的国入籍和投靠要交钱，进国都的库。 */
export function payEntry(sim: Sim, person: Person, nation: string): void {
  const here = sim.w.nations.find((item) => item.id === nation)!;
  if (here.customs.outsiders !== 'tax') return;
  person.coins -= CUSTOMS.entryFee;
  sim.settlement(here.capital).stock.coins += CUSTOMS.entryFee;
}

export function naturalize(sim: Sim, person: Person): void {
  const here = nationAt(sim, person.loc)!;
  payEntry(sim, person, here);
  change(sim, person, here);
}
