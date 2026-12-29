/** 地下组织与黑市（第一期）。见 docs/UNDERGROUND.md。系数都在这里；随机只用 underground 一条流（交手本身仍在 combat 里）。 */
import { effective, masteryBP, present, type Sim } from '../sim';
import { COMBAT_SKILLS, KIN_IDS, type KinId, type Gang, type GangAim, type GangDuty, type GangJob, type RaidJob, type Nation, type GangOrder, type GearId, type GoodId, GOOD_IDS, type Person, type Settlement, type Underground } from '../types';
import { clamp } from '../util';
import { BOUT } from './bout';
import { fighterProblem, runCombat } from './combat';
import { GEAR, gearPrice, owned, remove } from './gear';
import { resolveDeaths } from './death';
import { priced } from './prices';
import { adjust, originsOf, priceAt, stockOf, SUPPLY, held } from './supply';
import { move } from './treasury';
import { atLarge, declare, defectProblem, ROGUE, rogueOf } from './rogue';
import { ransom, ransomProblem } from './captivity';
import { releaseCaptive } from './health';
import { startTravel } from './activity';
import { KIN, knowsKin, learn, primed } from './kinjutsu';
import { neighbours } from './civics';
import { nationAt } from './nationality';

export const UNDERGROUND = {
  /** 黑市城镇几个，组织最多几个。 */
  markets: 3,
  cap: 8,
  /** 一个组织的人数。 */
  min: 3,
  size: 8,
  /** 成员年龄下限，也是下手目标的年龄下限。 */
  age: 192,
  /** 每月冒出一个新组织的可能。 */
  foundBP: 1500,
  /** 入伙的人忠心要低于此，或手头紧、没有归属、在逃。 */
  loyalty: 6000,
  poor: 5,
  /** 每个组织每月做事的可能。 */
  actBP: 3000,
  /** 目标：野心、记仇的分界。 */
  ambition: 6500,
  grudge: 3000,
  /** 抢劫要对方身上至少这么多钱。 */
  prey: 6,
  /** 犯案被认出的底数、本事每高一点的抵减、蒙面的抵减。 */
  seenBP: 5000,
  maskedBP: 2000,
  /** 绑来的人押几个月没人赎就放；受控角色押得久些。 */
  keep: 6,
  keepPlayer: 12,
  /** 控制黑市的组织抽几成（百分之）。 */
  cut: 10,
  /** 黑市收装备按市价的百分之几，买稀有材料要几成。 */
  fence: 80,
  markup: 150,
  intel: 3,
  orderPrice: { kill: 30, kidnap: 20 },
  orderMonths: 6,
  /** 禁术卷轴的底价。 */
  scroll: { burn: 60, mutual: 90, drain: 80, ritual: 120, puppet: 90, summon: 140, wither: 100, transfer: 150, substitute: 150 },
  /** 出钱收编：对方每人几文。分账时组织留的底。 */
  buyout: 3,
  reserve: 10,
  /** 被吞时忠心到此的人不肯过去。 */
  stubborn: 7000,
  /** 受控角色自立要垫的钱、招人时对方至少的信任。 */
  foundCost: 10,
  /** 组织里的活：花的能量、命令期限、推几次逐出。 */
  energy: 200,
  orderDue: 3,
  refusals: 3,
  refusalTrust: 1000,
  /** 官府：旁人某影每月清剿的可能、雇人的可能、放任时每月收的钱、雇佣败露的可能。 */
  suppressBP: 400,
  hireBP: 200,
  tribute: 2,
  hireCost: { rob: 15, kidnap: 25, kill: 40 },
  suppressCost: 10,
  leakBP: 3000,
  leakRenown: 80,
} as const;

export const JOB_TEXT: Record<GangJob, string> = { rob: '抢劫', kidnap: '绑架', kill: '暗杀' };
export const AIM_TEXT: Record<GangAim, string> = { money: '求财', grudge: '记仇', ambition: '争地盘', idle: '听头目吩咐' };

/** 人生事件改公账上的钱：只在公账与当事人或所在镇库之间转移，不凭空增减。 */
export function shiftFund(sim: Sim, person: Person, amount: number): void {
  const gang = gangOf(sim, person.id);
  if (gang === undefined || amount === 0) return;
  if (amount > 0) {
    const left = amount - move(person, gang, amount);
    if (left > 0) {
      const town = sim.mainSettlement(person.loc);
      if (town !== undefined) move(town.stock, gang, left);
    }
    return;
  }
  move(gang, person, -amount);
}

const NAMES = ['赤蝎', '黑鸦', '夜叉', '青蛇', '断刃', '灰狼', '无面', '残月', '枯藤', '铁钩', '白蛾', '鬼灯', '浊浪', '寒鸦', '独眼', '野火'];
const SUFFIX = ['组', '众', '会', '帮'];

export const underground = (sim: Sim): Underground => (sim.w.underground ??= { gangs: [], markets: [], orders: [] });
export const gangsOf = (sim: Sim): readonly Gang[] => sim.w.underground?.gangs ?? [];
export const gangOf = (sim: Sim, person: number): Gang | undefined => sim.w.underground?.gangs.find((gang) => gang.members.includes(person));
const gangById = (sim: Sim, id: number): Gang | undefined => sim.w.underground?.gangs.find((gang) => gang.id === id);
export const marketAt = (sim: Sim, province: string): { town: Settlement; gang: Gang | undefined } | undefined => {
  for (const market of sim.w.underground?.markets ?? []) {
    const town = sim.settlement(market.settlement);
    if (town.province === province) return { town, gang: market.gang === null ? undefined : gangById(sim, market.gang) };
  }
  return undefined;
};

const craft = (person: Person): number => masteryBP(Math.max(...COMBAT_SKILLS.map((skill) => person.skills[skill])));
const byCraft = (a: Person, b: Person): number => craft(b) - craft(a) || a.id - b.id;
const show = (sim: Sim, ...people: Person[]): 1 | 2 | 3 => (people.some((person) => sim.isPlayer(person)) ? 3 : 2);

export function aimOf(sim: Sim, gang: Gang): GangAim {
  if (gang.leader === sim.w.player.id) return gang.aim ?? 'idle';
  const leader = sim.person(gang.leader);
  if (leader.temper.ambition >= UNDERGROUND.ambition) return 'ambition';
  return rivalOf(sim, leader, gang) === undefined ? 'money' : 'grudge';
}

/** 头目最记恨的、不在自己组织里的人。 */
function rivalOf(sim: Sim, leader: Person, gang: Gang): Person | undefined {
  let best: Person | undefined;
  let worst = UNDERGROUND.grudge - 1;
  for (const person of sim.living) {
    if (person.id === leader.id || gang.members.includes(person.id) || sim.age(person) < UNDERGROUND.age) continue;
    const rivalry = sim.relation(leader.id, person.id).rivalry;
    if (rivalry > worst) {
      worst = rivalry;
      best = person;
    }
  }
  return best;
}

/** 身份上能不能是组织里的人。 */
function eligible(sim: Sim, person: Person): boolean {
  return person.died === null && sim.age(person) >= UNDERGROUND.age
    && !sim.w.offices.some((office) => office.holder === person.id) && !sim.w.nations.some((nation) => nation.ruler === person.id)
    && !sim.w.anbu?.members.some((item) => item.person === person.id)
    && sim.w.rogues.find((item) => item.person === person.id)?.jailed === undefined;
}

/** 旁人能不能是组织里的人。 */
const able = (sim: Sim, person: Person): boolean => !sim.isPlayer(person) && eligible(sim, person);

