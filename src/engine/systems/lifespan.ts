/**
 * 寿命与衰老：每个人有天生的寿元，经历会增减；快到头时身体走下坡。见 docs/LIFESPAN.md。
 * 寿元按月记。
 */
import { chakraMax, geneCap } from './chakra';
import { energyCap, present, vitalityCap, type Sim } from '../sim';
import type { LifeCause, Lifespan, Person, World } from '../types';
import { clamp } from '../util';
import { adjust, held } from './supply';

export const LIFE = {
  /** 天生寿元：中位、上下限、各人的随机浮动。 */
  mid: 900, least: 720, most: 1104, noise: 90,
  /** 体质：力量、敏捷、专注三项上限的平均，每高出这么多点多活一个月。 */
  bodyMid: 5200, bodyStep: 25,
  /** 折损再多也不会短过这个。 */
  floor: 480,
  /** 旧存档、开局的长者与自定角色：至少还能活这么久，再加一段随机。 */
  grace: 72, graceSpread: 96,
  /** 离寿终不到这么久开始衰退。 */
  waning: 60,
  /** 按伤的轻重、毒的轻重折多少月。 */
  wound: [0, 0, 6, 18], poison: [0, 0, 6, 18], scar: 12, fever: 6,
  forbiddenPath: 60, forbiddenPact: 36, backlash: 24,
  /** 养生、药材补回来的总和上限。 */
  careMost: 96,
  /** 延寿禁术添的总和上限。 */
  stolenMost: 240,
  /** 满这么大，休息才算养生；每休满这么多个月补一个月。 */
  careAge: 480, restPer: 3,
  nourishMonths: 12, nourishFee: 20, nourishEvery: 12,
} as const;

/** 能拿来调养的珍贵药材。 */
export const TONICS = ['jade', 'wood'] as const;
export type Tonic = (typeof TONICS)[number];

/** 天生寿元：父母、体质与运气。parents 是父母的天生寿元。 */
export function bornSpan(roll: (bound: number) => number, parents: readonly number[], person: Pick<Person, 'genes'>): number {
  const inherited = parents.length === 0 ? 0 : Math.trunc((parents.reduce((a, b) => a + b, 0) / parents.length - LIFE.mid) / 2);
  const body = (geneCap(person as Person, 'str') + geneCap(person as Person, 'agi') + geneCap(person as Person, 'foc')) / 3;
  return clamp(LIFE.mid + inherited + Math.trunc((body - LIFE.bodyMid) / LIFE.bodyStep) + roll(2 * LIFE.noise + 1) - LIFE.noise, LIFE.least, LIFE.most);
}

/** 建立时已经上了年纪的人，不让他一出场就到头。 */
export const graced = (roll: (bound: number) => number, born: number, age: number): number =>
  age + LIFE.grace > born ? age + LIFE.grace + roll(LIFE.graceSpread) : born;

export const lostMonths = (span: Lifespan): number => (span.wounds ?? 0) + (span.poison ?? 0) + (span.illness ?? 0) + (span.forbidden ?? 0);

/** 这个人的寿元（月），不算沙盒倍率。 */
export const spanOf = (person: Person): number => Math.max(LIFE.floor, person.span.born - lostMonths(person.span) + (person.span.care ?? 0) + (person.span.stolen ?? 0));

/** 预计寿命（月）。 */
export const expectedSpan = (world: World, person: Person): number => Math.floor((spanOf(person) * world.settings.lifespanBP) / 10000);

/** 离寿终的远近定衰退（0 到 100），上限随之降低。 */
export function settleWaning(sim: Sim, person: Person): void {
  const left = expectedSpan(sim.w, person) - sim.age(person);
  const waning = left >= LIFE.waning ? 0 : Math.min(100, Math.ceil(((LIFE.waning - left) * 100) / LIFE.waning));
  const before = person.waning ?? 0;
  if (waning === before) return;
  if (waning === 0) delete person.waning;
  else person.waning = waning;
  person.vitality = Math.min(person.vitality, vitalityCap(person));
  person.energy = Math.min(person.energy, energyCap(person));
  person.chakra = Math.min(person.chakra, chakraMax(person));
  if (before === 0 && sim.isPlayer(person)) sim.emit('waning', [person.id], {}, 3);
}

function note(sim: Sim, person: Person, cause: LifeCause, months: number): void {
  if (sim.isPlayer(person)) sim.emit('lifespan_changed', [person.id], { cause, months }, 2);
  settleWaning(sim, person);
}

/** 折寿。 */
export function shorten(sim: Sim, person: Person, cause: 'wounds' | 'poison' | 'illness' | 'forbidden', months: number): void {
  if (months <= 0 || person.died !== null) return;
  person.span[cause] = (person.span[cause] ?? 0) + months;
  note(sim, person, cause, -months);
}

/** 医治把某一类折损补回一些，最多补到没有折损。 */
export function restore(sim: Sim, person: Person, cause: 'wounds' | 'poison' | 'illness' | 'forbidden', months: number): void {
  const back = Math.min(months, person.span[cause] ?? 0);
  if (back <= 0) return;
  person.span[cause]! -= back;
  if (person.span[cause] === 0) delete person.span[cause];
  note(sim, person, cause, back);
}

/** 养生与药材添寿，有总上限。 */
export function nurture(sim: Sim, person: Person, months: number, quiet = false): void {
  const add = Math.min(months, LIFE.careMost - (person.span.care ?? 0));
  if (add <= 0) return;
  person.span.care = (person.span.care ?? 0) + add;
  if (quiet) settleWaning(sim, person);
  else note(sim, person, 'care', add);
}

/** 延寿禁术添寿：不占调养的上限，自己另有上限。 */
export function steal(sim: Sim, person: Person, months: number): number {
  const add = Math.min(months, LIFE.stolenMost - (person.span.stolen ?? 0));
  if (add <= 0) return 0;
  person.span.stolen = (person.span.stolen ?? 0) + add;
  note(sim, person, 'forbidden', add);
  return add;
}

export function nourishProblem(sim: Sim, actor: Person, good: Tonic): string | null {
  if (!TONICS.includes(good)) return 'INVALID_VALUE';
  if (!present(actor)) return 'CHARACTER_BUSY';
  if (sim.age(actor) < LIFE.careAge) return 'NOURISH_TOO_YOUNG';
  if ((actor.span.care ?? 0) >= LIFE.careMost) return 'NOURISH_FULL';
  if (actor.span.nourished !== undefined && sim.w.month - actor.span.nourished < LIFE.nourishEvery) return 'NOURISH_TOO_SOON';
  if (held(actor, good) < 1) return 'GOODS_NOT_HELD';
  if (sim.mainSettlement(actor.loc) === undefined) return 'GEAR_NO_SHOP';
  return actor.coins < LIFE.nourishFee ? 'INSUFFICIENT_COINS' : null;
}

/** 用一份珍贵药材配补方。钱付给当地。 */
export function nourish(sim: Sim, actor: Person, good: Tonic): void {
  actor.coins -= LIFE.nourishFee;
  sim.mainSettlement(actor.loc)!.stock.coins += LIFE.nourishFee;
  adjust(actor, good, -1);
  actor.span.nourished = sim.w.month;
  nurture(sim, actor, LIFE.nourishMonths);
}
