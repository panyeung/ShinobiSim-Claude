/**
 * 三条忍者专长路线：傀儡师、封印结界师、感知忍者。见 docs/WAYS.md。
 * 拜师入门，按熟练度升层，一人只能主修一条。守村的结界和感知也是日后发现间谍的接口（watchOver）。
 */
import type { TechniqueDef } from '../content';
import { present, type Sim } from '../sim';
import type { Person, Settlement, WayKind, World } from '../types';
import { emptyArms, emptyGear } from './gear';
import { VOLUME_MID, CONTROL_MID } from './chakra';
import { neighbours } from './civics';
import { bondOf } from './mentor';
import { atLarge } from './rogue';
import { hasSeal, knowsSeal, SEAL_ART } from './tailed';
import { lineStats } from './crafting';
import { move } from './treasury';

export const WAY = {
  age: 144, fee: 10,
  /** 四层各要多少熟练度。 */
  tiers: [0, 200, 500, 900], cap: 1200,
  practice: 25, practiceEnergy: 150, npc: 4, fought: 8,
  /** 傀儡：造一具、修一次的价钱，打一场最多磨掉多少。 */
  build: 8, repairEnergy: 150, wearPer: 25, call: 100, hold: 150,
  /** 结界：耗体力，撑几个月。 */
  wardEnergy: 300, wardMonths: 12,
  trackEnergy: 100, sealEnergy: 300,
  /** 断了传承时有人重新悟出来的机会（万分比）。 */
  findBP: 100, passBP: 80,
} as const;

export const WAYS: Record<WayKind, { name: string; desc: string; tiers: readonly [string, string, string, string]; does: readonly string[] }> = {
  puppet: { name: '傀儡师', desc: '自己打造、修理一具傀儡，放它上阵代打，本人躲在后面。', tiers: ['学徒', '操偶手', '匠偶师', '傀儡宗师'],
    does: ['造一具本命傀儡，打斗里放出去代打', '傀儡更结实、打得更重', '傀儡招式更狠', '傀儡接近真人高手'] },
  seal: { name: '封印结界师', desc: '布结界守村，封住尾兽和禁术。', tiers: ['描印人', '结界手', '封印师', '大封师'],
    does: ['真打时少受一点伤', '可以在本国镇子布结界，可以少受更多伤', '学会锁灵印，可以封住别人的禁术', '结界最稳'] },
  sense: { name: '感知忍者', desc: '提前发现伏击，追踪叛忍。', tiers: ['辨息', '听脉', '远感', '通感'],
    does: ['打得更准，有机会提前发现伏击', '能追踪同省和邻省的叛忍', '伏击很难近身', '天下的叛忍都追得到'] },
};

export const tierOf = (person: Person): number => (person.way === undefined ? -1 : WAY.tiers.filter((need) => person.way!.xp >= need).length - 1);
const tierIn = (person: Person, kind: WayKind): number => (person.way?.kind === kind ? tierOf(person) : -1);
export const holdersOf = (sim: Sim, kind: WayKind): Person[] => sim.living.filter((person) => person.way?.kind === kind);

/** 熟练度涨一截；升层时说一声，封印师到第三层学会锁灵印。 */
export function train(sim: Sim, person: Person, amount: number): void {
  if (person.way === undefined) return;
  const before = tierOf(person);
  person.way.xp = Math.max(0, Math.min(WAY.cap, person.way.xp + amount));
  const after = tierOf(person);
  if (after === before) return;
  sim.emit('way_rank', [person.id], { way: person.way.kind, rank: WAYS[person.way.kind].tiers[after] }, sim.isPlayer(person) ? 3 : 1);
  if (person.way.kind === 'seal' && after >= 2 && hasSeal(sim) && !knowsSeal(person)) person.techniques.push(SEAL_ART);
}

// ---------- 入门与修习 ----------

