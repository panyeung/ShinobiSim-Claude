import { priced } from './prices';
import type { TechniqueDef } from '../content';
import { inRealm, type Sim } from '../sim';
import type { Person } from '../types';
import { clamp } from '../util';
import { controlShort } from './chakra';
import { CUSTOMS, nationAt } from './customs';
import { partnerOf } from './family';
import { bodyReady, gradeOf, GRADES } from './grade';
import { releaseCaptive } from './health';

/** 俘虏能做的事，以及俘虏自己能做的事。钱币只在人和人之间转移。 */

/** 不满十六岁的俘虏只能放走。 */
const GROWN = 192;
/** 索赎过的人，这么多个月内不能再索赎。 */
export const RANSOM_AGAIN = 36;
/** 低头认输要先被关满这么久。 */
export const YIELD_AFTER = 1;
/** 看守对你的怨怼到这个数，低头也没有用。 */
export const YIELD_GRUDGE = 5000;
export const YIELD_RENOWN = 60;
/** 认识到这个地步的人，可以替对方出钱赎身。 */
const FRIEND = 2000;

/** 赎身的价钱：名声和修为越高越贵。 */
export function ransomPrice(sim: Sim, person: Person): number {
  const skill = person.skills.ninjutsu + person.skills.taijutsu + person.skills.genjutsu;
  const base = clamp(3 + Math.floor(Math.max(0, person.renown) / 100) + Math.floor(skill / 500), 3, 30);
  // 按看守所在那一国的规矩。
  const holder = person.captive === null ? undefined : nationAt(sim, sim.person(person.captive.by).loc);
  // 打仗、忍者稀缺的地方，人的身价也高。
  const asked = priced(sim, sim.mainSettlement(person.loc), 'labor', base);
  return holder === undefined ? asked : Math.max(1, Math.floor((asked * CUSTOMS.ransomRate[holder.customs.captives]) / 100));
}

const kinOf = (sim: Sim, person: Person): number[] => {
  const partner = partnerOf(sim, person.id);
  const children = sim.living.filter((other) => other.parents.includes(person.id) || other.guardians.includes(person.id)).map((other) => other.id);
  return [...new Set([...(partner === null ? [] : [partner]), ...person.parents, ...person.guardians, ...children])];
};

/** 能替这个人凑钱的人：自己，然后是在世而自由的伴侣、父母与子女。 */
const backers = (sim: Sim, person: Person, except: number | null): Person[] =>
  [person, ...kinOf(sim, person).map((id) => sim.person(id)).filter((kin) => kin.died === null && kin.captive === null)].filter((item) => item.id !== except);

export const fundsFor = (sim: Sim, person: Person, except: number | null): number => backers(sim, person, except).reduce((sum, item) => sum + item.coins, 0);

/** 按顺序从各人身上凑钱交给 payee，返回出过钱的人。 */
function pay(payers: Person[], payee: Person, price: number): Person[] {
  let owed = price;
  const paid: Person[] = [];
  for (const payer of payers) {
    const part = Math.min(owed, payer.coins);
    if (part === 0) continue;
    payer.coins -= part;
    payee.coins += part;
    owed -= part;
    paid.push(payer);
  }
  return paid;
}

const friendOrKin = (sim: Sim, actor: Person, other: Person): boolean =>
  kinOf(sim, actor).includes(other.id) || sim.relation(actor.id, other.id).trust >= FRIEND;

/**
 * 出钱放人。看守自己开口时是索赎，对方和家里人出钱；
 * 第三个人开口时是赎人，开口的人付给看守。
 */
export function ransomProblem(sim: Sim, actor: Person, captive: Person): string | null {
  if (captive.captive === null) return 'NOT_CAPTIVE';
  const price = ransomPrice(sim, captive);
  if (captive.captive.by !== actor.id) {
    if (!friendOrKin(sim, actor, captive)) return 'NOT_CLOSE';
    return actor.coins < price ? 'INSUFFICIENT_COINS' : null;
  }
  if (sim.age(captive) < GROWN) return 'CAPTIVE_TOO_YOUNG';
  if (captive.ransomed !== undefined && sim.w.month - captive.ransomed < RANSOM_AGAIN) return 'RANSOMED_LATELY';
  return fundsFor(sim, captive, actor.id) < price ? 'RANSOM_UNAFFORDABLE' : null;
}

export function ransom(sim: Sim, actor: Person, captive: Person): void {
  const price = ransomPrice(sim, captive);
  const holder = sim.person(captive.captive!.by);
  if (holder.id === actor.id) {
    pay(backers(sim, captive, actor.id), actor, price);
    captive.ransomed = sim.w.month;
    sim.emit('ransom_paid', [captive.id, actor.id], { coins: price }, 2);
    releaseCaptive(sim, captive, 'ransomed');
    sim.relate(captive.id, actor.id, { rivalry: 500 });
    return;
  }
  pay([actor], holder, price);
  sim.emit('ransom_paid', [captive.id, holder.id, actor.id], { coins: price }, 2);
  releaseCaptive(sim, captive, 'redeemed');
  sim.relate(captive.id, actor.id, { trust: 1500, affection: 500, obligation: 2000 });
}

