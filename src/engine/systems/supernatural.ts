import { COMBAT_SKILLS, type Artifact, type Creature, type HolderRef, type Institution, type Person, type Ruin } from '../types';
import { LIFE, shorten } from './lifespan';
import { idle, masteryBP, present, vitalityCap, type Sim } from '../sim';
import type { PathAsk, PathDef } from '../content';
import { clamp, sum } from '../util';
import { LIMITS } from './civics';
import { OFFERING, offeringPlace, pactProblem, pactsMonth, rememberCreature } from './pacts';
import { enterProblem, enterRealm, realmsMonth } from './realms';
import { hostedBy, hostPower } from './tailed';

export const MAX_EXPLORATIONS = 6;
const OMEN_BP = 2500;
/** 快守满时每月的机会（万分比）。 */
const RAMP_BP = 700;
/** 禁卷守到见分晓时认下读者的机会（万分比），其余的遭反噬。 */
export const SCROLL_TAKES_BP = 5000;
/** 受控角色探遗迹有收获、赶走异兽的赏钱；猎杀加倍。由当地镇库出，镇库留下 reserve 不动。 */
export const BOUNTY = { pay: 3, reserve: 4 } as const;

function reward(sim: Sim, person: Person, amount: number): void {
  if (!sim.isPlayer(person)) return;
  const town = sim.mainSettlement(person.loc);
  const paid = town === undefined ? 0 : Math.min(amount, Math.max(0, town.stock.coins - BOUNTY.reserve));
  if (town !== undefined) town.stock.coins -= paid;
  person.coins += paid;
  sim.emit('bounty', [person.id], { paid, due: amount, ...(town === undefined ? {} : { town: town.id }) }, 2);
}

export const heldBy = (sim: Sim, person: number): Artifact[] =>
  sim.w.artifacts.filter((item) => item.status === 'intact' && item.holder.kind === 'person' && item.holder.id === person);

/** 手上有来历的旧物；打造出来的名器没有异力。 */
export const relicsOf = (sim: Sim, person: number): Artifact[] => heldBy(sim, person).filter((item) => item.forged === undefined);

export function grantArtifact(sim: Sim, id: string, person: Person, kind: 'recorded' | 'granted' | 'gifted', from: HolderRef, origin: 'ruin' | 'realm' | 'given'): void {
  const holder: HolderRef = { kind: 'person', id: person.id };
  sim.w.artifacts.push({ id, status: 'intact', holder, provenance: [{ month: sim.w.month, kind, from, to: holder }] });
  sim.remember(person, sim.emit('artifact_found', [person.id], { artifact: id, origin }, 3), 10000);
}

/** 觉醒之力鼎盛几个月，再过同样久就消失。 */
export const primeOf = (path: PathDef): number => path.prime ?? 60;

/** 超自然加成（万分比）：觉醒、文物与守约的契约之和，硬上限 2800。 */
export function power(sim: Sim, person: Person): number {
  const awakening = sim.w.awakenings.find((item) => item.person === person.id && item.active);
  const path = awakening === undefined ? undefined : sim.c.get('paths', awakening.path);
  const awake = path !== undefined && awakening!.wear < primeOf(path);
  const total = (awake ? path.grants === undefined ? 600 : path.grants.power ?? 0 : 0) + sum(relicsOf(sim, person.id).map((item) => sim.c.get('artifacts', item.id).band))
    + sum(sim.w.pacts.filter((item) => item.partner === person.id && item.breaches === 0).map((item) => sim.c.get('pacts', item.kind).power ?? 400));
  const beast = hostedBy(sim, person.id);
  return Math.min(awake ? 2800 : 2200, total) + (beast === undefined ? 0 : hostPower(beast));
}

// ---------- 遗迹 ----------

