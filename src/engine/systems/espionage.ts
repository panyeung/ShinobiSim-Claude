/**
 * 情报与潜入：分步的潜入任务、各国互派的间谍、抓到以后的处置、双面间谍。见 docs/ESPIONAGE.md。
 * 戒备看结界与感知（ways.ts 的 watchOver）。随机只用 spy 一条流（交手本身仍在 combat 里）。
 */
import { effective, inRealm, masteryBP, present, type Sim } from '../sim';
import type { Nation, Person, Settlement, SpyAim, SpyApproach, SpyCase, SpyOp, SpyState, World } from '../types';
import { clamp } from '../util';
import { warOf } from './civics';
import { abandonActivity, fighterProblem, runCombat } from './combat';
import { cancelContract, contractOf, failContract } from './contracts';
import { resolveDeaths } from './death';
import { addInjury, releaseCaptive } from './health';
import { memberOf } from './anbu';
import { atLarge } from './rogue';
import { squadJoined, squadLedBy } from './squad';
import { move } from './treasury';
import { watchOver } from './ways';

export const SPY = {
  /** 潜入：最低忍阶、每步体力、同一处地方多久内不能再去、逗留每月多露几分。 */
  rank: 1, energy: 150, again: 12, linger: 5, fail: 30,
  pay: { intel: 8, sabotage: 10 }, harm: 200, burn: 20, bribe: 3,
  /** 别国间谍：每国每月派人的机会、同时最多几人、潜伏几个月、被察觉的底数。 */
  plantBP: 800, plants: 2, stay: 12, spotBP: 200, wardBP: 500, senseBP: 400, leakEvery: 4, leak: 80,
  sweepEnergy: 150, arrestPay: 6, reportPay: 3, reportBP: 6000,
  /** 关押：几个月后才处置、赎回的价钱、越狱的机会。 */
  hold: 2, ransom: 10, ransomBP: 1000, executeBP: 1500, escapeBP: 500, freeAfter: 24,
  /** 双面间谍：找上门的机会、递一次情报的酬金与暴露、每月回落。 */
  offerBP: 1500, turnedPay: 6, turnedRisk: 15, decay: 3, leakHarm: 100,
} as const;

export const SPY_AIMS: Record<SpyAim, string> = { intel: '偷情报', sabotage: '烧粮仓' };
export const STAGE_NAMES = ['混入', '取信', '下手', '撤离'] as const;

interface Way { stage: number; name: string; desc: string; skill: 'ninjutsu' | 'genjutsu' | 'taijutsu' | 'administration' | null; base: number; good: number }
/** 每一步有两三种做法：本事决定成算，good 是办成也会露出的几分。 */
export const APPROACHES: Record<SpyApproach, Way> = {
  merchant: { stage: 0, name: '扮作行商', desc: '看理事的本事，露得少。', skill: 'administration', base: 5000, good: 5 },
  climb: { stage: 0, name: '翻墙夜入', desc: '看忍术和敏捷。', skill: 'ninjutsu', base: 4500, good: 10 },
  veil: { stage: 0, name: '幻术过哨', desc: '看幻术。', skill: 'genjutsu', base: 4500, good: 8 },
  labor: { stage: 1, name: '帮工攒人缘', desc: '多花一倍体力，稳当。', skill: 'administration', base: 6000, good: 3 },
  bribe: { stage: 1, name: '花钱打点', desc: `花 ${SPY.bribe} 钱，最容易办成。`, skill: null, base: 8000, good: 8 },
  charm: { stage: 1, name: '幻术迷住管事', desc: '看幻术，办砸了很显眼。', skill: 'genjutsu', base: 4500, good: 10 },
  quiet: { stage: 2, name: '悄悄下手', desc: '看忍术。', skill: 'ninjutsu', base: 4500, good: 15 },
  force: { stage: 2, name: '强行下手', desc: '看体术，容易办成，动静大。', skill: 'taijutsu', base: 6000, good: 35 },
  farewell: { stage: 3, name: '照常辞行', desc: '露得越多越走不脱。', skill: null, base: 9500, good: 0 },
  night: { stage: 3, name: '趁夜撤走', desc: '看忍术和敏捷。', skill: 'ninjutsu', base: 6000, good: 5 },
};

