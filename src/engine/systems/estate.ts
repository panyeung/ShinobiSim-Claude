/** 族库、产业与四家往来。钱的进出只走 treasury.ts 的口子。见 docs/CLAN.md。 */
import { COMBAT_SKILLS, type ClanBudget, type ClanState, type IndustryKind, type Person, type Skill } from '../types';
import { ADULT, present, type Sim } from '../sim';
import { clamp } from '../util';
import { addMerit, CLAN, clanRank, clanState, houseOf, membersOf, type Rank } from './clan';
import { receive } from './gear';
import { mend } from './health';
import { powerBonus } from './powers';
import { mint, move, sink, TREASURY } from './treasury';

export const ESTATE = {
  /** 建起和升级到一、二、三级的花费。 */
  cost: [30, 50, 80],
  maxLevel: 3,
  /** 每级每季的底钱。 */
  base: { herbs: 3, forge: 3, dojo: 1, caravan: 4, clinic: 2 } as Record<IndustryKind, number>,
  skill: { herbs: 'medicine', forge: 'craft', dojo: 'taijutsu', caravan: 'administration', clinic: 'medicine' } as Record<IndustryKind, Skill>,
  /** 打理的人每这么多经验多挣一钱，每人至多这么多。 */
  perCoin: 300,
  perStaff: 2,
  stipend: { leader: 3, elder: 2, core: 1, member: 0 } as Record<Rank, number>,
  trainCost: 2,
  trainXp: 8,
  dojoXp: 6,
  healCost: 1,
  healMonths: 2,
  healed: 3,
  gearCost: 3,
  donateMost: 50,
  gift: 10,
  giftTie: 15,
  sabotageCost: 10,
  sabotageBP: 6000,
  sabotageLoss: 20,
  friendly: 30,
  hostile: -30,
  npcSabotageBP: 2000,
  /** 旁人族长留着这么多钱再盖房子。 */
  reserve: 20,
  /** 超过这个数的部分每季花掉五分之一，族库因此有上限。 */
  full: 150,
} as const;

export const BUDGET_ALL: ClanBudget = { stipend: true, training: true, healing: true, gear: true };

export const purseOf = (state: ClanState): { coins: number } => (state.purse ??= { coins: 0 });
export const industriesOf = (state: ClanState): NonNullable<ClanState['industries']> => state.industries ?? [];
export const budgetOf = (state: ClanState): ClanBudget => state.budget ?? BUDGET_ALL;

export const tieKey = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);
export const tieOf = (sim: Sim, a: string, b: string): number => sim.w.clanTies?.[tieKey(a, b)] ?? 0;
export function shift(sim: Sim, a: string, b: string, by: number): void {
  if (a === b) return;
  (sim.w.clanTies ??= {})[tieKey(a, b)] = clamp(tieOf(sim, a, b) + by, -100, 100);
}

const emit = (sim: Sim, type: string, clan: string, data: Record<string, string | number | boolean> = {}): void => {
  const me = sim.w.player.id;
  const mine = me !== null && membersOf(sim, clan).some((person) => person.id === me);
  const leader = clanState(sim, clan)?.leader ?? null;
  sim.emit(type, leader === null ? [] : [leader], { clan, ...data }, mine ? 2 : 1);
};

/** 一处产业一季挣多少。商队还看和别家处得怎样。 */
export function yieldOf(sim: Sim, state: ClanState, industry: NonNullable<ClanState['industries']>[number]): number {
  const skill = ESTATE.skill[industry.kind];
  let total = ESTATE.base[industry.kind] * industry.level;
  for (const id of industry.staff) {
    const person = sim.person(id);
    if (present(person)) total += Math.min(ESTATE.perStaff, Math.floor(person.skills[skill] / ESTATE.perCoin));
  }
  if (industry.kind === 'caravan') {
    for (const other of sim.w.clans) {
      if (other.id === state.id) continue;
      const tie = tieOf(sim, state.id, other.id);
      total += tie >= ESTATE.friendly ? 1 : tie <= ESTATE.hostile ? -1 : 0;
    }
  }
  return Math.max(0, total);
}