export function wardOf(sim: Sim, ruin: Ruin): number {
  const guarded = sim.w.creatures.some((item) => item.alive && item.province === ruin.province && (item.goal === 'guard' || item.goal === 'hoard'));
  return Math.min(9000, sim.c.get('ruins', ruin.id).ward + (guarded ? sim.c.rules.creatureGuardBP : 0));
}

const relicAvailable = (sim: Sim, ruin: Ruin): boolean => ruin.relic !== null && !sim.w.artifacts.some((item) => item.id === ruin.relic);

/** 各结果的概率，单位万分比。界面直接展示，避免暗箱。 */
export function explorationOdds(sim: Sim, ruin: Ruin, bold: boolean): { success: number; open: number; wound: number } {
  const low = 10000 - wardOf(sim, ruin);
  const success = bold ? Math.min(9500, low + 500) : low;
  const edge = bold ? Math.min(9900, low + 1500) : low + 1000;
  return { success, open: edge - success, wound: 10000 - edge };
}

export function exploreProblem(sim: Sim, person: Person, ruin: Ruin): string | null {
  if (!idle(person)) return 'CHARACTER_BUSY';
  if (person.loc !== ruin.province) return 'NOT_HERE';
  if (ruin.status === 'collapsed') return 'RUIN_COLLAPSED';
  if (ruin.explorations >= MAX_EXPLORATIONS) return 'RUIN_EXPLORATION_LIMIT';
  if (ruin.lastExplored === sim.w.month || sim.acted(`explore:${person.id}`)) return 'ALREADY_ACTED';
  if (person.energy < 200) return 'INSUFFICIENT_ENERGY';
  if (heldBy(sim, person.id).length >= 3 && (relicAvailable(sim, ruin) || (ruin.broken && ruin.held !== null))) return 'ARTIFACT_HOLDER_CAP';
  return null;
}

export function explore(sim: Sim, person: Person, ruin: Ruin, bold: boolean): void {
  const { w } = sim;
  const odds = explorationOdds(sim, ruin, bold);
  const roll = sim.int('ruin', 10000);
  person.energy -= 200;
  ruin.explorations += 1;
  ruin.lastExplored = w.month;
  ruin.erosion = 0;
  sim.markActed(`explore:${person.id}`);
  let outcome: 'loot' | 'open' | 'recover' | 'lore' | 'wound' = 'wound';
  if (roll < odds.success) outcome = relicAvailable(sim, ruin) ? 'loot' : !ruin.broken ? 'open' : ruin.held !== null ? 'recover' : 'lore';
  else if (roll < odds.success + odds.open) outcome = ruin.broken ? 'lore' : 'open';
  sim.emit('ruin_explored', [person.id], { ruin: ruin.id, outcome }, 2);
  if (outcome === 'loot') {
    grantArtifact(sim, ruin.relic!, person, 'recorded', { kind: 'ruin', id: ruin.id }, 'ruin');
    ruin.relic = null;
  } else if (outcome === 'open') {
    ruin.broken = true;
    ruin.status = 'open';
    const realm = w.realms.find((item) => item.id === sim.c.get('ruins', ruin.id).realm)!;
    realm.open = true;
    sim.emit('ruin_opened', [person.id], { ruin: ruin.id, realm: realm.id }, 3);
    sim.fame(person, 40);
  } else if (outcome === 'recover') {
    const artifact = w.artifacts.find((item) => item.id === ruin.held)!;
    const from = artifact.holder;
    artifact.holder = { kind: 'person', id: person.id };
    artifact.provenance.push({ month: w.month, kind: 'recovered', from, to: artifact.holder });
    ruin.held = null;
    sim.remember(person, sim.emit('artifact_moved', [person.id], { artifact: artifact.id, reason: 'recovered' }, 3), 10000);
  } else if (outcome === 'lore') sim.addXp(person, 'scholarship', 30);
  else {
    sim.hurt(person, 250);
    sim.strain(person, 100);
  }
  if (ruin.broken && ruin.relic === null && ruin.held === null && ruin.explorations >= MAX_EXPLORATIONS) ruin.status = 'depleted';
  if (outcome !== 'wound') reward(sim, person, BOUNTY.pay);
}

