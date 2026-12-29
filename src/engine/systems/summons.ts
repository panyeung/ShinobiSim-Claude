/**
 * 通灵兽与仙术，见 docs/SUMMONS.md。一人只能与一族立契，立契走师承或寻访；
 * 打斗里叫出来的通灵兽是独立参战者；仙术要交情、查克拉都够，去圣地修行，全世界同时只容得下几个人。
 */
import type { TechniqueDef } from '../content';
import { draw } from '../rng';
import { present, type Sim } from '../sim';
import { COMBAT_SKILLS, type Area, type Nature, type Person, type World } from '../types';
import { clamp } from '../util';
import { chakraMax, CONTROL_MID, VOLUME_MID } from './chakra';
import { emptyArms, emptyGear } from './gear';
import { addInjury } from './health';
import { bondOf } from './mentor';

export const KIN_BEAST = {
  /** 立契的门槛。 */
  age: 192, volume: 3000, control: 2000,
  /** 叫一次花查克拉上限的几分之一和体力。 */
  callShare: 2, callEnergy: 100,
  /** 主人生命低于这个数，通灵兽就回去。 */
  hold: 150,
  bondMax: 1000, start: { taught: 200, sought: 100 }, teachBond: 400, teachTrust: 2000,
  tend: 25, tendEnergy: 150, fought: 20, npcBond: 2,
  seekEnergy: 300,
  /** 打到倒下时战死的机会（万分比），战死与重伤要等几个月。 */
  dieBP: 2500, heirRest: 3, fallRest: 6, hurtRest: 3,
  /** 传给身边人、族中无人时有人寻到、电脑角色悟得仙术，每月的机会（万分比）。 */
  passBP: 100, findBP: 100, npcSageBP: 20,
} as const;

export const SAGE = {
  bond: 700, volume: 6500, control: 6000, months: 4, energy: 200,
  /** 全世界同时活着的仙人上限。 */
  cap: 3,
  /** 蓄力之后强上几回合，打出的伤害多几成、挨的少几成；过后反过来虚弱。 */
  rounds: 4, dealt: 40, taken: 30, weakDealt: -30, weakTaken: -20,
} as const;

interface Move { name: string; skill: 'taijutsu' | 'ninjutsu'; hit: number; power: number; distances: number[]; area: Area }
export interface Family {
  id: string; name: string; desc: string; nature: Nature; sage: boolean;
  /** 生命与三项身手。 */
  hp: number; str: number; agi: number; foc: number;
  names: readonly string[]; moves: readonly [Move, Move];
}

const melee = (name: string, hit: number, power: number, area: Area = 'torso'): Move => ({ name, skill: 'taijutsu', hit, power, distances: [0, 1], area });
const ranged = (name: string, hit: number, power: number, area: Area = 'torso'): Move => ({ name, skill: 'ninjutsu', hit, power, distances: [1, 2], area });