/** 肯落草的人：在逃的、没有归属的、手头紧的、对家国不那么忠的。 */
function willing(sim: Sim, person: Person): boolean {
  return able(sim, person) && gangOf(sim, person.id) === undefined && present(person) && person.activity === null
    && (atLarge(sim, person.id) || person.nation === null || person.coins < UNDERGROUND.poor || person.temper.loyalty < UNDERGROUND.loyalty);
}

function freshName(sim: Sim): string {
  const taken = new Set(gangsOf(sim).map((gang) => gang.name.slice(0, -1)));
  const free = NAMES.filter((name) => !taken.has(name));
  return `${sim.pick('underground', free.length > 0 ? free : NAMES)}${sim.pick('underground', SUFFIX)}`;
}

function markets(sim: Sim): void {
  const under = underground(sim);
  if (under.markets.length > 0) return;
  const capitals = new Set(sim.w.nations.map((nation) => nation.capital));
  // 黑市开在国都之外，一省一处。
  const pool = sim.w.settlements.filter((town) => !capitals.has(town.id) && sim.mainSettlement(town.province)?.id === town.id);
  const open = pool.length >= UNDERGROUND.markets ? pool : sim.w.settlements.filter((town) => sim.mainSettlement(town.province)?.id === town.id);
  const left = [...open];
  while (under.markets.length < UNDERGROUND.markets && left.length > 0) {
    under.markets.push({ settlement: left.splice(sim.int('underground', left.length), 1)[0].id, gang: null });
  }
}

function found(sim: Sim): void {
  const under = underground(sim);
  if (under.gangs.length >= UNDERGROUND.cap || !sim.chance('underground', UNDERGROUND.foundBP)) return;
  const pool = sim.living.filter((person) => willing(sim, person));
  const heads = pool.filter((person) => person.ninja >= 1 && pool.filter((other) => other.loc === person.loc).length >= UNDERGROUND.min);
  if (heads.length === 0) return;
  // 野心大的先出头。
  const leader = [...heads].sort((a, b) => b.temper.ambition - a.temper.ambition || a.id - b.id)[sim.int('underground', Math.min(3, heads.length))];
  const mates = pool.filter((other) => other.id !== leader.id && other.loc === leader.loc).sort(byCraft).slice(0, UNDERGROUND.min - 1 + sim.int('underground', 2));
  const gang: Gang = { id: under.next ?? 1, name: freshName(sim), leader: leader.id, members: [leader.id, ...mates.map((item) => item.id)], base: leader.loc, founded: sim.w.month, coins: 0 };
  under.next = gang.id + 1;
  under.gangs.push(gang);
  sim.emit('gang_formed', [leader.id], { name: gang.name, size: gang.members.length, province: gang.base }, 2);
}

/** 解散：公账分给活着的成员，零头和没人认领的进当地镇库。 */
function disband(sim: Sim, gang: Gang, why: 'small' | 'leaderless' | 'absorbed' | 'crushed'): void {
  const under = underground(sim);
  under.gangs = under.gangs.filter((item) => item !== gang);
  for (const market of under.markets) if (market.gang === gang.id) market.gang = null;
  for (const order of [...under.orders]) if (order.gang === gang.id) refund(sim, order);
  // 组织散了：活着的成员每人都会遇到后来的事。
  const alive = gang.members.map((id) => sim.person(id)).filter((person) => person.died === null);
  if (alive.length > 0) {
    const share = Math.floor(gang.coins / alive.length);
    for (const person of alive) {
      person.coins += share;
      gang.coins -= share;
    }
  }
  const town = sim.mainSettlement(gang.base) ?? sim.w.settlements[0];
  town.stock.coins += gang.coins;
  gang.coins = 0;
  if (why !== 'absorbed' && why !== 'crushed') sim.emit('gang_disbanded', alive.map((person) => person.id), { name: gang.name, why }, 2);
}

function refund(sim: Sim, order: GangOrder): void {
  const under = underground(sim);
  under.orders = under.orders.filter((item) => item !== order);
  const client = sim.person(order.client);
  const state = order.nation === undefined ? undefined : sim.w.nations.find((item) => item.id === order.nation);
  if (state !== undefined) {
    state.purse.coins += order.price;
  } else if (client.died === null) {
    client.coins += order.price;
    sim.emit('market_order_void', [client.id, order.target], { job: order.kind, coins: order.price }, show(sim, client));
  } else sim.w.settlements[0].stock.coins += order.price;
}

function prune(sim: Sim): void {
  for (const gang of [...underground(sim).gangs]) {
    const kept = gang.members.filter((id) => (id === sim.w.player.id ? eligible(sim, sim.person(id)) : able(sim, sim.person(id))));
    const lost = !kept.includes(gang.leader);
    gang.members = kept;
    if (lost) {
      const [next] = kept.map((id) => sim.person(id)).filter((person) => person.temper.ambition > 4000).sort(byCraft);
      if (next === undefined) {
        disband(sim, gang, 'leaderless');
        continue;
      }
      gang.leader = next.id;
      delete gang.aim;
      delete gang.split;
      sim.emit('gang_head', [next.id], { name: gang.name }, 2);
    }
    if (gang.members.length < UNDERGROUND.min) disband(sim, gang, 'small');
  }
  for (const order of [...underground(sim).orders]) {
    const target = sim.person(order.target);
    if (target.died !== null || sim.person(order.client).died !== null || sim.w.month > order.expires) refund(sim, order);
  }
}

/** 有人身故时当场整理组织名单，头目换人、散伙、退单都照每月的规矩。 */
export function buryGangs(sim: Sim): void {
  if (sim.w.underground?.gangs.some((gang) => gang.members.some((id) => sim.person(id).died !== null))) prune(sim);
}

export const freeToAct = (sim: Sim, person: Person): boolean => present(person) && person.activity === null && person.vitality >= 600 && fighterProblem(sim, person, 'hostile') === null;

/** 一次行动带上的人：头目和身手最好的两个，都要在同一处。 */
function crew(sim: Sim, gang: Gang, province: string): Person[] {
  return gang.members.map((id) => sim.person(id)).filter((person) => !sim.isPlayer(person) && person.loc === province && freeToAct(sim, person))
    .sort((a, b) => Number(b.id === gang.leader) - Number(a.id === gang.leader) || byCraft(a, b)).slice(0, 3);
}

/** 没事的成员往老巢走。 */
function drift(sim: Sim, gang: Gang): void {
  for (const id of gang.members) {
    const person = sim.person(id);
    // 受控角色自己走路。
    if (sim.isPlayer(person) || person.loc === gang.base || !present(person) || person.activity !== null || !sim.chance('underground', 5000)) continue;
    const next = step(sim, person.loc, gang.base);
    if (next !== null) startTravel(sim, person, next);
  }
}

/** 从 from 往 to 走的下一个省：邻省优先，走不通就原地。 */
function step(sim: Sim, from: string, to: string): string | null {
  const near = neighbours(sim, from);
  return near.includes(to) ? to : near.length > 0 ? sim.pick('underground', near) : null;
}

/** 犯案的人被认出来就上榜；身手好、头目谨慎（蒙面）时难认。 */
function recognise(sim: Sim, gang: Gang, doers: Person[], province: string): void {
  const masked = sim.person(gang.leader).temper.caution > 5000;
  for (const person of doers) {
    // 榜上只收忍者；已经在榜上的（含越狱未归案的）不重复上。
    if (person.died !== null || person.ninja < 1 || rogueOf(sim, person.id) !== undefined) continue;
    if (sim.w.rogues.filter((item) => item.jailed === undefined).length >= ROGUE.cap) return;
    const odds = clamp(UNDERGROUND.seenBP - Math.floor(craft(person) / 4) - (masked ? UNDERGROUND.maskedBP : 0), 500, 9000);
    if (!sim.chance('underground', odds)) continue;
    const from = person.nation ?? nationAt(sim, province);
    if (from === undefined || (person.nation !== null && defectProblem(sim, person) !== null)) continue;
    declare(sim, person, 'crime', from);
  }
}