function fitProblem(sim: Sim, person: Person): string | null {
  if (person.way !== undefined) return 'WAY_ALREADY';
  return sim.age(person) < WAY.age || person.ninja < 1 ? 'WAY_TOO_GREEN' : null;
}

/** 父母和师父不收束脩。 */
export const wayFee = (sim: Sim, person: Person, master: Person): number =>
  person.parents.includes(master.id) || bondOf(sim, person.id)?.mentor === master.id ? 0 : WAY.fee;

export function apprenticeProblem(sim: Sim, person: Person, master: Person | undefined): string | null {
  if (master === undefined || master.id === person.id || master.way === undefined || !present(master) || master.loc !== person.loc) return 'WAY_NO_MASTER';
  const problem = fitProblem(sim, person);
  if (problem !== null) return problem;
  if (tierOf(master) < 1) return 'WAY_MASTER_GREEN';
  if (sim.relation(master.id, person.id).trust < 0 || sim.relation(master.id, person.id).rivalry > 0) return 'WAY_DISTRUSTED';
  return person.coins < wayFee(sim, person, master) ? 'INSUFFICIENT_COINS' : null;
}

export function apprentice(sim: Sim, person: Person, master: Person): void {
  const paid = move(person, master, wayFee(sim, person, master));
  person.way = { kind: master.way!.kind, xp: 0 };
  sim.relate(person.id, master.id, { trust: 500, obligation: 800 });
  sim.emit('way_joined', [person.id, master.id], { way: person.way.kind, paid }, sim.isPlayer(person) || sim.isPlayer(master) ? 3 : 1);
}

export function practiceWayProblem(sim: Sim, person: Person): string | null {
  if (person.way === undefined) return 'WAY_NONE';
  if (person.way.xp >= WAY.cap) return 'WAY_MASTERED';
  if (sim.acted(`way/${person.id}`)) return 'ALREADY_ACTED';
  return person.energy < WAY.practiceEnergy ? 'INSUFFICIENT_ENERGY' : null;
}

export function practiceWay(sim: Sim, person: Person): void {
  person.energy -= WAY.practiceEnergy;
  sim.markActed(`way/${person.id}`);
  train(sim, person, WAY.practice);
  sim.emit('way_practiced', [person.id], { way: person.way!.kind, xp: person.way!.xp }, 1);
}

// ---------- 傀儡 ----------

const PUPPET_NAMES = ['黑蓑', '白面', '长臂', '百足', '铁匣', '纸伞', '独眼', '哑钟'];
export const puppetName = (owner: Person): string => `傀儡「${PUPPET_NAMES[owner.id % PUPPET_NAMES.length]}」`;
export const repairCost = (person: Person): number => Math.ceil((100 - (person.way?.puppet?.wear ?? 100)) / WAY.wearPer);
const townOf = (sim: Sim, person: Person): Settlement | undefined => sim.mainSettlement(person.loc);

export function puppetBuildProblem(sim: Sim, person: Person): string | null {
  if (tierIn(person, 'puppet') < 0) return 'WAY_WRONG';
  if (person.way!.puppet !== undefined) return 'WAY_HAS_PUPPET';
  if (!present(person) || townOf(sim, person) === undefined) return 'WAY_NO_TOWN';
  return person.coins < WAY.build ? 'INSUFFICIENT_COINS' : null;
}

export function puppetBuild(sim: Sim, person: Person): void {
  move(person, townOf(sim, person)!.stock, WAY.build);
  person.way!.puppet = { wear: 100 };
  sim.emit('puppet_made', [person.id], { puppet: puppetName(person) }, sim.isPlayer(person) ? 3 : 1);
}

export function puppetRepairProblem(sim: Sim, person: Person): string | null {
  const puppet = tierIn(person, 'puppet') < 0 ? undefined : person.way!.puppet;
  if (puppet === undefined) return 'WAY_NO_PUPPET';
  if (puppet.wear >= 100) return 'WAY_PUPPET_WHOLE';
  if (!present(person) || townOf(sim, person) === undefined) return 'WAY_NO_TOWN';
  if (person.energy < WAY.repairEnergy) return 'INSUFFICIENT_ENERGY';
  return person.coins < repairCost(person) ? 'INSUFFICIENT_COINS' : null;
}

