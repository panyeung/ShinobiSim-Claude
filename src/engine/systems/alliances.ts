/** 盟约：结盟、助守、借道与破裂。见 docs/ALLIANCES.md。 */
import type { Sim } from '../sim';
import type { Alliance, Nation, War } from '../types';
import { byText, clamp } from '../util';
import { nationById, strength, warOf } from './civics';
import { mistrust } from './envoys';

export const ALLIANCE = {
  months: 60,
  /** 条件齐了，每月结成的概率。 */
  formBP: 250,
  /** 新某影即位时撕约的概率，再按野心增减。 */
  newRulerBP: 1500,
  /** 野心够大、兵力又远超盟友时，每月背盟的概率。 */
  betrayBP: 100,
  betrayAmbition: 6500,
  betrayRatio: 2,
  breakLegitimacy: -500,
  breakTruce: 6,
  /** 出援的国都至少要留这么多粮。 */
  foodFloor: 4,
  /** NPC 有道可借时，开战的兴致是平时的几倍。 */
  passageZeal: 10,
} as const;

/** 借道远征的兵力折扣。 */
export const BORROW_BP = 8000;

const pair = (a: string, b: string): [string, string] => (byText(a, b) < 0 ? [a, b] : [b, a]);
export const allianceOf = (sim: Sim, nation: string): Alliance | undefined => sim.w.alliances.find((item) => item.a === nation || item.b === nation);
export function allyOf(sim: Sim, nation: string): Nation | undefined {
  const found = allianceOf(sim, nation);
  return found === undefined ? undefined : nationById(sim, found.a === nation ? found.b : found.a);
}

const might = (sim: Sim, nation: Nation): number => strength(sim, nation, false, false);

/** 有没有同时强过两国的第三国。 */
function threatened(sim: Sim, a: Nation, b: Nation): boolean {
  const bar = Math.max(might(sim, a), might(sim, b));
  return sim.w.nations.some((other) => other !== a && other !== b && might(sim, other) > bar);
}

export function allianceProblem(sim: Sim, from: Nation, to: Nation): string | null {
  if (from.id === to.id) return 'ALLIANCE_TARGET_INVALID';
  if (allianceOf(sim, from.id) !== undefined || allianceOf(sim, to.id) !== undefined) return 'ALLIANCE_TAKEN';
  if (from.overlord !== undefined || to.overlord !== undefined) return 'ALLIANCE_VASSAL';
  if (from.ruler === null || to.ruler === null) return 'ALLIANCE_NO_RULER';
  if (warOf(sim, from.id) !== undefined || warOf(sim, to.id) !== undefined) return 'NATION_AT_WAR';
  if (from.customs.captives === 'noquarter' || to.customs.captives === 'noquarter') return 'ALLIANCE_CUSTOM';
  return threatened(sim, from, to) ? null : 'ALLIANCE_NO_THREAT';
}

const rulers = (...nations: Nation[]): number[] => nations.map((item) => item.ruler).filter((id): id is number => id !== null);

export function formAlliance(sim: Sim, from: Nation, to: Nation): void {
  const [a, b] = pair(from.id, to.id);
  sim.w.alliances.push({ a, b, since: sim.w.month, until: sim.w.month + ALLIANCE.months });
  sim.emit('alliance_formed', rulers(from, to), { from: from.name, to: to.name }, 3);
}

function end(sim: Sim, alliance: Alliance, reason: 'expired' | 'broken' | 'dissolved', by?: Nation): void {
  sim.w.alliances.splice(sim.w.alliances.indexOf(alliance), 1);
  const [a, b] = [nationById(sim, alliance.a), nationById(sim, alliance.b)];
  const [from, to] = by === b ? [b, a] : [a, b];
  sim.emit('alliance_ended', rulers(from, to), { from: from.name, to: to.name, reason }, 3);
}

/** 撕毁盟约：毁约一方失人心，两国暂时休战。 */
export function breakAlliance(sim: Sim, by: Nation): void {
  const alliance = allianceOf(sim, by.id)!;
  const other = allyOf(sim, by.id)!;
  end(sim, alliance, 'broken', by);
  by.legitimacy = clamp(by.legitimacy + ALLIANCE.breakLegitimacy, 0, 10000);
  const [a, b] = pair(by.id, other.id);
  sim.w.truces = sim.w.truces.filter((item) => item.a !== a || item.b !== b);
  sim.w.truces.push({ a, b, until: sim.w.month + ALLIANCE.breakTruce });
  mistrust(sim, by);
}

export function dropAlliance(sim: Sim, nation: Nation): void {
  const alliance = allianceOf(sim, nation.id);
  if (alliance !== undefined) end(sim, alliance, 'dissolved');
}

/** 新君未必认前任的盟约。受控角色即位时由玩家自己决定。 */
export function rulerChanged(sim: Sim, nation: Nation): void {
  if (nation.ruler === sim.w.player.id || allianceOf(sim, nation.id) === undefined) return;
  const chance = Math.floor((ALLIANCE.newRulerBP * sim.person(nation.ruler!).temper.ambition) / 5000);
  if (sim.chance('alliance', chance)) breakAlliance(sim, nation);
}

/** 守方盟国本月出的援军；自己在打仗或存粮见底就不出，不算背约。 */
export function reinforce(sim: Sim, war: War, aggressor: Nation, defender: Nation): { nation: Nation; strength: number } | null {
  const ally = allyOf(sim, defender.id);
  if (ally === undefined || ally === aggressor || warOf(sim, ally.id) !== undefined) return null;
  const capital = sim.settlement(ally.capital);
  const food = sim.c.rules.warFood;
  if (capital.short || capital.stock.food - food < ALLIANCE.foodFloor) return null;
  capital.stock.food -= food;
  war.foodD += food;
  if (war.aid !== ally.id) {
    war.aid = ally.id;
    sim.emit('alliance_aid', rulers(ally, defender), { from: ally.name, to: defender.name }, 2);
  }
  return { nation: ally, strength: Math.floor(might(sim, ally) / 2) };
}

/** 到期、背盟与新约。受控角色当某影时，结盟与续约都由玩家决定。 */
export function alliancesMonth(sim: Sim): void {
  const { w } = sim;
  const played = (nation: Nation): boolean => nation.ruler !== null && nation.ruler === w.player.id;
  for (const alliance of [...w.alliances]) {
    const both = [nationById(sim, alliance.a), nationById(sim, alliance.b)];
    if (w.month >= alliance.until) {
      if (!both.some(played) && threatened(sim, both[0], both[1])) alliance.until = w.month + ALLIANCE.months;
      else end(sim, alliance, 'expired');
      continue;
    }
    const traitor = both.find((nation, index) => nation.ruler !== null && !played(nation) && warOf(sim, nation.id) === undefined
      && sim.person(nation.ruler).temper.ambition >= ALLIANCE.betrayAmbition && might(sim, nation) >= ALLIANCE.betrayRatio * might(sim, both[1 - index]));
    if (traitor !== undefined && sim.chance('alliance', ALLIANCE.betrayBP)) breakAlliance(sim, traitor);
  }
  const free = w.nations.filter((nation) => !played(nation));
  for (let i = 0; i < free.length; i += 1) {
    for (const other of free.slice(i + 1)) {
      if (allianceProblem(sim, free[i], other) === null && sim.chance('alliance', ALLIANCE.formBP)) return formAlliance(sim, free[i], other);
    }
  }
}