/** 得手以后抢钱：倒下的人身上的钱一半归公账。 */
function seize(gang: Gang, victim: Person): number {
  const taken = Math.ceil(victim.coins / 2);
  return move(victim, gang, taken);
}

/** 交手以后结算一桩案子。受控角色被找上的案子打完也走这里。 */
export function raided(sim: Sim, gangId: number, job: RaidJob, doers: Person[], victim: Person, down: readonly number[]): void {
  const gang = gangById(sim, gangId);
  if (gang === undefined) return;
  if (job === 'takeover') {
    const winner = gangOf(sim, doers[0].id);
    if (winner !== undefined && winner !== gang && (down.includes(victim.id) || victim.died !== null || victim.captive !== null)) absorb(sim, winner, gang);
    return;
  }
  if (job === 'suppress') {
    // 官府清剿受控头目：打倒了组织就散。
    if (down.includes(victim.id) || victim.captive !== null) crush(sim, gang, sim.w.nations.find((item) => item.id === doers[0].nation));
    return;
  }
  const standing = doers.filter((person) => person.died === null && person.captive === null && !down.includes(person.id));
  const won = standing.length > 0 && (down.includes(victim.id) || victim.died !== null || victim.captive !== null);
  let coins = 0;
  if (won && job === 'rob' && victim.died === null && victim.captive === null) coins = seize(gang, victim);
  const others = doers.map((person) => person.id).filter((id) => id !== gang.leader && id !== victim.id);
  sim.emit('gang_crime', [gang.leader, victim.id, ...[...new Set(others)]], { name: gang.name, job, success: won, coins }, show(sim, victim));
  recognise(sim, gang, doers, victim.loc);
}

/** 动手。对方是受控角色时先问应战还是避开。返回是否用掉了这个月的一场交手。 */
function raid(sim: Sim, gang: Gang, job: GangJob, victim: Person, power: (person: Person) => number): boolean {
  const doers = crew(sim, gang, victim.loc);
  if (gang.members.includes(victim.id) || doers.length === 0 || sim.w.lastEncounter === sim.w.month || fighterProblem(sim, victim, 'hostile') !== null || !present(victim)) return false;
  sim.w.lastEncounter = sim.w.month;
  if (sim.isPlayer(victim)) {
    if (sim.w.challenge !== undefined) return false;
    const [head, ...rest] = doers;
    sim.w.challenge = { from: head.id, to: victim.id, player: victim.id, side: 1, mode: 'hostile', ours: rest.map((item) => item.id), theirs: [], hired: [], expires: sim.w.month + 1, hunt: true, raid: { gang: gang.id, job } };
    sim.emit('gang_target', [victim.id, head.id], { name: gang.name, job }, 3);
    return true;
  }
  if (job === 'kill') {
    ambush(sim, doers, victim, power);
    raided(sim, gang.id, job, doers, victim, []);
    return true;
  }
  const result = runCombat(sim, { mode: 'hostile', objective: job === 'kidnap' ? 'capture' : 'defeat', sides: [doers.map((item) => item.id), [victim.id]], orders: {} }, power);
  raided(sim, gang.id, job, doers, victim, result.down);
  return true;
}

/** 暗杀：没被察觉就一击定生死，察觉了就是一场恶斗。 */
function ambush(sim: Sim, doers: Person[], victim: Person, power: (person: Person) => number): void {
  const killer = doers[0];
  if (sim.chance('underground', clamp(2500 + Math.floor((effective(victim, 'foc') - effective(killer, 'foc')) / 2), 800, 6000))) {
    runCombat(sim, { mode: 'hostile', objective: 'defeat', sides: [doers.map((item) => item.id), [victim.id]], orders: sim.isPlayer(victim) ? { [victim.id]: sim.w.player.orders } : {} }, power);
  } else if (sim.chance('underground', clamp(5000 + Math.floor((craft(killer) - craft(victim)) / 2), 2000, 7500))) {
    resolveDeaths(sim, [{ person: victim, cause: 'combat' }]);
  } else sim.hurt(victim, 200);
}

/** 可以下手的人：在场、成年、不是自己人。 */
const preyAt = (sim: Sim, gang: Gang, province: string): Person[] =>
  sim.living.filter((person) => person.loc === province && !gang.members.includes(person.id) && sim.age(person) >= UNDERGROUND.age && present(person) && person.captive === null && gangOf(sim, person.id) === undefined);

/** 打赢了另一伙的头目就把人收过来。 */
function absorb(sim: Sim, winner: Gang, loser: Gang): void {
  const joiners = loser.members.filter((id) => {
    const person = sim.person(id);
    return !sim.isPlayer(person) && person.died === null && person.captive === null && person.temper.loyalty < UNDERGROUND.stubborn;
  }).slice(0, Math.max(0, UNDERGROUND.size - winner.members.length));
  winner.members.push(...joiners);
  for (const market of underground(sim).markets) if (market.gang === loser.id) market.gang = winner.id;
  winner.coins += loser.coins;
  loser.coins = 0;
  loser.members = loser.members.filter((id) => !joiners.includes(id));
  sim.emit('gang_absorbed', [winner.leader, loser.leader], { winner: winner.name, loser: loser.name, joined: joiners.length }, 2);
  disband(sim, loser, 'absorbed');
}

/** 找别的组织的头目动手，赢了吞并。 */
function fightGang(sim: Sim, gang: Gang, other: Gang, power: (person: Person) => number): boolean {
  const head = sim.person(other.leader);
  const doers = crew(sim, gang, head.loc);
  if (doers.length === 0 || sim.w.lastEncounter === sim.w.month || !freeToAct(sim, head)) return false;
  const guards = crew(sim, other, head.loc);
  if (sim.isPlayer(head)) {
    // 打到受控头目头上，先问应战还是避开。
    if (sim.w.challenge !== undefined) return false;
    sim.w.lastEncounter = sim.w.month;
    const [first, ...rest] = doers;
    sim.w.challenge = { from: first.id, to: head.id, player: head.id, side: 1, mode: 'hostile', ours: rest.map((item) => item.id), theirs: [], hired: [], expires: sim.w.month + 1, hunt: true, raid: { gang: other.id, job: 'takeover' } };
    sim.emit('gang_target', [head.id, first.id], { name: gang.name, job: 'takeover' }, 3);
    return true;
  }
  sim.w.lastEncounter = sim.w.month;
  const result = runCombat(sim, { mode: 'hostile', objective: 'defeat', sides: [doers.map((item) => item.id), guards.map((item) => item.id)], orders: {} }, power);
  const beaten = result.down.includes(head.id) || head.died !== null || head.captive !== null;
  if (beaten && doers.some((person) => person.died === null && !result.down.includes(person.id)) && underground(sim).gangs.includes(gang) && underground(sim).gangs.includes(other)) absorb(sim, gang, other);
  return true;
}

