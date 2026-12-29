/**
 * 名刀众：一个大国养着的七席刀手。见 docs/BLADES.md。
 * 刀随席位，村里考选；持刀者叛逃就把刀带走，打赢持刀者可以夺刀；组织会残缺、解散，也能重建。
 */
import type { TechniqueDef } from '../content';
import { fiveMap } from '../realm';
import { present, type Sim } from '../sim';
import { COMBAT_SKILLS, type Area, type BladeState, type Person, type World } from '../types';
import { clamp } from '../util';
import { fighterProblem, runCombat } from './combat';
import { childrenOf } from './family';
import { atLarge } from './rogue';

export const BLADE = {
  age: 192, retire: 480, ninja: 2,
  /** 空席考选、追讨、流落的刀被人捡到，每月的机会（万分比）。 */
  examBP: 1000, huntBP: 300, findBP: 100,
  seekEnergy: 300, seekBP: 4000,
  /** 只剩一人以下撑这么多个月就散了。 */
  lonely: 24,
} as const;

interface Sword { name: string; desc: string; hit: number; power: number; energy: number; distances: number[]; area: Area }
export const SWORDS: readonly Sword[] = [
  { name: '断潮', desc: '门板宽的大刀，一刀下去连招架一起劈开。', hit: -200, power: 90, energy: 60, distances: [0, 1], area: 'torso' },
  { name: '引雷', desc: '刃上常跳着电光的双叉刀。', hit: 200, power: 45, energy: 55, distances: [0, 1], area: 'arm' },
  { name: '穿云针', desc: '细长如针，带着长线，能从远处缝住人。', hit: 300, power: 20, energy: 45, distances: [1, 2], area: 'leg' },
  { name: '碎岳', desc: '刀背连着铁槌，专砸护甲。', hit: -300, power: 100, energy: 65, distances: [0], area: 'head' },
  { name: '焚札', desc: '刀身缠着符纸，斩中处炸开。', hit: 0, power: 60, energy: 55, distances: [0, 1], area: 'torso' },
  { name: '双鸣', desc: '一对短刃，出手快得只听得见响。', hit: 600, power: 25, energy: 45, distances: [0], area: 'arm' },
  { name: '噬气', desc: '吞人查克拉的钝刃，挨一下就发虚。', hit: 100, power: 50, energy: 50, distances: [0, 1], area: 'torso' },
];

export const swordMoveId = (id: number): string => `blade-${id}`;
export const swordMoveName = (id: string): string | undefined => (/^blade-\d$/.test(id) ? SWORDS[Number(id.slice(6))]?.name : undefined);
export const swordOf = (world: World, person: Person): number | null => world.blades?.swords.findIndex((item) => item.holder === person.id) ?? -1;
export function bladeMoves(world: World, person: Person): TechniqueDef[] {
  const index = swordOf(world, person);
  if (index === null || index < 0) return [];
  const { name, desc, hit, power, energy, distances, area } = SWORDS[index];
  return [{ id: swordMoveId(index), name, desc, skill: 'taijutsu', minXp: 0, clan: null, hit, power, energy, distances, area }];
}

const might = (person: Person): number => Math.max(...COMBAT_SKILLS.map((skill) => person.skills[skill]));
const byMight = (a: Person, b: Person): number => might(b) - might(a) || a.id - b.id;
const nationName = (sim: Sim, id: string): string => sim.w.nations.find((item) => item.id === id)?.name ?? '某国';
const weight = (sim: Sim, ...people: Person[]): 2 | 3 => (people.some((person) => sim.isPlayer(person)) ? 3 : 2);
export const members = (world: World): number[] => world.blades?.swords.filter((item) => item.member).map((item) => item.holder!) ?? [];
/** 收在刀库里等人考选的。 */
export const stored = (state: BladeState): number[] => state.swords.flatMap((item, index) => (item.holder === null && item.lost === undefined ? [index] : []));

