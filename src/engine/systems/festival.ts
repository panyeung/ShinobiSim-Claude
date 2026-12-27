/** 节庆：五大国各一个，各地另过新年和慰灵祭。日子由月份推出，不另存状态。见 docs/FESTIVALS.md。 */
import { fiveMap } from '../realm';
import { ADULT, combatXp, present, type Sim } from '../sim';
import type { Person, Settlement } from '../types';
import { squadJoined, squadLedBy } from './squad';

export interface Festival { id: string; name: string; month: number; desc: string; /** 本国节庆认这座国都；没有的各地都过。 */ town?: string }
export const FESTIVALS: readonly Festival[] = [
  { id: 'newyear', name: '新年', month: 1, desc: '家家扫尘贴符，夜里守着火等天亮。' },
  { id: 'memorial', name: '慰灵祭', month: 8, desc: '入夜放灯，念一遍回不来的人的名字。' },
  { id: 'sail', name: '风帆市', month: 3, town: 's1', desc: '春风起时，草原上挂满彩帆，丝绸商队都赶来摆市。' },
  { id: 'furnace', name: '炉火祭', month: 5, town: 'sf1', desc: '百炉同时开火，匠人比谁的火色正。' },
  { id: 'drum', name: '雷台大会', month: 6, town: 'st1', desc: '竹台搭到城中央，雷鼓一响，谁都可以上台比试。' },
  { id: 'wall', name: '垒石节', month: 10, town: 'se1', desc: '全城出力补一段城墙，收工后在墙下摆长席。' },
  { id: 'cellar', name: '开窖节', month: 11, town: 's4', desc: '入冬前开粮窖，分新酒和参汤。' },
];

/** 同一处热病到几个人算闹疫病。 */
export const FESTIVAL_SICK = 3;
export const FESTIVAL_CHOICES = ['family', 'team', 'contest', 'stall', 'mourn', 'stroll'] as const;
export type FestivalChoice = (typeof FESTIVAL_CHOICES)[number];

export interface Held { festival: Festival; settlement: Settlement; state: 'full' | 'plain' | 'cancelled'; why: '' | 'war' | 'hunger' | 'fever' }

const sickIn = (sim: Sim, province: string): number =>
  sim.living.filter((person) => person.loc === province && person.conditions.some((item) => item.kind === 'fever')).length;

/** 这个月这座镇子过什么节、办得怎样；没有节就是 undefined。 */
export function heldAt(sim: Sim, settlement: Settlement): Held | undefined {
  const month = (sim.w.month % 12) + 1;
  const nation = sim.nationOf(settlement.id);
  const festival = FESTIVALS.find((item) => item.month === month && (item.town === undefined || (fiveMap(sim.w) && nation?.members.includes(item.town) === true)));
  if (festival === undefined) return undefined;
  const base = { festival, settlement };
  if (nation !== undefined && sim.w.wars.some((war) => war.aggressor === nation.id || war.defender === nation.id)) return { ...base, state: 'cancelled', why: 'war' };
  if (settlement.short) return { ...base, state: 'plain', why: 'hunger' };
  if (sickIn(sim, settlement.province) >= FESTIVAL_SICK) return { ...base, state: 'plain', why: 'fever' };
  return { ...base, state: 'full', why: '' };
}

export function festivalFor(sim: Sim, person: Person): Held | undefined {
  // 开局那个月不过节，让人先认认这个世界。只挡受控角色，演变历史时照常。
  if (!present(person) || sim.w.month === sim.w.startMonth) return undefined;
  const settlement = sim.mainSettlement(person.loc);
  return settlement === undefined ? undefined : heldAt(sim, settlement);
}

const actedKey = (person: Person): string => `festival:${person.id}`;
/** 这个月还能不能过节。 */
export const festivalOpen = (sim: Sim, person: Person): boolean => {
  const held = festivalFor(sim, person);
  return held !== undefined && held.state !== 'cancelled' && !sim.acted(actedKey(person));
};

/** 就在同一地方的伴侣和子女。 */
export const familyHere = (sim: Sim, person: Person): Person[] => sim.living.filter((other) => other.id !== person.id && other.loc === person.loc && present(other)
  && (other.parents.includes(person.id) || sim.w.couples.some((couple) => (couple.a === person.id && couple.b === other.id) || (couple.b === person.id && couple.a === other.id))));

export const teamHere = (sim: Sim, person: Person): Person[] => {
  const squad = squadLedBy(sim, person.id) ?? squadJoined(sim, person.id);
  const ids = squad === undefined ? [] : [squad.leader, ...squad.members.map((member) => member.id)];
  return ids.filter((id) => id !== person.id).map((id) => sim.person(id)).filter((other) => other.loc === person.loc && present(other));
};

