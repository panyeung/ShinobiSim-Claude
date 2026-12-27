/** 家族榜与忍村榜（排行榜第三期）：随个人榜每年一结，赏钱进族库和国库，榜首树大招风。见 docs/RANKINGS.md。系数都在这里。 */
import { ADULT, present, type Sim } from '../sim';
import type { ClanState, Nation, Person } from '../types';
import { byText } from '../util';
import { CLAN, clanState, meritOf, membersOf } from './clan';
import { purseOf, shift } from './estate';
import { bound } from './nationality';
import { ninjaPower } from './ninja';
import { mint, move } from './treasury';

export const POWERS = {
  size: 10,
  /** 算实力时取最强的几人。 */
  fighters: 5,
  /** 库里一钱、当年一份实绩各加几分。 */
  coin: 5,
  deed: 20,
  clan: [20, 12, 8, 4, 4, 4, 4, 4, 4, 4],
  village: [12, 8, 4, 2, 2, 2, 2, 2, 2, 2],
  /** 榜首每年让别家的交情掉多少。 */
  envy: 8,
  /** 第二名来挖榜首的人：几率与安家费。 */
  poachBP: 5000,
  poachFee: 10,
  /** 忠诚低于这个数的人挖得动。 */
  loose: 5000,
  /** 榜首忍村被开战的劲头。 */
  zeal: 1.5,
} as const;

export type PowerKind = 'clan' | 'village';
export interface Power { id: string; fighters: number; coins: number; deeds: number; score: number }

const keyOf = (kind: PowerKind, id: string): string => `${kind}:${id}`;
const folk = (sim: Sim, kind: PowerKind, id: string): Person[] =>
  kind === 'clan' ? membersOf(sim, id) : sim.living.filter((person) => person.nation === id && !sim.w.rogues.some((item) => item.person === person.id));
const deedsOf = (people: Person[]): number => people.reduce((total, person) => total + person.deeds, 0);
const coinsOf = (sim: Sim, kind: PowerKind, id: string): number =>
  kind === 'clan' ? clanState(sim, id)?.purse?.coins ?? 0 : sim.w.nations.find((item) => item.id === id)?.purse.coins ?? 0;
const idsOf = (sim: Sim, kind: PowerKind): string[] => (kind === 'clan' ? sim.w.clans : sim.w.nations).map((item) => item.id);

/** 一家或一村眼下的家底；当年实绩从上一次结榜算起。没有能出阵的人就不上榜。 */
export function powerOf(sim: Sim, kind: PowerKind, id: string): Power | null {
  const people = folk(sim, kind, id);
  const best = people.filter((person) => person.ninja > 0 && sim.age(person) >= ADULT).map(ninjaPower).sort((a, b) => b - a).slice(0, POWERS.fighters);
  if (best.length === 0) return null;
  const fighters = Math.floor(best.reduce((total, value) => total + value, 0) / POWERS.fighters);
  const coins = coinsOf(sim, kind, id);
  const before = sim.w.rankings?.tally?.[keyOf(kind, id)];
  const deeds = before === undefined ? 0 : Math.max(0, deedsOf(people) - before);
  return { id, fighters, coins, deeds, score: fighters + coins * POWERS.coin + deeds * POWERS.deed };
}

export const powerStandings = (sim: Sim, kind: PowerKind): Power[] =>
  idsOf(sim, kind).flatMap((id) => powerOf(sim, kind, id) ?? []).sort((a, b) => b.score - a.score || byText(a.id, b.id)).slice(0, POWERS.size);

/** 上一次结榜的名次，从 1 起；没上榜是 0。 */
export const powerPlace = (sim: Sim, kind: PowerKind, id: string): number =>
  ((kind === 'clan' ? sim.w.rankings?.houses : sim.w.rankings?.villages)?.indexOf(id) ?? -1) + 1;

/** 榜上前三的进项加成：第一多四分之一，第二、三多八分之一，最少一钱。 */
export function powerBonus(sim: Sim, kind: PowerKind, id: string, base: number): number {
  const place = powerPlace(sim, kind, id);
  return place === 0 || place > 3 || base <= 0 ? 0 : Math.max(1, Math.floor(base / (place === 1 ? 4 : 8)));
}

/** 榜首忍村。只有一村上榜时没有树大招风。 */
export const topVillage = (sim: Sim): string | undefined => (sim.w.rankings?.villages?.length ?? 0) > 1 ? sim.w.rankings!.villages![0] : undefined;