function ruinsMonth(sim: Sim): void {
  for (const ruin of sim.w.ruins) {
    if (ruin.status !== 'open') continue;
    ruin.erosion += 1;
    if (ruin.erosion < 120) continue;
    ruin.status = 'collapsed';
    ruin.relic = null;
    sim.emit('ruin_collapsed', [], { ruin: ruin.id }, 3);
    const artifact = sim.w.artifacts.find((item) => item.id === ruin.held);
    ruin.held = null;
    if (artifact === undefined) continue;
    const from = artifact.holder;
    artifact.status = 'destroyed';
    artifact.holder = { kind: 'none' };
    artifact.provenance.push({ month: sim.w.month, kind: 'destroyed', from, to: artifact.holder });
    sim.emit('artifact_destroyed', [], { artifact: artifact.id }, 3);
  }
}

// ---------- 生物 ----------

/** 被人从异兽跟前救下的人怎样看待对方。 */
const GRATITUDE = { trust: 1000, affection: 600, obligation: 800 } as const;

/** 赶走或杀死它的把握（万分比）：身体、最好的一门武艺与超自然加成，对上它的威势。 */
export const confrontChance = (sim: Sim, person: Person, creature: Creature): number =>
  clamp(5000 + Math.floor((power(sim, person) + Math.floor((person.attr.str + person.attr.agi + person.attr.foc) / 6)
    + masteryBP(Math.max(...COMBAT_SKILLS.map((skill) => person.skills[skill]))) - 2500 - sim.c.get('creatures', creature.id).might) / 2), 1000, 9000);

/** 它正在追的人；原先追的人走开了，就换一个在场的成年人。 */
function preyOf(sim: Sim, creature: Creature): Person | undefined {
  const near = (person: Person): boolean => present(person) && person.loc === creature.province;
  const target = creature.target === null ? undefined : sim.person(creature.target);
  return target !== undefined && near(target) ? target : sim.living.find((person) => near(person) && sim.age(person) >= 192);
}

export function confrontProblem(sim: Sim, person: Person, creature: Creature): string | null {
  if (!idle(person) || sim.age(person) < 192) return 'CHARACTER_BUSY';
  if (!creature.alive) return 'CREATURE_DEAD';
  if (creature.province !== person.loc) return 'NOT_HERE';
  if (person.vitality < 300) return 'TOO_WEAK';
  if (sim.acted(`confront:${person.id}`)) return 'ALREADY_ACTED';
  if (sim.w.pacts.some((item) => item.partner === person.id && item.patron === creature.id)) return 'PACT_PARTNER';
  return null;
}

export function confront(sim: Sim, person: Person, creature: Creature, slay: boolean): void {
  const success = sim.chance('creature', confrontChance(sim, person, creature));
  // 它正在追人：出手的人护住了旁人。
  const hunting = creature.goal === 'hunt';
  const prey = hunting ? preyOf(sim, creature) : undefined;
  const saved = success && prey !== undefined && prey.id !== person.id ? prey : null;
  sim.markActed(`confront:${person.id}`);
  creature.target = null;
  creature.goal = 'wander';
  creature.goalUntil = sim.w.month + 3;
  creature.huntCooldown = sim.w.month + 3;
  if (success && slay) {
    creature.alive = false;
    sim.remember(person, sim.emit('creature_slain', [person.id], { creature: creature.id }, 3), 10000);
    sim.fame(person, 120);
    if (saved !== null) sim.relate(saved.id, person.id, GRATITUDE);
    reward(sim, person, BOUNTY.pay * 2);
    return;
  }
  rememberCreature(sim, creature, success ? 'driven_off' : 'attacked', person.id);
  if (!success) {
    sim.hurt(person, 300);
    sim.strain(person, 100);
    creature.goal = 'hunt';
    creature.target = person.id;
    // 下个月才追来，不在同一个月里连伤两次。
    creature.huntCooldown = sim.w.month + 1;
  }
  if (success && hunting) sim.fame(person, 20);
  if (saved !== null) {
    sim.relate(saved.id, person.id, GRATITUDE);
    sim.remember(saved, sim.emit('creature_encounter', [person.id, saved.id], { creature: creature.id, outcome: 'driven_off' }, 2), 7500);
  } else sim.emit('creature_encounter', [person.id], { creature: creature.id, outcome: success ? 'driven_off' : 'mauled' }, 2);
  if (success) reward(sim, person, BOUNTY.pay);
}