export function buildCost(state: ClanState, kind: IndustryKind): number | null {
  const level = industriesOf(state).find((item) => item.kind === kind)?.level ?? 0;
  return level >= ESTATE.maxLevel ? null : ESTATE.cost[level];
}

function construct(sim: Sim, state: ClanState, kind: IndustryKind): void {
  sink(sim, purseOf(state), buildCost(state, kind)!);
  const found = industriesOf(state).find((item) => item.kind === kind);
  if (found === undefined) state.industries = [...industriesOf(state), { kind, level: 1, staff: [] }];
  else found.level += 1;
  emit(sim, 'clan_industry', state.id, { kind, level: found?.level ?? 1 });
}

export function buildProblem(sim: Sim, actor: Person, kind: IndustryKind): string | null {
  const rank = clanRank(sim, actor);
  if (rank !== 'leader' && rank !== 'elder') return 'CLAN_NOT_SENIOR';
  const state = clanState(sim, houseOf(sim, actor)!)!;
  const cost = buildCost(state, kind);
  if (cost === null) return 'CLAN_INDUSTRY_FULL';
  if (purseOf(state).coins < cost) return 'CLAN_PURSE_SHORT';
  // 长老只能提议，族长信得过才照办。
  return rank === 'elder' && (state.leader === null || sim.relation(state.leader, actor.id).trust < 0) ? 'CLAN_DECLINED' : null;
}

export const build = (sim: Sim, clan: string, kind: IndustryKind): void => construct(sim, clanState(sim, clan)!, kind);

/** 派一名本族人去打理，已经在那儿的撤下来。一人只管一处。 */
export function assign(state: ClanState, kind: IndustryKind, target: number): void {
  const industry = industriesOf(state).find((item) => item.kind === kind)!;
  const had = industry.staff.includes(target);
  for (const item of industriesOf(state)) item.staff = item.staff.filter((id) => id !== target);
  if (!had) industry.staff.push(target);
}

export function staffProblem(sim: Sim, actor: Person, kind: IndustryKind, target: number): string | null {
  if (clanRank(sim, actor) !== 'leader') return 'CLAN_NOT_LEADER';
  const state = clanState(sim, actor.clan!)!;
  const industry = industriesOf(state).find((item) => item.kind === kind);
  if (industry === undefined) return 'INVALID_VALUE';
  if (industry.staff.includes(target)) return null;
  const person = sim.w.people[target];
  if (person === undefined || person.died !== null || sim.age(person) < ADULT || !membersOf(sim, state.id).includes(person)) return 'INVALID_VALUE';
  return industry.staff.length >= industry.level ? 'CLAN_STAFF_FULL' : null;
}

export function donate(sim: Sim, actor: Person, amount: number): void {
  const state = clanState(sim, houseOf(sim, actor)!)!;
  addMerit(sim, actor, move(actor, purseOf(state), amount));
}

export function sendGift(sim: Sim, state: ClanState, other: ClanState): void {
  move(purseOf(state), purseOf(other), ESTATE.gift);
  shift(sim, state.id, other.id, ESTATE.giftTie);
  emit(sim, 'clan_gift', state.id, { other: other.id });
}

export function sabotage(sim: Sim, state: ClanState, other: ClanState): void {
  sink(sim, purseOf(state), ESTATE.sabotageCost);
  const won = sim.chance('estate', ESTATE.sabotageBP);
  if (won) sink(sim, purseOf(other), ESTATE.sabotageLoss);
  // 得手了多少还是疑心，失手就是当面撕破脸。
  shift(sim, state.id, other.id, won ? -15 : -35);
  if (!won && state.leader !== null) sim.fame(sim.person(state.leader), -20);
  emit(sim, 'clan_sabotage', state.id, { other: other.id, won });
}