export const FAMILIES: readonly Family[] = [
  { id: 'toad', name: '鸣泽蟾', desc: '住在深沼里的大蟾，皮厚气长，认准的人能托付一辈子。', nature: 'water', sage: true,
    hp: 900, str: 6000, agi: 4000, foc: 5000, names: ['瓮伯', '青苔婆', '阔嘴', '雨生'], moves: [melee('舌鞭', 300, 0, 'leg'), ranged('泽水炮', 0, 40)] },
  { id: 'serpent', name: '霜鳞蟒', desc: '盘在雪岭洞窟里的白蟒，性子冷，只敬有耐性的人。', nature: 'wind', sage: true,
    hp: 750, str: 5500, agi: 5500, foc: 5500, names: ['素环', '冬眠翁', '细雪', '长梦'], moves: [melee('绞缠', 0, 30), ranged('霜息', 200, 0, 'arm')] },
  { id: 'deer', name: '苔角鹿', desc: '山林深处的老鹿，角上生苔，步子轻得听不见。', nature: 'earth', sage: true,
    hp: 650, str: 4500, agi: 6500, foc: 6500, names: ['松年', '晨露', '折枝', '云脚'], moves: [melee('角挑', 200, 10), ranged('藤缚', 500, -20, 'leg')] },
  { id: 'hound', name: '灰牙犬', desc: '成群守着旧猎道的灰犬，鼻子灵，扑得快。', nature: 'fire', sage: false,
    hp: 550, str: 5500, agi: 7000, foc: 5000, names: ['铁鼻', '阿灰', '半耳', '追月'], moves: [melee('扑咬', 500, 0, 'arm'), ranged('吼火', 0, 0)] },
  { id: 'falcon', name: '破云隼', desc: '崖顶筑巢的大隼，从高处落下来快过眼睛。', nature: 'thunder', sage: false,
    hp: 450, str: 4500, agi: 8000, foc: 6000, names: ['掠影', '斜风', '金瞳', '归巢'], moves: [melee('俯击', 300, 30, 'head'), ranged('电羽', 300, -10)] },
  { id: 'tortoise', name: '岩甲龟', desc: '背着石壳的老龟，走得慢，挨得住。', nature: 'earth', sage: false,
    hp: 1200, str: 6500, agi: 2500, foc: 4500, names: ['磐老', '碑背', '钝甲', '千岁'], moves: [melee('压顶', -300, 60), ranged('落石', -100, 20)] },
  { id: 'bear', name: '铁脊熊', desc: '北坡的大熊，脊背硬得像铁，护起人来不讲退路。', nature: 'earth', sage: false,
    hp: 1000, str: 7500, agi: 3500, foc: 4000, names: ['石掌', '老鬃', '憨牙', '霜背'], moves: [melee('掌击', -100, 50, 'arm'), ranged('掷岩', -200, 30)] },
  { id: 'fox', name: '赤尾狐', desc: '荒丘上的红狐，心眼多，只跟看得顺眼的人走。', nature: 'fire', sage: false,
    hp: 500, str: 4000, agi: 7000, foc: 7000, names: ['半夏', '小铃', '晚照', '三更'], moves: [melee('尾扫', 300, -10, 'leg'), ranged('狐火', 400, 0)] },
  { id: 'shark', name: '黑鳍鲛', desc: '近海的黑鳍鲛，离水也能游在雾气里，咬住就不松口。', nature: 'water', sage: false,
    hp: 700, str: 7000, agi: 5500, foc: 4500, names: ['断齿', '潮头', '黑帆', '沉锚'], moves: [melee('裂咬', 0, 50), ranged('水矢', 200, 0, 'head')] },
  { id: 'weasel', name: '镰尾鼬', desc: '风口上的鼬，尾巴快过刀，来去只见一道影子。', nature: 'wind', sage: false,
    hp: 420, str: 5000, agi: 8500, foc: 5500, names: ['快剪', '回旋', '细尾', '秋声'], moves: [melee('尾镰', 400, 20, 'leg'), ranged('风刃', 200, 10, 'arm')] },
];

export const familyOf = (id: string): Family => FAMILIES.find((item) => item.id === id)!;

/** 当下应召的这一只叫什么；战死以后换后辈。 */
export function beastOf(family: string, heir: number): string {
  const { names, name } = familyOf(family);
  const nth = Math.floor(heir / names.length);
  return `${name}「${names[heir % names.length]}${nth > 0 ? `${nth + 1}世` : ''}」`;
}

export const moveId = (family: string, index: number): string => `summon-${family}-${index}`;
export const movesOfFamily = (family: string): TechniqueDef[] => familyOf(family).moves.map((move, index) => (
  { id: moveId(family, index), desc: '', minXp: 0, energy: 0, clan: null, ...move }
));
export const summonMoveName = (id: string): string | undefined => {
  const match = /^summon-(\w+)-([01])$/.exec(id);
  return match === null ? undefined : FAMILIES.find((item) => item.id === match[1])?.moves[Number(match[2])].name;
};

/** 这一族圣地所在的省。只由种子决定。 */
export function sanctuary(world: World, family: string): string {
  const places = world.provinces.filter((id) => !id.startsWith('e'));
  const start = draw(world.seed, {}, 'kin-haunt', places.length);
  return places[(start + FAMILIES.findIndex((item) => item.id === family) * 3) % places.length];
}