/** 世上活着的异兽少于这个数时，旁人只赶不杀。它们死了不会再生，要留给后来的人。 */
export const CREATURES_KEPT = 4;
const bound = (sim: Sim, creature: Creature): boolean => sim.w.pacts.some((item) => item.patron === creature.id);
const wounded = (creature: Creature, person: Person): boolean => creature.memory.some((item) => item.kind === 'attacked' && item.person === person.id);

/** 旁人是否愿意对付这只异兽：自己被它伤过，或者它正在追人而自己看不下去。没有把握的不去。 */
export function braves(sim: Sim, person: Person, creature: Creature): boolean {
  if (sim.isPlayer(person) || sim.age(person) < 216 || person.vitality < 800 || confrontProblem(sim, person, creature) !== null) return false;
  const { caution, empathy, loyalty } = person.temper;
  const grudge = wounded(creature, person) && caution < 6500 && !bound(sim, creature);
  const protects = creature.goal === 'hunt' && caution < 6000 && Math.max(empathy, loyalty) >= 5000;
  return (grudge || protects) && confrontChance(sim, person, creature) >= 5000;
}

/** 旁人对付异兽：每月全世界至多一次。与人有约的异兽，追人时才有人拦，没有人去寻仇，也不会杀它。 */
export function npcConfront(sim: Sim, prehistory: boolean): void {
  const roaming = sim.w.creatures.filter((item) => item.alive);
  for (const creature of roaming) {
    const able = sim.living.filter((person) => braves(sim, person, creature));
    if (able.length === 0) continue;
    const person = able.reduce((a, b) => (confrontChance(sim, b, creature) > confrontChance(sim, a, creature) ? b : a));
    // 正在追人时，多半有人出面；只是记仇的，要等到哪天想起来。
    if (!sim.chance('hunters', creature.goal === 'hunt' ? 7000 : 300)) continue;
    const slay = !prehistory && roaming.length >= CREATURES_KEPT && wounded(creature, person) && !bound(sim, creature) && person.temper.empathy < 5000;
    confront(sim, person, creature, slay);
    return;
  }
}

/** 受控角色身在当地、连着供奉够了、没伤过它也没对它失过约：它肯来谈。 */
function drawnTo(sim: Sim, creature: Creature): boolean {
  const person = sim.w.player.id === null ? undefined : sim.person(sim.w.player.id);
  if (person === undefined || person.loc !== creature.province || creature.memory.some((item) => item.person === person.id && item.kind !== 'pacted' && item.kind !== 'sighted')) return false;
  const payer = offeringPlace(sim, person).id;
  const before = creature.goal;
  creature.goal = 'seek_pact';
  const ok = sim.w.vows.some((kind) => sim.c.get('pacts', kind).patron === 'creature' && pactProblem(sim, person, kind, creature.id, payer) === null);
  creature.goal = before;
  return ok;
}

function willing(sim: Sim, creature: Creature): boolean {
  return drawnTo(sim, creature) || sim.w.offices.some((office) => {
    if (office.holder === null) return false;
    const person = sim.person(office.holder);
    const before = creature.goal;
    creature.goal = 'seek_pact';
    const ok = pactProblem(sim, person, 'beast_bond', creature.id, office.settlement) === null;
    creature.goal = before;
    return ok;
  });
}