function ambitious(sim: Sim, gang: Gang, power: (person: Person) => number): void {
  const under = underground(sim);
  // 钱够就先出钱收编小的。
  const small = under.gangs.find((other) => other !== gang && other.base === gang.base && other.members.length < gang.members.length && gang.coins >= other.members.length * UNDERGROUND.buyout);
  if (small !== undefined) {
    for (const id of small.members) move(gang, sim.person(id), UNDERGROUND.buyout);
    return absorb(sim, gang, small);
  }
  const here = marketAt(sim, gang.base);
  if (here === undefined) {
    if (under.markets.length === 0) return;
    // 没有黑市的组织搬过去争。
    gang.base = sim.settlement(sim.pick('underground', under.markets).settlement).province;
    return;
  }
  if (here.gang !== undefined && here.gang !== gang) fightGang(sim, gang, here.gang, power);
}

function act(sim: Sim, gang: Gang, power: (person: Person) => number): void {
  const aim = aimOf(sim, gang);
  if (aim === 'idle') return;
  if (aim === 'ambition') return ambitious(sim, gang, power);
  if (aim === 'grudge') {
    const leader = sim.person(gang.leader);
    const rival = rivalOf(sim, leader, gang);
    if (rival === undefined) return;
    if (rival.loc !== gang.base) {
      gang.base = rival.loc;
      return;
    }
    const other = gangOf(sim, rival.id);
    if (other !== undefined && other.leader === rival.id) fightGang(sim, gang, other, power);
    else raid(sim, gang, 'rob', rival, power);
    return;
  }
  const [mark] = preyAt(sim, gang, gang.base).filter((person) => person.coins >= UNDERGROUND.prey).sort((a, b) => b.coins - a.coins || a.id - b.id);
  if (mark === undefined) {
    // 这地方刮不出油水，换个地方。
    const near = neighbours(sim, gang.base);
    if (near.length > 0 && sim.chance('underground', 3000)) gang.base = sim.pick('underground', near);
    return;
  }
  raid(sim, gang, mark.ninja === 0 && sim.chance('underground', 3000) ? 'kidnap' : 'rob', mark, power);
}

/** 收了单子就照办。 */
function orders(sim: Sim, power: (person: Person) => number): void {
  for (const order of [...underground(sim).orders]) {
    const gang = gangById(sim, order.gang);
    const target = sim.person(order.target);
    if (gang === undefined || !present(target)) continue;
    if (crew(sim, gang, target.loc).length === 0) {
      gang.base = target.loc;
      continue;
    }
    if (sim.w.lastEncounter === sim.w.month || (sim.isPlayer(target) && sim.w.challenge !== undefined)) continue;
    const doers = crew(sim, gang, target.loc);
    if (!raid(sim, gang, order.kind, target, power)) continue;
    const client = sim.person(order.client);
    const done = order.kind === 'rob' || (order.kind === 'kill' ? target.died !== null : target.captive !== null);
    // 绑来的人交给下单的人。
    if (order.kind === 'kidnap' && order.nation === undefined && target.captive !== null) target.captive = { by: client.id, since: sim.w.month };
    // 案子漏出去时，苦主知道是谁下的单。
    if (target.died === null && doers.some((person) => atLarge(sim, person.id))) sim.relate(target.id, client.id, { rivalry: 3000, trust: -3000 });
    if (order.nation !== undefined) leak(sim, order, gang, doers, target);
    if (done) {
      gang.coins += order.price;
      underground(sim).orders = underground(sim).orders.filter((item) => item !== order);
      if (order.nation === undefined) sim.emit('market_order_done', [client.id, target.id], { name: gang.name, job: order.kind }, show(sim, client));
    }
  }
}

/** 绑来的人：家里出得起就收赎金，押久了放人。 */
function captives(sim: Sim): void {
  for (const gang of underground(sim).gangs) {
    for (const id of gang.members) {
      const holder = sim.person(id);
      for (const person of sim.living) {
        if (person.captive?.by !== id || person.captive.war !== undefined) continue;
        const mine = sim.isPlayer(person);
        // 受控角色自己抓的人自己处置。
        if (sim.isPlayer(holder)) continue;
        if (!mine && ransomProblem(sim, holder, person) === null) ransom(sim, holder, person);
        else if (sim.w.month - person.captive.since >= (mine ? UNDERGROUND.keepPlayer : UNDERGROUND.keep)) releaseCaptive(sim, person, 'released');
      }
    }
  }
}

/** 黑市没人管时，谁的老巢在那里、人最多就归谁。公账宽裕就分账。 */
function ledger(sim: Sim): void {
  const under = underground(sim);
  for (const market of under.markets) {
    if (market.gang !== null) continue;
    const province = sim.settlement(market.settlement).province;
    const [first] = under.gangs.filter((gang) => gang.base === province).sort((a, b) => b.members.length - a.members.length || a.id - b.id);
    if (first === undefined) continue;
    market.gang = first.id;
    sim.emit('gang_market', [first.leader], { name: first.name, settlement: market.settlement }, 2);
  }
  for (const gang of under.gangs) {
    const share = Math.floor(((gang.coins - UNDERGROUND.reserve) * (gang.split ?? 100)) / 100 / gang.members.length);
    if (share <= 0) continue;
    for (const id of gang.members) move(gang, sim.person(id), share);
  }
}

export function undergroundMonth(sim: Sim, power: (person: Person) => number): void {
  markets(sim);
  prune(sim);
  found(sim);
  orders(sim, power);
  for (const gang of [...underground(sim).gangs]) {
    if (!underground(sim).gangs.includes(gang)) continue;
    drift(sim, gang);
    if (sim.chance('underground', UNDERGROUND.actBP)) act(sim, gang, power);
  }
  states(sim, power);
  captives(sim);
  ledger(sim);
  duties(sim);
  // 打完架可能有人死伤被擒，当月就清掉不够数的组织。
  prune(sim);
}

// ---------- 黑市买卖 ----------

/** 这个人此刻能在哪个黑市做买卖。 */
function stall(sim: Sim, actor: Person): { town: Settlement; gang: Gang | undefined } | string {
  if (!present(actor)) return 'CHARACTER_BUSY';
  if (sim.age(actor) < UNDERGROUND.age) return 'TOO_YOUNG';
  return marketAt(sim, actor.loc) ?? 'BLACK_NOT_HERE';
}

/** 镇上收到的钱里，控制黑市的组织抽一份。 */
function takeCut(town: Settlement, gang: Gang | undefined, amount: number): void {
  if (gang === undefined || amount < 5) return;
  move(town.stock, gang, Math.max(1, Math.floor((amount * UNDERGROUND.cut) / 100)));
}

export const fencePrice = (sim: Sim, actor: Person, item: GearId): number => Math.floor((gearPrice(sim, actor, item) * UNDERGROUND.fence) / 100);
export function fenceProblem(sim: Sim, actor: Person, item: GearId): string | null {
  if (GEAR[item] === undefined) return 'INVALID_VALUE';
  const at = stall(sim, actor);
  if (typeof at === 'string') return at;
  if (!owned(actor).includes(item)) return 'GEAR_NOT_HELD';
  return at.town.stock.coins < fencePrice(sim, actor, item) ? 'GEAR_NO_BUYER' : null;
}
export function fence(sim: Sim, actor: Person, item: GearId): void {
  const at = stall(sim, actor) as { town: Settlement; gang: Gang | undefined };
  const paid = fencePrice(sim, actor, item);
  remove(actor, item);
  move(at.town.stock, actor, paid);
  takeCut(at.town, at.gang, paid);
  sim.emit('market_fenced', [actor.id], { item, paid }, 1);
}

