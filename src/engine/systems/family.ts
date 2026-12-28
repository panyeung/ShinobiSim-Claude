import { emptyArms, emptyGear } from './gear';
import { bornEye } from './eyes';
import { birthNation } from './nationality';
import { bornSpan, graced } from './lifespan';
import { ATTRS, AXES, SKILLS, type Attr, type Axis, type ChakraTrait, type Person, type Skill } from '../types';
import { GIVEN_NAMES, OTHER_SURNAMES } from '../content';
import { MARRIAGE_AGE, present, scaleOf, type Sim } from '../sim';
import { clamp } from '../util';
import { occasion } from './life';
import { BIRTH_SHARE, chakraMax, settleChakra } from './chakra';
import { capValue, geneCap, gradeOfCap, newbornAttr, rollGrade, settleBody } from './talent';
import { ninjaRankFor, settleDeeds } from './ninja';
import { bornNatures, provinceNature } from './nature';
import { BLOOD, bornBlood } from './blood';

export const RELATION_START = {
  parent: { trust: 3000, affection: 4000, obligation: 1000 },
  child: { trust: 4000, affection: 5000 },
  sibling: { trust: 2000, affection: 2500 },
  spouse: { trust: 4000, affection: 5000 },
} as const;

export const zeroSkills = (): Record<Skill, number> => Object.fromEntries(SKILLS.map((skill) => [skill, 0])) as Record<Skill, number>;
export const zeroAxes = (): Record<Axis, number> => Object.fromEntries(AXES.map((axis) => [axis, 0])) as Record<Axis, number>;

export function newName(sim: Sim, surname: string): string {
  const used = new Set(sim.w.people.filter((person) => person.surname === surname).map((person) => person.name));
  const offset = sim.int('names', GIVEN_NAMES.length);
  for (let i = 0; i < GIVEN_NAMES.length; i += 1) {
    const given = GIVEN_NAMES[(offset + i) % GIVEN_NAMES.length];
    if (!used.has(surname + given)) return surname + given;
  }
  // 名字用尽后按世代编号，仍保证唯一。
  for (let n = 2; ; n += 1) {
    const name = `${surname}${GIVEN_NAMES[offset]}${n === 2 ? '二世' : `${n}世`}`;
    if (!used.has(name)) return name;
  }
}

function gene(sim: Sim, key: Attr | ChakraTrait, parents: Person[], stream = 'genes'): [number, number] {
  const roll = (bound: number): number => sim.int(stream, bound);
  const value = capValue(roll, rollGrade(roll, parents.map((parent) => gradeOfCap(geneCap(parent, key)))));
  return [value, value];
}

export interface PersonSpec {
  surname: string;
  born: number;
  loc: string;
  clan: string | null;
  parents: number[];
  guardians?: number[];
  name?: string;
}

