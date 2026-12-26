/**
 * 多人组合忍术：两三个人各出指定的招式，合练成队之后才放得出。默契是小队的，招式是个人记得的。
 * 见 docs/COMBOS.md。以后要给组合招加属性或能力要求，加在 ComboDef 上。
 */
import type { TechniqueDef } from '../content';
import { effective, idle, masteryBP, present, type Sim } from '../sim';
import type { Area, Nature, Person, Team } from '../types';
import { clamp } from '../util';
import { damageBonus, techniqueCost, usesChakra } from './chakra';
import { ATTR_NEED, attrsFor } from './grade';
import { natureDamage } from './nature';
import { sameSquad } from './squad';

export interface ComboDef {
  id: string; name: string; desc: string;
  /** 每个队员要会的招式，一人一项。 */
  roles: string[];
  /** 只传本族：队员都要是这一族。 */
  clan: string | null;
  power: number; hit: number; area: Area;
  /** 带属性的组合招和带属性的忍术一样受地点与相克影响。 */
  nature?: Nature;
}

export const COMBOS: ComboDef[] = [
  { id: 'm01', name: '合火雨', desc: '一人撒镖，一人引火，火沿着镖雨落下。', roles: ['t05', 't04'], clan: null, nature: 'fire', power: 20, hit: 0, area: 'torso' },
  { id: 'm02', name: '缚影重锤', desc: '影子锁住脚步，肘从正面砸进来。', roles: ['t06', 't03'], clan: null, power: 50, hit: 500, area: 'torso' },
  { id: 'm03', name: '双焰潮', desc: '赤穗氏的两道火浪首尾相衔。', roles: ['t12', 't12'], clan: 'c4', nature: 'fire', power: 40, hit: 0, area: 'torso' },
  { id: 'm04', name: '三叠风', desc: '风见氏三人先后切入，风声叠作一声。', roles: ['t09', 't09', 't09'], clan: 'c1', nature: 'wind', power: 40, hit: 300, area: 'arm' },
];

export const COMBO = {
  /** 两两之间要有的信任。 */
  trust: 500,
  /** 合练几个月；有人早就会这一招时缩短。 */
  months: 3,
  again: 1,
  age: 192,
  /** 一个人最多入几队。旁人自己结队只结一队。 */
  teams: 2,
  /** 旁人想到结队时，战技经验至少要到这里。 */
  seekXp: 300,
  /** NPC 每月想起找人合练的机会（万分比）。 */
  seekBP: 15,
  /**
   * 一击的伤害是各人出手之和的几成（万分比）和命中的起点。目标比队员强得越多，合力的好处越大，强出 edge 时到顶；
   * 打本领相当或更弱的人，与各打各的差不多，还要赔上破绽。
   */
  share: 9000, shareEdge: 4000,
  hit: 7500, hitEdge: 1500,
  edge: 3000,
  cap: 700,
  /** 出招时各人付出的是单招耗费的几成（百分比）。 */
  cost: 150,
} as const;

export const comboDef = (id: string): ComboDef | undefined => COMBOS.find((item) => item.id === id);

/** 这个世界里用得上的组合招：各人要会的招式都在内容里。 */
export const combosOf = (sim: Sim): ComboDef[] => COMBOS.filter((combo) => combo.roles.every((id) => sim.c.techniques.some((item) => item.id === id)));

export const teamsOf = (sim: Sim, id: number): Team[] => (sim.w.teams ?? []).filter((team) => team.members.includes(id));

/** 把人排到各自的位置上：返回与 roles 同序的队员；排不开是 null。 */
export function cast(combo: ComboDef, people: readonly Person[]): Person[] | null {
  if (people.length !== combo.roles.length) return null;
  const fill = (roles: string[], rest: readonly Person[]): Person[] | null => {
    if (roles.length === 0) return [];
    for (const person of rest) {
      if (!person.techniques.includes(roles[0]) || (combo.clan !== null && person.clan !== combo.clan)) continue;
      const after = fill(roles.slice(1), rest.filter((item) => item !== person));
      if (after !== null) return [person, ...after];
    }
    return null;
  };
  return fill(combo.roles, people);
}

export const inTune = (sim: Sim, a: number, b: number): boolean => sim.relation(a, b).trust >= COMBO.trust && sim.relation(b, a).trust >= COMBO.trust;

/** 有人早就练成过这一招，带着新人练得快。 */
/** 同一小队里的人本来就有默契。 */
export const drillMonths = (sim: Sim, combo: ComboDef, people: readonly Person[]): number =>
  people.some((person) => person.drilled?.includes(combo.id)) || people.every((a, i) => people.slice(i + 1).every((b) => sameSquad(sim, a.id, b.id))) ? COMBO.again : COMBO.months;

const sameTeam = (team: Team, combo: string, ids: readonly number[]): boolean => team.combo === combo && team.members.length === ids.length && ids.every((id) => team.members.includes(id));

/**
 * 这几个人现在能不能一起合练。第一个是发起的人，须空闲；其余在修习或歇着时可以叫过来。
 */
