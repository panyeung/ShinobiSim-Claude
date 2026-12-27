import { priced } from './prices';
import type { TechniqueDef } from '../content';
import { masteryBP, type Sim } from '../sim';
import { ARMS, type Arm, type Artifact, type Gear, type GearId, type Make, type Person, type Settlement, type Spoil } from '../types';
import { clamp } from '../util';
import { childrenOf, partnerOf } from './family';
import { bodyReady } from './grade';
import { goodsValue, handOverGoods } from './supply';

/**
 * 武器、护具与忍具。普通装备只记种类和数量，名器仍是文物。
 * 这些不写进内容表，内容指纹不变，旧存档照常打开。
 */
export type GearKind = 'weapon' | 'armor' | 'tool';
export type Slot = 'weapon' | 'head' | 'torso' | 'arm' | 'leg';
export interface GearDef { name: string; desc: string; kind: GearKind; slot: Slot | null; price: number; arm?: Arm; craftOnly?: true }

export const GEAR: Record<GearId, GearDef> = {
  blade: { name: '短刀', desc: '贴身才用得上，专伤手臂。', kind: 'weapon', slot: 'weapon', price: 10, arm: 'blade' },
  spear: { name: '长枪', desc: '在中距离挑对手的下盘。', kind: 'weapon', slot: 'weapon', price: 12, arm: 'spear' },
  bow: { name: '弓', desc: '带着弓，交手从远处开始。', kind: 'weapon', slot: 'weapon', price: 14, arm: 'bow' },
  brow: { name: '护额', desc: '头部受的伤轻一些。', kind: 'armor', slot: 'head', price: 8 },
  mail: { name: '锁甲', desc: '护住躯干，动作稍慢。', kind: 'armor', slot: 'torso', price: 20 },
  bracer: { name: '臂缚', desc: '手臂受的伤轻一些。', kind: 'armor', slot: 'arm', price: 8 },
  greave: { name: '胫甲', desc: '护住腿，动作稍慢。', kind: 'armor', slot: 'leg', price: 10 },
  shuriken: { name: '手里剑', desc: '远处先见血，用掉就没了。', kind: 'tool', slot: null, price: 1 },
  tag: { name: '起爆符', desc: '伤得重，也贵，用掉就没了。', kind: 'tool', slot: null, price: 3 },
  pill: { name: '兵粮丸', desc: '回体力和查克拉，用掉就没了。', kind: 'tool', slot: null, price: 2 },
  snare: { name: '绊索阵', desc: '近处才铺得开，中了露出破绽。', kind: 'tool', slot: null, price: 3, craftOnly: true },
  blast: { name: '爆炸阵', desc: '近处埋下，极重，难打中。', kind: 'tool', slot: null, price: 8, craftOnly: true },
  striker: { name: '攻击傀儡', desc: '隔着几步就能动手，贴身使不出招。', kind: 'weapon', slot: 'weapon', price: 24, arm: 'puppet', craftOnly: true },
  warder: { name: '护身傀儡', desc: '出手轻，替主人架住一些伤。', kind: 'weapon', slot: 'weapon', price: 26, arm: 'puppet', craftOnly: true },
  wardscroll: { name: '结界卷', desc: '替己方还站着的人各挡一下，自己不伤人。', kind: 'tool', slot: null, price: 6, craftOnly: true },
  drain: { name: '封术卷', desc: '伤得轻，封掉对手一大截体力。', kind: 'tool', slot: null, price: 8, craftOnly: true },
};

export const POUCH_LIMIT = 3;
export const BUY_AGE = 192;
export const ARM_NAME: Record<Arm, string> = { blade: '短刀', spear: '长枪', bow: '弓', throw: '投掷', puppet: '傀儡' };
/** 家传招式要这么高的熟练度。 */
export const CLAN_ART_XP = 500;
/** 护具挡下的伤害，以及锁甲、胫甲各自拖慢的敏捷。 */
export const ARMOR_BLOCK = 30;
export const ARMOR_DRAG = 300;
/** 出过一次手长的熟练度。 */
export const FIGHT_XP = 20;
/** 护身傀儡替主人架下的伤害。 */
export const PUPPET_BLOCK = 15;