/** 走私来的稀有材料从产地出货，禁运和断路都拦不住。 */
const smuggled = (sim: Sim, good: GoodId): Settlement | undefined => originsOf(sim, good).find((town) => stockOf(town, good) > 0);
export const blackGoodPrice = (sim: Sim, town: Settlement, good: GoodId): number => Math.ceil((priceAt(sim, town, good) * UNDERGROUND.markup) / 100);
export function smuggleProblem(sim: Sim, actor: Person, good: GoodId): string | null {
  if (!GOOD_IDS.includes(good)) return 'INVALID_VALUE';
  const at = stall(sim, actor);
  if (typeof at === 'string') return at;
  if (smuggled(sim, good) === undefined) return 'GOODS_NONE';
  if (held(actor, good) >= SUPPLY.hold) return 'GOODS_FULL';
  return actor.coins < blackGoodPrice(sim, at.town, good) ? 'INSUFFICIENT_COINS' : null;
}
export function smuggle(sim: Sim, actor: Person, good: GoodId): void {
  const at = stall(sim, actor) as { town: Settlement; gang: Gang | undefined };
  const source = smuggled(sim, good)!;
  const paid = blackGoodPrice(sim, at.town, good);
  move(actor, source.stock, paid);
  takeCut(source, at.gang, paid);
  adjust(source, good, -1);
  adjust(actor, good, 1);
  sim.emit('market_goods', [actor.id], { good, paid }, 1);
}

export const intelPrice = (sim: Sim, town: Settlement): number => priced(sim, town, 'labor', UNDERGROUND.intel);
export function intelProblem(sim: Sim, actor: Person, target: number): string | null {
  const at = stall(sim, actor);
  if (typeof at === 'string') return at;
  const person = sim.w.people[target];
  if (person === undefined || person.died !== null || person.id === actor.id) return 'PARTNER_UNAVAILABLE';
  return actor.coins < intelPrice(sim, at.town) ? 'INSUFFICIENT_COINS' : null;
}
export function intel(sim: Sim, actor: Person, target: number): void {
  const at = stall(sim, actor) as { town: Settlement; gang: Gang | undefined };
  const person = sim.person(target);
  const paid = intelPrice(sim, at.town);
  move(actor, at.town.stock, paid);
  takeCut(at.town, at.gang, paid);
  sim.emit('market_intel', [actor.id, target], { province: person.loc, captive: person.captive !== null, paid }, sim.isPlayer(actor) ? 2 : 1);
}

export const orderPrice = (sim: Sim, town: Settlement, job: 'kill' | 'kidnap', target: Person): number => priced(sim, town, 'labor', UNDERGROUND.orderPrice[job] + 5 * target.ninja);
export function orderProblem(sim: Sim, actor: Person, job: 'kill' | 'kidnap', target: number): string | null {
  if (job !== 'kill' && job !== 'kidnap') return 'INVALID_VALUE';
  const at = stall(sim, actor);
  if (typeof at === 'string') return at;
  if (at.gang === undefined) return 'BLACK_NO_GANG';
  const person = sim.w.people[target];
  if (person === undefined || person.died !== null || person.id === actor.id || at.gang.members.includes(person.id)) return 'PARTNER_UNAVAILABLE';
  if (sim.age(person) < UNDERGROUND.age) return 'TARGET_TOO_YOUNG';
  if (sim.w.underground!.orders.some((item) => item.client === actor.id)) return 'BLACK_ORDERED';
  return actor.coins < orderPrice(sim, at.town, job, person) ? 'INSUFFICIENT_COINS' : null;
}
export function placeOrder(sim: Sim, actor: Person, job: 'kill' | 'kidnap', target: number): void {
  const at = stall(sim, actor) as { town: Settlement; gang: Gang };
  const price = orderPrice(sim, at.town, job, sim.person(target));
  actor.coins -= price;
  underground(sim).orders.push({ kind: job, client: actor.id, target, gang: at.gang.id, price, expires: sim.w.month + UNDERGROUND.orderMonths });
  sim.emit('market_order', [actor.id, target], { name: at.gang.name, job, coins: price }, sim.isPlayer(actor) ? 2 : 1);
}

export const scrollPrice = (sim: Sim, town: Settlement, art: KinId): number => priced(sim, town, 'labor', UNDERGROUND.scroll[art]);
/** 黑市的禁术卷轴不问来路，但读通过禁卷的人才看得懂。 */
export function scrollBuyProblem(sim: Sim, actor: Person, art: KinId): string | null {
  if (!KIN_IDS.includes(art)) return 'INVALID_VALUE';
  const at = stall(sim, actor);
  if (typeof at === 'string') return at;
  if (knowsKin(actor, art)) return 'KIN_KNOWN';
  if (actor.ninja < KIN.rank) return 'NINJA_RANK_TOO_LOW';
  if (!primed(sim, actor)) return 'SCROLL_UNREAD';
  if (actor.activity !== null) return 'CHARACTER_BUSY';
  return actor.coins < scrollPrice(sim, at.town, art) ? 'INSUFFICIENT_COINS' : null;
}
export function buyScroll(sim: Sim, actor: Person, art: KinId): void {
  const at = stall(sim, actor) as { town: Settlement; gang: Gang | undefined };
  const paid = scrollPrice(sim, at.town, art);
  move(actor, at.town.stock, paid);
  takeCut(at.town, at.gang, paid);
  learn(sim, actor, art, null);
}

// ---------- 受控角色入伙与经营 ----------

const me = (sim: Sim): Person | null => (sim.w.player.id === null ? null : sim.person(sim.w.player.id));
const meet = (actor: Person, other: Person): boolean => present(other) && other.loc === actor.loc;

function joinable(sim: Sim, actor: Person): string | null {
  if (!present(actor)) return 'CHARACTER_BUSY';
  if (sim.age(actor) < UNDERGROUND.age) return 'TOO_YOUNG';
  if (!eligible(sim, actor)) return 'GANG_OFFICIAL';
  return gangOf(sim, actor.id) === undefined ? null : 'GANG_ALREADY';
}

export function joinProblem(sim: Sim, actor: Person, id: number): string | null {
  const gang = gangById(sim, id);
  if (gang === undefined) return 'GANG_GONE';
  const problem = joinable(sim, actor);
  if (problem !== null) return problem;
  if (gang.members.length >= UNDERGROUND.size) return 'GANG_FULL';
  const head = sim.person(gang.leader);
  if (!meet(actor, head)) return 'NOT_HERE';
  return sim.relation(head.id, actor.id).trust < 0 ? 'GANG_UNWILLING' : null;
}
export function join(sim: Sim, actor: Person, id: number): void {
  const gang = gangById(sim, id)!;
  gang.members.push(actor.id);
  underground(sim).duty = { board: [], refusals: [] };
  sim.emit('gang_joined', [actor.id, gang.leader], { name: gang.name }, 3);
}

function depart(sim: Sim, gang: Gang, person: Person, why: 'quit' | 'expelled'): void {
  gang.members = gang.members.filter((id) => id !== person.id);
  if (sim.isPlayer(person)) delete underground(sim).duty;
  sim.emit('gang_left', [person.id], { name: gang.name, why }, show(sim, person));
}
export const leaveProblem = (sim: Sim, actor: Person): string | null => (gangOf(sim, actor.id) === undefined ? 'GANG_NOT_MEMBER' : null);
export function leave(sim: Sim, actor: Person): void {
  const gang = gangOf(sim, actor.id)!;
  if (gang.leader !== actor.id) sim.relate(gang.leader, actor.id, { trust: -UNDERGROUND.refusalTrust });
  depart(sim, gang, actor, 'quit');
  prune(sim);
}