export function puppetRepair(sim: Sim, person: Person): void {
  person.energy -= WAY.repairEnergy;
  move(person, townOf(sim, person)!.stock, repairCost(person));
  person.way!.puppet!.wear = 100;
  train(sim, person, WAY.fought);
  sim.emit('puppet_repaired', [person.id], { puppet: puppetName(person) }, sim.isPlayer(person) ? 2 : 1);
}

export const mayDeploy = (person: Person): boolean => (person.way?.puppet?.wear ?? 0) > 0 && person.way?.kind === 'puppet' && person.energy >= WAY.call;

const PUPPET_MOVES: readonly Omit<TechniqueDef, 'id' | 'desc' | 'minXp' | 'energy' | 'clan'>[] = [
  { name: '傀儡利爪', skill: 'taijutsu', hit: 300, power: 10, distances: [0, 1], area: 'arm' },
  { name: '机匣飞针', skill: 'taijutsu', hit: 100, power: 0, distances: [1, 2], area: 'torso' },
];
export const puppetMoveId = (index: number): string => `puppet-${index}`;
export const puppetMoveName = (id: string): string | undefined => (id.startsWith('puppet-') ? PUPPET_MOVES[Number(id.slice(7))]?.name : undefined);
export const puppetMoves = (owner: Person): TechniqueDef[] => PUPPET_MOVES.map((item, index) => (
  { ...item, id: puppetMoveId(index), power: item.power + tierOf(owner) * 12, desc: '', minXp: 0, energy: 0, clan: null }
));

/** 傀儡手艺：层数加上工匠那边练出来的傀儡经验。 */
const make = (owner: Person): number => 60 + tierOf(owner) * 15 + Math.min(20, Math.floor(lineStats(owner, 'puppet').xp / 50));

/** 放出去的傀儡：只活在这场打斗里的参战者。 */
export function deployed(owner: Person): Person {
  const scale = (value: number): number => Math.floor((value * make(owner)) / 100);
  return {
    ...owner, id: -(owner.id + 1) - 1_000_000, name: puppetName(owner), vitality: Math.max(1, Math.floor((scale(650) * owner.way!.puppet!.wear) / 100)),
    energy: 1000, chakra: 0, volume: VOLUME_MID, control: CONTROL_MID,
    attr: { str: scale(5000), agi: scale(5000), foc: scale(5000) }, skills: { ...owner.skills, taijutsu: scale(Math.max(400, owner.skills.ninjutsu, owner.skills.taijutsu)), genjutsu: 0 },
    natures: [], techniques: [], injuries: [], scars: [], conditions: [], careers: [], gear: emptyGear(), arms: emptyArms(), kin: undefined, drilled: undefined, bloodline: null, blood: null, graft: undefined, summon: undefined, eye: undefined, stolen: undefined, way: undefined,
  };
}

/** 一场打完：傀儡按挨的打磨损，磨尽就散了架（下次要重新修）。 */
export function afterPuppet(sim: Sim, owner: Person, puppet: Person, max: number): void {
  const held = owner.way?.puppet;
  if (held === undefined) return;
  const lost = Math.min(100, Math.ceil(((max - Math.max(0, puppet.vitality)) * 60) / Math.max(1, max)));
  held.wear = Math.max(0, held.wear - lost);
  train(sim, owner, WAY.fought);
  if (held.wear === 0) sim.emit('puppet_broken', [owner.id], { puppet: puppet.name }, sim.isPlayer(owner) ? 3 : 1);
}

// ---------- 打斗里的加成 ----------