function give(sim: Sim, index: number, person: Person, member: boolean): void {
  sim.w.blades!.swords[index] = { holder: person.id, member };
}
function shelve(sim: Sim, index: number): void {
  sim.w.blades!.swords[index] = { holder: null, member: false };
}
function lose(sim: Sim, index: number, province: string): void {
  sim.w.blades!.swords[index] = { holder: null, member: false, lost: province };
  sim.emit('blade_lost', [], { blade: SWORDS[index].name, province }, 2);
}

/** 够不够格入席。 */
function fit(sim: Sim, person: Person): boolean {
  return person.died === null && person.nation === sim.w.blades!.nation && person.ninja >= BLADE.ninja && sim.age(person) >= BLADE.age && sim.age(person) < BLADE.retire
    && !atLarge(sim, person.id) && swordOf(sim.w, person) === -1;
}
const candidates = (sim: Sim): Person[] => sim.living.filter((person) => !sim.isPlayer(person) && present(person) && fit(sim, person)).sort(byMight);

/** 一条命令或一个月的末尾收拾一遍：身故、叛离、亡国。 */
export function settleBlades(sim: Sim): void {
  const state = sim.w.blades;
  if (state === undefined) return;
  state.swords.forEach((sword, index) => {
    if (sword.holder === null) return;
    const person = sim.person(sword.holder);
    if (person.died !== null) {
      if (sword.member || (person.nation === state.nation && !atLarge(sim, person.id))) return shelve(sim, index);
      const heir = childrenOf(sim, person.id).find((child) => child.died === null && sim.age(child) >= BLADE.age && swordOf(sim.w, child) === -1);
      if (heir !== undefined) return give(sim, index, heir, false);
      return lose(sim, index, sim.w.provinces.includes(person.loc) && !person.loc.startsWith('e') ? person.loc : sim.w.provinces[0]);
    }
    if (sword.member && (person.nation !== state.nation || atLarge(sim, person.id))) {
      sword.member = false;
      sim.emit('blade_deserted', [person.id], { blade: SWORDS[index].name }, weight(sim, person));
    }
  });
  if (state.disbanded === undefined && !sim.w.nations.some((item) => item.id === state.nation)) disband(sim);
}

function disband(sim: Sim): void {
  const state = sim.w.blades!;
  state.disbanded = sim.w.month;
  delete state.lonely;
  const places = sim.w.provinces.filter((id) => !id.startsWith('e'));
  sim.emit('blades_disbanded', [], { nation: nationName(sim, state.nation) }, 3);
  state.swords.forEach((sword, index) => {
    sword.member = false;
    if (sword.holder === null && sword.lost === undefined) lose(sim, index, sim.pick('blade', places));
  });
}

/** 打赢了持刀的人：本国旁人把刀交回刀库，别人自己拿走。在打斗结算里调用。 */
export function bladeDefeat(sim: Sim, victor: Person, loser: Person): void {
  const state = sim.w.blades;
  if (state === undefined) return;
  const index = swordOf(sim.w, loser)!;
  if (index < 0) return;
  const name = SWORDS[index].name;
  // 同席之间交手不夺刀。
  if (state.swords[index].member && members(sim.w).includes(victor.id)) return;
  const home = victor.nation === state.nation && !atLarge(sim, victor.id) && state.disbanded === undefined;
  let gained = false;
  if (home && !sim.isPlayer(victor)) shelve(sim, index);
  else if (swordOf(sim.w, victor) === -1) {
    give(sim, index, victor, false);
    gained = true;
  } else lose(sim, index, victor.loc);
  sim.emit('blade_seized', [victor.id, loser.id], { blade: name, stored: home && !sim.isPlayer(victor), gained }, weight(sim, victor, loser));
}

// ---------- 受控角色能做的事 ----------