export const spyState = (world: World): SpyState => (world.spying ??= { plants: [], cases: [], found: [] });
const nationById = (sim: Sim, id: string | null): Nation | undefined => sim.w.nations.find((item) => item.id === id);
const nationOfTown = (sim: Sim, town: string): Nation | undefined => sim.w.nations.find((item) => item.members.includes(town));
const show = (sim: Sim, ...people: Person[]): 2 | 3 => (people.some((person) => sim.isPlayer(person)) ? 3 : 2);
const capitalOf = (sim: Sim, nation: Nation): string => sim.settlement(nation.capital).province;
export const opOf = (world: World, person: number): SpyOp | undefined => (world.spying?.op?.person === person ? world.spying.op : undefined);
export const caseOf = (world: World, person: number): SpyCase | undefined => world.spying?.cases.find((item) => item.person === person);
export const ruledNation = (sim: Sim, person: Person): Nation | undefined => sim.w.nations.find((item) => item.ruler === person.id);
const foes = (sim: Sim, a: string, b: string): boolean => {
  const war = warOf(sim, a);
  return war !== undefined && (war.aggressor === b || war.defender === b);
};

/** 这个省里能出面拿人的本国忍者，本事最高的那个。 */
function guardOf(sim: Sim, nation: Nation, province: string, except: number): Person | undefined {
  const power = (person: Person): number => person.skills.ninjutsu + person.skills.taijutsu + person.skills.genjutsu;
  return sim.living.filter((person) => person.id !== except && !sim.isPlayer(person) && person.nation === nation.id && person.loc === province && person.ninja >= 1 && fighterProblem(sim, person, 'hostile') === null)
    .sort((a, b) => power(b) - power(a) || a.id - b.id)[0];
}

// 看守可以带人赶路，但不能带进灵界。某影无法接收时才交给动手的人。
function keeperFor(sim: Sim, spy: Person, holder: Nation, captor?: Person): Person | undefined {
  const ruler = holder.ruler === null ? undefined : sim.person(holder.ruler);
  return [ruler, captor].find((person) => person !== undefined && person.id !== spy.id
    && person.died === null && person.captive === null && !inRealm(person));
}

function arrest(sim: Sim, spy: Person, holder: Nation, from: string, captor: Person | undefined): boolean {
  const keeper = keeperFor(sim, spy, holder, captor);
  if (spy.died !== null || inRealm(spy) || keeper === undefined) return false;
  for (const held of sim.living) if (held.captive?.by === spy.id) releaseCaptive(sim, held, 'captor_captured');
  abandonActivity(sim, spy);
  const contract = contractOf(sim, spy.id);
  if (contract !== undefined) cancelContract(sim, contract, 'captured');
  spy.captive = { by: keeper.id, since: sim.w.month };
  spy.loc = keeper.loc;
  const state = spyState(sim.w);
  state.cases = [...state.cases.filter((item) => item.person !== spy.id), { person: spy.id, nation: holder.id, from, since: sim.w.month }];
  state.plants = state.plants.filter((item) => item.person !== spy.id);
  state.found = state.found.filter((id) => id !== spy.id);
  sim.emit('captured', [spy.id, keeper.id], {}, show(sim, spy));
  sim.emit('spy_caught', [spy.id, keeper.id], { nation: holder.name, from: nationById(sim, from)?.name ?? '', ...(captor === undefined ? {} : { captor: captor.id }) }, show(sim, spy, keeper));
  const theirs = nationById(sim, from);
  if (theirs?.ruler != null && holder.ruler !== null && theirs.ruler !== holder.ruler) sim.relate(holder.ruler, theirs.ruler, { rivalry: 800, trust: -800 });
  return true;
}

// ---------- 潜入任务 ----------

/** 受控角色身上那份潜入合约（要去这个镇子）。 */
function contractFor(sim: Sim, person: Person, town: string): ReturnType<typeof contractOf> {
  const contract = contractOf(sim, person.id);
  return contract?.goal.kind === 'infiltrate' && !contract.goal.done && contract.goal.settlement === town ? contract : undefined;
}

export function startOpProblem(sim: Sim, person: Person, town: string, aim: SpyAim): string | null {
  const settlement = sim.w.settlements.find((item) => item.id === town);
  if (settlement === undefined || settlement.province !== person.loc || !present(person)) return 'SPY_NOT_THERE';
  if (sim.w.spying?.op !== undefined) return 'SPY_BUSY';
  if (person.ninja < SPY.rank) return 'NINJA_RANK_TOO_LOW';
  const theirs = nationOfTown(sim, town);
  if (person.nation === null || theirs === undefined || theirs.id === person.nation) return 'SPY_NOT_ABROAD';
  if (contractFor(sim, person, town) !== undefined) return aim === 'intel' ? null : 'SPY_CONTRACT_INTEL';
  return sim.w.month < (sim.w.spying?.cooldown?.[town] ?? 0) ? 'SPY_TOO_SOON' : null;
}