export function dealProblem(sim: Sim, actor: Person, other: string, cost: number): string | null {
  if (clanRank(sim, actor) !== 'leader') return 'CLAN_NOT_LEADER';
  if (other === actor.clan || clanState(sim, other) === undefined) return 'INVALID_VALUE';
  return purseOf(clanState(sim, actor.clan!)!).coins < cost ? 'CLAN_PURSE_SHORT' : null;
}

/** 旁人打理产业的人手：各处挑手艺最好的。 */
function staffUp(sim: Sim, state: ClanState): void {
  const taken = new Set(industriesOf(state).flatMap((item) => item.staff));
  for (const industry of industriesOf(state)) {
    const skill = ESTATE.skill[industry.kind];
    const free = membersOf(sim, state.id).filter((person) => !taken.has(person.id) && !sim.isPlayer(person) && sim.age(person) >= ADULT && present(person))
      .sort((a, b) => b.skills[skill] - a.skills[skill] || a.id - b.id);
    while (industry.staff.length < industry.level && free.length > 0) {
      const next = free.shift()!;
      industry.staff.push(next.id);
      taken.add(next.id);
    }
  }
}

function quarter(sim: Sim, state: ClanState): void {
  const { w } = sim;
  const members = membersOf(sim, state.id);
  const inClan = new Set(members.map((person) => person.id));
  for (const industry of industriesOf(state)) industry.staff = industry.staff.filter((id) => inClan.has(id));
  const leader = state.leader === null ? null : sim.person(state.leader);
  const npc = leader !== null && !sim.isPlayer(leader);
  if (npc) staffUp(sim, state);
  const purse = purseOf(state);
  const base = industriesOf(state).reduce((total, item) => total + yieldOf(sim, state, item), 0);
  const income = base + powerBonus(sim, 'clan', state.id, base);
  mint(sim, purse, income);
  // 按本家所在国的税率向本村纳税。
  const town = sim.settlement(sim.c.get('clans', state.id).home);
  move(purse, town.stock, Math.floor((income * TREASURY.tax[sim.nationOf(town.id)?.tax ?? 'mid']) / 100));
  const budget = budgetOf(state);
  if (budget.stipend) {
    // 月例至多发掉这一季进账的一半，族库才攒得下钱；位高的先领。
    let left = Math.floor(income / 2);
    const order: Rank[] = ['leader', 'elder', 'core', 'member'];
    for (const person of [...members].sort((a, b) => order.indexOf(clanRank(sim, a)!) - order.indexOf(clanRank(sim, b)!))) {
      const due = ESTATE.stipend[clanRank(sim, person)!];
      if (due > 0 && present(person)) left -= move(purse, person, Math.min(due, left));
    }
  }
  if (budget.training && purse.coins >= ESTATE.trainCost) {
    const dojo = industriesOf(state).find((item) => item.kind === 'dojo')?.level ?? 0;
    const young = members.filter((person) => present(person) && sim.age(person) >= 72 && sim.age(person) < ADULT);
    if (young.length > 0) {
      sink(sim, purse, ESTATE.trainCost);
      for (const person of young) sim.addXp(person, COMBAT_SKILLS.reduce((a, b) => (person.talent[b] > person.talent[a] ? b : a)), ESTATE.trainXp + ESTATE.dojoXp * dojo);
    }
  }
  if (budget.healing) {
    // 本家开了医馆，看得多也好得快。
    const clinic = industriesOf(state).find((item) => item.kind === 'clinic')?.level ?? 0;
    for (const person of members.filter((item) => item.injuries.length > 0 && present(item)).slice(0, ESTATE.healed + 2 * clinic)) {
      if (sink(sim, purse, ESTATE.healCost) === 0) break;
      mend(sim, person, ESTATE.healMonths + Math.min(1, clinic));
    }
  }
  if (budget.gear && purse.coins >= ESTATE.gearCost + ESTATE.reserve) {
    const bare = members.find((person) => present(person) && sim.age(person) >= ADULT && clanRank(sim, person) !== 'member' && !person.gear.worn.includes('blade') && !person.gear.worn.includes('spear') && !person.gear.worn.includes('bow'));
    if (bare !== undefined) {
      sink(sim, purse, ESTATE.gearCost);
      receive(bare, 'blade');
    }
  }
  sink(sim, purse, Math.ceil(Math.max(0, purse.coins - ESTATE.full) / 5));
  // 旁人族长手头宽裕就盖房子：没有的先建，建齐了再升。
  if (npc && w.month % 12 < 3) {
    const order: IndustryKind[] = leader.temper.ambition >= CLAN.ambition ? ['caravan', 'forge', 'dojo', 'herbs', 'clinic'] : leader.temper.empathy >= 6000 ? ['clinic', 'herbs', 'dojo', 'forge', 'caravan'] : ['forge', 'herbs', 'caravan', 'dojo', 'clinic'];
    const level = (kind: IndustryKind): number => industriesOf(state).find((item) => item.kind === kind)?.level ?? 0;
    const next = order.filter((kind) => buildCost(state, kind) !== null).sort((a, b) => level(a) - level(b))[0];
    if (next !== undefined && purse.coins >= buildCost(state, next)! + ESTATE.reserve) construct(sim, state, next);
  }
}