function creaturesMonth(sim: Sim): void {
  const { w, c } = sim;
  for (const creature of w.creatures) {
    if (!creature.alive) continue;
    if (creature.goal === 'hunt' && w.month >= creature.huntCooldown) {
      const prey = preyOf(sim, creature);
      if (prey !== undefined) {
        const mauled = sim.chance('creature', c.rules.maulBP);
        rememberCreature(sim, creature, mauled ? 'attacked' : 'sighted', prey.id);
        if (mauled) {
          sim.hurt(prey, 300);
          sim.strain(prey, 100);
          sim.emit('creature_encounter', [prey.id], { creature: creature.id, outcome: 'mauled' }, 2);
        }
      }
      creature.goal = 'wander';
      creature.target = null;
      creature.huntCooldown = w.month + 3;
      creature.goalUntil = w.month + 3;
      continue;
    }
    if (creature.goalUntil > w.month) continue;
    creature.target = null;
    const provinces = c.get('creatures', creature.id).provinces;
    // 有遗迹需要看守时一半时间守着，其余时间游荡、寻契或狩猎。
    const ruin = w.ruins.find((item) => item.province === creature.province && item.status !== 'collapsed' && item.status !== 'depleted');
    const roll = sim.int('creature', 4);
    if (willing(sim, creature)) creature.goal = 'seek_pact';
    else if (roll < 2 && ruin !== undefined) creature.goal = ruin.held === null ? 'hoard' : 'guard';
    else if (roll === 2 && w.month >= creature.huntCooldown) creature.goal = 'hunt';
    else {
      creature.goal = 'wander';
      creature.province = provinces[sim.int('creature', provinces.length)];
    }
    creature.goalUntil = w.month + 3;
  }
}

// ---------- 觉醒 ----------

/** 新添的路要的一样东西，这个人有没有。 */
function has(sim: Sim, person: Person, ask: PathAsk): boolean {
  if ('holds' in ask) return relicsOf(sim, person.id).some((item) => sim.c.get('artifacts', item.id).capability === ask.holds);
  if ('artifact' in ask) return heldBy(sim, person.id).some((item) => item.id === ask.artifact);
  if ('pact' in ask) return sim.w.pacts.some((item) => item.partner === person.id && item.kind === ask.pact);
  if ('knowledge' in ask) return sim.w.knowledge.some((item) => item.id === ask.knowledge && item.status === 'known' && item.carriers.includes(person.id));
  if ('technique' in ask) return person.techniques.includes(ask.technique);
  if ('bloodline' in ask) return person.bloodline === ask.bloodline;
  if ('realm' in ask) return person.loc === ask.realm;
  return person.skills[ask.skill.skill] >= ask.skill.xp;
}
/** 这个人能不能走上这条路。界面也用它提示还缺什么。 */
export const lacking = (sim: Sim, person: Person, path: PathDef): PathAsk[] => (path.asks ?? []).filter((ask) => !has(sim, person, ask));

export function meets(sim: Sim, person: Person, { needs, asks }: PathDef): boolean {
  if (asks !== undefined) return asks.every((ask) => has(sim, person, ask));
  if (needs === 'insight') return relicsOf(sim, person.id).some((item) => sim.c.get('artifacts', item.id).capability === 'insight');
  if (needs === 'beast_bond') return sim.w.pacts.some((item) => item.partner === person.id && item.kind === 'beast_bond');
  return sim.w.knowledge.some((item) => item.id === 'k12' && item.status === 'known' && item.carriers.includes(person.id));
}