export function startOp(sim: Sim, person: Person, town: string, aim: SpyAim): void {
  const contract = contractFor(sim, person, town);
  abandonActivity(sim, person);
  spyState(sim.w).op = { person: person.id, settlement: town, aim, stage: 0, exposure: 0, ...(contract === undefined ? {} : { contract: contract.id }) };
  sim.emit('spy_op_started', [person.id], { settlement: town, aim }, show(sim, person));
}

const attrOf = { climb: 'agi', night: 'agi', veil: 'foc', charm: 'foc', force: 'str' } as const;

export function stepOdds(sim: Sim, person: Person, op: SpyOp, approach: SpyApproach): number {
  const way = APPROACHES[approach];
  const watch = watchOver(sim, op.settlement);
  const skill = way.skill === null ? 0 : Math.floor(masteryBP(person.skills[way.skill]) * 0.4);
  const attr = approach in attrOf ? Math.floor((effective(person, attrOf[approach as keyof typeof attrOf]) - 4000) / 10) : 0;
  const temper = approach === 'merchant' || approach === 'labor' ? Math.floor((person.temper.empathy - 5000) / 5) : 0;
  const seen = op.exposure * (approach === 'farewell' ? 70 : 20);
  return clamp(way.base + skill + attr + temper - seen - watch.ward * 400 - watch.sense * 250, 500, 9500);
}

export function stepProblem(sim: Sim, person: Person, approach: SpyApproach): string | null {
  const op = opOf(sim.w, person.id);
  if (op === undefined || APPROACHES[approach]?.stage !== op.stage) return 'SPY_NO_OP';
  if (op.blown === true) return 'SPY_BLOWN';
  if (sim.settlement(op.settlement).province !== person.loc) return 'SPY_NOT_THERE';
  if (approach === 'bribe' && person.coins < SPY.bribe) return 'INSUFFICIENT_COINS';
  return person.energy < SPY.energy * (approach === 'labor' ? 2 : 1) ? 'INSUFFICIENT_ENERGY' : null;
}

export function step(sim: Sim, person: Person, approach: SpyApproach): void {
  const op = opOf(sim.w, person.id)!;
  const way = APPROACHES[approach];
  const odds = stepOdds(sim, person, op, approach);
  const watch = watchOver(sim, op.settlement);
  person.energy -= SPY.energy * (approach === 'labor' ? 2 : 1);
  if (approach === 'bribe') move(person, sim.settlement(op.settlement).stock, SPY.bribe);
  const success = sim.chance('spy', odds);
  op.exposure = Math.min(100, op.exposure + (success ? way.good : SPY.fail + way.good) + (success && way.good === 0 ? 0 : 3 * (watch.ward + watch.sense)));
  sim.addXp(person, way.skill ?? 'genjutsu', 20);
  if (success) op.stage += 1;
  sim.emit('spy_step', [person.id], { approach: way.name, success, exposure: op.exposure }, show(sim, person));
  // 走脱了就算办完，露得再多也追不上。
  if (op.stage >= STAGE_NAMES.length) finishOp(sim, person, op);
  else if (op.exposure >= 100) {
    op.blown = true;
    sim.emit('spy_blown', [person.id], { settlement: op.settlement }, show(sim, person));
  }
}

function closeOp(sim: Sim, op: SpyOp): void {
  const state = spyState(sim.w);
  delete state.op;
  (state.cooldown ??= {})[op.settlement] = sim.w.month + SPY.again;
}

function finishOp(sim: Sim, person: Person, op: SpyOp): void {
  closeOp(sim, op);
  const contract = contractOf(sim, person.id);
  const theirs = nationOfTown(sim, op.settlement);
  const home = nationById(sim, person.nation);
  if (op.contract !== undefined && contract?.id === op.contract && contract.goal.kind === 'infiltrate') {
    contract.goal.done = true;
    sim.emit('infiltrated', [person.id], { settlement: op.settlement, outcome: 'done' }, 3);
    return;
  }
  let paid = 0;
  if (op.aim === 'sabotage') {
    const town = sim.settlement(op.settlement);
    town.stock.food -= Math.min(SPY.burn, town.stock.food);
  }
  if (theirs !== undefined && op.aim === 'intel') theirs.legitimacy = Math.max(0, theirs.legitimacy - SPY.harm);
  if (home !== undefined && theirs?.id !== home.id) {
    paid = move(home.purse, person, SPY.pay[op.aim]);
    if (home.ruler !== null && home.ruler !== person.id) sim.relate(home.ruler, person.id, { trust: 500 });
  }
  sim.emit('spy_done', [person.id], { settlement: op.settlement, aim: op.aim, paid }, 3);
}