const loose = (sim: Sim, person: Person): boolean =>
  !sim.isPlayer(person) && person.captive === null && present(person) && sim.age(person) >= ADULT && person.branch === null && person.temper.loyalty < POWERS.loose;
const pickLure = (people: Person[]): Person | undefined =>
  [...people].sort((a, b) => ninjaPower(b) - ninjaPower(a) || a.id - b.id)[0];

/** 第二名花安家费，从榜首族里拉走一人做客卿。 */
function poachClan(sim: Sim, top: ClanState, rival: ClanState): void {
  const head = [top.leader, ...(top.elders ?? [])];
  const person = pickLure(sim.living.filter((item) => item.clan === top.id && !head.includes(item.id) && meritOf(sim, item.id) < CLAN.elder && loose(sim, item)));
  if (person === undefined || purseOf(rival).coins < POWERS.poachFee || !sim.chance('poach', POWERS.poachBP)) return;
  move(purseOf(rival), person, POWERS.poachFee);
  person.clan = null;
  delete sim.w.clanMerit?.[String(person.id)];
  sim.w.guests = [...(sim.w.guests ?? []).filter((item) => item.person !== person.id), { person: person.id, clan: rival.id }];
  const mine = sim.w.player.id !== null && [top.id, rival.id].includes(sim.person(sim.w.player.id).clan ?? '');
  sim.emit('power_poached_clan', [person.id], { clan: top.id, other: rival.id }, mine ? 3 : 1);
}

/** 第二名花安家费，从榜首忍村拉走一名忍者。 */
function poachVillage(sim: Sim, top: Nation, rival: Nation): void {
  const held = new Set([...sim.w.offices.map((item) => item.holder), ...sim.w.clans.map((item) => item.leader), ...sim.w.nations.map((item) => item.ruler)]);
  const person = pickLure(sim.living.filter((item) => item.nation === top.id && item.ninja > 0 && !held.has(item.id) && loose(sim, item)
    && !sim.w.rogues.some((entry) => entry.person === item.id) && !bound(sim, item)));
  if (person === undefined || rival.purse.coins < POWERS.poachFee || !sim.chance('poach', POWERS.poachBP)) return;
  move(rival.purse, person, POWERS.poachFee);
  person.nation = rival.id;
  person.loc = sim.settlement(rival.capital).province;
  delete person.settling;
  const me = sim.w.player.id === null ? null : sim.person(sim.w.player.id).nation;
  sim.emit('power_poached_village', [person.id], { from: top.name, to: rival.name }, me === top.id || me === rival.id ? 3 : 1);
}

/** 随个人榜一起结：记名次、发赏钱、招来眼红。在 rankingsMonth 里调用，结榜记录已经写好。 */
export function powersSettle(sim: Sim): void {
  const posted = sim.w.rankings!;
  const houses = powerStandings(sim, 'clan').map((item) => item.id);
  const villages = powerStandings(sim, 'village').map((item) => item.id);
  posted.houses = houses;
  posted.villages = villages;
  posted.tally = Object.fromEntries((['clan', 'village'] as const).flatMap((kind) => idsOf(sim, kind).map((id) => [keyOf(kind, id), deedsOf(folk(sim, kind, id))])));
  const me = sim.w.player.id === null ? null : sim.person(sim.w.player.id);
  houses.forEach((id, index) => {
    mint(sim, purseOf(clanState(sim, id)!), POWERS.clan[index]);
    if (me !== null && me.clan === id) sim.emit('power_prize_clan', [me.id], { clan: id, place: index + 1, coins: POWERS.clan[index] }, 2);
  });
  villages.forEach((id, index) => {
    const nation = sim.w.nations.find((item) => item.id === id)!;
    mint(sim, nation.purse, POWERS.village[index]);
    if (me !== null && me.nation === id) sim.emit('power_prize_village', [me.id], { name: nation.name, place: index + 1, coins: POWERS.village[index] }, 2);
  });
  const [first, second] = houses.map((id) => clanState(sim, id)!);
  if (second !== undefined) {
    for (const other of sim.w.clans) if (other !== first) shift(sim, first.id, other.id, -POWERS.envy);
    poachClan(sim, first, second);
  }
  const [top, next] = villages.map((id) => sim.w.nations.find((item) => item.id === id)!);
  if (next !== undefined) poachVillage(sim, top, next);
  if (first !== undefined && top !== undefined) sim.emit('powers_posted', [], { clan: first.id, name: top.name }, 1);
}