/** 封印结界师少受的伤（百分比）。 */
export const sealGuard = (person: Person): number => (tierIn(person, 'seal') < 0 ? 0 : 3 + tierIn(person, 'seal') * 3);
/** 感知忍者多出的命中。 */
export const senseSight = (person: Person): number => (tierIn(person, 'sense') < 0 ? 0 : 100 + tierIn(person, 'sense') * 120);
/** 识破伏击的把握（万分比）。 */
export const senseOdds = (person: Person): number => (tierIn(person, 'sense') < 0 ? 0 : 3000 + tierIn(person, 'sense') * 1800);

// ---------- 结界 ----------

export const wardOf = (world: World, settlement: string): number => world.wards?.find((item) => item.settlement === settlement && item.until > world.month)?.level ?? 0;
export const wardIn = (sim: Sim, province: string): number => Math.max(0, ...sim.w.settlements.filter((town) => town.province === province).map((town) => wardOf(sim.w, town.id)));

/**
 * 这个镇子眼下的戒备：结界层数加上在场本国感知忍者的最高层数。
 * 日后“情报与潜入”发现间谍就看它。
 */
export function watchOver(sim: Sim, settlement: string): { ward: number; sense: number } {
  const town = sim.w.settlements.find((item) => item.id === settlement);
  if (town === undefined) return { ward: 0, sense: 0 };
  const nation = sim.w.nations.find((item) => item.members.includes(settlement))?.id;
  const sense = Math.max(0, ...sim.living.filter((person) => person.loc === town.province && person.nation === nation && present(person)).map((person) => tierIn(person, 'sense') + 1));
  return { ward: wardOf(sim.w, settlement), sense };
}

export function wardProblem(sim: Sim, person: Person): string | null {
  if (tierIn(person, 'seal') < 1) return 'WAY_WRONG';
  const town = townOf(sim, person);
  const nation = sim.w.nations.find((item) => item.id === person.nation);
  if (!present(person) || town === undefined || nation?.members.includes(town.id) !== true) return 'WAY_NOT_HOME';
  if (sim.acted(`way/${person.id}`)) return 'ALREADY_ACTED';
  if (wardOf(sim.w, town.id) > tierOf(person)) return 'WAY_WARDED';
  return person.energy < WAY.wardEnergy ? 'INSUFFICIENT_ENERGY' : null;
}

export function ward(sim: Sim, person: Person): void {
  person.energy -= WAY.wardEnergy;
  sim.markActed(`way/${person.id}`);
  const town = townOf(sim, person)!;
  sim.w.wards = [...(sim.w.wards ?? []).filter((item) => item.settlement !== town.id && item.until > sim.w.month), { settlement: town.id, level: tierOf(person), until: sim.w.month + WAY.wardMonths }];
  train(sim, person, WAY.fought);
  sim.emit('ward_raised', [person.id], { settlement: town.id }, sim.isPlayer(person) ? 3 : 1);
}

// ---------- 封禁术 ----------

export function sealKinProblem(sim: Sim, person: Person, target: Person | undefined): string | null {
  if (tierIn(person, 'seal') < 2) return 'WAY_WRONG';
  if (target === undefined || target.died !== null || target.loc !== person.loc) return 'WAY_NO_TARGET';
  if (target.kin === undefined || Object.keys(target.kin.arts).length === 0) return 'WAY_NO_KIN';
  if (target.kin.sealed === true) return 'WAY_SEALED';
  // 只封自己、自己手里的俘虏，或肯让你动手的人。
  if (target.id !== person.id && target.captive?.by !== person.id && !sim.trusted(target.id, person)) return 'WAY_DISTRUSTED';
  return person.energy < WAY.sealEnergy ? 'INSUFFICIENT_ENERGY' : null;
}

export function sealKin(sim: Sim, person: Person, target: Person): void {
  person.energy -= WAY.sealEnergy;
  target.kin!.sealed = true;
  delete target.kin!.armed;
  delete target.kin!.charge;
  train(sim, person, WAY.practice);
  sim.emit('kin_sealed', [person.id, target.id], {}, 3);
}