export function drillProblem(sim: Sim, combo: ComboDef, people: readonly Person[]): string | null {
  const [actor, ...others] = people;
  if (people.length !== combo.roles.length || new Set(people.map((person) => person.id)).size !== people.length) return 'INVALID_VALUE';
  if (!idle(actor)) return 'CHARACTER_BUSY';
  if (others.some((other) => !present(other) || other.loc !== actor.loc || (other.activity !== null && other.activity.kind !== 'train' && other.activity.kind !== 'drill' && other.activity.kind !== 'rest'))) return 'PARTNER_UNAVAILABLE';
  if (people.some((person) => sim.age(person) < COMBO.age)) return 'PARTICIPANT_TOO_YOUNG';
  const seats = cast(combo, people);
  if (seats === null) return 'COMBO_TECHNIQUE_MISSING';
  if (!seats.every((person, index) => fitFor(person, sim.c.get('techniques', combo.roles[index])))) return 'TECHNIQUE_REQUIREMENTS';
  if (people.some((a, i) => people.slice(i + 1).some((b) => !inTune(sim, a.id, b.id)))) return 'COMBO_TRUST';
  if ((sim.w.teams ?? []).some((team) => sameTeam(team, combo.id, people.map((person) => person.id)))) return 'COMBO_KNOWN';
  if (people.some((person) => teamsOf(sim, person.id).length >= COMBO.teams)) return 'COMBO_FULL';
  return null;
}

/** 合力出手比单用那一招吃身体：相关属性至少要到 B 级招式的要求。练成以后不会因为受伤忘掉。 */
export const fitFor = (person: Person, technique: TechniqueDef): boolean => attrsFor(technique).every((attr) => person.attr[attr] >= ATTR_NEED.B);

export function startDrill(sim: Sim, combo: ComboDef, people: readonly Person[]): void {
  const total = drillMonths(sim, combo, people);
  for (const person of people) person.activity = { kind: 'rehearse', combo: combo.id, mates: people.filter((other) => other !== person).map((other) => other.id), left: total, total };
  sim.emit('rehearsal_started', people.map((person) => person.id), { combo: combo.id, months: total }, people.some((person) => sim.isPlayer(person)) ? 2 : 1);
}

export function formTeam(sim: Sim, combo: ComboDef, people: readonly Person[]): void {
  const members = cast(combo, people) ?? [...people];
  (sim.w.teams ??= []).push({ combo: combo.id, members: members.map((person) => person.id), since: sim.w.month });
  for (const person of members) if (!person.drilled?.includes(combo.id)) (person.drilled ??= []).push(combo.id);
  sim.emit('combo_learned', members.map((person) => person.id), { combo: combo.id }, members.some((person) => sim.isPlayer(person)) ? 2 : 1);
}

/** 队里死了人，队伍就散；招还记在活人身上。 */
export function dissolveTeams(sim: Sim, dead: ReadonlySet<number>): void {
  if (sim.w.teams === undefined) return;
  sim.w.teams = sim.w.teams.filter((team) => !team.members.some((id) => dead.has(id)));
}

/** 受控角色以外的人想合练时找谁：同地、合得来、各会所需招式的人，信任高的在前。 */
export function partnersFor(sim: Sim, person: Person, combo: ComboDef, pool: readonly Person[]): Person[] | null {
  if (!combo.roles.some((role) => person.techniques.includes(role)) || (combo.clan !== null && person.clan !== combo.clan)) return null;
  const close = pool.filter((other) => other !== person && other.loc === person.loc && inTune(sim, person.id, other.id)
    && combo.roles.some((role) => other.techniques.includes(role)))
    .sort((a, b) => sim.relation(person.id, b.id).trust - sim.relation(person.id, a.id).trust || a.id - b.id).slice(0, 8);
  const groups = combo.roles.length === 2 ? close.map((other) => [other]) : close.flatMap((a, i) => close.slice(i + 1).map((b) => [a, b]));
  return groups.find((group) => drillProblem(sim, combo, [person, ...group]) === null) ?? null;
}

export const comboCost = (person: Person, technique: TechniqueDef): { chakra: number; energy: number } => ({
  chakra: usesChakra(technique) ? Math.ceil((techniqueCost(person, technique) * COMBO.cost) / 100) : 0,
  energy: Math.ceil((technique.energy * COMBO.cost) / 100),
});

export const canPay = (person: Person, technique: TechniqueDef): boolean => {
  const cost = comboCost(person, technique);
  return person.chakra >= cost.chakra && person.energy >= cost.energy;
};

const outmatch = (bonus: number, edge: number): number => Math.floor((bonus * clamp(edge, 0, COMBO.edge)) / COMBO.edge);

/**
 * 一击的伤害：各人按自己那一招出手的伤害加起来。合力抹平与强者的本领差距，也不因对手弱而加成。edge 是目标本领高出队员平均的部分。
 */
export function comboDamage(sim: Sim, combo: ComboDef, members: readonly Person[], edge: number): number {
  const total = members.reduce((sum, person, index) => {
    const technique = sim.c.get('techniques', combo.roles[index]);
    return sum + clamp(120 + Math.floor(effective(person, 'str') / 100) + Math.floor(masteryBP(person.skills[technique.skill]) / 100) + technique.power + damageBonus(person, technique), 50, 250);
  }, 0);
  return Math.min(COMBO.cap, Math.floor((total * (COMBO.share + outmatch(COMBO.shareEdge, edge))) / 10000) + combo.power);
}

/** 组合招在此地、对此人的伤害是平常的百分之几。队里有一人是这个属性就算本属性。 */
export function comboNature(combo: ComboDef, members: readonly Person[], place: Nature | null, target: Person): number {
  const { nature } = combo;
  if (nature === undefined) return 100;
  const natures = members.some((person) => person.natures.includes(nature)) ? [nature] : [];
  return natureDamage({ natures }, { nature } as TechniqueDef, place, target);
}

export const comboChance = (combo: ComboDef, members: readonly Person[], target: Person, exposed: boolean, edge: number): number => {
  const agility = Math.floor(members.reduce((sum, person) => sum + effective(person, 'agi'), 0) / members.length);
  return clamp(COMBO.hit + outmatch(COMBO.hitEdge, edge) + combo.hit + (exposed ? 1500 : 0) - Math.max(0, Math.floor((effective(target, 'agi') - agility) / 4)), 1500, 9500);
};