export function awakeningsMonth(sim: Sim): void {
  const { w, c } = sim;
  for (const item of w.awakenings) {
    if (!item.active) continue;
    item.wear += 1;
    const path = c.paths.find((entry) => entry.id === item.path)!;
    const prime = primeOf(path);
    if (path.grants !== undefined && item.wear < prime) {
      const { vigor = 0, calm = 0, learn } = path.grants;
      const person = sim.person(item.person);
      if (vigor > 0) person.vitality = Math.max(person.vitality, Math.min(vitalityCap(person), person.vitality + vigor));
      if (calm > 0) sim.strain(person, -calm);
      if (learn !== undefined) sim.addXp(person, learn.skill, learn.xp);
    }
    if (item.wear === prime) sim.emit('awakening_weakened', [item.person], { path: item.path }, 2);
    if (item.wear >= prime * 2) {
      item.active = false;
      sim.emit('awakening_ended', [item.person], { path: item.path, reason: 'aged' }, 2);
    }
  }
  awakenPlayer(sim);
  // 旁人每月至多一人觉醒。新添的路用自己的随机流，排在自带的后面。
  const free = c.paths.filter((item) => slotFree(sim, item.id, false));
  for (const stream of ['awakening', 'ways']) if (awaken(sim, free.filter((item) => (item.asks === undefined) === (stream === 'awakening')), stream)) return;
}

/** 每条路在世的人里，旁人与受控角色各占一个名额；人去世，名额空出来。 */
export const slotFree = (sim: Sim, path: string, own: boolean): boolean =>
  !sim.w.awakenings.some((item) => item.path === path && (item.own === true) === own && sim.person(item.person).died === null);

const unawakened = (sim: Sim, person: Person): boolean => !sim.w.awakenings.some((item) => item.person === person.id);

function grantAwakening(sim: Sim, person: Person, path: PathDef): void {
  sim.w.awakenings.push({ person: person.id, path: path.id, achieved: sim.w.month, wear: 0, active: true, ...(sim.isPlayer(person) ? { own: true as const } : {}) });
  sim.remember(person, sim.emit('awakening', [person.id], { path: path.id }, 3), 10000);
  if (path.needs === 'forbidden') shorten(sim, person, 'forbidden', LIFE.forbiddenPath);
}

// 兽魂与禁知：受控角色凑齐后要守着，越久越近，到头必有结果。

type Slow = 'beast_bond' | 'forbidden';
const span = (sim: Sim, needs: Slow): number => (needs === 'beast_bond' ? sim.c.rules.beastMonths : sim.c.rules.forbiddenMonths);
const slow = (path: PathDef): path is PathDef & { needs: Slow } => path.needs === 'beast_bond' || path.needs === 'forbidden';

/** 这个月算不算守住了：兽契供奉没有欠着；读过禁卷的人身在有学院的地方。 */
export function tending(sim: Sim, person: Person, path: PathDef): boolean {
  if (!meets(sim, person, path)) return false;
  // 自己供奉的：身上还有下个月的钱；公中供奉的：没有欠过。
  if (path.needs === 'beast_bond') return sim.w.pacts.some((item) => item.partner === person.id && item.kind === 'beast_bond' && (item.own ? person.coins >= OFFERING : item.breaches === 0));
  return present(person) && academyAt(sim, person.loc) !== undefined;
}

/** 这个月的机会（万分比）：从几乎没有起步，按守的月数平方上涨，守满必成。 */
export function kindleBP(months: number, most: number): number {
  return months >= most ? 10000 : Math.floor((RAMP_BP * months * months) / (most * most));
}

/** 进展分四段，界面只说到哪一段。 */
export function stage(sim: Sim, person: Person, path: PathDef): number | null {
  const months = sim.w.kindling?.find((item) => item.person === person.id && item.path === path.id)?.months ?? 0;
  return !slow(path) || months === 0 ? null : Math.min(3, Math.floor((months * 4) / span(sim, path.needs)));
}

/** 禁卷不认这个人：丢掉读过的字，带一身伤，此生再读不进。 */
function backlash(sim: Sim, person: Person): void {
  const item = sim.w.knowledge.find((entry) => entry.id === SCROLL.knowledge)!;
  item.carriers = item.carriers.filter((id) => id !== person.id);
  sim.hurt(person, 250);
  sim.strain(person, SCROLL.strain);
  sim.remember(person, sim.emit('scroll_backlash', [person.id], {}, 3), 10000);
  shorten(sim, person, 'forbidden', LIFE.backlash);
}