/** 每年看一次四家处得怎样：抢生意、联姻、接济、使绊子。 */
function relations(sim: Sim): void {
  const clans = sim.w.clans;
  for (let i = 0; i < clans.length; i += 1) {
    for (let j = i + 1; j < clans.length; j += 1) {
      const [a, b] = [clans[i], clans[j]];
      const wed = sim.w.couples.filter((couple) => {
        const [x, y] = [sim.person(couple.a).clan, sim.person(couple.b).clan];
        return (x === a.id && y === b.id) || (x === b.id && y === a.id);
      }).length;
      const rivals = industriesOf(a).filter((item) => industriesOf(b).some((other) => other.kind === item.kind)).length;
      const tie = tieOf(sim, a.id, b.id);
      shift(sim, a.id, b.id, Math.min(3, wed) * 2 - rivals * 2 - Math.sign(tie) * 3);
      for (const [from, to] of [[a, b], [b, a]]) {
        const leader = from.leader === null ? null : sim.person(from.leader);
        if (leader === null || sim.isPlayer(leader)) continue;
        const now = tieOf(sim, from.id, to.id);
        if (now >= ESTATE.friendly && purseOf(to).coins < ESTATE.gift && purseOf(from).coins >= ESTATE.gift * 4) sendGift(sim, from, to);
        else if (now <= ESTATE.hostile && purseOf(from).coins >= ESTATE.sabotageCost * 3 && leader.temper.loyalty < 5000 && sim.chance('estate', ESTATE.npcSabotageBP)) sabotage(sim, from, to);
      }
    }
  }
}

/** 三个月一轮，四家错开结算。 */
export function estateMonth(sim: Sim): void {
  sim.w.clans.forEach((state, index) => {
    // 绝了嗣的家族不再经营。
    if (state.elders !== undefined && (sim.w.month + index) % 3 === 0 && (state.leader !== null || membersOf(sim, state.id).length > 0)) quarter(sim, state);
  });
  if (sim.w.month % 12 === 3) relations(sim);
}

/** 开局与旧存档：每家先有一处产业，族库空着。 */
export function seatEstates(clans: ClanState[]): void {
  const start: IndustryKind[] = ['herbs', 'forge', 'dojo', 'caravan'];
  clans.forEach((state, index) => {
    state.purse ??= { coins: 0 };
    state.industries ??= [{ kind: start[index % start.length], level: 1, staff: [] }];
  });
}

export const donateProblem = (sim: Sim, actor: Person, amount: number): string | null => {
  if (clanRank(sim, actor) === null) return 'CLAN_NONE';
  if (!Number.isInteger(amount) || amount < 1 || amount > ESTATE.donateMost) return 'INVALID_VALUE';
  return actor.coins < amount ? 'INSUFFICIENT_COINS' : null;
};