export function applyBladeProblem(sim: Sim, person: Person): string | null {
  const state = sim.w.blades;
  if (state === undefined || state.disbanded !== undefined) return 'BLADES_GONE';
  if (swordOf(sim.w, person) !== -1) return 'BLADES_ARMED';
  if (!fit(sim, person)) return 'BLADES_UNFIT';
  if (!present(person)) return 'CHARACTER_BUSY';
  if (stored(state).length === 0) return 'BLADES_FULL';
  if (sim.acted(`blade/${person.id}`)) return 'ALREADY_ACTED';
  const rival = candidates(sim).find((other) => other.loc === person.loc);
  return rival === undefined ? null : fighterProblem(sim, person, 'sparring');
}

/** 考选：和在场最强的另一名候选人打一场，胜者得刀；没有对手就直接授刀。 */
export function applyBlade(sim: Sim, person: Person, power: (person: Person) => number): void {
  sim.markActed(`blade/${person.id}`);
  const state = sim.w.blades!;
  const index = stored(state)[0];
  const rival = candidates(sim).find((other) => other.loc === person.loc && fighterProblem(sim, other, 'sparring') === null);
  if (rival !== undefined) {
    const { result } = runCombat(sim, { mode: 'sparring', objective: 'defeat', sides: [[person.id], [rival.id]], orders: sim.isPlayer(person) ? { [person.id]: sim.w.player.orders } : {} }, power);
    if (result !== 'win') return void sim.emit('blade_missed', [person.id, rival.id], { blade: SWORDS[index].name }, 3);
  }
  give(sim, index, person, true);
  sim.fame(person, 80);
  sim.emit('blade_won', [person.id], { blade: SWORDS[index].name }, 3);
}

export function returnBladeProblem(sim: Sim, person: Person): string | null {
  const state = sim.w.blades;
  if (state === undefined || swordOf(sim.w, person) === -1) return 'BLADES_NONE';
  if (state.disbanded !== undefined) return 'BLADES_GONE';
  return person.nation !== state.nation || atLarge(sim, person.id) ? 'BLADES_UNFIT' : null;
}

/** 交回刀库：席上的人是卸任，手里是夺来、捡来的刀是归还。 */
export function returnBlade(sim: Sim, person: Person): void {
  const index = swordOf(sim.w, person)!;
  const member = sim.w.blades!.swords[index].member;
  shelve(sim, index);
  if (!member) sim.fame(person, 50);
  sim.emit('blade_returned', [person.id], { blade: SWORDS[index].name, member }, 3);
}

export function seekBladeProblem(sim: Sim, person: Person): string | null {
  const state = sim.w.blades;
  if (state === undefined || !state.swords.some((item) => item.lost === person.loc)) return 'BLADES_NOT_HERE';
  if (swordOf(sim.w, person) !== -1) return 'BLADES_ARMED';
  if (!present(person) || sim.age(person) < BLADE.age) return 'CHARACTER_BUSY';
  if (sim.acted(`blade/${person.id}`)) return 'ALREADY_ACTED';
  return person.energy < BLADE.seekEnergy ? 'INSUFFICIENT_ENERGY' : null;
}

export function seekBlade(sim: Sim, person: Person): void {
  person.energy -= BLADE.seekEnergy;
  sim.markActed(`blade/${person.id}`);
  const index = sim.w.blades!.swords.findIndex((item) => item.lost === person.loc);
  if (!sim.chance('blade', BLADE.seekBP)) return void sim.emit('blade_missed', [person.id], { blade: SWORDS[index].name }, 3);
  give(sim, index, person, false);
  sim.emit('blade_found', [person.id], { blade: SWORDS[index].name }, 3);
}

export function rebuildProblem(sim: Sim, person: Person): string | null {
  const state = sim.w.blades;
  if (state === undefined || state.disbanded === undefined) return 'BLADES_STANDING';
  if (swordOf(sim.w, person) === -1) return 'BLADES_NONE';
  return person.nation === null || atLarge(sim, person.id) || person.ninja < BLADE.ninja ? 'BLADES_UNFIT' : null;
}