export interface Move extends TechniqueDef { arm: Arm; gear?: GearId }
const move = (id: string, name: string, arm: Arm, clan: string | null, minXp: number, energy: number, hit: number, power: number, distances: number[], area: Move['area'], desc: string): Move =>
  ({ id, name, desc, skill: 'taijutsu', arm, clan, minXp, energy, hit, power, distances, area });

export const MOVES: readonly Move[] = [
  move('w1', '短刀斩', 'blade', null, 0, 35, 200, 15, [0], 'arm', '近身一刀。'),
  move('w2', '长枪刺', 'spear', null, 0, 35, 200, 10, [1], 'leg', '隔着几步递出去。'),
  move('w3', '放箭', 'bow', null, 0, 35, 0, 10, [1, 2], 'torso', '弦响在先。'),
  move('w4', '风见·逐风矢', 'bow', 'c1', CLAN_ART_XP, 50, 400, 35, [1, 2], 'torso', '风见氏弓术。箭跟着人走。'),
  move('w5', '川濑·回澜枪', 'spear', 'c2', CLAN_ART_XP, 50, 300, 40, [0, 1], 'leg', '川濑氏枪术。收回来的那一下更狠。'),
  move('w6', '霜月·寒锋', 'blade', 'c3', CLAN_ART_XP, 50, 200, 50, [0], 'arm', '霜月氏刀法。刀过之处发冷。'),
  move('w7', '赤穗·散华', 'throw', 'c4', CLAN_ART_XP, 45, 300, 40, [1, 2], 'head', '赤穗氏投掷术。一手撒出去，没有落空的道理。'),
  { ...move('w8', '傀儡突刺', 'puppet', null, 0, 45, 0, 20, [1, 2], 'torso', '线一紧，傀儡扑了上去。'), gear: 'striker' },
  { ...move('w9', '傀儡缠击', 'puppet', null, 0, 35, 200, -5, [0, 1], 'leg', '傀儡贴地缠住下盘。'), gear: 'warder' },
];

export const moveById = (id: string): Move | undefined => MOVES.find((item) => item.id === id);
export const emptyGear = (): Gear => ({ worn: [], pouch: [], spare: {} });
export const emptyArms = (): Record<Arm, number> => ({ blade: 0, spear: 0, bow: 0, throw: 0, puppet: 0 });

/** 此人手上的名器。 */
export const namedOf = (sim: Sim, person: Person): Artifact[] =>
  sim.w.artifacts.filter((item) => item.forged !== undefined && item.status === 'intact' && item.holder.kind === 'person' && item.holder.id === person.id);

/** 实际用着的装备：手上的名器顶掉同一栏位的寻常货。 */
export function kitOf(sim: Sim, person: Person): GearId[] {
  const named: GearId[] = [];
  for (const { forged } of namedOf(sim, person)) if (!named.some((id) => GEAR[id].slot === GEAR[forged!.item].slot)) named.push(forged!.item);
  return named.length === 0 ? person.gear.worn : [...named, ...person.gear.worn.filter((id) => !named.some((other) => GEAR[other].slot === GEAR[id].slot))];
}

export const weaponItem = (sim: Sim, person: Person): GearId | null => kitOf(sim, person).find((id) => GEAR[id].slot === 'weapon') ?? null;
export function weaponOf(sim: Sim, person: Person): Arm | null {
  const item = weaponItem(sim, person);
  return item === null ? null : GEAR[item].arm!;
}
/** 使的兵器是名器时，命中多这么多。 */
export const NAMED_HIT = 150;
/** 三种做法的得失。精品的短处减半。 */
export const MAKE = {
  keen: { power: 8, hit: -150 },
  light: { hit: 150, power: -6, block: -10 },
  sturdy: { weaponBlock: 8, weaponDrag: 200, block: 12, drag: 150 },
} as const;
export const MAKE_NAME: Record<Make['edge'], string> = { keen: '锋利', light: '轻便', sturdy: '结实' };
const cost = (make: Make, value: number): number => (make.secret ? 0 : make.fine ? Math.trunc(value / 2) : value);

