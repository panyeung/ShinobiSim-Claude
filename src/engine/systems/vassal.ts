/** 小国玩法：大国与小国的升降、归附与吞并、缓冲之地和中立地。只在五大国版图上有，见 docs/FIVE_NATIONS.md。 */
import { fiveMap } from '../realm';
import { present, vitalityCap, type Sim } from '../sim';
import type { Nation, War } from '../types';
import { clamp } from '../util';
import { dropAlliance } from './alliances';
import { adjacent, dissolve, nationById, setTruce, strength, warOf } from './civics';
import { leaveLord } from './envoys';
import { mend } from './health';
import { adjust, GOODS, goodsHere, stockOf } from './supply';
import { move } from './treasury';

export const VASSAL = {
  /** 镇子到几处算大国，跌到几处算小国；两处之间保持原来的名分。 */
  great: 3,
  small: 1,
  /** 大国兵力是小国的几倍，小国才肯低头；合法性低于 weak 也肯。 */
  overmatch: 2,
  weak: 4000,
  /** NPC 大国每月拉拢一个够得着的小国的机会。 */
  offerBP: 100,
  /** 每月贡钱。 */
  tribute: 2,
  /** 附庸满几个月才能并入，宗主的合法性至少多少，NPC 每月并吞的机会。 */
  annexMonths: 60,
  annexLegitimacy: 6000,
  annexBP: 50,
  annexCost: -500,
  /** 宗主合法性低于 shaky 时，附庸每月脱离的机会。 */
  shaky: 3000,
  breakBP: 500,
  truce: 12,
  /** 仗打到缓冲地上，每月折损的口粮和合法性。 */
  trampleFood: 2,
  trampleLegitimacy: -100,
} as const;

/** 三处中立地的专长认镇子：守着它的国家还是小国、不附庸别人、没在打仗才有。 */
export const NEUTRAL = [
  { town: 'ss1', name: '河口市集', desc: '各国特产时常运到苇桥町出售。' },
  { town: 'ss2', name: '过关税', desc: '每个没在打仗的大国每月向荻关之主交一文过路钱。' },
  { town: 'ss3', name: '药泉汤', desc: '在药泉一带的人，伤好得快一倍，气血也回得快。' },
] as const;

export const isSmall = (nation: Nation): boolean => nation.rank === 'small';
export const vassalsOf = (sim: Sim, nation: string): Nation[] => sim.w.nations.filter((item) => item.overlord === nation);
export const overlordOf = (sim: Sim, nation: Nation): Nation | undefined => (nation.overlord === undefined ? undefined : nationById(sim, nation.overlord));

export const neutral = (sim: Sim, nation: Nation | undefined): boolean =>
  nation !== undefined && isSmall(nation) && nation.overlord === undefined && warOf(sim, nation.id) === undefined;

const rulers = (...nations: Nation[]): number[] => nations.map((item) => item.ruler).filter((id): id is number => id !== null);
const might = (sim: Sim, nation: Nation): number => strength(sim, nation, false, false);

/** 大国能不能收这个小国；不论对方愿不愿意。 */
export function vassalProblem(sim: Sim, lord: Nation, small: Nation): string | null {
  if (!fiveMap(sim.w) || lord.id === small.id || isSmall(lord) || !isSmall(small)) return 'VASSAL_TARGET_INVALID';
  if (lord.overlord !== undefined || small.overlord !== undefined) return 'VASSAL_TAKEN';
  if (lord.ruler === null || small.ruler === null) return 'ALLIANCE_NO_RULER';
  if (warOf(sim, lord.id) !== undefined || warOf(sim, small.id) !== undefined) return 'NATION_AT_WAR';
  return adjacent(sim, lord, small) ? null : 'NATIONS_NOT_ADJACENT';
}

/** 电脑小国肯不肯低头。 */
export const yields = (sim: Sim, lord: Nation, small: Nation): boolean =>
  might(sim, lord) >= VASSAL.overmatch * might(sim, small) || small.legitimacy < VASSAL.weak;

export function submit(sim: Sim, lord: Nation, small: Nation): void {
  dropAlliance(sim, small);
  small.overlord = lord.id;
  small.bound = sim.w.month;
  sim.emit('vassal_made', rulers(lord, small), { from: lord.name, to: small.name }, 3);
}

export function freeVassal(sim: Sim, small: Nation, reason: 'released' | 'broke' | 'risen' | 'weak'): void {
  const lord = overlordOf(sim, small)!;
  delete small.overlord;
  delete small.bound;
  // 放归之后给一段休战，免得转头就打；自己离开的没有。
  if (reason !== 'broke') setTruce(sim, lord.id, small.id, sim.w.month + VASSAL.truce);
  else sim.w.truces = sim.w.truces.filter((item) => item.treaty === true || ![item.a, item.b].every((id) => id === lord.id || id === small.id));
  sim.emit('vassal_ended', rulers(lord, small), { from: lord.name, to: small.name, reason }, 3);
}

export function annexProblem(sim: Sim, lord: Nation, small: Nation): string | null {
  if (small.overlord !== lord.id) return 'VASSAL_NOT_YOURS';
  if (sim.w.month - (small.bound ?? sim.w.month) < VASSAL.annexMonths) return 'VASSAL_TOO_NEW';
  if (lord.legitimacy < VASSAL.annexLegitimacy) return 'VASSAL_SHAKY';
  return warOf(sim, lord.id) !== undefined || warOf(sim, small.id) !== undefined ? 'NATION_AT_WAR' : null;
}

