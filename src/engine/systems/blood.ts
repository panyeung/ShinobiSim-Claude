/**
 * 血继：藏在血里的合成属性。两种不相克的属性合成一种，只有带血继、两种属性都有、又觉醒了的人使得出来。见 docs/BLOOD.md。
 */
import { fiveMap, SIGNATURES } from '../realm';
import type { TechniqueDef } from '../content';
import { BLOODS, type Blood, type Nature, type Person } from '../types';
import type { Sim } from '../sim';
import { bodyReady } from './grade';

export const BLOOD: Record<Blood, { name: string; natures: readonly [Nature, Nature]; omen: string }> = {
  frost: { name: '霜', natures: ['water', 'wind'], omen: '呼出的气在掌心结了一层白' },
  magma: { name: '熔', natures: ['fire', 'earth'], omen: '踩过的石头半天都烫着' },
  rain: { name: '霖', natures: ['thunder', 'water'], omen: '指尖的水珠带着细细的麻意' },
  bolt: { name: '霆', natures: ['fire', 'thunder'], omen: '掌中的火苗噼啪跳出电光' },
  sand: { name: '砂', natures: ['wind', 'earth'], omen: '身边的尘土自己打起了旋' },
};

/** 各样机会与门槛。 */
export const BLOOD_RATE = {
  /** 双亲一方、双方带血继时子女承继的百分比。 */
  one: 45, both: 75,
  /** 承继的人生来两种属性齐备的百分比。 */
  pair: 70,
  /** 天生两属性恰好能合的人自生新血脉的百分比。 */
  spontaneous: 3,
  /** 觉醒要到的年纪（月）与忍术经验。 */
  age: 168, ninjutsu: 400,
  /** 修习一个月、重伤下生还一次觉醒的机会（万分之）。重伤远比不上多练几个月划算。 */
  training: 35, brink: 180,
} as const;
/** 觉醒者修习忍术时自悟血继招式的机会（万分之）。 */
export const BLOOD_INSIGHT = { A: 400, S: 100 } as const;
/** 血继招式多耗的查克拉（百分数）。 */
export const BLOOD_COST = 130;

export const pairOf = (natures: readonly Nature[]): Blood | null =>
  BLOODS.find((id) => BLOOD[id].natures.every((nature) => natures.includes(nature))) ?? null;
export const complete = (person: Pick<Person, 'blood' | 'natures'>): boolean =>
  person.blood !== null && BLOOD[person.blood].natures.every((nature) => person.natures.includes(nature));

/** 出生时：承继双亲的血继，或极少数人自生一脉。随机数单开一流，不影响别处。 */
export function bornBlood(sim: Sim, person: Person, parents: readonly Person[]): void {
  const roll = (bound: number): number => sim.int('blood', bound);
  const lines = parents.map((parent) => (parent.graft === undefined ? parent.blood : null)).filter((line): line is Blood => line !== null);
  if (lines.length > 0) {
    if (roll(100) >= (lines.length > 1 ? BLOOD_RATE.both : BLOOD_RATE.one)) return;
    person.blood = lines[lines.length > 1 ? roll(2) : 0];
    if (roll(100) < BLOOD_RATE.pair) person.natures = [...BLOOD[person.blood].natures];
    return;
  }
  const fit = pairOf(person.natures);
  if (fit !== null && roll(100) < BLOOD_RATE.spontaneous) person.blood = fit;
}

/** 条件齐了的人按机会觉醒。 */
export function tryAwaken(sim: Sim, person: Person, chance: number): void {
  if (person.fused !== null || !complete(person) || sim.age(person) < BLOOD_RATE.age || person.skills.ninjutsu < BLOOD_RATE.ninjutsu) return;
  if (!sim.chance('blood', chance)) return;
  awaken(sim, person);
}

export function awaken(sim: Sim, person: Person): void {
  person.fused = sim.w.month;
  sim.emit('blood_awakened', [person.id], { blood: person.blood! }, sim.isPlayer(person) ? 3 : 2);
  for (const technique of sim.c.techniques) {
    if (technique.blood !== person.blood || person.techniques.includes(technique.id) || technique.minXp > person.skills[technique.skill] || !bodyReady(person, technique)) continue;
    person.techniques.push(technique.id);
    sim.emit('technique_learned', [person.id], { technique: technique.id, from: null }, sim.isPlayer(person) ? 2 : 1);
    return;
  }
}

/** 这个人自己察觉到哪一步：0 无事，1 长辈提过，2 修行时有异样，3 只差临门一脚。 */
export function omenStage(person: Person, age: number): number {
  if (person.blood === null || age < 96) return 0;
  if (person.skills.ninjutsu < 150) return 1;
  return complete(person) && person.skills.ninjutsu >= BLOOD_RATE.ninjutsu ? 3 : 2;
}