/** 用着的这件是什么做法：名器看打造记录，寻常货看身上记的。 */
export function makeOf(sim: Sim, person: Person, item: GearId): Make | undefined {
  const named = namedOf(sim, person).find((entry) => GEAR[entry.forged!.item].slot === GEAR[item].slot);
  return named === undefined ? person.gear.make?.[item] : named.forged!.make;
}
const weaponMake = (sim: Sim, person: Person): Make | undefined => {
  const item = weaponItem(sim, person);
  return item === null ? undefined : makeOf(sim, person, item);
};

export function namedEdge(sim: Sim, person: Person, arm: Arm): number {
  if (weaponOf(sim, person) !== arm) return 0;
  const named = namedOf(sim, person).some((item) => item.forged!.item === weaponItem(sim, person)) ? NAMED_HIT : 0;
  const make = weaponMake(sim, person);
  return named + (make?.edge === 'keen' ? cost(make, MAKE.keen.hit) : make?.edge === 'light' ? MAKE.light.hit : 0);
}
/** 使这件兵器时伤害的增减。 */
export function makePower(sim: Sim, person: Person, arm: Arm): number {
  const make = weaponOf(sim, person) === arm ? weaponMake(sim, person) : undefined;
  return make?.edge === 'keen' ? MAKE.keen.power : make?.edge === 'light' ? cost(make, MAKE.light.power) : 0;
}

/** 此人现在使得出的兵器招式。赤穗的投掷术要身上带着手里剑。 */
export function movesOf(sim: Sim, person: Person): Move[] {
  const weapon = weaponOf(sim, person);
  const stars = person.gear.pouch.includes('shuriken');
  const held = weaponItem(sim, person);
  return MOVES.filter((item) => (item.arm === weapon || (item.arm === 'throw' && stars)) && (item.gear === undefined || item.gear === held)
    && (item.clan === null || item.clan === person.clan) && person.arms[item.arm] >= item.minXp && bodyReady(person, item));
}

/** 没练过也能用，只是不容易打中。 */
export const armHit = (person: Person, arm: Arm): number => clamp(-800 + Math.floor(masteryBP(person.arms[arm]) / 8), -800, 450);
export function armorDrag(sim: Sim, person: Person): number {
  return kitOf(sim, person).reduce((total, id) => {
    const make = makeOf(sim, person, id);
    const heavy = id === 'mail' || id === 'greave' ? ARMOR_DRAG : 0;
    if (make?.edge === 'light' && GEAR[id].kind === 'armor') return total;
    if (make?.edge !== 'sturdy') return total + heavy;
    return total + heavy + cost(make, GEAR[id].kind === 'weapon' ? MAKE.sturdy.weaponDrag : MAKE.sturdy.drag);
  }, 0);
}
export const shielded = (sim: Sim, person: Person, area: string): boolean => kitOf(sim, person).some((id) => GEAR[id].kind === 'armor' && GEAR[id].slot === area);
/** 名器护具多挡这么多。 */
export const NAMED_BLOCK = 10;
/** 这个部位挡下多少伤害。 */
export function armorBlock(sim: Sim, person: Person, area: string): number {
  // 结实的兵器能架一架，哪个部位都算。
  const parry = (weaponMake(sim, person)?.edge === 'sturdy' ? MAKE.sturdy.weaponBlock : 0) + (weaponItem(sim, person) === 'warder' ? PUPPET_BLOCK : 0);
  const armor = kitOf(sim, person).find((id) => GEAR[id].kind === 'armor' && GEAR[id].slot === area);
  if (armor === undefined) return parry;
  const make = makeOf(sim, person, armor);
  const shift = make?.edge === 'sturdy' ? MAKE.sturdy.block : make?.edge === 'light' ? cost(make, MAKE.light.block) : 0;
  return parry + ARMOR_BLOCK + shift + (namedOf(sim, person).some((item) => GEAR[item.forged!.item].slot === area) ? NAMED_BLOCK : 0);
}