export function annex(sim: Sim, lord: Nation, small: Nation): void {
  lord.members.push(...small.members);
  lord.legitimacy = clamp(lord.legitimacy + VASSAL.annexCost, 0, 10000);
  sim.emit('nation_joined', rulers(lord), { name: small.name, to: lord.name, settlement: small.capital }, 3);
  small.members = [];
  dissolve(sim, small, 'joined');
}

/** 这场仗殃及的缓冲地：夹在两边中间、自己没参战的小国。借道的那一国也算。 */
export function bufferOf(sim: Sim, war: War): Nation[] {
  if (!fiveMap(sim.w)) return [];
  const [a, d] = [nationById(sim, war.aggressor), nationById(sim, war.defender)];
  return sim.w.nations.filter((item) => item !== a && item !== d && isSmall(item) && (war.via === item.id || (adjacent(sim, item, a) && adjacent(sim, item, d))));
}

export function trample(sim: Sim, war: War): void {
  for (const nation of bufferOf(sim, war)) {
    const { stock } = sim.settlement(nation.capital);
    stock.food = Math.max(0, stock.food - VASSAL.trampleFood);
    nation.legitimacy = clamp(nation.legitimacy + VASSAL.trampleLegitimacy, 0, 10000);
    if (!(war.trampled ?? []).includes(nation.id)) {
      war.trampled = [...(war.trampled ?? []), nation.id];
      sim.emit('war_trampled', rulers(nation), { name: nation.name, from: nationById(sim, war.aggressor).name, to: nationById(sim, war.defender).name }, 2);
    }
  }
}

/** 宗主替挨打的附庸守城，出兵一半，不另出粮。 */
export function guardian(sim: Sim, aggressor: Nation, defender: Nation): { nation: Nation; strength: number } | null {
  const lord = overlordOf(sim, defender);
  if (lord === undefined || lord === aggressor || warOf(sim, lord.id) !== undefined) return null;
  return { nation: lord, strength: Math.floor(might(sim, lord) / 2) };
}

/** 名分跟着镇子数走。开局第一次只定名分，不记事。 */
function ranks(sim: Sim): void {
  for (const nation of sim.w.nations) {
    const size = nation.members.length;
    const next = size >= VASSAL.great ? 'great' : size <= VASSAL.small ? 'small' : nation.rank ?? 'small';
    const changed = nation.rank !== undefined && nation.rank !== next;
    nation.rank = next;
    if (changed) sim.emit(isSmall(nation) ? 'nation_fell' : 'nation_rose', rulers(nation), { name: nation.name }, 3);
  }
}

function ties(sim: Sim): void {
  const { w } = sim;
  const played = (nation: Nation): boolean => nation.ruler !== null && nation.ruler === w.player.id;
  for (const small of [...w.nations]) {
    const lord = overlordOf(sim, small);
    if (lord === undefined) continue;
    if (!isSmall(small)) freeVassal(sim, small, 'risen');
    else if (isSmall(lord)) freeVassal(sim, small, 'weak');
    else {
      move(small.purse, lord.purse, VASSAL.tribute);
      if (!played(small) && lord.legitimacy < VASSAL.shaky && warOf(sim, small.id) === undefined && sim.chance('vassal', VASSAL.breakBP)) leaveLord(sim, small);
      else if (!played(lord) && !played(small) && annexProblem(sim, lord, small) === null && sim.chance('vassal', VASSAL.annexBP)) annex(sim, lord, small);
    }
  }
  // 受控角色当某影时，归不归附、收不收都由玩家决定。
  for (const lord of w.nations.filter((item) => !played(item) && !isSmall(item))) {
    const small = w.nations.find((item) => !played(item) && vassalProblem(sim, lord, item) === null && yields(sim, lord, item));
    if (small !== undefined && sim.chance('vassal', VASSAL.offerBP)) submit(sim, lord, small);
  }
}

function perks(sim: Sim): void {
  const { w } = sim;
  for (const { town } of NEUTRAL) {
    const host = sim.nationOf(town);
    if (!neutral(sim, host)) continue;
    const settlement = sim.settlement(town);
    if (town === 'ss1') {
      const goods = goodsHere(sim).filter((good) => GOODS[good].five);
      const good = goods.length === 0 ? undefined : goods[sim.int('neutral', goods.length)];
      if (good !== undefined && stockOf(settlement, good) < 2) adjust(settlement, good, 1);
    } else if (town === 'ss2') {
      for (const nation of w.nations) if (nation !== host && !isSmall(nation) && warOf(sim, nation.id) === undefined) move(nation.purse, host!.purse, 1);
    } else {
      for (const person of sim.living) {
        if (person.loc !== settlement.province || !present(person)) continue;
        mend(sim, person, 1);
        person.vitality = Math.min(vitalityCap(person), person.vitality + 50);
      }
    }
  }
}

export function vassalMonth(sim: Sim): void {
  if (!fiveMap(sim.w)) return;
  ranks(sim);
  ties(sim);
  perks(sim);
}
