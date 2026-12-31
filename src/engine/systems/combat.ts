import { AREAS, COMBAT_SKILLS, type Area, type Arm, type DuelChoice, type Formation, type GearId, type Order, type OrderAction, type Person } from '../types';
import { expose } from './clan-art';
import { aftermath as aftermathOf, stale } from './bout';
import { dossierOf, INTEL, isTrump, record, reveal, scouted } from './dossier';
import { DODGE, kindOf, NeedChoice, PARRY, telegraph, type DuelOption, type Intent, type Telegraph } from './duel';
import { sceneHit, sceneOf, scenePower, sceneRetreat, sceneSight } from './field';
import { onDefeat } from './rogue';
import type { TechniqueDef } from '../content';
import { effective, SCAR, scarred, inRealm, masteryBP, traveling, type Sim, rankOf } from '../sim';
import { clamp, type Json } from '../util';
import { addInjury, firstAid, spare, poison, POISON, takeCaptive, usesPoison } from './health';
import { resolveDeaths } from './death';
import { childrenOf, partnerOf } from './family';
import { epiphany, EPIPHANY } from './activity';
import { FIGHT_BODY, growBody } from './talent';
import { canPay, comboChance, comboCost, comboDamage, comboDef, comboNature, type ComboDef } from './combo';
import { BEATS, natureDamage, provinceNature, techniqueNature } from './nature';
import { BLOOD_RATE, tryAwaken } from './blood';
import { armHit, armorBlock, armorDrag, feat, makePower, FIGHT_XP, loot, moveById, movesOf, namedEdge, remove, weaponOf } from './gear';
import { affordable, damageBonus, fightChakra, hitBonus, recoverChakra, shortHit, spend, techniqueCost } from './chakra';
import type { Nation } from '../types';
import { CUSTOMS } from './customs';
import { afterFight, hostedBy, hostEdge } from './tailed';
import { eyeAfter, eyeEvade, eyeMoves, eyeSight } from './eyes';
import { bladeDefeat, bladeMoves } from './blades';
import { afterPuppet, deployed, mayDeploy, puppetMoves, sealGuard, senseSight, senseOdds, train, WAY } from './ways';
import { afterSummon, callCost, KIN_BEAST, mayCall, movesOfFamily, SAGE, summoned } from './summons';
import { burnedOut, deadEdge, deadSpent, KIN, proficiency, releaseCharge, seen, takeChance, wields } from './kinjutsu';

export type CombatMode = 'sparring' | 'hostile';
export type Objective = 'defeat' | 'escape' | 'capture';
export interface CombatPlan { mode: CombatMode; objective: Objective; sides: [number[], number[]]; orders: Record<number, Order[]>;
  /** 战场上的一场：用 battle 流，不占当月的交锋名额，事件记为日常，伤势封顶两级，不因交手结仇。 */
  war?: { formations: [Formation, Formation]; province?: string; /** 两边各是哪一国，处置俘虏按本国规矩。 */ nations?: [Nation, Nation]; /** 两边医疗班让倒下的人多出的抬回机会。 */ carry?: [number, number] };
  /** 考场上的一场：用 exam 流，不占当月的交锋名额；held 里的人藏着招打。 */
  exam?: { held: number[]; province: string };
  /** 找上门的这一架是怎么起的，只给画面看。 */
  cause?: 'ambush' | 'mission' }
export type CombatResult = 'win' | 'lose' | 'draw' | 'escaped';

/** 战报一行：回合、行动者、动作、目标、技法、伤害（null 为未命中）、结果。 */
export type LogLine = [round: number, actor: number, action: OrderAction | 'dodge' | 'broken' | 'trump' | 'unsummon', target: number | null, technique: string | null, damage: number | null];

interface Fighter {
  person: Person;
  side: 0 | 1;
  /** 挨过会用毒的对手。 */
  venom?: true;
  state: 'up' | 'down' | 'captured' | 'dead' | 'gone';
  guard: boolean;
  exposed: boolean;
  taken: number;
  worst: { damage: number; area: Area };
  orders: Order[];
  /** 这一场里用过的兵器。 */
  used: Set<Arm>;
  /** 以下只在亲自打时用：这一回合闪避着、被打断了、落空后露出破绽。 */
  dodging?: boolean;
  broken?: boolean;
  caught?: boolean;
  /** 这一回合同对手的忍术属性对冲。 */
  clash?: number;
  /** 叫出来的通灵兽：谁叫的、有哪几招、满血多少。 */
  beast?: { owner: Fighter; moves: TechniqueDef[]; max: number; /** 放出去代打的傀儡。 */ puppet?: true };
  /** 当着原主族人使出过偷来的秘传。 */
  shownArts?: Set<string>;
  /** 这一场里动用过瞳术能力。 */
  gazed?: true;
  /** 仙人模式从哪一回合开始蓄力。 */
  sage?: number;
}

/** 忍具：手里剑与起爆符当远处的招式结算。 */
const TOOL_ATTACK: Partial<Record<GearId, TechniqueDef>> = {
  shuriken: { id: 'shuriken', name: '手里剑', desc: '', skill: 'taijutsu', minXp: 0, energy: 0, hit: 100, power: -20, distances: [1, 2], area: 'arm', clan: null },
  tag: { id: 'tag', name: '起爆符', desc: '', skill: 'taijutsu', minXp: 0, energy: 0, hit: -200, power: 80, distances: [1, 2], area: 'torso', clan: null },
  snare: { id: 'snare', name: '绊索阵', desc: '', skill: 'taijutsu', minXp: 0, energy: 0, hit: 300, power: -60, distances: [0, 1], area: 'leg', clan: null, effect: 'bind' },
  blast: { id: 'blast', name: '爆炸阵', desc: '', skill: 'taijutsu', minXp: 0, energy: 0, hit: -300, power: 120, distances: [0, 1], area: 'torso', clan: null },
  drain: { id: 'drain', name: '封术卷', desc: '', skill: 'taijutsu', minXp: 0, energy: 0, hit: 200, power: -80, distances: [0, 1, 2], area: 'arm', clan: null },
};
const PILL_ENERGY = 300;
/** 封术卷打中后封掉的体力。 */
const DRAIN = 400;

export const HOSTILE_AGE = 192;
export const SPARRING_AGE = 144;
export const MAX_ROUNDS = 8;
/** 考场上藏招：命中与伤害打的折扣。 */
export const HELD = { hit: 800, damage: 85 };

const order = (when: Order['when'], action: OrderAction, threshold = 0, technique: string | null = null): Order => ({ when, action, threshold, technique });
export const DEFAULT_ORDERS: Order[] = [
  order('enemy_exposed', 'strike'), order('energy_below', 'guard', 100), order('always', 'strike'), order('always', 'advance'), order('always', 'guard'),
];

/** NPC 的战术由性格决定，与玩家使用同一套命令。 */
export function npcOrders(person: Person, mode: CombatMode, objective: Objective): Order[] {
  const orders: Order[] = [];
  if (mode === 'hostile' && person.temper.caution >= 5000) orders.push(order('vitality_below', 'retreat', Math.floor((person.temper.caution - 2000) / 20)));
  if (mode === 'hostile' && objective === 'capture') orders.push(order('always', 'restrain'));
  else if (mode === 'hostile' && person.temper.empathy < 2500) orders.push(order('always', 'finish'));
  else if (mode === 'hostile') orders.push(order('always', 'restrain'));
  // 有通灵兽和仙术的人，真打时先拿出来。
  if (mode === 'hostile' && person.summon !== undefined) orders.push(order('always', 'summon'));
  if (mode === 'hostile' && person.summon?.sage !== undefined) orders.push(order('always', 'sage'));
  if (mode === 'hostile' && person.way?.puppet !== undefined) orders.push(order('always', 'puppet'));
  orders.push(order('ally_down', 'assist'), order('enemy_exposed', 'strike'), order('energy_below', 'guard', 80));
  if (effective(person, 'foc') > effective(person, 'str')) orders.push(order('always', 'feint'));
  const tools = mode === 'hostile' && person.gear.pouch.length > 0 ? [order('always', 'tool')] : [];
  return [...orders.slice(0, 5 + (person.summon === undefined ? 0 : 2) + (person.way?.puppet === undefined ? 0 : 1)), order('always', 'strike'), ...tools, order('always', 'advance'), order('always', 'guard')];
}

export function fighterProblem(sim: Sim, person: Person, mode: CombatMode): string | null {
  if (person.died !== null || person.captive !== null || inRealm(person) || traveling(person)) return 'CHARACTER_UNAVAILABLE';
  if (sim.age(person) < (mode === 'hostile' ? HOSTILE_AGE : SPARRING_AGE)) return 'PARTICIPANT_TOO_YOUNG';
  if (person.vitality < 200) return 'TOO_WEAK';
  return null;
}