/** 败露或被拿：合约作废，案子记到当地那一国。 */
function seize(sim: Sim, person: Person, op: SpyOp, guard: Person | undefined): void {
  closeOp(sim, op);
  const theirs = nationOfTown(sim, op.settlement);
  const contract = contractOf(sim, person.id);
  if (contract !== undefined && contract.id === op.contract) failContract(sim, contract, 'exposed');
  if (theirs !== undefined) arrest(sim, person, theirs, person.nation ?? '', guard);
}

export type Escape = 'fight' | 'flee' | 'yield';

export function blownProblem(sim: Sim, person: Person, how: Escape): string | null {
  const op = opOf(sim.w, person.id);
  if (op?.blown !== true) return 'SPY_NO_OP';
  return how === 'fight' ? fighterProblem(sim, person, 'hostile') : null;
}

export function blown(sim: Sim, person: Person, how: Escape, power: (person: Person) => number): void {
  const op = opOf(sim.w, person.id)!;
  const theirs = nationOfTown(sim, op.settlement);
  const guard = theirs === undefined ? undefined : guardOf(sim, theirs, sim.settlement(op.settlement).province, person.id);
  let out = guard === undefined && (how !== 'yield' || theirs === undefined || keeperFor(sim, person, theirs) === undefined);
  if (!out && how === 'fight') {
    const result = runCombat(sim, { mode: 'hostile', objective: 'capture', sides: [[guard!.id], [person.id]], orders: { [person.id]: sim.w.player.orders }, cause: 'mission' }, power);
    if (person.died !== null) return closeOp(sim, op);
    out = !result.down.includes(person.id) && !result.captured.includes(person.id);
  } else if (!out && how === 'flee') {
    const chaser = guard === undefined ? 4000 : effective(guard, 'agi');
    out = sim.chance('spy', clamp(5000 + Math.floor((effective(person, 'agi') - chaser) / 2) - watchOver(sim, op.settlement).ward * 500, 1000, 9000));
    if (!out) {
      sim.hurt(person, 200);
      addInjury(sim, person, { area: sim.pick('spy', ['head', 'torso', 'arm', 'leg'] as const), level: 1, months: 2 });
    }
  }
  if (!out) return seize(sim, person, op, guard);
  closeOp(sim, op);
  const contract = contractOf(sim, person.id);
  if (contract !== undefined && contract.id === op.contract) failContract(sim, contract, 'exposed');
  sim.emit('spy_escaped', [person.id], { settlement: op.settlement }, show(sim, person));
}

export function abortProblem(sim: Sim, person: Person): string | null {
  const op = opOf(sim.w, person.id);
  return op === undefined ? 'SPY_NO_OP' : op.blown === true ? 'SPY_BLOWN' : null;
}

export function abort(sim: Sim, person: Person): void {
  const op = opOf(sim.w, person.id)!;
  closeOp(sim, op);
  sim.emit('spy_aborted', [person.id], { settlement: op.settlement }, show(sim, person));
}

// ---------- 反间 ----------

export function sweepProblem(sim: Sim, person: Person): string | null {
  const nation = nationById(sim, person.nation);
  const town = sim.mainSettlement(person.loc);
  if (person.ninja < SPY.rank) return 'NINJA_RANK_TOO_LOW';
  if (!present(person) || town === undefined || nationOfTown(sim, town.id)?.id !== nation?.id || nation === undefined) return 'SPY_NOT_HOME';
  if (sim.acted(`sweep/${person.id}`)) return 'ALREADY_ACTED';
  return person.energy < SPY.sweepEnergy ? 'INSUFFICIENT_ENERGY' : null;
}

export function sweepOdds(person: Person): number {
  const sense = person.way?.kind === 'sense' ? 1 + [200, 500, 900].filter((need) => person.way!.xp >= need).length : 0;
  return clamp(2500 + sense * 1500 + Math.floor(masteryBP(person.skills.genjutsu) * 0.3), 500, 9500);
}