export const holders = (sim: Sim, family: string): Person[] => sim.living.filter((person) => person.summon?.family === family);
export const sages = (sim: Sim): Person[] => sim.living.filter((person) => person.summon?.sage !== undefined);
export const callCost = (person: Person): number => Math.floor(chakraMax(person) / KIN_BEAST.callShare);
export const resting = (world: World, person: Person): boolean => (person.summon?.rest ?? 0) > world.month;

/** 人生事件改与通灵兽的交情；没有立契的人略过。 */
export function shiftBond(person: Person, amount: number): void {
  if (person.summon === undefined || amount === 0) return;
  person.summon.bond = clamp(person.summon.bond + amount, 0, KIN_BEAST.bondMax);
}

/** 打斗里能不能叫得出来。 */
export const mayCall = (world: World, person: Person): boolean =>
  person.summon !== undefined && !resting(world, person) && person.chakra >= callCost(person) && person.energy >= KIN_BEAST.callEnergy;

/** 叫出来的那一只：一个只活在这场打斗里的参战者，编号是主人编号的负数减一。 */
export function summoned(owner: Person): Person {
  const { family, bond, heir } = owner.summon!;
  const kind = familyOf(family);
  const grown = 60 + Math.floor(bond / 20);
  const scale = (value: number): number => Math.floor((value * grown) / 100);
  const best = Math.max(400, ...COMBAT_SKILLS.map((skill) => owner.skills[skill]));
  return {
    ...owner, id: -(owner.id + 1), name: beastOf(family, heir), vitality: scale(kind.hp), energy: 1000, chakra: 600, volume: VOLUME_MID, control: CONTROL_MID,
    attr: { str: scale(kind.str), agi: scale(kind.agi), foc: scale(kind.foc) }, skills: { ...owner.skills, taijutsu: scale(best), ninjutsu: scale(best), genjutsu: 0 },
    natures: [kind.nature], techniques: [], injuries: [], scars: [], conditions: [], careers: [], gear: emptyGear(), arms: emptyArms(), kin: undefined, drilled: undefined, bloodline: null, blood: null, graft: undefined, summon: undefined, eye: undefined, stolen: undefined, way: undefined,
  };
}

/** 一场打完，记下通灵兽的死伤和交情。 */
export function afterSummon(sim: Sim, owner: Person, beast: Person, max: number, grew: boolean): void {
  const contract = owner.summon;
  if (contract === undefined) return;
  const show = sim.isPlayer(owner) ? 3 : 1;
  const name = beast.name;
  if (beast.vitality <= 0 && sim.chance('summon', KIN_BEAST.dieBP)) {
    contract.heir += 1;
    contract.bond = Math.floor(contract.bond / 2);
    contract.rest = sim.w.month + KIN_BEAST.heirRest;
    sim.emit('summon_died', [owner.id], { beast: name, heir: beastOf(contract.family, contract.heir) }, sim.isPlayer(owner) ? 3 : 2);
  } else if (beast.vitality <= 0 || beast.vitality * 2 <= max) {
    const months = beast.vitality <= 0 ? KIN_BEAST.fallRest : KIN_BEAST.hurtRest;
    contract.rest = sim.w.month + months;
    sim.emit('summon_hurt', [owner.id], { beast: name, months }, show);
  } else if (grew) contract.bond = Math.min(KIN_BEAST.bondMax, contract.bond + KIN_BEAST.fought);
}

// ---------- 立契 ----------

function fitProblem(sim: Sim, person: Person): string | null {
  if (person.summon !== undefined) return 'SUMMON_ALREADY';
  if (sim.age(person) < KIN_BEAST.age || person.ninja < 1) return 'SUMMON_TOO_GREEN';
  if (person.volume < KIN_BEAST.volume || person.control < KIN_BEAST.control) return 'SUMMON_CHAKRA';
  return null;
}