/** 拿着一把名刀，在本国重开名刀众。 */
export function rebuild(sim: Sim, person: Person): void {
  const state = sim.w.blades!;
  state.nation = person.nation!;
  delete state.disbanded;
  state.swords[swordOf(sim.w, person)!].member = true;
  sim.fame(person, 100);
  sim.emit('blades_founded', [person.id], { nation: nationName(sim, state.nation) }, 3);
}

// ---------- 世间 ----------

export function bladesMonth(sim: Sim, power: (person: Person) => number): void {
  const state = sim.w.blades;
  if (state === undefined) return;
  settleBlades(sim);
  state.swords.forEach((sword, index) => {
    if (sword.lost !== undefined) {
      if (!sim.chance('blade', BLADE.findBP)) return;
      const found = sim.living.filter((person) => !sim.isPlayer(person) && person.loc === sword.lost && present(person) && person.ninja >= 1 && sim.age(person) >= BLADE.age && swordOf(sim.w, person) === -1);
      if (found.length === 0) return;
      const person = sim.pick('blade', found);
      give(sim, index, person, false);
      sim.emit('blade_found', [person.id], { blade: SWORDS[index].name }, 2);
      return;
    }
    if (state.disbanded !== undefined) return;
    if (sword.holder === null) {
      if (!sim.chance('blade', BLADE.examBP)) return;
      const pool = candidates(sim).slice(0, 3);
      if (pool.length === 0) return;
      const person = sim.pick('blade', pool);
      give(sim, index, person, true);
      sim.emit('blade_won', [person.id], { blade: SWORDS[index].name }, 2);
      return;
    }
    const holder = sim.person(sword.holder);
    if (sword.member) {
      // 老了把刀交回去；受控角色自己决定。
      if (!sim.isPlayer(holder) && sim.age(holder) >= BLADE.retire) shelve(sim, index);
      return;
    }
    // 流落在外的刀，同省的刀手会来讨。
    if (!present(holder) || holder.captive !== null || !sim.chance('blade', BLADE.huntBP)) return;
    const hunter = sim.living.find((person) => members(sim.w).includes(person.id) && !sim.isPlayer(person) && person.loc === holder.loc && present(person) && fighterProblem(sim, person, 'hostile') === null);
    if (hunter === undefined || fighterProblem(sim, holder, 'hostile') !== null) return;
    sim.emit('blade_hunt', [hunter.id, holder.id], { blade: SWORDS[index].name }, weight(sim, holder));
    runCombat(sim, { mode: 'hostile', objective: 'defeat', sides: [[hunter.id], [holder.id]], orders: sim.isPlayer(holder) ? { [holder.id]: sim.w.player.orders } : {} }, power);
  });
  if (state.disbanded !== undefined) return;
  const seated = members(sim.w).length;
  if (seated > 1) delete state.lonely;
  else {
    state.lonely = clamp((state.lonely ?? 0) + 1, 0, BLADE.lonely);
    if (state.lonely >= BLADE.lonely) disband(sim);
  }
}

/** 世界开局与旧存档升级：名刀众立在一个大国（两国版图上随机一国），七席尽量配齐。 */
export function initBlades(world: World, roll: (bound: number) => number): void {
  const nations = [...world.nations].sort((a, b) => (a.id < b.id ? -1 : 1));
  const great = fiveMap(world) ? [...nations].sort((a, b) => b.members.length - a.members.length).slice(0, 5) : nations;
  if (great.length === 0) return;
  const nation = great[roll(great.length)].id;
  const spared = new Set([...(world.player.id === null ? [] : [world.player.id]), ...world.player.former, ...world.rogues.map((item) => item.person)]);
  const age = (person: Person): number => world.month - person.born;
  const pool = world.people.filter((person) => person.died === null && person.nation === nation && person.ninja >= BLADE.ninja && !spared.has(person.id) && person.id !== world.nations.find((item) => item.id === nation)?.ruler
    && age(person) >= BLADE.age && age(person) < BLADE.retire).sort(byMight);
  world.blades = { nation, swords: SWORDS.map((_, index) => (pool[index] === undefined ? { holder: null, member: false } : { holder: pool[index].id, member: true })) };
}