/** 可以祭奠的：过世的父母、子女和交情深的人。 */
export const mourned = (sim: Sim, person: Person): Person | undefined =>
  sim.w.people.find((other) => other.died !== null && other.id !== person.id
    && (person.parents.includes(other.id) || other.parents.includes(person.id) || sim.relation(person.id, other.id).affection >= 3000));

const rivals = (sim: Sim, person: Person): Person[] => sim.living.filter((other) => other.id !== person.id && other.loc === person.loc && present(other) && sim.age(other) >= ADULT);

export function festivalProblem(sim: Sim, person: Person, choice: FestivalChoice): string | null {
  const held = festivalFor(sim, person);
  if (held === undefined) return 'NO_FESTIVAL';
  if (held.state === 'cancelled') return 'FESTIVAL_CANCELLED';
  if (sim.acted(actedKey(person))) return 'ALREADY_ACTED';
  if (choice === 'contest' || choice === 'stall') {
    if (sim.age(person) < ADULT) return 'TOO_YOUNG';
    if (held.state === 'plain') return 'FESTIVAL_PLAIN';
  }
  if (choice === 'family' && familyHere(sim, person).length === 0) return 'NO_FAMILY_HERE';
  if (choice === 'team' && teamHere(sim, person).length === 0) return 'NO_TEAM_HERE';
  if (choice === 'contest' && rivals(sim, person).length === 0) return 'NO_RIVAL_HERE';
  if (choice === 'stall' && held.settlement.stock.coins < 1) return 'TOWN_NO_COINS';
  if (choice === 'mourn' && mourned(sim, person) === undefined) return 'NO_ONE_TO_MOURN';
  return null;
}

export function joinFestival(sim: Sim, person: Person, choice: FestivalChoice): void {
  const held = festivalFor(sim, person)!;
  // 从简的节，好处减半。
  const part = (value: number): number => (held.state === 'plain' ? Math.trunc(value / 2) : value);
  const both = (other: Person, affection: number, trust: number): void => {
    sim.relate(person.id, other.id, { affection, trust });
    sim.relate(other.id, person.id, { affection, trust });
  };
  const who = [person.id];
  const data: Record<string, string | number | boolean> = { festival: held.festival.name, choice };
  if (choice === 'family') {
    for (const other of familyHere(sim, person)) { both(other, part(300), part(100)); who.push(other.id); }
    sim.strain(person, -part(80));
  } else if (choice === 'team') {
    for (const other of teamHere(sim, person)) { both(other, part(200), part(200)); who.push(other.id); }
    sim.strain(person, -part(60));
  } else if (choice === 'contest') {
    const rival = sim.pick('festival', rivals(sim, person));
    const mine = combatXp(person) + 50;
    const won = sim.int('festival', mine + combatXp(rival) + 50) < mine;
    sim.fame(person, won ? 15 : 3);
    both(rival, 100, 0);
    sim.strain(person, -40);
    who.push(rival.id);
    data.won = won;
  } else if (choice === 'stall') {
    const earned = Math.min(held.settlement.stock.coins, person.skills.craft >= 100 ? 4 : 2);
    held.settlement.stock.coins -= earned;
    person.coins += earned;
    data.coins = earned;
  } else if (choice === 'mourn') {
    const dead = mourned(sim, person)!;
    sim.strain(person, -part(150));
    who.push(dead.id);
  } else {
    sim.strain(person, -part(40));
  }
  sim.markActed(actedKey(person));
  sim.emit('festival_joined', who, data, 2);
}

/** 过节的镇子里，电脑角色的伴侣亲近一点；并告诉受控角色当地有节。 */
export function festivalMonth(sim: Sim, prehistory: boolean): void {
  const month = (sim.w.month % 12) + 1;
  if (!FESTIVALS.some((item) => item.month === month)) return;
  const cache = new Map<string, Held | undefined>();
  const at = (province: string): Held | undefined => {
    if (!cache.has(province)) {
      const settlement = sim.mainSettlement(province);
      cache.set(province, settlement === undefined ? undefined : heldAt(sim, settlement));
    }
    return cache.get(province);
  };
  for (const couple of sim.w.couples) {
    const a = sim.person(couple.a);
    const b = sim.person(couple.b);
    if (a.loc !== b.loc || !present(a) || !present(b) || sim.isPlayer(a) || sim.isPlayer(b)) continue;
    const held = at(a.loc);
    if (held === undefined || held.state === 'cancelled') continue;
    const affection = held.state === 'plain' ? 75 : 150;
    sim.relate(a.id, b.id, { affection });
    sim.relate(b.id, a.id, { affection });
  }
  const me = sim.w.player.id === null ? undefined : sim.person(sim.w.player.id);
  if (prehistory || me === undefined || me.died !== null) return;
  const held = festivalFor(sim, me);
  if (held !== undefined) sim.emit('festival_here', [me.id], { festival: held.festival.name, town: held.settlement.id, state: held.state, why: held.why, pause: held.state !== 'cancelled' && sim.age(me) >= ADULT }, 2);
}