/** 当前距离可用的最好技法：先看期望伤害，再看编号。armed 时算上兵器招式。 */
export function bestTechnique(sim: Sim, person: Person, distance: number, wanted: string | null = null, armed = false, defender?: Person, ground = person.loc): TechniqueDef | null {
  const known = sim.c.techniques.filter((item) => person.techniques.includes(item.id));
  const usable = [...known, ...(armed ? [...movesOf(sim, person), ...eyeMoves(person), ...bladeMoves(sim.w, person)] : [])].filter((item) => affordable(person, item) && item.distances.includes(distance));
  if (wanted !== null) return usable.find((item) => item.id === wanted) ?? null;
  const place = provinceNature(sim.c, ground);
  const value = (item: TechniqueDef): number => Math.floor(((6500 + item.hit - shortHit(person, item) + extraHit(person, item)) * (200 + item.power + Math.floor(mastery(person, item) / 100) + damageBonus(person, item)) * natureDamage(person, item, place, defender)) / 100) - techniqueCost(person, item) * 4000;
  return [...usable].sort((a, b) => value(b) - value(a) || (a.id < b.id ? -1 : 1))[0] ?? null;
}

const armOf = (technique: TechniqueDef): Arm | null => moveById(technique.id)?.arm ?? (technique.id === 'shuriken' ? 'throw' : null);
/** 兵器招式看兵器熟练度，其余看技能。 */
const mastery = (person: Person, technique: TechniqueDef): number => {
  const arm = armOf(technique);
  return masteryBP(arm === null ? person.skills[technique.skill] : person.arms[arm]);
};
const extraHit = (person: Person, technique: TechniqueDef): number => {
  const arm = armOf(technique);
  return arm === null ? 0 : armHit(person, arm);
};

/** 同队医师让倒下的人多出的抬回机会（万分比）。 */
const MEDIC_CARRY = 1000;

export function hitChance(attacker: Person, defender: Person, technique: TechniqueDef, exposed: boolean, powerGap: number): number {
  return clamp(6500 + Math.floor((effective(attacker, 'agi') - effective(defender, 'agi')) / 4) + Math.floor((effective(attacker, 'foc') - effective(defender, 'foc')) / 8)
    + technique.hit + eyeSight(attacker) - eyeEvade(defender) + senseSight(attacker) + hitBonus(attacker, technique) + extraHit(attacker, technique) + (exposed ? 1500 : 0) + Math.floor(powerGap / 2)
    - (technique.skill === 'genjutsu' && scarred(attacker, 'head') ? SCAR.genjutsuHit : 0), 1500, 9500);
}

export const resolveCombat = (sim: Sim, plan: CombatPlan, power: (person: Person) => number): CombatResult => runCombat(sim, plan, power).result;