/** 收下一件：空着的栏位直接用上，忍具袋没满就装袋，否则存着备用。 */
export function receive(person: Person, id: GearId): void {
  const def = GEAR[id];
  if (def.kind === 'tool' && person.gear.pouch.length < POUCH_LIMIT) person.gear.pouch.push(id);
  else if (def.kind !== 'tool' && !person.gear.worn.some((item) => GEAR[item].slot === def.slot)) person.gear.worn.push(id);
  else person.gear.spare[id] = (person.gear.spare[id] ?? 0) + 1;
}

/** 拿走一件，先拿备用的。没有时返回 false。 */
export function remove(person: Person, id: GearId): boolean {
  const done = takeOne(person, id);
  if (done && !owned(person).includes(id)) dropMake(person.gear, id);
  return done;
}

function dropMake(gear: Gear, id: GearId): void {
  if (gear.make === undefined) return;
  delete gear.make[id];
  if (Object.keys(gear.make).length === 0) delete gear.make;
}

/** 收下一件带做法的：原先同类的换下来备用，手上认新的这件。 */
export function receiveMade(person: Person, id: GearId, make: Make | undefined): void {
  if (make === undefined || GEAR[id].kind === 'tool') return receive(person, id);
  const slot = person.gear.worn.find((item) => GEAR[item].slot === GEAR[id].slot);
  if (slot !== undefined) {
    person.gear.worn.splice(person.gear.worn.indexOf(slot), 1);
    person.gear.spare[slot] = (person.gear.spare[slot] ?? 0) + 1;
  }
  receive(person, id);
  (person.gear.make ??= {})[id] = make;
}

/** 东西换了主人，做法跟着走；新主人原有同类的，留自己的。 */
export function passMake(make: Gear['make'], to: Person, id: GearId): void {
  if (make?.[id] !== undefined && to.gear.make?.[id] === undefined && owned(to).filter((item) => item === id).length <= 1) (to.gear.make ??= {})[id] = make[id];
}

function takeOne(person: Person, id: GearId): boolean {
  const spare = person.gear.spare[id] ?? 0;
  if (spare > 0) {
    if (spare === 1) delete person.gear.spare[id];
    else person.gear.spare[id] = spare - 1;
    return true;
  }
  for (const list of [person.gear.pouch, person.gear.worn]) {
    const at = list.indexOf(id);
    if (at >= 0) {
      list.splice(at, 1);
      return true;
    }
  }
  return false;
}

export const owned = (person: Person): GearId[] => [...person.gear.worn, ...person.gear.pouch,
  ...(Object.keys(person.gear.spare) as GearId[]).sort().flatMap((id) => Array<GearId>(person.gear.spare[id]!).fill(id))];

/** 开局与旧存档里的成年人按本领和出身配装备。只看人本身，同一个人每次配出来都一样。 */
export function startingKit(person: Person, age: number): void {
  const warrior = person.careers.some((item) => item.career === 'warrior');
  const skill = Math.max(person.skills.ninjutsu, person.skills.taijutsu, person.skills.genjutsu);
  if (age < BUY_AGE || (!warrior && skill < 300)) return;
  const byClan: Partial<Record<string, GearId>> = { c1: 'bow', c2: 'spear', c3: 'blade', c4: 'shuriken' };
  const weapon = (person.clan === null ? undefined : byClan[person.clan]) ?? ARMS.filter((arm) => arm !== 'throw')[person.id % 3] as GearId;
  receive(person, weapon);
  if (warrior || person.id % 2 === 0) receive(person, (['brow', 'mail', 'bracer', 'greave'] as const)[person.id % 4]);
  if (person.id % 3 === 0) receive(person, 'shuriken');
  person.arms[weapon === 'shuriken' ? 'throw' : GEAR[weapon].arm!] += Math.floor(skill / 2);
}