/** 在本省查一遍：查出谁是别国的人。 */
export function sweep(sim: Sim, person: Person): void {
  person.energy -= SPY.sweepEnergy;
  sim.markActed(`sweep/${person.id}`);
  const state = spyState(sim.w);
  const found = state.plants.filter((plant) => !state.found.includes(plant.person) && sim.person(plant.person).loc === person.loc
    && nationOfTown(sim, plant.at)?.id === person.nation && sim.chance('spy', sweepOdds(person)));
  state.found = [...state.found, ...found.map((item) => item.person)];
  sim.emit('spy_swept', [person.id, ...found.map((item) => item.person)], { count: found.length }, 3);
}

export function suspectProblem(sim: Sim, person: Person, target: number, how: 'arrest' | 'report'): string | null {
  const state = sim.w.spying;
  if (state?.found.includes(target) !== true) return 'SPY_UNKNOWN';
  const spy = sim.person(target);
  if (spy.loc !== person.loc || !present(spy)) return 'SPY_NOT_THERE';
  return how === 'arrest' ? fighterProblem(sim, person, 'hostile') ?? fighterProblem(sim, spy, 'hostile') : null;
}

function goHome(sim: Sim, person: Person, nation: string): void {
  const home = nationById(sim, nation);
  if (home !== undefined) person.loc = capitalOf(sim, home);
}

export function dealSuspect(sim: Sim, person: Person, target: number, how: 'arrest' | 'report', power: (person: Person) => number): void {
  const state = spyState(sim.w);
  const plant = state.plants.find((item) => item.person === target)!;
  const spy = sim.person(target);
  const nation = nationById(sim, person.nation)!;
  let caught: boolean;
  if (how === 'arrest') {
    const result = runCombat(sim, { mode: 'hostile', objective: 'capture', sides: [[person.id], [spy.id]], orders: { [person.id]: sim.w.player.orders } }, power);
    caught = result.captured.includes(spy.id) || result.down.includes(spy.id);
    if (person.died !== null || spy.died !== null) return void settleSpies(sim);
  } else caught = sim.chance('spy', SPY.reportBP);
  if (caught && spy.captive !== null) releaseCaptive(sim, spy, 'released');
  if (caught && arrest(sim, spy, nation, plant.by, person)) {
    move(nation.purse, person, how === 'arrest' ? SPY.arrestPay : SPY.reportPay);
    if (nation.ruler !== null && nation.ruler !== person.id) sim.relate(nation.ruler, person.id, { trust: how === 'arrest' ? 600 : 300 });
    return;
  }
  state.plants = state.plants.filter((item) => item !== plant);
  state.found = state.found.filter((id) => id !== target);
  if (spy.captive === null) goHome(sim, spy, plant.by);
  sim.emit('spy_fled', [spy.id], {}, 3);
}

// ---------- 关押、交换、处死 ----------

/** 放人、销案，送回派出去的那一国。 */
export function free(sim: Sim, item: SpyCase, reason: string): void {
  const person = sim.person(item.person);
  releaseCaptive(sim, person, reason);
  goHome(sim, person, item.from);
  const state = spyState(sim.w);
  state.cases = state.cases.filter((other) => other !== item);
}

/** 对方手里扣着的、从我们这边去的人。 */
export const counterpart = (world: World, item: SpyCase): SpyCase | undefined =>
  world.spying?.cases.find((other) => other.nation === item.from && other.from === item.nation);

function trade(sim: Sim, item: SpyCase): boolean {
  const back = counterpart(sim.w, item);
  const holder = nationById(sim, item.nation);
  const home = nationById(sim, item.from);
  if (back !== undefined) {
    sim.emit('spy_exchanged', [item.person, back.person], {}, show(sim, sim.person(item.person), sim.person(back.person)));
    free(sim, back, 'exchanged');
    free(sim, item, 'exchanged');
    return true;
  }
  if (holder === undefined || home === undefined || home.purse.coins < SPY.ransom) return false;
  move(home.purse, holder.purse, SPY.ransom);
  sim.emit('spy_ransomed', [item.person], { nation: home.name, coins: SPY.ransom }, show(sim, sim.person(item.person)));
  free(sim, item, 'exchanged');
  return true;
}

function execute(sim: Sim, item: SpyCase): void {
  const person = sim.person(item.person);
  sim.emit('spy_executed', [person.id], { nation: nationById(sim, item.nation)?.name ?? '' }, show(sim, person));
  const state = spyState(sim.w);
  state.cases = state.cases.filter((other) => other !== item);
  resolveDeaths(sim, [{ person, cause: 'executed' }]);
}