function contract(sim: Sim, person: Person, family: string, how: 'taught' | 'sought', master: Person | null): void {
  person.summon = { family, bond: KIN_BEAST.start[how], heir: master?.summon?.heir ?? 0 };
  sim.emit('summon_contract', master === null ? [person.id] : [person.id, master.id], { family: familyOf(family).name, how }, sim.isPlayer(person) || (master !== null && sim.isPlayer(master)) ? 3 : 1);
}

/** 师父肯不肯引荐：交情够深、又信得过（或是自己的父母、师父）。 */
export function signProblem(sim: Sim, person: Person, master: Person | undefined): string | null {
  if (master === undefined || master.id === person.id || master.summon === undefined || !present(master) || master.loc !== person.loc) return 'SUMMON_NO_MASTER';
  const problem = fitProblem(sim, person);
  if (problem !== null) return problem;
  if (master.summon.bond < KIN_BEAST.teachBond) return 'SUMMON_MASTER_GREEN';
  const close = person.parents.includes(master.id) || bondOf(sim, person.id)?.mentor === master.id || sim.relation(master.id, person.id).trust >= KIN_BEAST.teachTrust;
  return close ? null : 'SUMMON_DISTRUSTED';
}

export function signOn(sim: Sim, person: Person, master: Person): void {
  contract(sim, person, master.summon!.family, 'taught', master);
  sim.relate(person.id, master.id, { trust: 500, obligation: 1000 });
}

export const seekOdds = (person: Person): number => clamp(3000 + Math.floor((person.volume + person.control - KIN_BEAST.volume - KIN_BEAST.control) / 3), 1000, 7000);

export function seekProblem(sim: Sim, person: Person, family: string): string | null {
  if (!FAMILIES.some((item) => item.id === family)) return 'INVALID_VALUE';
  const problem = fitProblem(sim, person);
  if (problem !== null) return problem;
  if (person.loc !== sanctuary(sim.w, family)) return 'SUMMON_NOT_HERE';
  if (sim.acted('summon')) return 'ALREADY_ACTED';
  return person.energy < KIN_BEAST.seekEnergy ? 'INSUFFICIENT_ENERGY' : null;
}

/** 没有门路就自己去寻：可能一无所获，还带一身伤回来。 */
export function seek(sim: Sim, person: Person, family: string): void {
  person.energy -= KIN_BEAST.seekEnergy;
  sim.markActed('summon');
  if (sim.chance('summon', seekOdds(person))) return contract(sim, person, family, 'sought', null);
  const hurt = sim.chance('summon', 5000);
  if (hurt) addInjury(sim, person, { area: 'torso', level: 2, months: 4 });
  sim.emit('summon_missed', [person.id], { family: familyOf(family).name, hurt }, 3);
}

export function tendProblem(sim: Sim, person: Person): string | null {
  if (person.summon === undefined) return 'SUMMON_NONE';
  if (sim.acted('summon')) return 'ALREADY_ACTED';
  if (person.summon.bond >= KIN_BEAST.bondMax) return 'SUMMON_BOND_FULL';
  return person.energy < KIN_BEAST.tendEnergy ? 'INSUFFICIENT_ENERGY' : null;
}

export function tend(sim: Sim, person: Person): void {
  person.energy -= KIN_BEAST.tendEnergy;
  sim.markActed('summon');
  person.summon!.bond = Math.min(KIN_BEAST.bondMax, person.summon!.bond + KIN_BEAST.tend);
  sim.emit('summon_tended', [person.id], { beast: beastOf(person.summon!.family, person.summon!.heir), bond: person.summon!.bond }, 2);
}

// ---------- 仙术 ----------

/** 够不够格去修仙术；不看人在哪里。 */
export function sageNeeds(sim: Sim, person: Person): string | null {
  const held = person.summon;
  if (held === undefined) return 'SUMMON_NONE';
  if (held.sage !== undefined) return 'SAGE_ALREADY';
  if (!familyOf(held.family).sage) return 'SAGE_NOT_TAUGHT';
  if (held.bond < SAGE.bond) return 'SAGE_BOND';
  if (person.ninja < 2 || person.volume < SAGE.volume || person.control < SAGE.control) return 'SAGE_CHAKRA';
  return sages(sim).length >= SAGE.cap ? 'SAGE_FULL' : null;
}