/** 手头宽裕的习武之人偶尔添置一件。当地有匠人就找匠人买，否则钱进当地镇库。 */
export function armsMonth(sim: Sim, purchase: (sim: Sim, buyer: Person, item: GearId, town: Settlement) => void): void {
  for (const person of sim.living) {
    if (sim.isPlayer(person) || sim.age(person) < BUY_AGE || person.captive !== null) continue;
    const town = sim.mainSettlement(person.loc);
    if (town === undefined || person.coins < 4) continue;
    if (Math.max(person.skills.ninjutsu, person.skills.taijutsu, person.skills.genjutsu) < 300 && !person.careers.some((item) => item.career === 'warrior')) continue;
    if (!sim.chance('arms', 300)) continue;
    let wanted: GearId = weaponOf(sim, person) === null ? (['blade', 'spear', 'bow'] as const)[sim.int('arms', 3)]
      : person.gear.pouch.length < POUCH_LIMIT ? (['shuriken', 'shuriken', 'pill', 'tag'] as const)[sim.int('arms', 4)]
        : (['brow', 'mail', 'bracer', 'greave'] as const)[sim.int('arms', 4)];
    // 偶尔想要机关、卷轴或傀儡：铺子里没有，只能找匠人。
    if (GEAR[wanted].kind !== 'armor' && sim.chance('arms', 2000)) {
      if (GEAR[wanted].kind === 'tool') wanted = (['snare', 'blast', 'wardscroll', 'drain'] as const)[sim.int('arms', 4)];
      else if (person.id % 4 === 0) wanted = (['striker', 'warder'] as const)[(person.id >> 2) % 2];
    }
    const def = GEAR[wanted];
    if (person.coins < gearPrice(sim, person, wanted) + 3 || (def.slot !== null && def.slot !== 'weapon' && shielded(sim, person, def.slot))) continue;
    purchase(sim, person, wanted, town);
  }
}

// ---------- 缴获与仇怨 ----------

export const ARTIFACT_VALUE = 60;
export const ARTIFACT_LIMIT = 3;
export const GRUDGE_LIMIT = 64;

const grudge = (sim: Sim, from: number, to: number) => sim.w.grudges.find((item) => item.from === from && item.to === to);

/** 旁人拿多少由性格决定：狠的全拿，一般的只挑最值钱的一件，心软的不拿。 */
function npcChoice(taker: Person): 'all' | 'one' | null {
  if (taker.temper.empathy < 3000) return 'all';
  return taker.temper.empathy < 6000 ? 'one' : null;
}

const artifactsOf = (sim: Sim, id: number) => sim.w.artifacts.filter((item) => item.status === 'intact' && item.holder.kind === 'person' && item.holder.id === id);
/** 当地的现价；卖给铺子只得一半。 */
export const gearPrice = (sim: Sim, person: Person, item: GearId): number => priced(sim, sim.mainSettlement(person.loc), 'materials', GEAR[item].price);
export const resalePrice = (sim: Sim, person: Person, item: GearId): number => Math.floor(gearPrice(sim, person, item) / 2);

const byPrice = (items: GearId[]): GearId[] => [...items].sort((a, b) => GEAR[b].price - GEAR[a].price || (a < b ? -1 : 1));

export const spoilValue = (gear: readonly GearId[], coins: number, artifacts: number): number =>
  gear.reduce((total, id) => total + GEAR[id].price, 0) + coins + artifacts * ARTIFACT_VALUE;
/** 拿走这么多钱的东西，记仇的人对下手者的宿怨加多少（万分比）。 */
export const grudgeRise = (value: number): number => Math.min(6000, value * 100);

function handArtifact(sim: Sim, artifact: Artifact, to: Person, kind: 'taken' | 'inherited'): void {
  const from = artifact.holder;
  artifact.holder = { kind: 'person', id: to.id };
  artifact.provenance.push({ month: sim.w.month, kind, from, to: artifact.holder });
}