// ---------- 追踪 ----------

/** 听脉追到邻省，远感隔两省，通感没有远近。 */
function reaches(sim: Sim, person: Person, province: string, tier: number): boolean {
  if (tier >= 3 || province === person.loc) return true;
  const near = neighbours(sim, person.loc);
  return near.includes(province) || (tier >= 2 && near.some((id) => neighbours(sim, id).includes(province)));
}

export function trackProblem(sim: Sim, person: Person, target: Person | undefined): string | null {
  const tier = tierIn(person, 'sense');
  if (tier < 1) return 'WAY_WRONG';
  if (target === undefined || target.died !== null || !atLarge(sim, target.id)) return 'NOT_WANTED';
  if (sim.acted(`track/${person.id}`)) return 'ALREADY_ACTED';
  if (person.energy < WAY.trackEnergy) return 'INSUFFICIENT_ENERGY';
  return reaches(sim, person, target.loc, tier) ? null : 'WAY_TOO_FAR';
}

export function track(sim: Sim, person: Person, target: Person): void {
  person.energy -= WAY.trackEnergy;
  sim.markActed(`track/${person.id}`);
  train(sim, person, WAY.fought);
  sim.emit('rogue_tracked', [person.id, target.id], { province: target.loc }, 3);
}

// ---------- 世间 ----------

export function waysMonth(sim: Sim): void {
  if (!sim.w.people.some((person) => person.way !== undefined)) return;
  for (const kind of Object.keys(WAYS) as WayKind[]) {
    const held = holdersOf(sim, kind);
    if (held.length === 0) {
      if (!sim.chance('way', WAY.findBP)) continue;
      const found = sim.living.filter((person) => !sim.isPlayer(person) && present(person) && person.ninja >= 2 && fitProblem(sim, person) === null);
      if (found.length > 0) sim.pick('way', found).way = { kind, xp: WAY.tiers[1] };
      continue;
    }
    for (const person of held) {
      if (sim.isPlayer(person)) continue;
      train(sim, person, WAY.npc);
      if (kind === 'puppet' && present(person) && person.coins >= WAY.build + 3 && townOf(sim, person) !== undefined) {
        if (person.way!.puppet === undefined) puppetBuild(sim, person);
        else if (person.way!.puppet.wear < 50 && puppetRepairProblem(sim, person) === null) puppetRepair(sim, person);
      }
      if (kind === 'seal' && sim.chance('way', 1000) && wardProblem(sim, person) === null) ward(sim, person);
      if (tierOf(person) < 1 || !sim.chance('way', WAY.passBP)) continue;
      const pupils = sim.living.filter((other) => !sim.isPlayer(other) && other.loc === person.loc && present(other) && apprenticeProblem(sim, other, person) === null);
      if (pupils.length > 0) apprentice(sim, sim.pick('way', pupils), person);
    }
  }
}

/** 世界开局与旧存档升级：每一路先有三位传人。受控角色和叛忍不会凭空入门。随机数由调用处给。 */
export function initWays(world: World, roll: (bound: number) => number): void {
  const spared = new Set([...(world.player.id === null ? [] : [world.player.id]), ...world.player.former, ...world.rogues.map((item) => item.person)]);
  const pool = world.people.filter((person) => person.died === null && person.ninja >= 1 && !spared.has(person.id) && world.month - person.born >= 192 && person.way === undefined);
  for (const kind of Object.keys(WAYS) as WayKind[]) {
    for (let index = 0; index < 3 && pool.length > 0; index += 1) {
      const [person] = pool.splice(roll(pool.length), 1);
      person.way = { kind, xp: index === 0 ? 500 + roll(300) : 200 + roll(200), ...(kind === 'puppet' ? { puppet: { wear: 100 } } : {}) };
    }
  }
}