/** 建立一名角色；基因来自父母，没有父母的槽位随机。 */
export function createPerson(sim: Sim, spec: PersonSpec): Person {
  const parents = [...spec.parents].sort((a, b) => a - b).map((id) => sim.person(id));
  const talent = Object.fromEntries(SKILLS.map((skill) => [skill, rollGrade((bound) => sim.int('talent', bound), parents.map((parent) => parent.talent[skill]))])) as Record<Skill, number>;
  const genes = { str: gene(sim, 'str', parents), agi: gene(sim, 'agi', parents), foc: gene(sim, 'foc', parents),
    volume: gene(sim, 'volume', parents, 'chakra'), control: gene(sim, 'control', parents, 'chakra') };
  const express = (pair: [number, number]): number => Math.floor((pair[0] + pair[1]) / 2);
  const temper = zeroAxes();
  for (const axis of AXES) {
    temper[axis] = parents.length === 0
      ? 2000 + sim.int('temper', 6001)
      : clamp(Math.floor((parents[0].temper[axis] + (parents[1] ?? parents[0]).temper[axis]) / 2) + sim.int('temper', 2001) - 1000, 0, 10000);
  }
  const lines = parents.map((parent) => parent.bloodline).filter((line): line is string => line !== null);
  const bloodline = lines.length === 0 ? null : lines.length === 2 && lines[0] === lines[1] ? lines[0] : sim.int('genes', 2) === 0 ? lines[0] : lines.length === 2 ? lines[1] : null;
  const person: Person = {
    id: sim.w.people.length, name: spec.name ?? newName(sim, spec.surname), surname: spec.surname, born: spec.born, died: null, cause: null,
    parents: parents.map((parent) => parent.id), guardians: spec.guardians ?? [], clan: spec.clan, nation: birthNation(sim, parents, spec.loc), branch: null, loc: spec.loc,
    talent, attr: Object.fromEntries(ATTRS.map((attr) => [attr, newbornAttr(express(genes[attr]))])) as Record<Attr, number>, genes, bloodline, ninja: 0, deeds: 0,
    volume: Math.floor((express(genes.volume) * BIRTH_SHARE) / 10000), control: Math.floor((express(genes.control) * BIRTH_SHARE) / 10000), chakra: 0,
    natures: [], blood: null, fused: null, omen: 0, unveiled: false, skills: zeroSkills(), lastTrained: Object.fromEntries(SKILLS.map((skill) => [skill, spec.born])) as Record<Skill, number>, techniques: ['t01', 't04', 't07'],
    vitality: 1000, energy: 1000, injuries: [], captive: null, escapeTried: null, freed: null,
    temper, temperDrift: zeroAxes(), stress: 0, stressHigh: 0, conditions: [], immuneUntil: spec.born, treated: null,
    beliefs: [], careers: [], taught: 0, coins: 0, gear: emptyGear(), arms: emptyArms(), activity: null, goal: null, memories: [], mingled: null, traits: [], willing: true, renown: 0, life: [],
    span: { born: 0 },
  };
  const roll = (bound: number): number => sim.int('lifespan', bound);
  person.span.born = graced(roll, bornSpan(roll, parents.map((parent) => parent.span.born), person), sim.w.month - spec.born);
  person.chakra = chakraMax(person);
  person.natures = bornNatures((bound) => sim.int('nature', bound), parents, provinceNature(sim.c, spec.loc));
  bornBlood(sim, person, parents);
  bornEye(sim, person, parents);
  sim.w.people.push(person);
  return person;
}

/** 三代以内（含监护关系）视为近亲。 */
export function closeKin(sim: Sim, a: Person, b: Person): boolean {
  const ancestors = (person: Person): Set<number> => {
    const found = new Set([person.id]);
    let layer = [person];
    for (let depth = 0; depth < 2; depth += 1) {
      layer = layer.flatMap((item) => [...item.parents, ...item.guardians].map((id) => sim.person(id)));
      for (const item of layer) found.add(item.id);
    }
    return found;
  };
  const left = ancestors(a);
  return [...ancestors(b)].some((id) => left.has(id));
}

export const partnerOf = (sim: Sim, id: number): number | null => {
  const couple = sim.w.couples.find((item) => item.a === id || item.b === id);
  return couple === undefined ? null : couple.a === id ? couple.b : couple.a;
};

export const childrenOf = (sim: Sim, id: number): Person[] => sim.w.people.filter((person) => person.parents.includes(id) || person.guardians.includes(id));

/** 结为伴侣要两边都达到的好感与信任。 */
export const PARTNER_NEEDS = { affection: 3000, trust: 2000 } as const;

export function partnershipProblem(sim: Sim, a: Person, b: Person): string | null {
  if (sim.age(a) < MARRIAGE_AGE || sim.age(b) < MARRIAGE_AGE) return 'PARTNERSHIP_AGE';
  if (!present(a) || !present(b) || a.loc !== b.loc || a.id === b.id) return 'CHARACTER_UNAVAILABLE';
  if (partnerOf(sim, a.id) !== null || partnerOf(sim, b.id) !== null) return 'ALREADY_PARTNERED';
  if (closeKin(sim, a, b)) return 'PARTNERSHIP_KINSHIP';
  const [ab, ba] = [sim.relation(a.id, b.id), sim.relation(b.id, a.id)];
  const { affection, trust } = PARTNER_NEEDS;
  if (ab.affection < affection || ba.affection < affection || ab.trust < trust || ba.trust < trust) return 'PARTNERSHIP_DECLINED';
  return null;
}

export function formCouple(sim: Sim, a: Person, b: Person): void {
  const [first, second] = a.id < b.id ? [a, b] : [b, a];
  sim.w.couples.push({ a: first.id, b: second.id, since: sim.w.month, lastBirth: null, due: null });
  // 没有家族的一方随伴侣入族。
  if (first.clan === null) [first.clan, first.branch] = [second.clan, second.branch];
  else if (second.clan === null) [second.clan, second.branch] = [first.clan, first.branch];
  const event = sim.emit('couple_formed', [first.id, second.id], {}, 2);
  sim.remember(first, event, 10000);
  sim.remember(second, event, 10000);
  occasion(sim, 'newlywed', first, second);
  occasion(sim, 'newlywed', second, first);
}