/** 记下这一笔账。人没了，账记在至亲心里。 */
function resent(sim: Sim, taker: Person, victim: Person, killed: boolean, value: number): void {
  const partner = partnerOf(sim, victim.id);
  const holders = killed ? [...victim.parents, ...childrenOf(sim, victim.id).map((child) => child.id), ...(partner === null ? [] : [partner])] : [victim.id];
  for (const id of holders) {
    if (id === taker.id || sim.person(id).died !== null) continue;
    sim.relate(id, taker.id, { rivalry: grudgeRise(value), affection: -Math.min(6000, value * 60), trust: -Math.min(4000, value * 40) });
    const held = grudge(sim, id, taker.id);
    if (held !== undefined) held.value += value;
    else sim.w.grudges.push({ from: id, to: taker.id, value });
  }
  while (sim.w.grudges.length > GRUDGE_LIMIT) sim.w.grudges.splice(sim.w.grudges.reduce((low, item, at) => (item.value < sim.w.grudges[low].value ? at : low), 0), 1);
}

function announce(sim: Sim, taker: Person, victim: Person, killed: boolean, gear: GearId[], coins: number, artifacts: string[], reclaimed: boolean, goods = 0): void {
  const value = spoilValue(gear, coins, artifacts.length) + goods;
  if (value === 0) return;
  sim.emit('looted', [taker.id, victim.id], { items: gear, coins, artifacts, ...(reclaimed ? { reclaimed } : {}) }, sim.isPlayer(taker) || sim.isPlayer(victim) || artifacts.length > 0 ? 2 : 1);
  resent(sim, taker, victim, killed, value);
}

/**
 * 制服或杀死对手以后拿走东西。要在死亡结算之前调用。
 * 受控角色打赢时，对方的东西先搁在一边，等人挑过（claim）再分。
 */
export function loot(sim: Sim, taker: Person, victim: Person, killed: boolean): void {
  const owed = grudge(sim, taker.id, victim.id);
  if (owed !== undefined) {
    sim.w.grudges.splice(sim.w.grudges.indexOf(owed), 1);
    sim.relate(taker.id, victim.id, { rivalry: -3000 });
  }
  if (sim.isPlayer(taker)) {
    const held = artifactsOf(sim, victim.id);
    const gear = byPrice(owned(victim));
    if (gear.length === 0 && victim.coins === 0 && held.length === 0 && victim.goods === undefined) return;
    for (const artifact of held) artifact.holder = { kind: 'spoils' };
    sim.w.spoils.push({ taker: taker.id, from: victim.id, killed, owed: owed !== undefined, gear, coins: victim.coins, artifacts: held.map((item) => item.id), ...(victim.gear.make === undefined ? {} : { make: victim.gear.make }), ...(victim.goods === undefined ? {} : { goods: victim.goods }) });
    delete victim.goods;
    victim.coins = 0;
    victim.gear = emptyGear();
    return;
  }
  // 寻仇得手，能拿的全拿回来。
  const choice = owed !== undefined ? 'all' : npcChoice(taker);
  if (choice === null) return;
  const gear = choice === 'one' ? byPrice(owned(victim)).slice(0, 1) : byPrice(owned(victim));
  const make = { ...victim.gear.make };
  for (const id of gear) {
    if (!remove(victim, id)) continue;
    receive(taker, id);
    passMake(make, taker, id);
  }
  const coins = choice === 'all' ? victim.coins : 0;
  victim.coins -= coins;
  taker.coins += coins;
  const goods = choice === 'all' ? goodsValue(victim.goods) : 0;
  if (choice === 'all') handOverGoods(victim, taker);
  const artifacts = choice === 'all' ? artifactsOf(sim, victim.id).slice(0, Math.max(0, ARTIFACT_LIMIT - artifactsOf(sim, taker.id).length)) : [];
  for (const artifact of artifacts) handArtifact(sim, artifact, taker, 'taken');
  announce(sim, taker, victim, killed, gear, coins, artifacts.map((item) => item.id), owed !== undefined, goods);
}

export interface Pick { gear: GearId[]; coins: boolean; artifacts: string[] }