export const scrollSpent = (sim: Sim, person: Person): boolean => sim.w.kindling?.some((item) => item.person === person.id && item.spent === true) ?? false;

/** 守住的月份记一笔，断了就每月退一笔。返回这个月觉醒的路。 */
function kindle(sim: Sim, person: Person): PathDef | undefined {
  const kept = (sim.w.kindling ?? []).filter((item) => item.person === person.id);
  let done: PathDef | undefined;
  for (const path of sim.c.paths.filter(slow)) {
    let entry = kept.find((item) => item.path === path.id);
    if (entry?.spent === true) continue;
    if (slotFree(sim, path.id, true) && tending(sim, person, path)) {
      if (entry === undefined) kept.push((entry = { person: person.id, path: path.id, months: 0 }));
      entry.months = Math.min(entry.months + 1, span(sim, path.needs));
      if (done !== undefined || !sim.chance('calling', kindleBP(entry.months, span(sim, path.needs)))) continue;
      if (path.needs !== 'forbidden' || sim.chance('calling', SCROLL_TAKES_BP)) done = path;
      else {
        Object.assign(entry, { months: 0, spent: true });
        backlash(sim, person);
      }
    } else if (entry !== undefined) entry.months -= 1;
  }
  const left = done === undefined ? kept.filter((item) => item.months > 0 || item.spent === true) : [];
  if (left.length > 0) sim.w.kindling = left;
  else delete sim.w.kindling;
  return done;
}

/** 受控角色凑齐了：兽魂与禁知看守了多久，其余的路每月有 awakenBP 的机会。 */
function awakenPlayer(sim: Sim): void {
  const person = sim.w.player.id === null ? undefined : sim.person(sim.w.player.id);
  if (person === undefined || person.died !== null || sim.minor(person) || !unawakened(sim, person)) {
    delete sim.w.kindling;
    return;
  }
  const path = kindle(sim, person) ?? sim.c.paths.find((item) => !slow(item) && slotFree(sim, item.id, true) && meets(sim, person, item) && sim.chance('calling', sim.c.rules.awakenBP));
  if (path !== undefined) grantAwakening(sim, person, path);
}

/** 旁人按路掷，不按人掷：凑齐的人再多，一条路出人的快慢也一样。 */
function awaken(sim: Sim, paths: readonly PathDef[], stream: string): boolean {
  for (const path of paths) {
    const able = sim.living.filter((person) => !sim.isPlayer(person) && unawakened(sim, person) && meets(sim, person, path));
    if (able.length === 0 || !sim.chance(stream, sim.c.rules.npcAwakenBP)) continue;
    grantAwakening(sim, sim.pick(stream, able), path);
    return true;
  }
  return false;
}

// ---------- 苗头 ----------

/** 受控角色与某条自带的路有关的东西同在一处时，看到的是什么。 */
function sign(sim: Sim, person: Person, needs: NonNullable<PathDef['needs']>): string | null {
  const { w, c } = sim;
  if (needs === 'insight') return w.ruins.find((item) => item.province === person.loc && item.status !== 'collapsed' && item.held !== null && c.get('artifacts', item.held).capability === 'insight')?.id ?? null;
  if (needs === 'beast_bond') return w.creatures.find((item) => item.alive && item.province === person.loc)?.id ?? null;
  return sim.knows('k12') ? academyAt(sim, person.loc)?.settlement ?? null : null;
}