export function verdictProblem(sim: Sim, actor: Person, target: number, verdict: 'exchange' | 'execute'): string | null {
  const item = caseOf(sim.w, target);
  if (item === undefined || ruledNation(sim, actor)?.id !== item.nation || sim.person(target).captive === null) return 'SPY_NOT_PRISONER';
  if (verdict === 'execute') return sim.age(sim.person(target)) < 192 ? 'CAPTIVE_TOO_YOUNG' : null;
  const home = nationById(sim, item.from);
  return counterpart(sim.w, item) === undefined && (home === undefined || home.purse.coins < SPY.ransom) ? 'SPY_NO_TRADE' : null;
}

export function verdict(sim: Sim, target: number, how: 'exchange' | 'execute'): void {
  const item = caseOf(sim.w, target)!;
  if (how === 'execute') execute(sim, item);
  else trade(sim, item);
}

/** 每月一遍在押的案子：不归受控角色管的由某影处置。 */
function prisonMonth(sim: Sim): void {
  const state = spyState(sim.w);
  for (const item of [...state.cases]) {
    if (!state.cases.includes(item)) continue;
    const person = sim.person(item.person);
    if (person.died !== null || person.captive === null) {
      state.cases = state.cases.filter((other) => other !== item);
      continue;
    }
    if (!sim.isPlayer(person) && sim.chance('spy', SPY.escapeBP)) {
      sim.emit('spy_fled', [person.id], {}, 2);
      free(sim, item, 'escaped');
      continue;
    }
    const holder = nationById(sim, item.nation);
    // 国没了或者某影位子上是受控角色：前者放人，后者等对方发话。
    if (holder === undefined) free(sim, item, 'released');
    if (holder === undefined || holder.ruler === sim.w.player.id || sim.w.month - item.since < SPY.hold) continue;
    if (item.doomed !== undefined) {
      if (sim.w.month > item.doomed) execute(sim, item);
      continue;
    }
    if (counterpart(sim.w, item) !== undefined) trade(sim, item);
    else if (sim.chance('spy', SPY.ransomBP)) trade(sim, item);
    else if (sim.w.month - item.since >= SPY.freeAfter) free(sim, item, 'released');
    else if (foes(sim, item.nation, item.from) && sim.age(person) >= 192 && (holder.ruler === null || sim.person(holder.ruler).temper.empathy < 4000) && sim.chance('spy', SPY.executeBP)) {
      // 受控角色先听到判决，还有一个月想办法。
      if (sim.isPlayer(person)) {
        item.doomed = sim.w.month;
        sim.emit('spy_doomed', [person.id], { nation: holder.name }, 3);
      } else execute(sim, item);
    }
  }
}

// ---------- 别国的间谍 ----------

/** 能派出去的人：闲着的忍者，没有丢得开手的职务。 */
function spare(sim: Sim, person: Person): boolean {
  const { w } = sim;
  return !sim.isPlayer(person) && present(person) && person.activity === null && person.ninja >= 1 && sim.age(person) >= 192
    && !w.nations.some((item) => item.ruler === person.id) && !w.offices.some((item) => item.holder === person.id) && !w.clans.some((item) => item.leader === person.id)
    && memberOf(sim, person.id) === undefined && !atLarge(sim, person.id) && contractOf(sim, person.id) === undefined
    && squadLedBy(sim, person.id) === undefined && squadJoined(sim, person.id) === undefined
    && !(w.schools ?? []).some((item) => item.teachers.includes(person.id)) && !(w.hospitals ?? []).some((item) => item.staff.includes(person.id))
    && !(w.spying?.plants ?? []).some((item) => item.person === person.id);
}

function plantMonth(sim: Sim, nation: Nation, me: Person | null): void {
  const state = spyState(sim.w);
  if (state.plants.filter((item) => item.by === nation.id).length >= SPY.plants || !sim.chance('spy', SPY.plantBP)) return;
  const agents = sim.living.filter((person) => person.nation === nation.id && spare(sim, person));
  const towns: Settlement[] = sim.w.settlements.filter((town) => {
    const theirs = nationOfTown(sim, town.id);
    const war = warOf(sim, nation.id);
    return theirs !== undefined && theirs.id !== nation.id && (war === undefined || foes(sim, nation.id, theirs.id));
  });
  if (agents.length === 0 || towns.length === 0) return;
  // 盯着受控角色那一国时，有时直接派到跟前。
  const near = me === null || sim.chance('spy', 5000) ? [] : towns.filter((town) => town.province === me.loc && nationOfTown(sim, town.id)?.id === me.nation);
  const town = sim.pick('spy', near.length > 0 ? near : towns);
  const agent = sim.pick('spy', agents);
  agent.loc = town.province;
  state.plants.push({ person: agent.id, by: nation.id, at: town.id, since: sim.w.month });
}