export const sageProblem = (sim: Sim, person: Person): string | null =>
  sageNeeds(sim, person) ?? (person.loc !== sanctuary(sim.w, person.summon!.family) ? 'SUMMON_NOT_HERE' : person.energy < SAGE.energy ? 'INSUFFICIENT_ENERGY' : null);

export const sageOdds = (person: Person): number =>
  clamp(3000 + Math.floor((person.control - SAGE.control) / 2) + (person.summon!.bond - SAGE.bond) * 5, 1000, 7500);

/** 圣地修行期满：成了，或是带伤出来。 */
export function finishSage(sim: Sim, person: Person): void {
  if (sageNeeds(sim, person) !== null) return void sim.emit('sage_failed', [person.id], { hurt: false }, 3);
  if (sim.chance('sage', sageOdds(person))) {
    person.summon!.sage = sim.w.month;
    sim.fame(person, 100);
    sim.emit('sage_made', [person.id], { family: familyOf(person.summon!.family).name }, 3);
    return;
  }
  addInjury(sim, person, { area: 'torso', level: 2, months: 4 });
  person.summon!.bond = Math.max(0, person.summon!.bond - 50);
  sim.emit('sage_failed', [person.id], { hurt: true }, 3);
}

// ---------- 世间 ----------

export function summonsMonth(sim: Sim): void {
  // 从没摆下过传人的世界不凭空长出来。
  if (!sim.w.people.some((person) => person.summon !== undefined)) return;
  for (const family of FAMILIES) {
    const held = holders(sim, family.id);
    if (held.length === 0) {
      // 断了传承的一族，迟早有人自己寻到圣地去。
      if (!sim.chance('summon', KIN_BEAST.findBP)) continue;
      const found = sim.living.filter((person) => !sim.isPlayer(person) && present(person) && person.ninja >= 2 && fitProblem(sim, person) === null);
      if (found.length > 0) contract(sim, sim.pick('summon', found), family.id, 'sought', null);
      continue;
    }
    for (const person of held) {
      if (sim.isPlayer(person)) continue;
      const bond = person.summon!;
      bond.bond = Math.min(KIN_BEAST.bondMax, bond.bond + KIN_BEAST.npcBond);
      if (family.sage && sageNeeds(sim, person) === null && sim.chance('summon', KIN_BEAST.npcSageBP)) {
        bond.sage = sim.w.month;
        sim.emit('sage_made', [person.id], { family: family.name }, 2);
      }
      // 电脑角色只把契约传给电脑角色；受控角色要自己开口。
      if (bond.bond < KIN_BEAST.teachBond || !sim.chance('summon', KIN_BEAST.passBP)) continue;
      const pupils = sim.living.filter((other) => !sim.isPlayer(other) && other.loc === person.loc && present(other) && signProblem(sim, other, person) === null);
      if (pupils.length > 0) signOn(sim, sim.pick('summon', pupils), person);
    }
  }
}

/**
 * 世界开局与旧存档升级：每一族先有一个传人，其中一族的传人已经通了仙术。
 * 受控角色、退隐过的人和叛忍不会凭空多出契约。随机数由调用处给。
 */
export function initSummons(world: World, roll: (bound: number) => number): void {
  const spared = new Set([...(world.player.id === null ? [] : [world.player.id]), ...world.player.former, ...world.rogues.map((item) => item.person)]);
  const pool = world.people.filter((person) => person.died === null && person.ninja >= 1 && !spared.has(person.id) && world.month - person.born >= KIN_BEAST.age && person.summon === undefined)
    .sort((a, b) => b.volume + b.control - a.volume - a.control || a.id - b.id).slice(0, FAMILIES.length * 3);
  const sage = roll(3);
  FAMILIES.forEach((family, index) => {
    if (pool.length === 0) return;
    const [person] = pool.splice(roll(pool.length), 1);
    person.summon = { family: family.id, bond: index === sage ? 800 : 500 + roll(200), heir: 0, ...(index === sage ? { sage: world.month } : {}) };
  });
}