const followers = (sim: Sim, actor: Person): Person[] => sim.living.filter((person) => person.loc === actor.loc && willing(sim, person) && sim.relation(person.id, actor.id).trust >= 0);
export function foundProblem(sim: Sim, actor: Person): string | null {
  const problem = joinable(sim, actor);
  if (problem !== null) return problem;
  if (actor.ninja < 1) return 'NINJA_RANK_TOO_LOW';
  if (gangsOf(sim).length >= UNDERGROUND.cap) return 'GANG_TOO_MANY';
  if (actor.coins < UNDERGROUND.foundCost) return 'INSUFFICIENT_COINS';
  return followers(sim, actor).length < UNDERGROUND.min - 1 ? 'GANG_NO_FOLLOWERS' : null;
}
export function foundOwn(sim: Sim, actor: Person): void {
  const under = underground(sim);
  const mates = followers(sim, actor).sort(byCraft).slice(0, UNDERGROUND.min - 1);
  const gang: Gang = { id: under.next ?? 1, name: freshName(sim), leader: actor.id, members: [actor.id, ...mates.map((item) => item.id)], base: actor.loc, founded: sim.w.month, coins: 0 };
  move(actor, gang, UNDERGROUND.foundCost);
  under.next = gang.id + 1;
  under.gangs.push(gang);
  under.duty = { board: [], refusals: [] };
  sim.emit('gang_formed', [actor.id], { name: gang.name, size: gang.members.length, province: gang.base }, 3);
}

const headed = (sim: Sim, actor: Person): Gang | undefined => {
  const gang = gangOf(sim, actor.id);
  return gang?.leader === actor.id ? gang : undefined;
};
export function recruitProblem(sim: Sim, actor: Person, id: number): string | null {
  const gang = headed(sim, actor);
  if (gang === undefined) return 'GANG_NOT_HEAD';
  if (gang.members.length >= UNDERGROUND.size) return 'GANG_FULL';
  const person = sim.w.people[id];
  if (person === undefined || !meet(actor, person) || gangOf(sim, id) !== undefined) return 'PARTNER_UNAVAILABLE';
  return willing(sim, person) && sim.relation(id, actor.id).trust >= 0 ? null : 'GANG_UNWILLING';
}
export function recruit(sim: Sim, actor: Person, id: number): void {
  const gang = headed(sim, actor)!;
  gang.members.push(id);
  sim.emit('gang_joined', [id, actor.id], { name: gang.name }, 2);
}
export function expelProblem(sim: Sim, actor: Person, id: number): string | null {
  const gang = headed(sim, actor);
  if (gang === undefined) return 'GANG_NOT_HEAD';
  return id !== actor.id && gang.members.includes(id) ? null : 'GANG_NOT_MEMBER';
}
export function expel(sim: Sim, actor: Person, id: number): void {
  sim.relate(id, actor.id, { rivalry: 1500, trust: -1500 });
  depart(sim, headed(sim, actor)!, sim.person(id), 'expelled');
  prune(sim);
}

/** 头目定目标、分账比例和老巢。 */
export function manageProblem(sim: Sim, actor: Person, change: { aim?: GangAim; split?: number; base?: string }): string | null {
  if (headed(sim, actor) === undefined) return 'GANG_NOT_HEAD';
  if (change.aim !== undefined && !(change.aim in AIM_TEXT)) return 'INVALID_VALUE';
  if (change.split !== undefined && ![0, 50, 100].includes(change.split)) return 'INVALID_VALUE';
  return change.base !== undefined && !sim.w.provinces.includes(change.base) ? 'INVALID_VALUE' : null;
}
export function manage(sim: Sim, actor: Person, change: { aim?: GangAim; split?: number; base?: string }): void {
  Object.assign(headed(sim, actor)!, change);
}

export function sendProblem(sim: Sim, actor: Person, job: GangJob, target: number): string | null {
  const gang = headed(sim, actor);
  if (gang === undefined) return 'GANG_NOT_HEAD';
  if (!(job in JOB_TEXT)) return 'INVALID_VALUE';
  const victim = sim.w.people[target];
  if (victim === undefined || !present(victim) || gang.members.includes(target) || sim.age(victim) < UNDERGROUND.age) return 'PARTNER_UNAVAILABLE';
  if (crew(sim, gang, victim.loc).length === 0) return 'GANG_NO_HANDS';
  return sim.w.lastEncounter === sim.w.month ? 'ALREADY_ACTED' : fighterProblem(sim, victim, 'hostile');
}
export function sendCrew(sim: Sim, actor: Person, job: GangJob, target: number, power: (person: Person) => number): void {
  raid(sim, headed(sim, actor)!, job, sim.person(target), power);
}

export function jobAt(sim: Sim, slot: number): { kind: GangJob; target: number } | undefined {
  const duty = sim.w.underground?.duty;
  return slot < 0 ? duty?.order : duty?.board[slot];
}
export function jobProblem(sim: Sim, actor: Person, slot: number): string | null {
  const gang = gangOf(sim, actor.id);
  if (gang === undefined) return 'GANG_NOT_MEMBER';
  const job = jobAt(sim, slot);
  if (job === undefined) return 'GANG_NO_JOB';
  const victim = sim.person(job.target);
  if (victim.died !== null || victim.captive !== null || gang.members.includes(victim.id)) return 'GANG_NO_JOB';
  if (!present(victim) || victim.loc !== actor.loc) return 'NOT_HERE';
  if (!present(actor) || actor.activity !== null) return 'CHARACTER_BUSY';
  if (actor.energy < UNDERGROUND.energy) return 'INSUFFICIENT_ENERGY';
  if (sim.acted(`gang/${actor.id}`)) return 'ALREADY_ACTED';
  return fighterProblem(sim, actor, 'hostile') ?? fighterProblem(sim, victim, 'hostile');
}
/** 受控角色亲自做一桩活，身边的同伙帮手。 */
export function doJob(sim: Sim, actor: Person, slot: number, power: (person: Person) => number): void {
  const gang = gangOf(sim, actor.id)!;
  const job = { ...jobAt(sim, slot)! };
  const duty = underground(sim).duty!;
  if (slot < 0) delete duty.order;
  else duty.board.splice(slot, 1);
  sim.markActed(`gang/${actor.id}`);
  actor.energy -= UNDERGROUND.energy;
  const victim = sim.person(job.target);
  const doers = [actor, ...crew(sim, gang, actor.loc).filter((item) => item.id !== victim.id).slice(0, 2)];
  const orders = { [actor.id]: sim.w.player.orders };
  let down: number[] = [];
  if (job.kind === 'kill') ambush(sim, doers, victim, power);
  else down = runCombat(sim, { mode: 'hostile', objective: job.kind === 'kidnap' ? 'capture' : 'defeat', sides: [doers.map((item) => item.id), [victim.id]], orders }, power).down;
  raided(sim, gang.id, job.kind, doers, victim, down);
}

function refused(sim: Sim, gang: Gang, person: Person): void {
  const duty = underground(sim).duty!;
  delete duty.order;
  sim.relate(gang.leader, person.id, { trust: -UNDERGROUND.refusalTrust });
  duty.refusals = [...duty.refusals.filter((month) => sim.w.month - month < 12), sim.w.month];
  sim.emit('gang_refused', [person.id], { name: gang.name, count: duty.refusals.length }, 3);
  if (duty.refusals.length >= UNDERGROUND.refusals) depart(sim, gang, person, 'expelled');
}
export const refuseProblem = (sim: Sim, actor: Person): string | null => (gangOf(sim, actor.id) === undefined ? 'GANG_NOT_MEMBER' : sim.w.underground?.duty?.order === undefined ? 'GANG_NO_JOB' : null);
export const refuseJob = (sim: Sim, actor: Person): void => refused(sim, gangOf(sim, actor.id)!, actor);