function plantsMonth(sim: Sim): void {
  const state = spyState(sim.w);
  const me = sim.w.player.id === null ? null : sim.person(sim.w.player.id);
  for (const nation of sim.w.nations) plantMonth(sim, nation, me);
  for (const plant of [...state.plants]) {
    const agent = sim.person(plant.person);
    const target = nationOfTown(sim, plant.at);
    const drop = (): void => {
      state.plants = state.plants.filter((item) => item !== plant);
      state.found = state.found.filter((id) => id !== plant.person);
    };
    // 人走开了、换了国籍，或那座镇子已经是自己人的：这条线就断了。
    if (!present(agent) || agent.loc !== sim.settlement(plant.at).province || agent.nation !== plant.by || target === undefined || target.id === plant.by) {
      drop();
      continue;
    }
    const watch = watchOver(sim, plant.at);
    if (sim.w.month > plant.since && sim.chance('spy', SPY.spotBP + watch.ward * SPY.wardBP + watch.sense * SPY.senseBP)) {
      const guard = guardOf(sim, target, agent.loc, agent.id);
      if (arrest(sim, agent, target, plant.by, guard)) continue;
    }
    const months = sim.w.month - plant.since;
    if (months > 0 && months % SPY.leakEvery === 0) {
      target.legitimacy = Math.max(0, target.legitimacy - SPY.leak);
      if (target.ruler !== null && target.ruler === sim.w.player.id) sim.emit('spy_leak', [target.ruler], { nation: target.name }, 2);
    }
    if (months >= SPY.stay) {
      drop();
      goHome(sim, agent, plant.by);
    }
  }
}

// ---------- 双面间谍 ----------

export function turnProblem(sim: Sim, person: Person): string | null {
  const offer = sim.w.spying?.offer;
  return offer === undefined || offer.expires < sim.w.month || person.nation === null || offer.nation === person.nation ? 'SPY_NO_OFFER' : null;
}

export function answerTurn(sim: Sim, person: Person, accept: boolean): void {
  const state = spyState(sim.w);
  const offer = state.offer!;
  delete state.offer;
  if (accept) state.turned = { person: person.id, nation: offer.nation, handler: offer.person, since: sim.w.month, exposure: 0 };
  sim.emit(accept ? 'turn_accepted' : 'turn_refused', [person.id, offer.person], { nation: nationById(sim, offer.nation)?.name ?? '' }, 3);
}

export const turnedOf = (world: World, person: number): SpyState['turned'] => (world.spying?.turned?.person === person ? world.spying.turned : undefined);

/** 人生事件改潜入的暴露度；不在潜入中或已经败露的人略过。 */
export function shiftHeat(sim: Sim, person: Person, amount: number): void {
  const op = opOf(sim.w, person.id);
  if (op === undefined || op.blown === true || amount === 0) return;
  op.exposure = clamp(op.exposure + amount, 0, 100);
  if (op.exposure >= 100) {
    op.blown = true;
    sim.emit('spy_blown', [person.id], { settlement: op.settlement }, sim.isPlayer(person) ? 3 : 2);
  }
}

/** 人生事件改双面间谍的疑心；已经收手的人略过。 */
export function shiftSuspicion(sim: Sim, person: Person, amount: number): void {
  const turned = turnedOf(sim.w, person.id);
  if (turned === undefined || amount === 0) return;
  turned.exposure = clamp(turned.exposure + amount, 0, 100);
}

export function passProblem(sim: Sim, person: Person): string | null {
  if (turnedOf(sim.w, person.id) === undefined) return 'SPY_NOT_TURNED';
  return sim.acted(`pass/${person.id}`) ? 'ALREADY_ACTED' : null;
}

export function pass(sim: Sim, person: Person): void {
  const turned = turnedOf(sim.w, person.id)!;
  sim.markActed(`pass/${person.id}`);
  const buyer = nationById(sim, turned.nation);
  const home = nationById(sim, person.nation);
  const paid = buyer === undefined ? 0 : move(buyer.purse, person, SPY.turnedPay);
  if (home !== undefined) home.legitimacy = Math.max(0, home.legitimacy - SPY.leakHarm);
  turned.exposure = Math.min(100, turned.exposure + SPY.turnedRisk);
  sim.emit('turn_passed', [person.id], { nation: buyer?.name ?? '', paid }, 3);
}