/** 偶尔记下一条苗头，每人每条路一次。只进编年史。 */
function omensMonth(sim: Sim): void {
  const person = sim.w.player.id === null ? undefined : sim.person(sim.w.player.id);
  if (person === undefined || !present(person) || !unawakened(sim, person)) return;
  for (const path of sim.c.paths) {
    if (path.needs === undefined) continue;
    const key = `${person.id}:${path.id}`;
    const thing = sim.w.omens?.includes(key) ? null : sign(sim, person, path.needs);
    if (thing === null || !sim.chance('omens', OMEN_BP)) continue;
    (sim.w.omens ??= []).push(key);
    sim.remember(person, sim.emit('omen', [person.id], { path: path.id, thing }, 2), 5000);
    return;
  }
}

// ---------- 禁卷 ----------

export const SCROLL = { knowledge: 'k12', fee: 8, scholarship: 200, strain: 400 } as const;

export const academyAt = (sim: Sim, province: string): Institution | undefined =>
  sim.w.institutions.find((item) => item.blueprint === 'academy' && item.status === 'active' && sim.settlement(item.settlement).province === province);

export function scrollProblem(sim: Sim, person: Person): string | null {
  const item = sim.w.knowledge.find((entry) => entry.id === SCROLL.knowledge);
  if (item === undefined || item.status !== 'known') return 'SCROLL_UNKNOWN';
  if (scrollSpent(sim, person)) return 'SCROLL_SPENT';
  if (item.carriers.includes(person.id)) return 'SCROLL_READ';
  if (!idle(person)) return 'CHARACTER_BUSY';
  if (academyAt(sim, person.loc) === undefined) return 'NO_ACADEMY';
  if (person.skills.scholarship < SCROLL.scholarship) return 'SKILL_TOO_LOW';
  return person.coins < SCROLL.fee ? 'INSUFFICIENT_COINS' : null;
}

/** 付钱求读。传承人满员时，书院把抄本从另一人手里收回来，那人没了抄本，慢慢记不清。 */
export function studyScroll(sim: Sim, person: Person): void {
  const academy = academyAt(sim, person.loc)!;
  const item = sim.w.knowledge.find((entry) => entry.id === SCROLL.knowledge)!;
  let from: number | null = null;
  if (item.carriers.length >= LIMITS.carriers) {
    const others = item.carriers.filter((id) => !academy.roles.includes(id));
    from = (others.length > 0 ? others : item.carriers).at(-1)!;
    item.carriers.splice(item.carriers.indexOf(from), 1);
  }
  item.carriers.push(person.id);
  person.coins -= SCROLL.fee;
  sim.settlement(academy.settlement).stock.coins += SCROLL.fee;
  sim.strain(person, SCROLL.strain);
  sim.remember(person, sim.emit('scroll_studied', from === null ? [person.id] : [person.id, from], { settlement: academy.settlement }, 2), 7500);
}

/** NPC 探索：好奇且身体健康的成年人偶尔会去看看，每月全世界至多一次。 */
export function npcExplore(sim: Sim): void {
  for (const ruin of sim.w.ruins) {
    const person = sim.living.filter((item) => !sim.isPlayer(item) && sim.age(item) >= 192 && item.vitality >= 800 && item.temper.curiosity >= 6500 && exploreProblem(sim, item, ruin) === null)
      .sort((a, b) => b.temper.curiosity - a.temper.curiosity || a.id - b.id)[0];
    if (person === undefined || !sim.chance('ruin', 150)) continue;
    explore(sim, person, ruin, person.temper.caution < 4000);
    return;
  }
  for (const realm of sim.w.realms) {
    const person = sim.living.find((item) => !sim.isPlayer(item) && sim.age(item) >= 216 && item.vitality >= 900 && item.temper.curiosity >= 7500 && item.temper.caution <= 5000 && enterProblem(sim, item, realm) === null);
    if (person === undefined || !sim.chance('realm', 200)) continue;
    enterRealm(sim, person, realm);
    return;
  }
}

export function supernaturalMonth(sim: Sim): void {
  ruinsMonth(sim);
  creaturesMonth(sim);
  pactsMonth(sim);
  realmsMonth(sim);
  awakeningsMonth(sim);
  omensMonth(sim);
}