/** 每月给入伙的受控角色换一批单子；当手下时头目偶尔下命令。 */
function duties(sim: Sim): void {
  const actor = me(sim);
  const gang = actor === null ? undefined : gangOf(sim, actor.id);
  if (actor === null || gang === undefined) {
    delete underground(sim).duty;
    return;
  }
  const duty: GangDuty = (underground(sim).duty ??= { board: [], refusals: [] });
  const pool = preyAt(sim, gang, gang.base).filter((person) => person.id !== actor.id).sort((a, b) => b.coins - a.coins || a.id - b.id).slice(0, 6);
  if (duty.order !== undefined && sim.w.month >= duty.order.expires) {
    const target = sim.person(duty.order.target);
    if (target.died === null && present(target)) refused(sim, gang, actor);
    else delete duty.order;
    if (gangOf(sim, actor.id) === undefined) return;
  }
  duty.board = [];
  for (let i = 0; i < 2 && pool.length > 0; i += 1) {
    const [target] = pool.splice(sim.int('underground', pool.length), 1);
    duty.board.push({ kind: target.ninja === 0 && sim.chance('underground', 3000) ? 'kidnap' : 'rob', target: target.id });
  }
  if (gang.leader !== actor.id && duty.order === undefined && pool.length > 0 && sim.chance('underground', 3000)) {
    const target = sim.pick('underground', pool);
    duty.order = { kind: 'rob', target: target.id, expires: sim.w.month + UNDERGROUND.orderDue };
    sim.emit('gang_order', [actor.id, target.id], { name: gang.name, job: 'rob', months: UNDERGROUND.orderDue }, 3);
  }
}

// ---------- 对抗 ----------

export function attackProblem(sim: Sim, actor: Person, id: number): string | null {
  const gang = gangById(sim, id);
  if (gang === undefined) return 'GANG_GONE';
  if (sim.age(actor) < UNDERGROUND.age) return 'TOO_YOUNG';
  const head = sim.person(gang.leader);
  if (head.id === actor.id) return 'PARTNER_UNAVAILABLE';
  if (!meet(actor, head)) return 'NOT_HERE';
  if (actor.activity !== null) return 'CHARACTER_BUSY';
  if (actor.energy < BOUT.energy) return 'INSUFFICIENT_ENERGY';
  return fighterProblem(sim, actor, 'hostile') ?? fighterProblem(sim, head, 'hostile');
}
/** 打上门去。自己是这一伙的人，赢了接任头目；自己另有一伙，赢了吞并；否则这一伙散掉。 */
export function attack(sim: Sim, actor: Person, id: number, power: (person: Person) => number): void {
  const gang = gangById(sim, id)!;
  const own = gangOf(sim, actor.id);
  const head = sim.person(gang.leader);
  const inside = own === gang;
  const guards = [head, ...crew(sim, gang, actor.loc).filter((item) => item.id !== head.id).slice(0, inside ? 0 : 2)];
  const mates = own === undefined || inside ? [] : crew(sim, own, actor.loc).filter((item) => item.id !== head.id).slice(0, 2);
  actor.energy -= BOUT.energy;
  const result = runCombat(sim, { mode: 'hostile', objective: 'defeat', sides: [[actor.id, ...mates.map((item) => item.id)], guards.map((item) => item.id)], orders: { [actor.id]: sim.w.player.orders } }, power);
  sim.relate(head.id, actor.id, { rivalry: 3000, trust: -3000 });
  const won = (result.down.includes(head.id) || head.died !== null || head.captive !== null) && !result.down.includes(actor.id) && actor.died === null && actor.captive === null;
  sim.emit('gang_attacked', [actor.id, head.id], { name: gang.name, success: won }, 3);
  if (!won || !underground(sim).gangs.includes(gang)) return;
  if (inside) {
    gang.leader = actor.id;
    delete underground(sim).duty!.order;
    sim.emit('gang_head', [actor.id], { name: gang.name }, 3);
  } else if (own !== undefined && own.leader === actor.id) absorb(sim, own, gang);
  else {
    sim.fame(actor, 20);
    disband(sim, gang, 'crushed');
  }
}

export function reportProblem(sim: Sim, actor: Person, id: number): string | null {
  const gang = gangById(sim, id);
  if (gang === undefined) return 'GANG_GONE';
  if (gang.members.includes(actor.id)) return 'GANG_ALREADY';
  const nation = stateOf(sim, gang);
  if (nation === undefined || nation.ruler === null || nation.ruler === actor.id) return 'KAGE_VACANT';
  if (gang.patron === nation.id) return 'GANG_PROTECTED';
  return sim.acted(`report/${actor.id}`) || sim.w.lastEncounter === sim.w.month ? 'ALREADY_ACTED' : null;
}
export function report(sim: Sim, actor: Person, id: number, power: (person: Person) => number): void {
  const gang = gangById(sim, id)!;
  const nation = stateOf(sim, gang)!;
  sim.markActed(`report/${actor.id}`);
  sim.fame(actor, 10);
  sim.relate(nation.ruler!, actor.id, { trust: 300 });
  sim.relate(gang.leader, actor.id, { rivalry: 3000, trust: -3000 });
  suppress(sim, nation, gang, power);
}

// ---------- 官府 ----------

/** 老巢在哪一国。 */
export const stateOf = (sim: Sim, gang: Gang): Nation | undefined => sim.w.nations.find((item) => item.id === nationAt(sim, gang.base));
const ruledNation = (sim: Sim, actor: Person): Nation | undefined => sim.w.nations.find((item) => item.ruler === actor.id);

/** 国里派得出的三名好手。 */
const squad = (sim: Sim, nation: Nation, gang: Gang): Person[] =>
  sim.living.filter((person) => person.nation === nation.id && !sim.isPlayer(person) && person.ninja >= 2 && person.activity === null && freeToAct(sim, person) && !gang.members.includes(person.id)).sort(byCraft).slice(0, 3);

function crush(sim: Sim, gang: Gang, nation: Nation | undefined): void {
  if (nation !== undefined) sim.emit('gang_suppressed', [gang.leader], { name: gang.name, nation: nation.name, success: true }, 2);
  disband(sim, gang, 'crushed');
}

/** 清剿：打倒头目就散。头目是受控角色时先问应战还是避开。 */
function suppress(sim: Sim, nation: Nation, gang: Gang, power: (person: Person) => number): void {
  const hands = squad(sim, nation, gang);
  const head = sim.person(gang.leader);
  if (hands.length === 0 || !present(head) || fighterProblem(sim, head, 'hostile') !== null || sim.w.lastEncounter === sim.w.month) return;
  sim.w.lastEncounter = sim.w.month;
  if (sim.isPlayer(head)) {
    if (sim.w.challenge !== undefined) return;
    // 清剿的人赶到受控头目所在的地方。
    for (const person of hands) person.loc = head.loc;
    const [first, ...rest] = hands;
    sim.w.challenge = { from: first.id, to: head.id, player: head.id, side: 1, mode: 'hostile', ours: rest.map((item) => item.id), theirs: [], hired: [], expires: sim.w.month + 1, hunt: true, raid: { gang: gang.id, job: 'suppress' } };
    sim.emit('gang_target', [head.id, first.id], { name: nation.name, job: 'suppress' }, 3);
    return;
  }
  const guards = crew(sim, gang, head.loc);
  const result = runCombat(sim, { mode: 'hostile', objective: 'capture', sides: [hands.map((item) => item.id), (guards.length > 0 ? guards : [head]).map((item) => item.id)], orders: {} }, power);
  if (!underground(sim).gangs.includes(gang)) return;
  if (result.down.includes(head.id) || head.died !== null || head.captive !== null) crush(sim, gang, nation);
  else sim.emit('gang_suppressed', [head.id], { name: gang.name, nation: nation.name, success: false }, 2);
}