/** 每月：受控角色与子女的征兆，以及血脉断绝。 */
export function bloodMonth(sim: Sim): void {
  const { id } = sim.w.player;
  if (id !== null) {
    for (const person of sim.living) {
      if (person.id !== id && !person.parents.includes(id)) continue;
      const stage = omenStage(person, sim.age(person));
      if (stage <= person.omen || person.fused !== null) continue;
      person.omen = stage;
      sim.emit('blood_omen', [person.id], { blood: person.blood!, stage }, 2);
    }
  }
  const alive = new Set(sim.living.map((person) => person.blood));
  for (const blood of sim.w.bloods) if (!alive.has(blood)) sim.emit('blood_lost', [], { blood }, 2);
  sim.w.bloods = BLOODS.filter((blood) => alive.has(blood));
}

/** 开局：两个家族各有一支带血继。第一支的长子辈已经觉醒。 */
export function foundBloods(sim: Sim): void {
  const roll = (bound: number): number => sim.int('blood', bound);
  const clans = sim.w.clans.filter((clan) => clan.leader !== null);
  const lines: Blood[] = [...BLOODS];
  // 五大国版图上血继是国家的招牌，定在各国国都那一族；两国版图抽两个家族。
  const fixed = fiveMap(sim.w) ? SIGNATURES.flatMap((item) => sim.w.clans.filter((clan) => clan.id === item.clan && clan.leader !== null).map((clan) => [clan, item.blood] as const)) : null;
  for (let house = 0; house < (fixed?.length ?? 2) && (fixed !== null || clans.length > 0); house += 1) {
    const [clan, blood] = fixed?.[house] ?? [clans.splice(roll(clans.length), 1)[0], lines.splice(roll(lines.length), 1)[0]];
    const elder = sim.person(clan.leader!);
    const kids = (id: number): Person[] => sim.w.people.filter((person) => person.parents.includes(id));
    const adults = kids(elder.id);
    if (adults.length === 0) continue;
    // 一整个家族的事：长辈带着，三支里有一支一定带，别的支和孙辈按承继的机会。
    const main = adults[roll(adults.length)];
    elder.blood = blood;
    for (const adult of adults) {
      if (adult !== main && roll(100) >= BLOOD_RATE.one) continue;
      adult.blood = blood;
      kids(adult.id).forEach((child, index) => {
        if ((adult !== main || index > 0) && roll(100) >= BLOOD_RATE.one) return;
        child.blood = blood;
        if ((adult === main && index === 0) || roll(100) < BLOOD_RATE.pair) child.natures = [...BLOOD[blood].natures];
      });
    }
    main.natures = [...BLOOD[blood].natures];
    if (house > 0 && fixed === null) continue;
    main.skills.ninjutsu = Math.max(main.skills.ninjutsu, 900);
    main.fused = 0;
  }
  sim.w.bloods = BLOODS.filter((blood) => sim.w.people.some((person) => person.blood === blood));
}

/** 看的人知不知道此人带着哪一种血继：当众使过招、自家人、同族，或信任够深的伴侣。 */
export function bloodKnown(sim: Sim, viewer: Person | null, person: Person): boolean {
  if (person.blood === null) return false;
  if (viewer === null || person.unveiled) return true;
  if (viewer.id === person.id) return person.fused !== null || omenStage(person, sim.age(person)) >= 2;
  if (viewer.parents.includes(person.id) || person.parents.includes(viewer.id) || viewer.parents.some((id) => person.parents.includes(id))) return true;
  if (viewer.clan !== null && viewer.clan === person.clan) return true;
  return sim.w.couples.some((couple) => (couple.a === viewer.id && couple.b === person.id) || (couple.b === viewer.id && couple.a === person.id))
    && sim.relation(person.id, viewer.id).trust >= SPOUSE_TRUST;
}
const SPOUSE_TRUST = 4500;

/** 血继招式的地利与相克：两种属性任一占到就算。 */
export function bloodDamage(technique: Pick<TechniqueDef, 'blood'>, place: Nature | null, hostileTo: (place: Nature | null, nature: Nature) => boolean, beats: Record<Nature, Nature>, rate: { home: number; hostile: number; counter: number }, defender?: Pick<Person, 'natures'>): number {
  const parts = BLOOD[technique.blood!].natures;
  const other = defender?.natures[0];
  let out = 100;
  if (parts.some((nature) => nature === place)) out += rate.home;
  if (parts.some((nature) => hostileTo(place, nature))) out += rate.hostile;
  if (other !== undefined && parts.some((nature) => beats[nature] === other)) out += rate.counter;
  if (other !== undefined && parts.some((nature) => beats[other] === nature)) out -= rate.counter;
  return out;
}