/** 事先勾好的默认拿法。寻仇得手时默认全拿回来。 */
export function defaultPick(sim: Sim, spoil: Spoil): Pick {
  const want = spoil.owed ? { gear: true, coins: true, artifacts: true } : sim.w.player.loot;
  const room = Math.max(0, ARTIFACT_LIMIT - artifactsOf(sim, spoil.taker).length);
  return { gear: want.gear ? [...spoil.gear] : [], coins: want.coins, artifacts: want.artifacts ? spoil.artifacts.slice(0, room) : [] };
}

/** 挑中的归胜者，其余还给对方；对方已经不在的，归继承人。 */
export function claim(sim: Sim, spoil: Spoil, pick: Pick, heirs: Person[]): void {
  const taker = sim.person(spoil.taker);
  const victim = sim.person(spoil.from);
  sim.w.spoils.splice(sim.w.spoils.indexOf(spoil), 1);
  const rest = [...spoil.gear];
  const gear: GearId[] = [];
  for (const id of pick.gear) {
    const at = rest.indexOf(id);
    if (at < 0) continue;
    rest.splice(at, 1);
    gear.push(id);
    receive(taker, id);
    passMake(spoil.make, taker, id);
  }
  const coins = pick.coins ? spoil.coins : 0;
  taker.coins += coins;
  const taken: string[] = [];
  const alive = victim.died === null;
  const heir = alive ? victim : heirs[0] ?? null;
  for (const id of spoil.artifacts) {
    const artifact = sim.w.artifacts.find((item) => item.id === id && item.holder.kind === 'spoils')!;
    if (pick.artifacts.includes(id) && artifactsOf(sim, taker.id).length < ARTIFACT_LIMIT) {
      handArtifact(sim, artifact, taker, 'taken');
      taken.push(id);
    } else if (alive) artifact.holder = { kind: 'person', id: victim.id };
    else if (heir !== null && !heir.loc.startsWith('e') && artifactsOf(sim, heir.id).length < ARTIFACT_LIMIT) handArtifact(sim, artifact, heir, 'inherited');
    else {
      artifact.provenance.push({ month: sim.w.month, kind: 'lost', from: artifact.holder, to: { kind: 'none' } });
      artifact.holder = { kind: 'none' };
      artifact.status = 'lost';
    }
  }
  if (alive) for (const id of rest) {
    receive(victim, id);
    passMake(spoil.make, victim, id);
  }
  else if (heir !== null) for (const id of rest) {
    heir.gear.spare[id] = (heir.gear.spare[id] ?? 0) + 1;
    passMake(spoil.make, heir, id);
  }
  // 稀有材料跟钱一起算：拿钱就一并拿走。
  const goods = pick.coins ? goodsValue(spoil.goods) : 0;
  if (spoil.goods !== undefined) handOverGoods({ goods: { ...spoil.goods } }, pick.coins ? taker : alive ? victim : heir ?? sim.mainSettlement(victim.loc) ?? sim.w.settlements[0]);
  const back = spoil.coins - coins;
  const partner = partnerOf(sim, victim.id);
  const spouse = partner === null ? null : sim.person(partner);
  if (alive) victim.coins += back;
  else if (spouse !== null && spouse.died === null) spouse.coins += back;
  else if (heir !== null) heir.coins += back;
  else (sim.mainSettlement(victim.loc) ?? sim.w.settlements[0]).stock.coins += back;
  announce(sim, taker, victim, spoil.killed, gear, coins, taken, spoil.owed, goods);
}

export const bears = (sim: Sim, from: number, to: number): boolean => grudge(sim, from, to) !== undefined;

/** 带着名器赢了一场真打，打造者的名声跟着涨一点。每件名器只算十回。 */
export function feat(sim: Sim, victor: Person): void {
  for (const { forged } of namedOf(sim, victor)) {
    if (forged!.deeds >= 10) continue;
    forged!.deeds += 1;
    sim.fame(sim.person(forged!.maker), 15);
  }
}
