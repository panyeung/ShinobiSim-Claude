/**
 * 亲自打：受控角色逐回合指挥，对手先露出起手征兆。规则见 docs/DUEL.md。
 * 只有亲自打的那一场才走这里的规则，照章法自动打的结果与从前一字不差。
 */
import type { DuelChoice, DuelMove, Nature, Person } from '../types';
import type { TechniqueDef } from '../content';
import { effective, type Sim } from '../sim';
import { clamp } from '../util';
import type { Scene } from './field';

/** 闪避耗的体力，以及对三种来招减掉的命中。 */
export const DODGE = { energy: 40, burst: 3500, melee: 1500, illusion: 500 };
/** 格挡近身招式在平常的减伤之外再多减的伤害。 */
export const PARRY = 75;

/** 招式的路数：大招（忍术、起爆类忍具）、近身（体术、兵器）、幻术。 */
export type Kind = 'burst' | 'melee' | 'illusion';
export const kindOf = (technique: Pick<TechniqueDef, 'id' | 'skill'>): Kind =>
  technique.id === 'tag' || technique.id === 'blast' || technique.skill === 'ninjutsu' ? 'burst' : technique.skill === 'genjutsu' ? 'illusion' : 'melee';

/** 对手这一回合打算做什么。 */
export type IntentMove = DuelMove | 'combo';
export interface Intent { move: IntentMove; target: number | null; technique: string | null }

/** 看清几分：3 连招式带目标，2 看出路数与属性，1 只是个大概，可能看错。 */
export interface Telegraph { id: number; clarity: 1 | 2 | 3; move: IntentMove | null; kind: Kind | null; nature: Nature | null; technique: string | null; target: number | null }

/** 感知靠专注和历练，对手的专注和幻术用来掩饰。返回看清起手的成算（万分比）。 */
export function insight(watcher: Person, foe: Person): number {
  const eye = effective(watcher, 'foc') + Math.min(3000, watcher.deeds * 100);
  const veil = effective(foe, 'foc') + Math.min(2000, Math.floor(foe.skills.genjutsu * 2));
  return clamp(5500 + Math.floor((eye - veil) / 2), 1000, 9500);
}

const GUESSES: readonly Kind[] = ['burst', 'melee', 'illusion'];
/** sharper 是打探过底细添的眼力；unknown 表示对方要使的是没见过的底牌，认不出招名和属性。 */
export function telegraph(sim: Sim, watcher: Person, foe: Person, intent: Intent, kind: Kind | null, nature: Nature | null, sharper = 0, unknown = false): Telegraph {
  const sight = Math.min(9500, insight(watcher, foe) + sharper);
  const roll = sim.int('telegraph', 10000);
  if (roll < sight && !unknown) return { id: foe.id, clarity: 3, move: intent.move, kind, nature, technique: intent.technique, target: intent.target };
  if (roll < sight + 2500) return { id: foe.id, clarity: 2, move: intent.move, kind, nature: unknown ? null : nature, technique: null, target: intent.target };
  // 看不太清：多半还是对的，也可能被虚招骗过。
  const fooled = sim.int('telegraph', 100) < 40;
  const attacking = intent.move === 'strike' || intent.move === 'tool' || intent.move === 'combo';
  return { id: foe.id, clarity: 1, move: fooled ? (attacking ? 'guard' : 'strike') : intent.move, kind: fooled ? (attacking ? null : GUESSES[sim.int('telegraph', 3)]) : kind, nature: null, technique: null, target: null };
}

export interface DuelFighter { id: number; /** 通灵兽或傀儡：名字、满血和主人。 */ beast?: { name: string; max: number; owner: number }; side: 0 | 1; state: 'up' | 'down' | 'captured' | 'dead' | 'gone'; vitality: number; energy: number; chakra: number; /** 与受控角色的距离。 */ gap: number | null; exposed: boolean; guard: boolean }
/** 一个能选的动作。targets 为空表示不用挑目标。底牌看本回合的局面，存档里的角色还停在开打前。 */
export interface DuelOption { move: DuelMove; technique: string | null; targets: number[]; trump?: boolean }
export interface DuelLine { round: number; actor: number; action: string; target: number | null; technique: string | null; damage: number | null }

export interface DuelView {
  mode: 'sparring' | 'hostile';
  place: 'field' | 'war' | 'exam';
  /** 找上门的架是怎么起的。 */
  cause: 'ambush' | 'mission' | null;
  province: string;
  /** 此地此月的地形与天时。 */
  scene: Scene;
  round: number;
  hero: number;
  fighters: DuelFighter[];
  telegraphs: Telegraph[];
  options: DuelOption[];
  log: DuelLine[];
  combos: [string, number[]][];
  /** 这一场里头一次停下：开打前选亲自打还是照章法。 */
  opening: boolean;
}

/** 引擎走到该受控角色出手、而指令还没给时抛出。调用方丢掉这份草稿，问过玩家再从头重放。 */
export class NeedChoice extends Error {
  constructor(readonly view: DuelView) {
    super('DUEL_CHOICE');
  }
}

/** 重放用的指令序列，挂在 Sim 上。 */
export interface DuelScript { choices: readonly DuelChoice[]; used: number }