export function runCombat(sim: Sim, plan: CombatPlan, power: (person: Person) => number): { result: CombatResult; down: number[]; captured: number[]; killed: number[] } {
  const { w } = sim;
  const war = plan.war !== undefined;
  const stream = war ? 'battle' : plan.exam !== undefined ? 'exam' : 'combat';
  // 受控角色的架不占世上每月那一场的名额。
  if (!war && plan.exam === undefined && !plan.sides.flat().some((id) => sim.isPlayer(sim.person(id)))) w.lastEncounter = w.month;
  // 切磋点到为止，不用兵器、护具和忍具。
  const armed = plan.mode === 'hostile';
  const nimble = (person: Person): number => effective(person, 'agi') - (armed ? armorDrag(sim, person) : 0);
  const fighters: Fighter[] = plan.sides.flatMap((ids, side) => ids.map((id): Fighter => {
    const person = sim.person(id);
    return {
      person, side: side as 0 | 1, state: 'up', guard: false, exposed: false, taken: 0, worst: { damage: 0, area: 'torso' }, used: new Set<Arm>(),
      orders: plan.orders[id] ?? npcOrders(person, plan.mode, side === 0 ? plan.objective : 'defeat'),
    };
  }));
  const edges = new Map(fighters.flatMap((item) => {
    const beast = hostedBy(sim, item.person.id);
    return beast === undefined ? [] : [[item.person.id, hostEdge(beast)] as const];
  }));
  if (plan.mode === 'hostile') for (const item of fighters) {
    const guard = sealGuard(item.person);
    if (guard === 0) continue;
    const edge = edges.get(item.person.id);
    edges.set(item.person.id, { dealt: edge?.dealt ?? 0, taken: (edge?.taken ?? 0) + guard });
  }
  // 禁术只在野外真打时动用，战场、考场与切磋不用。
  const forbidden = plan.mode === 'hostile' && !war && plan.exam === undefined;
  const burning = forbidden ? fighters.filter((item) => wields(sim, item.person, 'burn')).map((item) => item.person) : [];
  for (const person of burning) {
    const edge = edges.get(person.id);
    edges.set(person.id, { dealt: (edge?.dealt ?? 0) + KIN.burnDealt + Math.floor(proficiency(person, 'burn') / 5), taken: Math.min(60, (edge?.taken ?? 0) + KIN.burnTaken) });
  }
  // 尸傀和唤来的魂跟着主人上阵。
  const attended = forbidden ? fighters.flatMap((item) => {
    const aid = deadEdge(sim, item.person);
    if (aid === null) return [];
    const edge = edges.get(item.person.id);
    edges.set(item.person.id, { dealt: (edge?.dealt ?? 0) + aid.dealt, taken: Math.min(60, (edge?.taken ?? 0) + aid.taken) });
    return [item.person];
  }) : [];
  // 蓄着血祭一击的人，开场就打向所有对手。
  if (forbidden) for (const item of fighters) {
    const blast = releaseCharge(sim, item.person);
    if (blast === 0) continue;
    for (const foe of fighters.filter((other) => other.side !== item.side)) {
      const dealt = Math.max(0, Math.min(blast, foe.person.vitality - 1));
      foe.person.vitality -= dealt;
      foe.taken += dealt;
    }
  }
  const strengths = new Map(fighters.map((item) => [item.person.id, power(item.person)]));
  const distance = new Map<string, number>();
  const key = (a: Fighter, b: Fighter): string => (a.side === 0 ? `${a.person.id}:${b.person.id}` : `${b.person.id}:${a.person.id}`);
  // 有一方带弓，这一对从远处开始。
  const gap = (a: Fighter, b: Fighter): number => distance.get(key(a, b)) ?? (armed && (weaponOf(sim, a.person) === 'bow' || weaponOf(sim, b.person) === 'bow') ? 2 : 1);
  const log: LogLine[] = [];
  const captured: [Fighter, Fighter][] = [];
  const killed: Person[] = [];
  /** 谁制住或杀死了谁。战后的处置都从这里走。 */
  const defeated: { victor: Person; loser: Person; fate: 'captured' | 'killed' }[] = [];
  const standing = (side: 0 | 1): Fighter[] => fighters.filter((item) => item.side === side && item.state === 'up');
  const weakest = (list: Fighter[]): Fighter | undefined => [...list].sort((a, b) => a.person.vitality - b.person.vitality || a.person.id - b.person.id)[0];
  let rounds = 0;
  // 本回合谁在打谁。合力出招（几个人同一回合打同一个目标）从这里接。
  const aimed = new Map<number, number[]>();
  // 合力出招占掉全队这一回合的行动；收招时露出破绽，到下一次行动才收得回。
  const committed = new Set<Fighter>();
  const acted = new Set<Fighter>();
  const spent = new Set<number>();
  const combos: [combo: string, members: number[]][] = [];
  /** 这一场里头一回当众使出血继招式的人。 */
  const unveiled: Person[] = [];
  /** 叫过通灵兽的那几边：每方一场只叫得出一只。 */
  const calledBy = new Set<0 | 1>();
  const summons: [beast: number, owner: number, family: string, name: string][] = [];
  const callable = (actor: Fighter): boolean => armed && actor.beast === undefined && !calledBy.has(actor.side) && mayCall(w, actor.person);
  const call = (actor: Fighter): void => {
    const owner = actor.person;
    owner.chakra -= callCost(owner);
    owner.energy -= KIN_BEAST.callEnergy;
    calledBy.add(actor.side);
    const person = summoned(owner);
    fighters.push({
      person, side: actor.side, state: 'up', guard: false, exposed: false, taken: 0, worst: { damage: 0, area: 'torso' }, used: new Set<Arm>(), orders: [],
      beast: { owner: actor, moves: movesOfFamily(owner.summon!.family), max: person.vitality },
    });
    strengths.set(person.id, strengths.get(owner.id)!);
    summons.push([person.id, owner.id, owner.summon!.family, person.name]);
  };
  const deployable = (actor: Fighter): boolean => armed && actor.beast === undefined && mayDeploy(actor.person) && !fighters.some((item) => item.beast?.puppet === true && item.beast.owner === actor);
  const deploy = (actor: Fighter): void => {
    const owner = actor.person;
    owner.energy -= WAY.call;
    const person = deployed(owner);
    fighters.push({
      person, side: actor.side, state: 'up', guard: false, exposed: false, taken: 0, worst: { damage: 0, area: 'torso' }, used: new Set<Arm>(), orders: [],
      beast: { owner: actor, moves: puppetMoves(owner), max: person.vitality, puppet: true },
    });
    strengths.set(person.id, strengths.get(owner.id)!);
    summons.push([person.id, owner.id, 'puppet', person.name]);
  };
  /** 傀儡还立着时，主人躲在后面：打不到，自己也只能操线。 */
  const screened = (actor: Fighter): boolean => fighters.some((item) => item.beast?.puppet === true && item.beast.owner === actor && item.state === 'up');
  /** 这一边打得着的对手。 */
  const reach = (side: 0 | 1): Fighter[] => standing(side).filter((item) => !screened(item));
  const mayCharge = (actor: Fighter): boolean => armed && actor.sage === undefined && actor.person.summon?.sage !== undefined;
  /** 仙人模式此刻添的加成：蓄力那一回合还没有，撑过几回合后反过来虚弱。 */
  const sagely = (actor: Fighter): { dealt: number; taken: number } => (actor.sage === undefined || rounds <= actor.sage ? { dealt: 0, taken: 0 }
    : rounds <= actor.sage + SAGE.rounds ? { dealt: SAGE.dealt, taken: SAGE.taken } : { dealt: SAGE.weakDealt, taken: SAGE.weakTaken });
  const dealtBonus = (actor: Fighter): number => (edges.get(actor.person.id)?.dealt ?? 0) + sagely(actor).dealt;
  const takenCut = (actor: Fighter): number => Math.min(70, (edges.get(actor.person.id)?.taken ?? 0) + sagely(actor).taken);
  /** 主人撑不住了，通灵兽就回去。 */
  const dismiss = (): void => {
    for (const item of fighters) {
      if (item.beast === undefined || item.state !== 'up') continue;
      const { owner } = item.beast;
      if (owner.state === 'up' && owner.person.vitality >= (item.beast.puppet === true ? WAY.hold : KIN_BEAST.hold)) continue;
      item.state = 'gone';
      log.push([rounds, item.person.id, 'unsummon', null, null, null]);
    }
  };
  // 亲自打：受控角色在场且给了指令序列。同伴的方针与对手的打算只在这时有。
  const hero = sim.script === undefined ? undefined : fighters.find((item) => sim.isPlayer(item.person));
  let manual = hero !== undefined;
  let choice = null as DuelChoice | null;
  const intents = new Map<number, Intent>();
  let opening = true;
  // 底牌和底细只在受控角色在场时算数。
  const watched = fighters.find((item) => sim.isPlayer(item.person));
  /** 这一招对那个人来说是不是从没见过的底牌。受控角色打探过的招不算。 */
  const surprise = (actor: Fighter, target: Fighter, technique: TechniqueDef): boolean => watched !== undefined && isTrump(actor.person, technique)
    && !(target === watched && dossierOf(sim, actor.person.id)?.arts.includes(technique.id) === true);
  const ground = plan.war?.province ?? plan.exam?.province;
  const teams = w.teams ?? [];
  // 地形与天时只在受控角色在场时算数。
  const scene = watched === undefined ? null : sceneOf(w, sim.c.provinces, ground ?? watched.person.loc);
  const formation = (actor: Fighter): Formation | null => plan.war?.formations[actor.side] ?? null;
  const best = (person: Person): number => masteryBP(Math.max(...COMBAT_SKILLS.map((skill) => person.skills[skill])));
  /**
   * 战场上倒下的人：自己这边还站得住或退得有序，多半抬得回去；溃散或被人多围住，才容易落下。
   * 落下的人由对面处置，补刀、擒走还是放过看各人性情；受控角色照自己的指令。掩护伤员的固守阵抬回的机会大得多。
   */
  const settleFallen = (): void => {
    for (const fallen of fighters.filter((item) => item.state === 'down')) {
      const mates = fighters.filter((item) => item.side === fallen.side);
      const foes = fighters.filter((item) => item.side !== fallen.side);
      const victor = foes.find((item) => item.state === 'up');
      if (victor === undefined) continue;
      const held = mates.some((item) => item.state === 'up' || item.state === 'gone') && foes.length < 2 * mates.length;
      const cover = formation(fallen) === 'guard';
      // 同队有医师撑着，倒下的更容易抬回去。
      const medic = mates.some((item) => item !== fallen && item.state !== 'down' && item.state !== 'dead' && rankOf(item.person, 'healer') > 0);
      if (sim.chance(stream, Math.min(9900, (held ? (cover ? 9700 : 8500) : cover ? 7500 : 4500) + (medic ? MEDIC_CARRY : 0) + (plan.war?.carry?.[fallen.side] ?? 0)))) continue;
      const home = plan.war?.nations?.[victor.side];
      const rule = home?.customs.captives ?? 'plain';
      const own = sim.isPlayer(victor.person) ? victor.orders.find((item) => item.action === 'finish' || item.action === 'restrain' || item.action === 'aid')?.action ?? null : null;
      const { empathy, ambition } = victor.person.temper;
      const fate = sim.isPlayer(victor.person) ? own : empathy < CUSTOMS.fate[rule].finish ? 'finish' : ambition >= CUSTOMS.fate[rule].restrain && fallen.person.freed !== w.month ? 'restrain' : null;
      // 违背本国规矩：不留活口的国里手软，厚待俘虏的国里补刀。
      const breach = (rule === 'noquarter' && fate !== 'finish') || (rule === 'mercy' && fate === 'finish');
      if (breach && home !== undefined && home.ruler !== null && home.ruler !== victor.person.id) {
        sim.relate(home.ruler, victor.person.id, { trust: -CUSTOMS.breachTrust });
        if (sim.isPlayer(victor.person)) sim.fame(victor.person, -CUSTOMS.breachRenown);
      }
      if (fate === 'aid') continue;
      if (fate === 'finish') {
        fallen.state = 'dead';
        killed.push(fallen.person);
      } else if (fate === 'restrain') {
        fallen.state = 'captured';
        captured.push([victor, fallen]);
      }
      if (fate !== null) defeated.push({ victor: victor.person, loser: fallen.person, fate: fate === 'finish' ? 'killed' : 'captured' });
      if (fate !== null) log.push([rounds, victor.person.id, fate, fallen.person.id, null, null]);
    }
  };
  /** 同归印：被打倒的一刻引爆，自己必死，带不带得走动手的人看熟练度。 */
  const detonate = (by: Fighter, fallen: Fighter): void => {
    if (!forbidden || by.beast !== undefined || fallen.state !== 'down' || by.side === fallen.side || !wields(sim, fallen.person, 'mutual')) return;
    const success = sim.chance('kinjutsu', takeChance(fallen.person));
    fallen.state = 'dead';
    killed.push(fallen.person);
    if (success) {
      by.state = 'dead';
      killed.push(by.person);
    } else {
      by.person.vitality = Math.min(by.person.vitality, 100);
      by.taken = Math.max(by.taken, 750);
    }
    sim.emit('kin_mutual', [fallen.person.id, by.person.id], { success }, sim.isPlayer(fallen.person) || sim.isPlayer(by.person) ? 3 : 2);
  };
  const surplus = (actor: Fighter): number => {
    const foes = standing(actor.side === 0 ? 1 : 0);
    if (foes.length < 2) return 0;
    const lead = best(actor.person) - Math.floor(foes.reduce((total, item) => total + best(item.person), 0) / foes.length);
    return clamp(Math.floor(lead / 3000), 0, 2);
  };
  /** 阵法决定先打谁：单挑盯住对位的人，围攻盯最强的，别的捡最弱的。 */
  const aim = (actor: Fighter, list: Fighter[]): Fighter | undefined => {
    if (manual && choice !== null && actor !== hero && actor.side === hero!.side) {
      const { stance, focus } = choice;
      const wanted = stance === 'focus' ? list.find((item) => item.person.id === focus)
        : stance === 'cover' ? list.find((item) => intents.get(item.person.id)?.target === hero!.person.id) : undefined;
      if (wanted !== undefined) return wanted;
    }
    const way = formation(actor);
    if (way === 'duel') {
      const mine = fighters.filter((item) => item.side === actor.side);
      const theirs = fighters.filter((item) => item.side !== actor.side);
      const opposite = theirs[mine.indexOf(actor) % theirs.length];
      if (list.includes(opposite)) return opposite;
    }
    return way === 'gang' ? [...list].sort((a, b) => best(b.person) - best(a.person) || a.person.id - b.person.id)[0] : weakest(list);
  };

  /** 这个人此刻放得出的组合招：队员都在这一边站着、没露破绽、本回合还没动，各自付得起。 */
  const ready = (actor: Fighter, wanted: string | null): { team: number; combo: ComboDef; members: Fighter[] }[] =>
    teams.flatMap((team, index) => {
      const combo = comboDef(team.combo);
      if (combo === undefined || spent.has(index) || (wanted !== null && combo.id !== wanted) || !team.members.includes(actor.person.id)) return [];
      const members = team.members.map((id) => fighters.find((item) => item.person.id === id && item.side === actor.side));
      const able = members.every((item, i) => item !== undefined && item.state === 'up' && !item.exposed && (item === actor || !acted.has(item))
        && canPay(item.person, sim.c.get('techniques', combo.roles[i])));
      return able ? [{ team: index, combo, members: members as Fighter[] }] : [];
    });
  /**
   * 放组合招。自己挑的时候只在值得时出手：对面有远强于队员的人，或只剩一个对手、这一击能放倒单人放不倒的。
   */
  const worthy = (actor: Fighter, wanted: string | null): { team: number; combo: ComboDef; members: Fighter[]; target: Fighter } | null => {
    const enemies = reach(actor.side === 0 ? 1 : 0);
    for (const { team, combo, members } of ready(actor, wanted)) {
      const people = members.map((item) => item.person);
      const level = Math.floor(people.reduce((total, person) => total + best(person), 0) / people.length);
      const strong = [...enemies].sort((a, b) => best(b.person) - best(a.person) || a.person.id - b.person.id)[0];
      const finisher = comboDamage(sim, combo, people, 0);
      const target = wanted !== null ? aim(actor, enemies)
        : best(strong.person) > level + 1000 ? strong
          : enemies.length === 1 && strong.person.vitality <= finisher && strong.person.vitality > Math.floor(finisher / members.length) ? strong : undefined;
      if (target !== undefined) return { team, combo, members, target };
    }
    return null;
  };
  /** 倒下的人躺在场上，倒下的通灵兽直接回去。 */
  const fell = (target: Fighter): void => {
    target.state = target.beast === undefined ? 'down' : 'gone';
    if (target.beast !== undefined) log.push([rounds, target.person.id, 'unsummon', null, null, null]);
  };
  const unite = (actor: Fighter, round: number, wanted: string | null, picked?: Fighter): boolean => {
      const found = worthy(actor, wanted);
      if (found === null) return false;
      const { team, combo, members } = found;
      const target = picked ?? found.target;
      const people = members.map((item) => item.person);
      const level = Math.floor(people.reduce((total, person) => total + best(person), 0) / people.length);
      spent.add(team);
      members.forEach((member, i) => {
        const cost = comboCost(member.person, sim.c.get('techniques', combo.roles[i]));
        member.person.chakra -= cost.chakra;
        member.person.energy -= cost.energy;
        acted.add(member);
        committed.add(member);
        member.guard = false;
      });
      combos.push([combo.id, people.map((person) => person.id)]);
      const edge = best(target.person) - level;
      const rate = comboNature(combo, people, provinceNature(sim.c, plan.war?.province ?? plan.exam?.province ?? actor.person.loc), target.person);
      const damage = Math.floor((comboDamage(sim, combo, people, edge) * rate) / 100);
      let dealt: number | null = null;
      if (sim.chance(stream, comboChance(combo, people, target.person, target.exposed, edge))) {
        const cover = war && formation(target) === 'guard' ? 40 : 0;
        const plate = armed ? armorBlock(sim, target.person, combo.area) : 0;
        const lean = armed ? Math.floor((100 + Math.max(...members.map(dealtBonus))) * (100 - takenCut(target))) : 10000;
        dealt = Math.min(Math.max(20, Math.floor((damage * lean) / 10000) - (target.guard ? 75 : 0) - cover - plate), target.person.vitality);
        target.person.vitality -= dealt;
        target.taken += dealt;
        target.guard = false;
        if (dealt > target.worst.damage) target.worst = { damage: dealt, area: combo.area };
        if (armed && members.some((item) => usesPoison(item.person, sim.isPlayer(item.person)))) target.venom = true;
        if (target.person.vitality === 0) fell(target);
      }
      for (const member of members) member.exposed = true;
      log.push([round, actor.person.id, 'strike', target.person.id, combo.id, dealt]);
      detonate(actor, target);
      return true;
  };

  const holds = (actor: Fighter, rule: Order): boolean => {
    const enemies = reach(actor.side === 0 ? 1 : 0);
    const { person } = actor;
    return rule.when === 'always' || (rule.when === 'energy_below' && person.energy < rule.threshold) || (rule.when === 'vitality_below' && person.vitality < rule.threshold)
      || (rule.when === 'ally_down' && fighters.some((item) => item.side === actor.side && item !== actor && item.state === 'down'))
      || (rule.when === 'enemy_exposed' && enemies.some((item) => item.exposed));
  };
  /** 同队有人章法里点名了这一招、条件已到、本回合还没动：自己先按住不出手，等对方起手。 */
  const waiting = (actor: Fighter): boolean => fighters.some((leader) => leader !== actor && !(manual && leader === hero) && leader.side === actor.side && leader.state === 'up' && !acted.has(leader)
    && leader.orders.some((rule) => rule.action === 'strike' && rule.technique !== null && comboDef(rule.technique) !== undefined && holds(leader, rule)
      && ready(leader, rule.technique).some((item) => item.members.includes(actor))));

  /** 通灵兽这一回合想怎么办：够得着就挑最好的一招打，够不着就逼近。 */
  const beastPlan = (actor: Fighter): { target: Fighter; technique: TechniqueDef | null } | null => {
    const enemies = reach(actor.side === 0 ? 1 : 0);
    const value = (move: TechniqueDef): number => (6500 + move.hit) * (200 + move.power);
    const options = enemies.flatMap((target) => actor.beast!.moves.filter((move) => move.distances.includes(gap(actor, target))).map((technique) => ({ target, technique })))
      .sort((a, b) => value(b.technique) - value(a.technique) || (a.technique.id < b.technique.id ? -1 : 1));
    const target = aim(actor, (options.length > 0 ? options.map((item) => item.target) : enemies));
    if (target === undefined) return null;
    return { target, technique: options.find((item) => item.target === target)?.technique ?? null };
  };

  const act = (actor: Fighter, round: number): void => {
    const enemies = reach(actor.side === 0 ? 1 : 0);
    if (actor.beast !== undefined) {
      const found = beastPlan(actor);
      if (found === null) return;
      const { target, technique } = found;
      if (technique === null) {
        distance.set(key(actor, target), Math.max(0, gap(actor, target) - 1));
        log.push([round, actor.person.id, 'advance', target.person.id, null, null]);
        return;
      }
      return attack(actor, target, technique, (to, name, damage) => log.push([round, actor.person.id, 'strike', to?.person.id ?? null, name ?? null, damage ?? null]));
    }
    const fallen = fighters.filter((item) => item.side !== actor.side && item.state === 'down');
    const allyDown = fighters.find((item) => item.side === actor.side && item !== actor && item.state === 'down');
    for (const rule of actor.orders) {
      const { person } = actor;
      if (!holds(actor, rule)) continue;
      if (screened(actor) && (rule.action === 'strike' || rule.action === 'tool' || rule.action === 'advance' || rule.action === 'feint')) continue;
      const write = (target: Fighter | null, technique: string | null = null, damage: number | null = null): void => {
        log.push([round, person.id, rule.action, target?.person.id ?? null, technique, damage]);
      };
      switch (rule.action) {
        case 'summon':
          if (enemies.length === 0 || !callable(actor)) continue;
          call(actor);
          return write(null);
        case 'puppet':
          if (enemies.length === 0 || !deployable(actor)) continue;
          deploy(actor);
          return write(null);
        case 'sage':
          if (enemies.length === 0 || !mayCharge(actor)) continue;
          actor.sage = round;
          return write(null);
        case 'guard':
          actor.guard = true;
          return write(null);
        case 'advance': {
          const target = aim(actor, enemies.filter((item) => gap(actor, item) > 0));
          if (target === undefined) continue;
          distance.set(key(actor, target), gap(actor, target) - 1);
          return write(target);
        }
        case 'feint': {
          const target = weakest(enemies.filter((item) => !item.exposed));
          if (target === undefined || person.energy < 30) continue;
          // 佯攻只对接下来行动的人有意义；已无后手时跳过。
          if (!fighters.some((item) => item.side === actor.side && item.state === 'up' && item !== actor) && round % 2 === 0) continue;
          person.energy -= 30;
          target.exposed = true;
          return write(target);
        }
        case 'assist': {
          // 战场上倒下的人打完才抬得回来。
          if (war || allyDown === undefined || person.energy < 100) continue;
          person.energy -= 100;
          allyDown.person.vitality = 1;
          allyDown.state = 'up';
          return write(allyDown);
        }
        case 'restrain': {
          const target = weakest(fallen.filter((item) => item.person.freed !== w.month));
          // 战场上的处置打完再算。
          if (war || plan.mode !== 'hostile' || target === undefined) continue;
          target.state = 'captured';
          captured.push([actor, target]);
          defeated.push({ victor: person, loser: target.person, fate: 'captured' });
          return write(target);
        }
        case 'finish': {
          const target = weakest(fallen);
          if (war || plan.mode !== 'hostile' || target === undefined) continue;
          target.state = 'dead';
          killed.push(target.person);
          defeated.push({ victor: person, loser: target.person, fate: 'killed' });
          return write(target);
        }
        // 打完再救，回合里不占行动。
        case 'aid': continue;
        case 'retreat': {
          if (enemies.length === 0) continue;
          const chaser = Math.max(...enemies.map((item) => effective(item.person, 'agi')));
          const away = sim.chance(stream, clamp(5000 + Math.floor((effective(person, 'agi') - chaser) / 2) - (scarred(person, 'leg') ? SCAR.retreat : 0) + (scene === null ? 0 : sceneRetreat(scene)), 1000, 9000));
          if (away) actor.state = 'gone';
          return write(null, null, away ? 1 : null);
        }
        case 'strike': {
          // 章法里点名了组合招就用组合招，放不出照下一条。没点名的旁人值得时自己合力出手，队里有受控角色则听其章法。
          if (rule.technique !== null && comboDef(rule.technique) !== undefined) {
            if (unite(actor, round, rule.technique)) return;
            continue;
          }
          if (rule.technique === null && !sim.isPlayer(person) && !teams.some((team) => team.members.includes(person.id) && team.members.includes(w.player.id ?? -1)) && unite(actor, round, null)) return;
          const options = enemies.map((target) => ({ target, technique: bestTechnique(sim, person, gap(actor, target), rule.technique, armed, target.person, plan.war?.province ?? plan.exam?.province) })).filter((item) => item.technique !== null);
          const exposed = options.filter((item) => item.target.exposed);
          const pool = exposed.length > 0 ? exposed : options;
          const target = aim(actor, pool.map((item) => item.target));
          if (target === undefined) continue;
          const technique = pool.find((item) => item.target === target)!.technique!;
          return strike(actor, target, technique, write);
        }
        case 'tool': {
          if (!armed) continue;
          const wanted = rule.technique as GearId | null;
          // 自动选择：缺体力才服丸，己方有人挨了打又没守着才开结界，别的看够不够得着。
          const useful = (id: GearId): boolean => (id === 'pill' ? person.energy < 200
            : id === 'wardscroll' ? standing(actor.side).some((mate) => mate.taken > 0 && !mate.guard)
              : enemies.some((foe) => TOOL_ATTACK[id]!.distances.includes(gap(actor, foe)) && (id !== 'drain' || foe.person.energy >= DRAIN / 2)));
          const item = person.gear.pouch.find((id) => (wanted === null ? useful(id) : id === wanted));
          if (item === undefined) continue;
          if (item === 'pill' || item === 'wardscroll') return useSupport(actor, item, write);
          const technique = TOOL_ATTACK[item]!;
          const target = aim(actor, enemies.filter((foe) => technique.distances.includes(gap(actor, foe))));
          if (target === undefined) continue;
          return useTool(actor, target, item, write);
        }
      }
    }
  };

  type Write = (target: Fighter | null, technique?: string | null, damage?: number | null) => void;
  const strike = (actor: Fighter, aimedAt: Fighter, technique: TechniqueDef, write: Write): void => {
    const { person } = actor;
    let target = aimedAt;
    const crowd = aimed.get(target.person.id) ?? [];
    aimed.set(target.person.id, [...crowd, person.id]);
    // 挤在一起打一个人，会误伤自己人。
    const mates = standing(actor.side).filter((item) => item !== actor);
    if (war && crowd.length > 0 && mates.length > 0 && sim.chance(stream, Math.min(3000, 500 * crowd.length))) target = sim.pick(stream, mates);
    spend(person, technique);
    if (armOf(technique) === 'throw') remove(person, 'shuriken');
    attack(actor, target, technique, write);
  };
  const useSupport = (actor: Fighter, item: 'pill' | 'wardscroll', write: Write): void => {
    const { person } = actor;
    remove(person, item);
    if (item === 'pill') {
      person.energy = Math.min(1000, person.energy + PILL_ENERGY);
      recoverChakra(person);
    } else for (const mate of standing(actor.side)) mate.guard = true;
    write(null, item);
  };
  const useTool = (actor: Fighter, target: Fighter, item: GearId, write: Write): void => {
    aimed.set(target.person.id, [...(aimed.get(target.person.id) ?? []), actor.person.id]);
    remove(actor.person, item);
    attack(actor, target, TOOL_ATTACK[item]!, write);
  };

  // ---------- 亲自打 ----------

  /** 照这个人的章法，这一回合打算做什么。只看不动，也不抽随机数。 */
  const intend = (actor: Fighter): Intent => {
    const enemies = reach(actor.side === 0 ? 1 : 0);
    const { person } = actor;
    const plain = (move: Intent['move'], target: Fighter | null = null, technique: string | null = null): Intent => ({ move, target: target?.person.id ?? null, technique });
    if (actor.beast !== undefined) {
      const found = beastPlan(actor);
      return found === null ? plain('guard') : found.technique === null ? plain('advance', found.target) : plain('strike', found.target, found.technique.id);
    }
    for (const rule of actor.orders) {
      if (!holds(actor, rule)) continue;
      if (screened(actor) && (rule.action === 'strike' || rule.action === 'tool' || rule.action === 'advance' || rule.action === 'feint')) continue;
      if (rule.action === 'puppet' && deployable(actor)) return plain('puppet');
      if (rule.action === 'guard') return plain('guard');
      if (rule.action === 'summon' && callable(actor)) return plain('summon');
      if (rule.action === 'sage' && mayCharge(actor)) return plain('sage');
      if (rule.action === 'retreat') return plain('retreat');
      if (rule.action === 'advance') {
        const target = aim(actor, enemies.filter((item) => gap(actor, item) > 0));
        if (target !== undefined) return plain('advance', target);
      }
      if (rule.action === 'feint' && person.energy >= 30) {
        const target = weakest(enemies.filter((item) => !item.exposed));
        if (target !== undefined) return plain('feint', target);
      }
      if (rule.action === 'tool' && armed) {
        const item = person.gear.pouch.find((id) => (rule.technique === null || rule.technique === id) && TOOL_ATTACK[id] !== undefined);
        if (item !== undefined) {
          const target = aim(actor, enemies.filter((foe) => TOOL_ATTACK[item]!.distances.includes(gap(actor, foe))));
          if (target !== undefined) return plain('tool', target, item);
        }
      }
      if (rule.action === 'strike') {
        const named = rule.technique !== null && comboDef(rule.technique) !== undefined;
        if (named || rule.technique === null) {
          const together = worthy(actor, rule.technique);
          if (together !== null) return plain('combo', together.target, together.combo.id);
          if (named) continue;
        }
        const options = enemies.map((target) => ({ target, technique: bestTechnique(sim, person, gap(actor, target), rule.technique, armed, target.person, ground) })).filter((item) => item.technique !== null);
        const exposed = options.filter((item) => item.target.exposed);
        const pool = exposed.length > 0 ? exposed : options;
        const target = aim(actor, pool.map((item) => item.target));
        if (target !== undefined) return plain('strike', target, pool.find((item) => item.target === target)!.technique!.id);
      }
    }
    return plain('guard');
  };

  const find = (id: number | null): Fighter | undefined => fighters.find((item) => item.person.id === id);
  const teamCombos = (actor: Fighter) => ready(actor, null);
  const techniqueNow = (actor: Fighter, id: string): TechniqueDef | undefined =>
    [...sim.c.techniques.filter((item) => actor.person.techniques.includes(item.id)), ...(armed ? [...movesOf(sim, actor.person), ...eyeMoves(actor.person), ...bladeMoves(sim.w, actor.person)] : []), ...(actor.beast?.moves ?? [])].find((item) => item.id === id);

  /** 受控角色这一回合能做的事。 */
  const options = (): DuelOption[] => {
    const me = hero!;
    const enemies = reach(me.side === 0 ? 1 : 0);
    const { person } = me;
    const ids = (list: readonly Fighter[]): number[] => list.map((item) => item.person.id);
    const list: DuelOption[] = [];
    const known = [...sim.c.techniques.filter((item) => person.techniques.includes(item.id)), ...(armed ? [...movesOf(sim, person), ...eyeMoves(person), ...bladeMoves(sim.w, person)] : [])];
    for (const technique of known) {
      const targets = enemies.filter((foe) => technique.distances.includes(gap(me, foe)));
      if (affordable(person, technique) && targets.length > 0) list.push({ move: 'strike', technique: technique.id, targets: ids(targets), trump: isTrump(person, technique) });
    }
    for (const { combo } of teamCombos(me)) list.push({ move: 'strike', technique: combo.id, targets: ids(enemies) });
    if (callable(me)) list.push({ move: 'summon', technique: null, targets: [] });
    if (mayCharge(me)) list.push({ move: 'sage', technique: null, targets: [] });
    if (deployable(me)) list.push({ move: 'puppet', technique: null, targets: [] });
    list.push({ move: 'guard', technique: null, targets: [] });
    if (person.energy >= DODGE.energy) list.push({ move: 'dodge', technique: null, targets: [] });
    const open = enemies.filter((item) => !item.exposed);
    if (person.energy >= 30 && open.length > 0) list.push({ move: 'feint', technique: null, targets: ids(open) });
    const far = enemies.filter((item) => gap(me, item) > 0);
    if (far.length > 0) list.push({ move: 'advance', technique: null, targets: ids(far) });
    if (armed) {
      for (const item of new Set(person.gear.pouch)) {
        const attackWith = TOOL_ATTACK[item];
        const targets = attackWith === undefined ? [] : enemies.filter((foe) => attackWith.distances.includes(gap(me, foe)));
        if (attackWith === undefined || targets.length > 0) list.push({ move: 'tool', technique: item, targets: ids(targets) });
      }
    }
    const downMates = fighters.filter((item) => item.side === me.side && item !== me && item.state === 'down');
    const downFoes = fighters.filter((item) => item.side !== me.side && item.state === 'down');
    if (!war && downMates.length > 0 && person.energy >= 100) list.push({ move: 'assist', technique: null, targets: ids(downMates) });
    if (!war && plan.mode === 'hostile' && downFoes.length > 0) {
      const holdable = downFoes.filter((item) => item.person.freed !== w.month);
      if (holdable.length > 0) list.push({ move: 'restrain', technique: null, targets: ids(holdable) });
      list.push({ move: 'finish', technique: null, targets: ids(downFoes) });
    }
    list.push({ move: 'retreat', technique: null, targets: [] });
    return screened(me) ? list.filter((item) => item.move !== 'strike' && item.move !== 'tool' && item.move !== 'advance' && item.move !== 'feint') : list;
  };

  /** 回合开头：露出对手的起手，取下一条指令。返回受控角色这回合是否抢先出手。 */
  const prepare = (round: number): boolean => {
    const me = hero!;
    choice = null;
    intents.clear();
    for (const item of fighters) Object.assign(item, { dodging: false, broken: false, clash: undefined });
    const enemies = standing(me.side === 0 ? 1 : 0);
    if (me.state !== 'up' || enemies.length === 0) return false;
    const seen: Telegraph[] = enemies.map((foe) => {
      const intent = intend(foe);
      intents.set(foe.person.id, intent);
      const used = intent.move === 'strike' && intent.technique !== null ? techniqueNow(foe, intent.technique)
        : intent.move === 'tool' && intent.technique !== null ? TOOL_ATTACK[intent.technique as GearId] : undefined;
      return telegraph(sim, me.person, foe.person, intent, used === undefined ? null : kindOf(used), used === undefined ? null : techniqueNature(used),
        (scouted(sim, foe.person.id) ? INTEL.sight : 0) + (scene === null ? 0 : sceneSight(scene)), used !== undefined && foe.beast === undefined && surprise(foe, me, used));
    });
    const script = sim.script!;
    if (script.used >= script.choices.length) {
      throw new NeedChoice({
        cause: plan.cause ?? null, mode: plan.mode, place: war ? 'war' : plan.exam !== undefined ? 'exam' : 'field', province: ground ?? me.person.loc, round, hero: me.person.id, opening,
        fighters: fighters.map((item) => ({ id: item.person.id, ...(item.beast === undefined ? {} : { beast: { name: item.person.name, max: item.beast.max, owner: item.beast.owner.person.id } }), side: item.side, state: item.state, vitality: item.person.vitality, energy: item.person.energy, chakra: item.person.chakra, gap: item.side === me.side ? null : gap(me, item), exposed: item.exposed, guard: item.guard })),
        telegraphs: seen, options: options(), scene: scene!,
        log: log.map(([at, actor, action, target, technique, damage]) => ({ round: at, actor, action, target, technique, damage })),
        combos,
      });
    }
    const next = script.choices[script.used];
    script.used += 1;
    opening = false;
    if (next.move === 'auto') {
      manual = false;
      intents.clear();
      return false;
    }
    choice = next;
    if (next.stance === 'retreat') {
      for (const mate of fighters.filter((item) => item !== me && item.side === me.side)) mate.orders = [order('always', 'retreat'), order('always', 'guard')];
    }
    if (next.move === 'guard') {
      me.guard = true;
      return true;
    }
    if (next.move === 'dodge') return true;
    if (next.move !== 'strike' || next.technique === null) return false;
    if (comboDef(next.technique) !== undefined) return true;
    const mine = techniqueNow(me, next.technique);
    const foe = find(next.target);
    if (mine === undefined || foe === undefined) return false;
    const intent = intents.get(foe.person.id);
    if (intent === undefined || intent.technique === null) return false;
    const theirs = intent.move === 'strike' ? techniqueNow(foe, intent.technique) : undefined;
    if (theirs === undefined) return false;
    // 体术抢在对方结印之前；属性相克的忍术迎头对冲。
    if (kindOf(mine) === 'melee' && kindOf(theirs) !== 'melee') return true;
    const [own, other] = [techniqueNature(mine), techniqueNature(theirs)];
    if (own !== null && other !== null && BEATS[own] === other && intent.target === me.person.id) {
      me.clash = foe.person.id;
      return true;
    }
    return false;
  };

  /** 按下的指令。做不到就守着。 */
  const command = (actor: Fighter, round: number, picked: DuelChoice): void => {
    const { person } = actor;
    const enemies = reach(actor.side === 0 ? 1 : 0);
    const target = find(picked.target) ?? weakest(enemies);
    const write = (to: Fighter | null, technique: string | null = null, damage: number | null = null): void => {
      log.push([round, person.id, picked.move as OrderAction | 'dodge', to?.person.id ?? null, technique, damage]);
    };
    const allowed = options().find((item) => item.move === picked.move && item.technique === picked.technique
      && (item.targets.length === 0 || (target !== undefined && item.targets.includes(target.person.id))));
    if (allowed === undefined) {
      actor.guard = true;
      log.push([round, person.id, 'guard', null, null, null]);
      return;
    }
    switch (picked.move) {
      case 'summon':
        call(actor);
        return write(null);
      case 'sage':
        actor.sage = round;
        return write(null);
      case 'puppet':
        deploy(actor);
        return write(null);
      case 'guard':
        actor.guard = true;
        return write(null);
      case 'dodge':
        person.energy -= DODGE.energy;
        actor.dodging = true;
        return write(null);
      case 'advance':
        distance.set(key(actor, target!), gap(actor, target!) - 1);
        return write(target!);
      case 'feint':
        person.energy -= 30;
        // 架着的人被虚招骗开。
        target!.guard = false;
        intents.delete(target!.person.id);
        target!.exposed = true;
        return write(target!);
      case 'assist': {
        const mate = find(picked.target)!;
        person.energy -= 100;
        mate.person.vitality = 1;
        mate.state = 'up';
        return write(mate);
      }
      case 'restrain':
      case 'finish':
        target!.state = picked.move === 'finish' ? 'dead' : 'captured';
        if (picked.move === 'finish') killed.push(target!.person);
        else captured.push([actor, target!]);
        defeated.push({ victor: person, loser: target!.person, fate: picked.move === 'finish' ? 'killed' : 'captured' });
        return write(target!);
      case 'retreat': {
        const chaser = Math.max(...enemies.map((item) => effective(item.person, 'agi')));
        const away = sim.chance(stream, clamp(5000 + Math.floor((effective(person, 'agi') - chaser) / 2) - (scarred(person, 'leg') ? SCAR.retreat : 0) + (scene === null ? 0 : sceneRetreat(scene)), 1000, 9000));
        if (away) actor.state = 'gone';
        return write(null, null, away ? 1 : null);
      }
      case 'tool': {
        const item = picked.technique as GearId;
        if (item === 'pill' || item === 'wardscroll') return useSupport(actor, item, write);
        return useTool(actor, target!, item, write);
      }
      case 'strike': {
        const id = picked.technique!;
        if (comboDef(id) !== undefined) {
          unite(actor, round, id, target);
          return;
        }
        const technique = techniqueNow(actor, id)!;
        const intent = intents.get(target!.person.id);
        const theirs = intent?.move === 'strike' && intent.technique !== null ? techniqueNow(target!, intent.technique) : undefined;
        const before = target!.person.vitality;
        strike(actor, target!, technique, write);
        // 近身抢中了正在结印的人，这一手就废了。
        if (theirs !== undefined && kindOf(technique) === 'melee' && kindOf(theirs) !== 'melee' && target!.person.vitality < before && !acted.has(target!) && target!.state === 'up') {
          target!.broken = true;
          log.push([round, person.id, 'broken', target!.person.id, theirs.id, null]);
        }
      }
    }
  };

  /** 轮到一个人：受控角色照指令，看得见打算的对手照打算，其余照章法。 */
  const take = (actor: Fighter, round: number): void => {
    if (!manual) return act(actor, round);
    if (actor === hero && choice !== null) return command(actor, round, choice);
    if (actor.broken === true) return;
    const intent = intents.get(actor.person.id);
    if (intent === undefined) return act(actor, round);
    const target = find(intent.target);
    const write = (to: Fighter | null, technique: string | null = null, damage: number | null = null): void => {
      log.push([round, actor.person.id, intent.move as OrderAction, to?.person.id ?? null, technique, damage]);
    };
    if (intent.move === 'combo' && intent.technique !== null && unite(actor, round, intent.technique, target?.state === 'up' ? target : undefined)) return;
    if (intent.move === 'guard') {
      actor.guard = true;
      return write(null);
    }
    if (intent.move === 'summon' && callable(actor)) {
      call(actor);
      return write(null);
    }
    if (intent.move === 'puppet' && deployable(actor)) {
      deploy(actor);
      return write(null);
    }
    if (intent.move === 'sage' && mayCharge(actor)) {
      actor.sage = round;
      return write(null);
    }
    if (intent.move === 'strike' && target?.state === 'up' && intent.technique !== null) {
      const technique = techniqueNow(actor, intent.technique);
      if (technique !== undefined && affordable(actor.person, technique) && technique.distances.includes(gap(actor, target))) {
        return strike(actor, target, technique, (to, name, damage) => log.push([round, actor.person.id, 'strike', to?.person.id ?? null, name ?? null, damage ?? null]));
      }
    }
    return act(actor, round);
  };

  const attack = (actor: Fighter, target: Fighter, technique: TechniqueDef, write: (target: Fighter | null, technique?: string | null, damage?: number | null) => void): void => {
    const { person } = actor;
    const arm = armOf(technique);
    if (technique.id.startsWith('eye-')) actor.gazed = true;
    const owner = person.stolen?.find((item) => item.art === technique.id)?.clan;
    if (owner !== undefined && fighters.some((other) => other !== actor && other.person.clan === owner)) (actor.shownArts ??= new Set()).add(owner);
    if (armed && arm !== null) actor.used.add(arm);
    if (technique.blood !== undefined && !person.unveiled) {
      person.unveiled = true;
      unveiled.push(person);
    }
    const powerGap = strengths.get(person.id)! - strengths.get(target.person.id)!;
    // 守、近、退在出手时就生效，打不打中都一样；缚要打中才算。
    if (technique.effect === 'guard') actor.guard = true;
    if (technique.effect === 'close') distance.set(key(actor, target), 0);
    if (technique.effect === 'withdraw') distance.set(key(actor, target), 2);
    const weapon = armed ? armOf(technique) : null;
    const holding = plan.exam?.held.includes(person.id) === true;
    const kind = kindOf(technique);
    const trump = actor.side !== target.side && actor.beast === undefined && surprise(actor, target, technique);
    if (watched !== undefined && actor.person.techniques.includes(technique.id)) {
      if (trump) log.push([rounds, person.id, 'trump', target.person.id, technique.id, null]);
      reveal(person, technique.id);
    }
    // 没见过的招无从拆起。
    const answered = manual && !trump && target === hero && actor.side !== target.side;
    const known = actor === watched && scouted(sim, target.person.id) ? INTEL.hit : 0;
    const dodged = answered && target.dodging === true ? DODGE[kind] : 0;
    const parried = answered && target.guard && kind === 'melee';
    const chance = Math.min(9500, hitChance(person, target.person, technique, target.exposed, powerGap) + (weapon === null ? 0 : namedEdge(sim, person, weapon)) - (holding ? HELD.hit : 0) + (trump ? INTEL.trumpHit : 0) + known
      + (scene === null ? 0 : sceneHit(scene, kind, technique.id === 'shuriken' || technique.id === 'tag' || gap(actor, target) === 2)));
    const odds = armed ? clamp(chance - Math.trunc((armorDrag(sim, person) - armorDrag(sim, target.person)) / 4), 1500, 9500) : chance;
    if (!sim.chance(stream, dodged > 0 ? clamp(odds - dodged, 500, 9500) : odds)) {
      // 闪开或架开以后，对方收不住势。
      if (dodged > 0 || parried) actor.caught = true;
      return write(target, technique.id);
    }
    if (parried) actor.caught = true;
    // 格挡挡不住幻术。
    const blocked = (target.guard && !(answered && kind === 'illusion') ? 75 : 0) + (parried ? PARRY : 0) + (armed ? armorBlock(sim, target.person, technique.area) : 0);
    const plain = clamp(120 + Math.floor(effective(person, 'str') / 100) + Math.floor(mastery(person, technique) / 100) + technique.power + damageBonus(person, technique) + (weapon === null ? 0 : makePower(sim, person, weapon)) - blocked, 50, 250);
    let damage = clamp(Math.floor((plain * natureDamage(person, technique, provinceNature(sim.c, plan.war?.province ?? plan.exam?.province ?? person.loc), target.person)) / 100), 40, 300);
    if (scene !== null) damage = Math.floor((damage * scenePower(scene, kind, techniqueNature(technique))) / 100);
    if (war) {
      // 战场上本领差距直接体现在伤害上，强者以一当数人。
      const lead = clamp(best(person) - best(target.person), -6000, 6000);
      damage = Math.floor((damage * (10000 + lead)) / 10000);
      if (formation(target) === 'guard') damage -= 40;
      if (formation(actor) === 'guard') damage -= 25;
      damage = clamp(damage, 20, 400);
    }
    // 人柱力真打时借尾兽之力：打得重，挨得轻。切磋与考场不借。
    if (armed) damage = Math.floor((damage * (100 + dealtBonus(actor)) * (100 - takenCut(target))) / 10000);
    if (holding) damage = Math.floor((damage * HELD.damage) / 100);
    if (answered && target.clash === person.id) damage = Math.floor(damage / 2);
    if (trump) damage = Math.floor((damage * INTEL.trumpDamage) / 100);
    const dealt = Math.min(damage, target.person.vitality);
    target.person.vitality -= dealt;
    target.taken += dealt;
    target.guard = false;
    if (damage > target.worst.damage) target.worst = { damage, area: technique.area };
    if (armed && actor.beast === undefined && usesPoison(person, sim.isPlayer(person))) target.venom = true;
    if (technique.effect === 'bind') target.exposed = true;
    if (technique.id === 'drain') target.person.energy = Math.max(0, target.person.energy - DRAIN);
    write(target, technique.id, dealt);
    if (target.person.vitality === 0) fell(target);
    detonate(actor, target);
  };

  // 伏击：按两边的侦察与本领比一次，得手则对方第一回合露出破绽、只能后手；被识破则反过来。
  let initiative: 0 | 1 | null = null;
  if (war) {
    const ambushers = ([0, 1] as const).filter((side) => plan.war!.formations[side] === 'ambush');
    if (ambushers.length > 0) {
      const scout = (side: 0 | 1): number => Math.floor(fighters.filter((item) => item.side === side)
        .reduce((total, item) => total + effective(item.person, 'foc') + best(item.person) + senseOdds(item.person) / 2, 0) / plan.sides[side].length);
      const side = ambushers.length === 2 ? (scout(0) >= scout(1) ? 0 : 1) : ambushers[0];
      const other = side === 0 ? 1 : 0;
      initiative = sim.chance(stream, clamp(5000 + Math.floor((scout(side) - scout(other)) / 2), 1500, 8500)) ? side : other;
      for (const item of fighters) if (item.side !== initiative) item.exposed = true;
    }
  }
  while (rounds < MAX_ROUNDS && standing(0).length > 0 && standing(1).length > 0) {
    rounds += 1;
    aimed.clear();
    acted.clear();
    const first = (item: Fighter): number => (rounds === 1 && item.side === initiative ? 1 : 0);
    let turn = [...fighters].sort((a, b) => first(b) - first(a) || nimble(b.person) - nimble(a.person) || a.person.id - b.person.id);
    if (manual && prepare(rounds)) turn = [hero!, ...turn.filter((item) => item !== hero)];
    for (const actor of turn) {
      if (standing(0).length === 0 || standing(1).length === 0) break;
      // 已经合力出过手的人这一回合不再动。
      if (actor.state !== 'up' || acted.has(actor)) continue;
      // 亲自打时格挡从回合一开始就架着。
      if (!(manual && actor === hero && choice?.move === 'guard')) actor.guard = false;
      committed.delete(actor);
      if (!(manual && actor === hero) && waiting(actor)) {
        actor.exposed = false;
        continue;
      }
      take(actor, rounds);
      acted.add(actor);
      dismiss();
      // 战场上本领远超对手的人，一回合能出手两三次。
      if (war) {
        for (let extra = surplus(actor); extra > 0 && !committed.has(actor) && actor.state === 'up' && standing(actor.side === 0 ? 1 : 0).length > 0; extra -= 1) take(actor, rounds);
      }
      // 破绽保留到该人下一次行动之前，因此先手佯攻、后手追击都有效。
      if (!committed.has(actor)) actor.exposed = actor.caught === true;
      actor.caught = false;
    }
  }
  // 通灵兽打完就回去，死伤单独记，往后的结算只算人。
  const called = fighters.filter((item) => item.beast !== undefined);
  for (let index = fighters.length - 1; index >= 0; index -= 1) if (fighters[index].beast !== undefined) fighters.splice(index, 1);
  const down = fighters.filter((item) => item.state === 'down').map((item) => item.person.id);
  if (war) settleFallen();
  // 清场：一方全部倒下后，仍站立的人按各自命令处理失能者。
  for (const winner of fighters.filter((item) => item.state === 'up')) {
    if (standing(winner.side === 0 ? 1 : 0).length > 0) break;
    const rule = winner.orders.find((item) => item.when === 'always' && (item.action === 'restrain' || item.action === 'finish'));
    if (rule !== undefined && plan.mode === 'hostile') act({ ...winner, orders: [rule] } as Fighter, rounds);
  }

  const alive = (side: 0 | 1): boolean => standing(side).length > 0;
  const fled = (side: 0 | 1): boolean => fighters.some((item) => item.side === side && item.state === 'gone');
  let result: CombatResult = alive(0) && !alive(1) ? 'win' : alive(1) && !alive(0) ? (fled(0) ? 'escaped' : 'lose') : 'draw';
  if (plan.objective === 'escape' && fled(0) && result === 'draw') result = 'escaped';

  const injured: number[] = [];
  // 受控角色的野外交手：同一个对手一个月里只有头一场长本事、攒交情。
  const player = war || plan.exam !== undefined ? undefined : fighters.find((item) => sim.isPlayer(item.person));
  const rivals = player === undefined ? [] : fighters.filter((item) => item.side !== player.side).map((item) => item.person);
  const worn = player !== undefined && stale(sim, rivals);
  for (const item of fighters) {
    const level = Math.min(plan.mode === 'sparring' ? 1 : war ? 2 : 3, item.taken >= 750 ? 3 : item.taken >= 500 ? 2 : item.taken >= 250 ? 1 : 0);
    if (item.state !== 'dead' && level > 0) {
      addInjury(sim, item.person, { area: item.worst.area ?? AREAS[1], level, months: [0, 2, 4, 8][level] });
      sim.strain(item.person, level * 100);
      injured.push(item.person.id);
      if (item.venom && level >= 2 && sim.chance('poison', POISON.chanceBP)) poison(sim, item.person, level - 1);
    }
    if (item.state !== 'dead') {
      item.person.vitality = Math.max(1, item.person.vitality);
      if (!worn) {
        if (item.taken > 0) sim.addXp(item.person, bestSkill(item.person), 15);
        sim.addXp(item.person, bestSkill(item.person), 15);
        fightChakra(item.person);
        growBody(item.person, [FIGHT_BODY, FIGHT_BODY, FIGHT_BODY]);
        item.person.deeds += 1;
      }
      if (item.person.vitality < 300) {
        epiphany(sim, item.person, bestSkill(item.person), EPIPHANY.brink);
        tryAwaken(sim, item.person, BLOOD_RATE.brink);
      }
      if (!worn) for (const used of item.used) item.person.arms[used] += FIGHT_XP;
      for (const clan of item.shownArts ?? []) expose(sim, item.person, clan);
      if (armed && !worn) eyeAfter(sim, item.person, {
        used: item.gazed === true, brink: item.person.vitality < 300, fled: item.state === 'gone',
        allyDown: fighters.some((other) => other !== item && other.side === item.side && (other.state === 'down' || other.state === 'dead')),
        felled: fighters.some((other) => other.side !== item.side && (other.state === 'down' || other.state === 'dead' || other.state === 'captured')),
      });
    }
  }
  // 打完仍站着的医师急救一个人：先救自己人，仁厚的没有自己人要救时也救对面。
  if (armed) {
    for (const medic of fighters.filter((item) => item.state === 'up' && rankOf(item.person, 'healer') > 0)) {
      const hurt = fighters.filter((item) => item !== medic && item.state !== 'dead' && item.person.injuries.some((injury) => injury.level >= 2 && injury.tended === undefined));
      const patient = hurt.find((item) => item.side === medic.side) ?? (medic.person.temper.empathy >= 6500 && !sim.isPlayer(medic.person) ? hurt[0] : undefined);
      if (patient !== undefined) firstAid(sim, medic.person, patient.person);
    }
  }
  // 章法里写了救治对手：打赢以后，自己或同队的医师给倒下而没被擒杀的对手治伤。
  for (const lead of fighters.filter((item) => sim.isPlayer(item.person) && item.state === 'up' && item.orders.some((rule) => rule.action === 'aid'))) {
    if (!armed || standing(lead.side === 0 ? 1 : 0).length > 0) continue;
    const medics = standing(lead.side).filter((item) => rankOf(item.person, 'healer') > 0);
    for (const foe of fighters.filter((item) => item.side !== lead.side && down.includes(item.person.id) && item.state === 'down')) {
      const medic = medics.find((item) => item.person.energy >= 150);
      if (medic === undefined) break;
      spare(sim, medic.person, foe.person);
      // 记的是你的人情，哪怕动手的是同伴。
      if (medic !== lead) sim.relate(foe.person.id, lead.person.id, { trust: 300, obligation: 300 });
    }
  }
  const shown = war || plan.exam !== undefined ? (fighters.some((item) => sim.isPlayer(item.person)) ? 2 : 1) : plan.mode === 'hostile' ? 3 : 2;
  const event = sim.emit('combat', fighters.map((item) => item.person.id), {
    mode: plan.mode, objective: plan.objective, sides: plan.sides as Json, result, rounds, province: fighters[0].person.loc, log: log as unknown as Json,
    injured, captured: captured.map(([, target]) => target.person.id), killed: killed.map((person) => person.id),
    ...(combos.length > 0 ? { combos: combos as unknown as Json } : {}),
    ...(scene === null ? {} : { weather: scene.weather }),
    ...(summons.length > 0 ? { summons: summons as unknown as Json } : {}),
  }, shown);
  for (const item of called) {
    const { owner, max, puppet } = item.beast!;
    if (owner.state === 'dead') continue;
    if (puppet === true) afterPuppet(sim, owner.person, item.person, max);
    else afterSummon(sim, owner.person, item.person, max, !worn);
  }
  // 真打过一场，路子熟一点。
  if (plan.mode === 'hostile' && !war) for (const item of fighters) if (item.state !== 'dead' && item.person.way !== undefined) train(sim, item.person, WAY.fought);
  // 仙人模式过后整个人掏空。
  for (const item of fighters) {
    if (item.sage === undefined || item.state === 'dead') continue;
    item.person.energy = Math.min(item.person.energy, 100);
    item.person.chakra = Math.floor(item.person.chakra / 5);
    sim.strain(item.person, 100);
  }
  for (const person of unveiled) {
    sim.fame(person, 100);
    sim.emit('blood_revealed', [person.id], { blood: person.blood! }, 2);
  }
  for (const { victor, loser, fate } of defeated) if (fate === 'captured') takeCaptive(sim, victor, loser);
  for (const item of fighters) {
    if (item.state === 'dead' || (war && !sim.isPlayer(item.person))) continue;
    sim.remember(item.person, event, plan.mode === 'hostile' ? 7500 : 2500);
    for (const other of fighters) {
      if (other.side === item.side || other.state === 'dead') continue;
      if (plan.mode === 'sparring') {
        if (!worn) sim.relate(item.person.id, other.person.id, { trust: 50, affection: 25, rivalry: -100 });
      }
      else sim.relate(item.person.id, other.person.id, { rivalry: 500, trust: -500, affection: -300, fear: item.taken >= 500 ? 500 : 0 });
    }
    if (plan.mode !== 'hostile') continue;
    // 出了人命，动手的一方名声受损。
    if (killed.some((victim) => fighters.find((other) => other.person === victim)!.side !== item.side)) sim.fame(item.person, -60);
    const won = (result === 'win' && item.side === 0) || (result === 'lose' && item.side === 1);
    if (won) sim.shape(item.person, { ambition: 100, caution: -100 });
    if (injured.includes(item.person.id) || item.state === 'captured') sim.shape(item.person, { caution: 200 });
  }
  // 死者与俘虏的至亲会记恨动手的一方。
  for (const victim of [...killed, ...captured.map(([, target]) => target.person)]) {
    const side = fighters.find((item) => item.person === victim)!.side;
    const partner = partnerOf(sim, victim.id);
    const kin = [...victim.parents, ...childrenOf(sim, victim.id).map((child) => child.id), ...(partner === null ? [] : [partner])];
    for (const id of kin) {
      if (sim.person(id).died !== null || killed.some((person) => person.id === id)) continue;
      for (const foe of fighters) if (foe.side !== side && foe.state !== 'dead') sim.relate(id, foe.person.id, { rivalry: killed.includes(victim) ? 5000 : 2000, trust: -3000, affection: -2000 });
    }
  }
  // 缴获要赶在死亡结算之前。己方打赢时由受控角色来拿。
  const me = fighters.find((item) => sim.isPlayer(item.person) && item.state === 'up');
  for (const { victor, loser, fate } of defeated) onDefeat(sim, victor, loser, fate);
  for (const { victor, loser } of defeated) bladeDefeat(sim, victor, loser);
  for (const { victor, loser, fate } of defeated) {
    feat(sim, victor);
    const side = fighters.find((item) => item.person === victor)!;
    const taker = me !== undefined && me.side === side.side ? me : side;
    if (taker.state !== 'dead' && taker.state !== 'captured') loot(sim, taker.person, loser, fate === 'killed');
  }
  if (watched !== undefined) {
    for (const foe of fighters.filter((item) => item.side !== watched.side)) {
      const seen = log.filter(([, actor, action, , technique]) => actor === foe.person.id && action === 'strike' && technique !== null && foe.person.techniques.includes(technique)).map((line) => line[4]!);
      if (seen.length > 0) record(sim, foe.person.id, seen);
    }
  }
  if (player !== undefined && !worn) {
    const mine = player.side === 0 ? 'win' : 'lose';
    const theirs = player.side === 0 ? 'lose' : 'win';
    aftermathOf(sim, {
      hero: player.person, foes: rivals, hostile: plan.mode === 'hostile', won: result === mine, lost: result === theirs, brink: player.person.vitality < 300,
      seen: log.filter(([, actor, action, , technique]) => action === 'strike' && technique !== null && rivals.some((foe) => foe.id === actor)).map((line) => line[4]!),
    });
  }
  resolveDeaths(sim, killed.map((person) => ({ person, cause: 'combat' as const })));
  for (const person of burning) {
    burnedOut(sim, person);
    seen(sim, person, fighters.map((item) => item.person));
  }
  for (const person of attended) deadSpent(sim, person, fighters.map((item) => item.person));
  if (armed) for (const item of fighters) if (item.state !== 'dead' && item.state !== 'captured' && item.person.died === null) afterFight(sim, item.person);
  return { result, down, captured: captured.map(([, target]) => target.person.id), killed: killed.map((person) => person.id) };
}

const bestSkill = (person: Person) => (['ninjutsu', 'taijutsu', 'genjutsu'] as const).reduce((a, b) => (person.skills[b] > person.skills[a] ? b : a));

/** 中断活动；师徒双方一起停课。 */
export function abandonActivity(sim: Sim, person: Person): void {
  const activity = person.activity;
  person.activity = null;
  if (activity === null) return;
  // 合练少一个人就作罢。
  if (activity.kind === 'rehearse') for (const id of activity.mates) sim.person(id).activity = null;
  const other = activity.kind === 'teach' ? activity.student : activity.kind === 'learn' ? activity.teacher : null;
  if (other !== null) sim.person(other).activity = null;
}