export function endCouple(sim: Sim, id: number): void {
  const index = sim.w.couples.findIndex((item) => item.a === id || item.b === id);
  if (index < 0) return;
  const [couple] = sim.w.couples.splice(index, 1);
  sim.relate(couple.a, couple.b, { affection: -500 });
  sim.relate(couple.b, couple.a, { affection: -500 });
  sim.emit('couple_ended', [couple.a, couple.b], {}, 2);
}

/** 契合度 0..10000：性格越接近越高。 */
export const compatibility = (a: Person, b: Person): number =>
  10000 - Math.floor(AXES.reduce((total, axis) => total + Math.abs(a.temper[axis] - b.temper[axis]), 0) / 5);

export function spendTime(sim: Sim, a: Person, b: Person): boolean {
  const good = compatibility(a, b) >= 5000;
  for (const [from, to] of [[a, b], [b, a]] as const) {
    from.mingled = sim.w.month;
    sim.relate(from.id, to.id, good ? { affection: 100, trust: 50 } : { affection: -50, rivalry: 50 });
    if (good) sim.strain(from, -Math.ceil(from.stress / 10));
  }
  return good;
}

export function giveBirth(sim: Sim, parents: Person[], loc: string): Person {
  const lead = [...parents].sort((a, b) => a.id - b.id)[0];
  const child = createPerson(sim, { surname: lead.surname, born: sim.w.month, loc, clan: lead.clan, parents: parents.map((parent) => parent.id) });
  // 生在支系里的孩子算这一支的人。
  child.branch = [lead, ...parents].find((parent) => parent.clan === child.clan && parent.branch !== null)?.branch ?? null;
  for (const parent of parents) {
    if (parent.died !== null) continue;
    sim.relate(parent.id, child.id, RELATION_START.child);
    sim.relate(child.id, parent.id, RELATION_START.parent);
  }
  const event = sim.emit('birth', [child.id, ...child.parents], { province: loc }, parents.some((parent) => sim.isPlayer(parent)) ? 3 : 2);
  for (const parent of parents) if (parent.died === null) sim.remember(parent, event, 10000);
  return child;
}

/** 在开局当月直接带出一个已经长到若干岁的孩子：认父母与兄弟姐妹，不记出生这件事。 */
export function raiseChild(sim: Sim, parents: Person[], loc: string, born: number): Person {
  const lead = [...parents].sort((a, b) => a.id - b.id)[0];
  const siblings = sim.living.filter((person) => parents.some((parent) => person.parents.includes(parent.id)));
  const child = createPerson(sim, { surname: lead.surname, born, loc, clan: lead.clan, parents: parents.map((parent) => parent.id) });
  child.branch = [lead, ...parents].find((parent) => parent.clan === child.clan && parent.branch !== null)?.branch ?? null;
  for (const parent of parents) {
    sim.relate(parent.id, child.id, RELATION_START.child);
    sim.relate(child.id, parent.id, RELATION_START.parent);
  }
  for (const other of siblings) {
    sim.relate(other.id, child.id, RELATION_START.sibling);
    sim.relate(child.id, other.id, RELATION_START.sibling);
  }
  return child;
}

/** 在世人数低于本档的开局人数时，定居点的普通人里偶尔有人崭露头角，世界因此不会枯竭。 */
function newcomersMonth(sim: Sim): void {
  const gap = scaleOf(sim.w).start - sim.living.length;
  if (gap <= 0 || !sim.chance('newcomers', gap * 60)) return;
  const home = sim.pick('newcomers', sim.w.settlements);
  const person = createPerson(sim, {
    surname: OTHER_SURNAMES[sim.int('newcomers', OTHER_SURNAMES.length)], born: sim.w.month - 192 - sim.int('newcomers', 72), loc: home.province, clan: null, parents: [],
  });
  const skill = SKILLS[sim.int('newcomers', SKILLS.length)];
  sim.addXp(person, skill, 60 + sim.int('newcomers', 200));
  settleChakra(person);
  settleBody(person, sim.age(person));
  sim.addXp(person, skill, 0);
  settleDeeds(person, sim.age(person));
  person.ninja = ninjaRankFor(person, sim.age(person));
  sim.emit('newcomer', [person.id], { settlement: home.id, skill }, 2);
}