export function leaveProblem(sim: Sim, person: Person): string | null {
  return turnedOf(sim.w, person.id) === undefined ? 'SPY_NOT_TURNED' : null;
}

/** 收手，或者反水把接头的人交出去。 */
export function leaveTurned(sim: Sim, person: Person, confess: boolean): void {
  const state = spyState(sim.w);
  const turned = state.turned!;
  delete state.turned;
  sim.emit(confess ? 'turn_confessed' : 'turn_quit', [person.id], { nation: nationById(sim, turned.nation)?.name ?? '' }, 3);
  const home = nationById(sim, person.nation);
  const plant = state.plants.find((item) => item.person === turned.handler);
  if (!confess || home === undefined) return;
  if (home.ruler !== null && home.ruler !== person.id) sim.relate(home.ruler, person.id, { trust: 800 });
  if (plant !== undefined) arrest(sim, sim.person(plant.person), home, plant.by, person);
}

function turnedMonth(sim: Sim): void {
  const state = spyState(sim.w);
  const id = sim.w.player.id;
  if (state.offer !== undefined && state.offer.expires < sim.w.month) delete state.offer;
  if (id === null) return;
  const me = sim.person(id);
  const home = nationById(sim, me.nation);
  const turned = turnedOf(sim.w, id);
  if (turned !== undefined) {
    if (home === undefined || turned.nation === home.id || nationById(sim, turned.nation) === undefined) {
      delete state.turned;
      return;
    }
    const town = sim.mainSettlement(me.loc);
    const watch = town !== undefined && home.members.includes(town.id) ? watchOver(sim, town.id) : { ward: 0, sense: 0 };
    if (turned.exposure > 0 && me.captive === null && sim.chance('spy', turned.exposure * 20 + (watch.ward + watch.sense) * 200)) {
      delete state.turned;
      sim.emit('turn_exposed', [me.id], { nation: home.name }, 3);
      arrest(sim, me, home, turned.nation, guardOf(sim, home, me.loc, me.id));
      return;
    }
    turned.exposure = Math.max(0, turned.exposure - SPY.decay);
    return;
  }
  if (state.offer !== undefined || home === undefined || home.ruler === id || !present(me) || me.ninja < SPY.rank) return;
  const agent = state.plants.find((item) => item.by !== home.id && sim.person(item.person).loc === me.loc && nationOfTown(sim, item.at)?.id === home.id);
  if (agent === undefined || !sim.chance('spy', SPY.offerBP)) return;
  state.offer = { person: agent.person, nation: agent.by, expires: sim.w.month + 1 };
  sim.emit('turn_offer', [me.id, agent.person], { nation: nationById(sim, agent.by)?.name ?? '' }, 3);
}

// ---------- 世间 ----------

/** 死了的人、换掉的受控角色，从各本账上勾掉。 */
export function settleSpies(sim: Sim): void {
  const state = sim.w.spying;
  if (state === undefined) return;
  const alive = (id: number): boolean => sim.person(id).died === null;
  const mine = (id: number): boolean => id === sim.w.player.id && alive(id);
  if (state.op !== undefined && (!mine(state.op.person) || sim.person(state.op.person).captive !== null)) delete state.op;
  if (state.turned !== undefined && !mine(state.turned.person)) delete state.turned;
  if (state.offer !== undefined && !alive(state.offer.person)) delete state.offer;
  state.plants = state.plants.filter((item) => alive(item.person));
  state.cases = state.cases.filter((item) => alive(item.person) && sim.person(item.person).captive !== null);
  state.found = state.found.filter((id) => state.plants.some((item) => item.person === id));
}

export function espionageMonth(sim: Sim, power: (person: Person) => number): void {
  if (sim.w.spying === undefined) return;
  const id = sim.w.player.id;
  const op = id === null ? undefined : opOf(sim.w, id);
  if (op !== undefined) {
    const me = sim.person(op.person);
    if (op.blown === true && present(me)) blown(sim, me, 'flee', power);
    else if (!present(me) || me.loc !== sim.settlement(op.settlement).province) abort(sim, me);
    else {
      op.exposure = Math.min(100, op.exposure + SPY.linger);
      if (op.exposure >= 100) {
        op.blown = true;
        sim.emit('spy_blown', [me.id], { settlement: op.settlement }, 3);
      }
    }
  }
  settleSpies(sim);
  prisonMonth(sim);
  plantsMonth(sim);
  turnedMonth(sim);
}