/** 暗中雇人的事有时败露：某影丢名声，两国某影结怨。 */
function leak(sim: Sim, order: GangOrder, gang: Gang, doers: Person[], target: Person): void {
  if (!sim.chance('underground', UNDERGROUND.leakBP + (doers.some((person) => atLarge(sim, person.id)) ? 2000 : 0))) return;
  const nation = sim.w.nations.find((item) => item.id === order.nation);
  if (nation?.ruler == null) return;
  const ruler = sim.person(nation.ruler);
  sim.fame(ruler, -UNDERGROUND.leakRenown);
  const theirs = sim.w.nations.find((item) => item.id === target.nation)?.ruler;
  if (theirs != null && theirs !== ruler.id) {
    sim.relate(theirs, ruler.id, { rivalry: 4000, trust: -4000 });
    sim.relate(ruler.id, theirs, { rivalry: 1500, trust: -1500 });
  }
  sim.emit('gang_leak', [ruler.id, target.id], { name: gang.name, nation: nation.name }, 3);
}

export const hireCost = (job: GangJob): number => UNDERGROUND.hireCost[job];
export function stateProblem(sim: Sim, actor: Person, id: number): string | null {
  const nation = ruledNation(sim, actor);
  if (nation === undefined) return 'GANG_NOT_KAGE';
  return gangById(sim, id) === undefined ? 'GANG_GONE' : null;
}
export function suppressProblem(sim: Sim, actor: Person, id: number): string | null {
  const problem = stateProblem(sim, actor, id);
  if (problem !== null) return problem;
  const nation = ruledNation(sim, actor)!;
  const gang = gangById(sim, id)!;
  if (stateOf(sim, gang)?.id !== nation.id) return 'GANG_ABROAD';
  if (gang.members.includes(actor.id)) return 'GANG_ALREADY';
  if (sim.w.lastEncounter === sim.w.month) return 'ALREADY_ACTED';
  if (nation.purse.coins < UNDERGROUND.suppressCost) return 'INSUFFICIENT_COINS';
  return squad(sim, nation, gang).length === 0 ? 'GANG_NO_HANDS' : null;
}
export function orderSuppress(sim: Sim, actor: Person, id: number, power: (person: Person) => number): void {
  const nation = ruledNation(sim, actor)!;
  const gang = gangById(sim, id)!;
  // 军费发给出动的头一个人。
  move(nation.purse, squad(sim, nation, gang)[0], UNDERGROUND.suppressCost);
  delete gang.patron;
  suppress(sim, nation, gang, power);
}
export function tolerateProblem(sim: Sim, actor: Person, id: number, on: boolean): string | null {
  const problem = stateProblem(sim, actor, id);
  if (problem !== null) return problem;
  const gang = gangById(sim, id)!;
  const nation = ruledNation(sim, actor)!;
  if (stateOf(sim, gang)?.id !== nation.id) return 'GANG_ABROAD';
  return (gang.patron === nation.id) === on ? 'NOTHING_TO_CHANGE' : null;
}
export function tolerate(sim: Sim, actor: Person, id: number, on: boolean): void {
  const gang = gangById(sim, id)!;
  const nation = ruledNation(sim, actor)!;
  if (on) gang.patron = nation.id;
  else delete gang.patron;
  sim.emit('gang_tolerated', [actor.id], { name: gang.name, nation: nation.name, on }, 2);
}

export function hireProblem(sim: Sim, actor: Person, id: number, job: GangJob, target: number): string | null {
  const problem = stateProblem(sim, actor, id);
  if (problem !== null) return problem;
  if (!(job in JOB_TEXT)) return 'INVALID_VALUE';
  const nation = ruledNation(sim, actor)!;
  const gang = gangById(sim, id)!;
  const victim = sim.w.people[target];
  if (gang.members.includes(actor.id)) return 'GANG_ALREADY';
  if (victim === undefined || victim.died !== null || victim.nation === nation.id || victim.nation === null || gang.members.includes(target) || sim.age(victim) < UNDERGROUND.age) return 'PARTNER_UNAVAILABLE';
  if (underground(sim).orders.some((item) => item.nation === nation.id)) return 'BLACK_ORDERED';
  return nation.purse.coins < hireCost(job) ? 'INSUFFICIENT_COINS' : null;
}
export function hire(sim: Sim, actor: Person, id: number, job: GangJob, target: number): void {
  const nation = ruledNation(sim, actor)!;
  commission(sim, nation, gangById(sim, id)!, job, target);
}
function commission(sim: Sim, nation: Nation, gang: Gang, job: GangJob, target: number): void {
  const price = hireCost(job);
  nation.purse.coins -= price;
  underground(sim).orders.push({ kind: job, client: nation.ruler!, target, gang: gang.id, price, expires: sim.w.month + UNDERGROUND.orderMonths, nation: nation.id });
  const player = sim.w.player.id;
  if (player !== null && (nation.ruler === player || gang.members.includes(player))) sim.emit('gang_hired', [nation.ruler!, target], { name: gang.name, nation: nation.name, job }, 3);
}

/** 各国对地下组织：收钱的放任，旁人的某影偶尔清剿，和别国某影结仇时暗中雇人。受控角色当某影时一概自己决定。 */
function states(sim: Sim, power: (person: Person) => number): void {
  const under = underground(sim);
  for (const gang of [...under.gangs]) {
    if (gang.patron === undefined) continue;
    const nation = sim.w.nations.find((item) => item.id === gang.patron);
    if (nation === undefined || stateOf(sim, gang)?.id !== nation.id || gang.coins < UNDERGROUND.tribute) delete gang.patron;
    else move(gang, nation.purse, UNDERGROUND.tribute);
  }
  for (const nation of sim.w.nations) {
    if (nation.ruler === null || nation.ruler === sim.w.player.id) continue;
    const ruler = sim.person(nation.ruler);
    for (const gang of under.gangs.filter((item) => stateOf(sim, item)?.id === nation.id && item.patron !== nation.id)) {
      // 盯上尾兽的组织更招某影出手。
      if (gang.members.includes(ruler.id) || !sim.chance('underground', UNDERGROUND.suppressBP * (gang.hunt === undefined ? 1 : 3))) continue;
      // 谨慎或贪心的某影宁可收钱。
      if ((ruler.temper.caution > 6000 || ruler.temper.ambition > 7000) && gang.coins >= UNDERGROUND.tribute * 6) gang.patron = nation.id;
      else suppress(sim, nation, gang, power);
      break;
    }
    if (nation.purse.coins < UNDERGROUND.hireCost.kill * 3 || under.orders.some((item) => item.nation === nation.id) || !sim.chance('underground', UNDERGROUND.hireBP)) continue;
    const foes = sim.w.nations.filter((item) => item.id !== nation.id && item.ruler !== null && sim.relation(ruler.id, item.ruler).rivalry >= UNDERGROUND.grudge);
    if (foes.length === 0) continue;
    const foe = sim.pick('underground', foes);
    const marks = sim.living.filter((person) => person.nation === foe.id && !sim.isPlayer(person) && sim.age(person) >= UNDERGROUND.age && sim.w.offices.some((office) => office.holder === person.id));
    const free = under.gangs.filter((item) => item.leader !== sim.w.player.id && !item.members.includes(ruler.id));
    if (marks.length === 0 || free.length === 0) continue;
    const mark = sim.pick('underground', marks);
    const gang = sim.pick('underground', free);
    if (!gang.members.includes(mark.id)) commission(sim, nation, gang, sim.chance('underground', 5000) ? 'rob' : 'kill', mark.id);
  }
}