export function familyMonth(sim: Sim): void {
  const month = sim.w.month;
  newcomersMonth(sim);
  const { cap } = scaleOf(sim.w);
  // 世界越大，每月能成家、添丁的户数越多。
  const pace = Math.ceil(cap / 128);
  const living = sim.living;
  // 相处：从还没相处过的同省人中选「信任 + 好感」最高者。
  for (const person of living) {
    if (sim.isPlayer(person) || person.mingled === month || !present(person)) continue;
    let choice: Person | null = null;
    let top = -Infinity;
    for (const other of living) {
      if (other.id === person.id || other.loc !== person.loc || other.mingled === month || sim.isPlayer(other) || !present(other)) continue;
      const relation = sim.relation(person.id, other.id);
      // 单身成年人更愿意认识可能成为伴侣的人，否则总与父母相处，永远不会成家。
      const courting = partnerOf(sim, person.id) === null && partnerOf(sim, other.id) === null
        && sim.age(person) >= MARRIAGE_AGE && sim.age(other) >= MARRIAGE_AGE
        && Math.abs(person.born - other.born) <= 180 && relation.affection >= 0 && !closeKin(sim, person, other);
      const score = relation.trust + relation.affection + (courting ? 12000 : 0);
      if (score > top) {
        top = score;
        choice = other;
      }
    }
    if (choice !== null) spendTime(sim, person, choice);
  }
  // 结为伴侣，每月的对数有上限。
  let formed = 0;
  for (const person of living) {
    if (formed >= 2 * pace) break;
    if (sim.isPlayer(person) || sim.age(person) < MARRIAGE_AGE || partnerOf(sim, person.id) !== null) continue;
    const open = (other: Person): boolean => other.id > person.id && !sim.isPlayer(other) && other.loc === person.loc && partnershipProblem(sim, person, other) === null;
    // 带血继的人家先看属性能不能补齐这一脉。
    const missing = person.blood === null ? [] : BLOOD[person.blood].natures.filter((nature) => !person.natures.includes(nature));
    const fitting = person.blood === null ? undefined : living.find((other) => open(other) && (other.blood === person.blood || other.natures.some((nature) => missing.includes(nature))));
    const partner = fitting ?? living.find(open);
    if (partner !== undefined) {
      formCouple(sim, person, partner);
      formed += 1;
    }
  }
  // 出生。
  let births = 0;
  for (const couple of [...sim.w.couples]) {
    if (couple.due === null || couple.due > month) continue;
    if (births >= pace || sim.living.length >= cap) {
      couple.due = month + 1;
      continue;
    }
    const [a, b] = [sim.person(couple.a), sim.person(couple.b)];
    const alive = [a, b].filter((parent) => parent.died === null);
    const home = alive.find((parent) => !inRealmLoc(parent.loc)) ?? alive[0];
    giveBirth(sim, [a, b], inRealmLoc(home.loc) ? sim.c.provinces[0].id : home.loc);
    couple.due = null;
    couple.lastBirth = month;
    births += 1;
    if (alive.length < 2) sim.w.couples.splice(sim.w.couples.indexOf(couple), 1);
  }
  // 新的待产，每月的例数有上限。
  let expecting = sim.w.couples.filter((couple) => couple.due !== null).length;
  let started = 0;
  for (const couple of sim.w.couples) {
    if (started >= pace) break;
    if (couple.due !== null || sim.living.length + expecting >= Math.floor((cap * 7) / 8)) continue;
    const [a, b] = [sim.person(couple.a), sim.person(couple.b)];
    if (!a.willing || !b.willing || a.loc !== b.loc || [a, b].some((item) => sim.age(item) < MARRIAGE_AGE || sim.age(item) > 540)) continue;
    if (couple.lastBirth !== null && month - couple.lastBirth < 24) continue;
    if (sim.w.people.filter((item) => item.parents.includes(a.id) && item.parents.includes(b.id)).length >= 6) continue;
    if (!sim.chance('births', sim.c.rules.birthBP)) continue;
    couple.due = month + 9;
    expecting += 1;
    started += 1;
    sim.emit('expecting', [a.id, b.id], { due: couple.due }, sim.isPlayer(a) || sim.isPlayer(b) ? 3 : 1);
  }
}

const inRealmLoc = (loc: string): boolean => loc.startsWith('e');