export function buyFreedomProblem(sim: Sim, actor: Person): string | null {
  if (actor.captive === null) return 'NOT_CAPTIVE';
  return fundsFor(sim, actor, actor.captive.by) < ransomPrice(sim, actor) ? 'RANSOM_UNAFFORDABLE' : null;
}

export function buyFreedom(sim: Sim, actor: Person): void {
  const holder = sim.person(actor.captive!.by);
  const price = ransomPrice(sim, actor);
  for (const payer of pay(backers(sim, actor, holder.id), holder, price)) if (payer.id !== actor.id) sim.relate(actor.id, payer.id, { obligation: 500, trust: 300 });
  sim.emit('ransom_paid', [actor.id, holder.id], { coins: price }, 2);
  releaseCaptive(sim, actor, 'ransomed');
}

export function yieldProblem(sim: Sim, actor: Person): string | null {
  if (actor.captive === null) return 'NOT_CAPTIVE';
  if (sim.w.month - actor.captive.since < YIELD_AFTER) return 'YIELD_TOO_SOON';
  return sim.relation(actor.captive.by, actor.id).rivalry >= YIELD_GRUDGE ? 'GRUDGE_TOO_DEEP' : null;
}

export function yieldTo(sim: Sim, actor: Person): void {
  const by = actor.captive!.by;
  releaseCaptive(sim, actor, 'yielded');
  sim.fame(actor, -YIELD_RENOWN);
  sim.strain(actor, 100);
  sim.relate(actor.id, by, { obligation: 2000, fear: 1000 });
  sim.relate(by, actor.id, { rivalry: -500 });
}

/** 自己手里的成年俘虏。 */
function held(sim: Sim, actor: Person, captive: Person): string | null {
  if (captive.captive === null || captive.captive.by !== actor.id) return 'NOT_CAPTIVE';
  return sim.age(captive) < GROWN ? 'CAPTIVE_TOO_YOUNG' : null;
}

export function persuadeChance(sim: Sim, actor: Person, captive: Person): number {
  const bond = sim.relation(captive.id, actor.id);
  return clamp(3500 + actor.renown * 4 + Math.floor((actor.temper.empathy - 5000) / 4) + Math.floor((bond.trust - bond.rivalry) / 4), 500, 8500);
}

export function persuadeProblem(sim: Sim, actor: Person, captive: Person): string | null {
  return held(sim, actor, captive) ?? (captive.captive!.asked === sim.w.month ? 'ALREADY_ACTED' : null);
}

export function persuade(sim: Sim, actor: Person, captive: Person): void {
  const chance = persuadeChance(sim, actor, captive);
  captive.captive!.asked = sim.w.month;
  if (!sim.chance('persuade', chance)) {
    sim.emit('persuade_failed', [captive.id, actor.id], { chance }, 2);
    return;
  }
  releaseCaptive(sim, captive, 'persuaded');
  sim.relate(captive.id, actor.id, { trust: 2500, obligation: 1500, affection: 500, rivalry: -3000 });
  sim.shape(actor, { empathy: 100 });
}

/** 换身能换到的招式：最高到 B 级，不含秘传，学的人自己要够修为和查克拉控制。 */
export const barterable = (sim: Sim, actor: Person, captive: Person): TechniqueDef[] =>
  sim.c.techniques.filter((item) => item.clan === null && GRADES.indexOf(gradeOf(item)) <= GRADES.indexOf('B')
    && captive.techniques.includes(item.id) && !actor.techniques.includes(item.id)
    && item.minXp <= actor.skills[item.skill] && controlShort(actor, item) === 0 && bodyReady(actor, item));

export function barterProblem(sim: Sim, actor: Person, captive: Person, technique: string): string | null {
  return held(sim, actor, captive) ?? (captive.bartered === true ? 'ALREADY_BARTERED'
    : barterable(sim, actor, captive).some((item) => item.id === technique) ? null : 'TECHNIQUE_NOT_TEACHABLE');
}

export function barter(sim: Sim, actor: Person, captive: Person, technique: string): void {
  captive.bartered = true;
  actor.techniques.push(technique);
  sim.emit('technique_learned', [actor.id, captive.id], { technique, from: captive.id }, 2);
  releaseCaptive(sim, captive, 'bartered');
}

/** 俘虏跟着看守走。看守进了灵界带不走人，当场放掉。 */
export function escort(sim: Sim, captor: Person | null = null): void {
  for (const person of sim.living) {
    if (person.captive === null || (captor !== null && person.captive.by !== captor.id)) continue;
    const holder = sim.person(person.captive.by);
    if (inRealm(holder)) releaseCaptive(sim, person, 'captor_left');
    else person.loc = holder.loc;
  }
}
