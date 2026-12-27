/**
 * 情报与底牌：打探对手的底细；没在人前使过的厉害招头一次亮出来更狠。规则见 docs/DUEL.md。
 * 只在受控角色在场的打斗里起作用。
 */
import type { Dossier, Person } from '../types';
import type { Sim } from '../sim';
import { effective } from '../sim';
import { clamp } from '../util';
import type { TechniqueDef } from '../content';
import { needsTeacher } from './grade';

export const INTEL = {
  price: 2,
  /** 打探成算的底数与上下限。 */
  base: 6000, least: 3000, most: 9000,
  /** 打探落空时被对方察觉的几率与记下的仇怨。 */
  noticeBP: 3000, grudge: 300,
  /** 摸清底细以后：看起手更准，自己出手更准。 */
  sight: 2000, hit: 500,
  /** 底牌头一次亮出来：命中与伤害（百分数）。 */
  trumpHit: 1200, trumpDamage: 115,
  /** 一份底细多少个月以后算旧了。 */
  stale: 12,
};

/** 要名师才教得会的招，没在人前使过就是一张底牌。 */
export const isTrump = (person: Person, technique: TechniqueDef): boolean =>
  person.techniques.includes(technique.id) && needsTeacher(technique) && person.shown?.includes(technique.id) !== true;
export function reveal(person: Person, technique: string): void {
  if (person.shown?.includes(technique) !== true) (person.shown ??= []).push(technique);
}

export const dossierOf = (sim: Sim, person: number): Dossier | undefined => sim.w.player.dossiers?.find((item) => item.person === person);
/** 打探来的、还不算旧的全份底细。 */
export const scouted = (sim: Sim, person: number): boolean => {
  const found = dossierOf(sim, person);
  return found?.full === true && sim.w.month - found.month < INTEL.stale;
};

/** 记下见识过的招；full 为打探来的全份。 */
export function record(sim: Sim, person: number, arts: readonly string[], full = false): void {
  const list = (sim.w.player.dossiers ??= []);
  let found = list.find((item) => item.person === person);
  if (found === undefined) list.push(found = { person, month: sim.w.month, arts: [] });
  found.arts = [...new Set([...found.arts, ...arts])].sort();
  if (full) {
    found.full = true;
    found.month = sim.w.month;
  }
  // 只留最近的一百份。
  if (list.length > 100) list.shift();
}

export const scoutOdds = (actor: Person, target: Person): number =>
  clamp(INTEL.base + Math.floor((effective(actor, 'foc') - effective(target, 'foc')) / 2), INTEL.least, INTEL.most);

export function scoutProblem(sim: Sim, actor: Person, target: Person | null): string | null {
  if (target === null || target.id === actor.id) return 'PARTNER_UNAVAILABLE';
  if (actor.coins < INTEL.price) return 'INSUFFICIENT_COINS';
  return sim.acted(`scout/${target.id}`) ? 'ALREADY_ACTED' : null;
}

export function scout(sim: Sim, actor: Person, target: Person): void {
  sim.markActed(`scout/${target.id}`);
  // 打点的钱落进当地镇库。
  const town = sim.w.settlements.find((item) => item.province === actor.loc) ?? sim.w.settlements[0];
  actor.coins -= INTEL.price;
  town.stock.coins += INTEL.price;
  const done = sim.chance('intel', scoutOdds(actor, target));
  if (done) record(sim, target.id, target.techniques, true);
  const noticed = !done && sim.chance('intel', INTEL.noticeBP);
  if (noticed) sim.relate(target.id, actor.id, { rivalry: INTEL.grudge, trust: -INTEL.grudge });
  sim.emit('scouted', [actor.id, target.id], { done, noticed }, 2);
}
