/**
 * 一场仗分三层：战争每月打一场战役，战役里打几场战斗由两边的方略决定，战斗按阵法派人、用交锋规则打。
 * 见 docs/WAR.md。战场上的随机用 battle 这一条流。
 */
import { corpsAid, corpsCarry, medicalCorps } from './hospital';
import { firstAid } from './health';
import { HOSTILE_AGE, npcOrders, runCombat } from './combat';
import { power } from './supernatural';
import { NATION_EDGE } from './nature';
import { combatXp, effective, masteryBP, present, type Sim } from '../sim';
import { COMBAT_SKILLS, type Formation, type Nation, type Order, type Person, type Strategy, type War } from '../types';

export const BATTLE = {
  /** 每场每方的技术上限。 */
  cap: 10,
  /** 一个人在一场战役里最多上几场。 */
  turns: 2,
  /** 打到这个体力以下，受控角色自己撤下。 */
  withdraw: 400,
} as const;

/** 各方略：想打几场、每场派几人、人口死伤是平常的几成（万分比）。 */
export const PLANS: Record<Strategy, { battles: number; fighters: number; losses: number }> = {
  assault: { battles: 4, fighters: 3, losses: 15000 },
  hold: { battles: 2, fighters: 3, losses: 6000 },
  siege: { battles: 2, fighters: 3, losses: 5000 },
  harass: { battles: 3, fighters: 3, losses: 5000 },
  withdraw: { battles: 0, fighters: 0, losses: 0 },
};

/** 方略相克：键克值。速攻冲垮围城的营寨，围困困死固守的人，固守让袭扰无处下手，袭扰拖垮速攻。 */
export const BEATS: Partial<Record<Strategy, Strategy>> = { assault: 'siege', siege: 'hold', hold: 'harass', harass: 'assault' };
/** 战意的起点与每场战役的消磨。 */
export const MORALE = { start: 100, victor: 4, beaten: 20, withdraw: 18, short: 10, countered: 9, fallen: 2 } as const;
/** 克住对方的一边，每个人多几分功力。 */
const UPPER = 750;

/** 一场战役打完，一方掉多少战意。 */
export function toll(own: Strategy, foe: Strategy, won: boolean, fallen: number, short: boolean): number {
  return (own === 'withdraw' ? MORALE.withdraw : won ? MORALE.victor : MORALE.beaten) + MORALE.fallen * fallen
    + (short ? MORALE.short : 0) + (BEATS[foe] === own ? MORALE.countered : 0);
}

/** 某一方在这场战役里倒下了几人次。 */
export const fallenOf = (reports: readonly BattleReport[], side: 'A' | 'D'): number => reports.reduce((total, report) => {
  const squad = report.winner === side ? report.winners : report.losers;
  return total + report.down.filter((id) => squad.includes(id)).length;
}, 0);

/** 一场战斗的结果。装备系统从这里取战利品：胜负双方、谁倒下、谁被杀、谁被俘。 */
export interface BattleReport {
  war: string;
  index: number;
  /** 胜方是进攻方还是守方。 */
  winner: 'A' | 'D';
  winners: number[];
  losers: number[];
  down: number[];
  killed: number[];
  captured: number[];
}

/** 受控角色报名时的身份；护送难民不上阵。 */
export type Post = 'front' | 'hold' | 'medic';
export interface Volunteer { person: Person; nation: Nation; side: 'A' | 'D'; post: Post; formation: Formation | null }

const able = (sim: Sim, person: Person): boolean => present(person) && sim.age(person) >= HOSTILE_AGE && person.vitality >= 500 && person.injuries.every((item) => item.level < 3) && person.activity?.kind !== 'exam';
const craft = (person: Person): number => masteryBP(Math.max(...COMBAT_SKILLS.map((skill) => person.skills[skill])));

/** 一国此刻能派出的人，战技高的在前。 */
export function levy(sim: Sim, nation: Nation, mercs: readonly number[] = []): Person[] {
  const provinces = new Set(nation.members.map((id) => sim.settlement(id).province));
  return sim.living.filter((person) => !sim.isPlayer(person) && (provinces.has(person.loc) || mercs.includes(person.id)) && able(sim, person)
    // 叛忍不被征召；肯替收留自己的国家出力的除外。
    && (person.nation === nation.id && person.temper.loyalty >= 5000 || mercs.includes(person.id) || !sim.w.rogues?.some((item) => item.person === person.id)))
    .sort((a, b) => combatXp(b) - combatXp(a) || a.id - b.id);
}

/** NPC 的战场指令：伤重了多半会退，只有野心极大的死战。倒下的人怎么处置，打完再算（见 combat.ts 的 aftermath）。 */
function fieldOrders(person: Person): Order[] {
  const orders = npcOrders(person, 'hostile', 'defeat').filter((item) => item.action !== 'retreat' && item.action !== 'finish' && item.action !== 'restrain');
  if (person.temper.ambition < 8500) orders.unshift({ when: 'vitality_below', action: 'retreat', threshold: 150 + Math.floor(person.temper.caution / 25), technique: null });
  return orders;
}

/** 阵法：对面有远强于己方的人就围攻，谨慎的固守，眼明的设伏，其余对阵。 */
function formationFor(sim: Sim, mine: Person[], foes: Person[]): Formation {
  const average = mine.reduce((total, person) => total + craft(person), 0) / Math.max(1, mine.length);
  if (foes.some((person) => craft(person) > average + 2000)) return 'gang';
  const lead = mine[0];
  if (lead === undefined) return 'duel';
  if (lead.temper.caution >= 6500) return 'guard';
  if (effective(lead, 'foc') > effective(lead, 'str') && sim.chance('battle', 4000)) return 'ambush';
  return 'duel';
}

/** NPC 某影挑方略：看兵力胜算、战意和性情。 */
export function strategyFor(sim: Sim, nation: Nation, share: number, morale: number): Strategy {
  if (morale <= 30 && sim.chance('battle', 2500)) return 'withdraw';
  const ruler = nation.ruler === null ? null : sim.person(nation.ruler);
  const bold = ruler === null ? 5000 : ruler.temper.ambition;
  const weights: [Strategy, number][] = [
    ['assault', Math.max(500, share + bold - 7000)],
    ['hold', Math.max(500, 9000 - share + (ruler?.temper.caution ?? 5000) - 7000)],
    ['siege', share >= 5000 ? 2500 : 1000],
    ['harass', share < 5000 ? 3000 : 1500],
  ];
  let roll = sim.int('battle', weights.reduce((total, [, weight]) => total + weight, 0));
  for (const [strategy, weight] of weights) {
    if (roll < weight) return strategy;
    roll -= weight;
  }
  return 'hold';
}

/** 两边各想打几场，折中。一方撤退就不打。 */
export const battleCount = (a: Strategy, d: Strategy): number =>
  (a === 'withdraw' || d === 'withdraw' ? 0 : Math.ceil((PLANS[a].battles + PLANS[d].battles) / 2));

/** 派人时选中了一名队员，就尽量把同队的人一起带上，换下排在后面、不在这队里的人。 */
function muster(sim: Sim, pool: readonly Person[], size: number): Person[] {
  const picked = pool.slice(0, size);
  const kept = new Set<number>();
  for (const team of sim.w.teams ?? []) {
    if (!picked.some((person) => team.members.includes(person.id))) continue;
    const members = team.members.map((id) => pool.find((person) => person.id === id));
    if (members.some((person) => person === undefined)) continue;
    const missing = (members as Person[]).filter((person) => !picked.includes(person));
    const spare = picked.filter((person) => !team.members.includes(person.id) && !kept.has(person.id) && !sim.isPlayer(person));
    if (missing.length > spare.length) continue;
    for (const person of missing) picked.splice(picked.indexOf(spare.pop()!), 1, person);
    for (const id of team.members) kept.add(id);
  }
  return picked;
}

export interface Campaign { won: boolean; reports: BattleReport[]; fought: number[] }

/**
 * 打一场战役。share 是进攻方按兵力算的胜算（万分比），打成平手或一边派不出人时照它掷骰。
 * 一方连着落后两场就收兵。
 */
export function campaign(sim: Sim, war: War, a: Nation, d: Nation, plans: [Strategy, Strategy], share: number, volunteer: Volunteer | null, field: { province?: string; edges: [number, number] } = { edges: [0, 0] }): Campaign {
  const reports: BattleReport[] = [];
  const turns = new Map<number, number>();
  const score = { A: 0, D: 0 };
  const total = battleCount(plans[0], plans[1]);
  while (reports.length < total && Math.abs(score.A - score.D) < 2) {
    const pool = (nation: Nation): Person[] => levy(sim, nation, nation === a ? war.mercs : []).filter((person) => (turns.get(person.id) ?? 0) < BATTLE.turns);
    const mine = (side: 'A' | 'D'): boolean => volunteer !== null && volunteer.post !== 'medic' && volunteer.side === side && able(sim, volunteer.person) && volunteer.person.vitality >= BATTLE.withdraw
      && (turns.get(volunteer.person.id) ?? 0) < BATTLE.turns;
    const pools = [pool(a), pool(d)];
    const squads = ([0, 1] as const).map((side) => {
      const own = mine(side === 0 ? 'A' : 'D') ? [volunteer!.person] : [];
      const foes = pools[1 - side].slice(0, PLANS[plans[1 - side]].fighters);
      const way = own.length > 0 && volunteer!.formation !== null ? volunteer!.formation
        : formationFor(sim, pools[side].slice(0, PLANS[plans[side]].fighters), foes);
      // 围攻要多派两个人，这些人本战役里就少了一次上场的机会。
      const size = Math.min(BATTLE.cap, PLANS[plans[side]].fighters + (way === 'gang' ? 2 : 0));
      return { way, people: muster(sim, [...own, ...pools[side]], size).map((person) => person.id) };
    });
    const attackers = squads[0].people;
    const defenders = squads[1].people.filter((id) => !attackers.includes(id));
    // 各国医院派出的医疗班；应征行医的受控角色编在本方。
    const corps = ([a, d] as const).map((nation, side) => [
      ...(volunteer !== null && volunteer.post === 'medic' && volunteer.side === (side === 0 ? 'A' : 'D') ? [volunteer.person] : []),
      ...medicalCorps(sim, nation).filter((person) => !attackers.includes(person.id) && !defenders.includes(person.id)),
    ]);
    let winner: 'A' | 'D' | null = null;
    let fallen: Pick<BattleReport, 'down' | 'killed' | 'captured'> = { down: [], killed: [], captured: [] };
    if (attackers.length > 0 && defenders.length > 0) {
      const orders: Record<number, Order[]> = {};
      for (const id of [...attackers, ...defenders]) {
        const person = sim.person(id);
        orders[id] = sim.isPlayer(person) ? [{ when: 'vitality_below', action: 'retreat', threshold: BATTLE.withdraw, technique: null }, ...sim.w.player.orders] : fieldOrders(person);
        turns.set(id, (turns.get(id) ?? 0) + 1);
      }
      const upper = (side: 0 | 1): number => (BEATS[plans[side]] === plans[1 - side] ? UPPER : 0);
      const bonus = (person: Person): number => power(sim, person) + Math.floor(craft(person) / 2) + upper(attackers.includes(person.id) ? 0 : 1) + field.edges[attackers.includes(person.id) ? 0 : 1] * NATION_EDGE.fighter;
      const outcome = runCombat(sim, { mode: 'hostile', objective: 'defeat', sides: [attackers, defenders], orders, war: { formations: [squads[0].way, squads[1].way], province: field.province, nations: [a, d], carry: [corpsCarry(corps[0].length), corpsCarry(corps[1].length)] } }, bonus);
      winner = outcome.result === 'win' ? 'A' : outcome.result === 'draw' ? null : 'D';
      fallen = outcome;
      for (const id of outcome.captured) sim.person(id).captive!.war = war.id;
    }
    winner ??= sim.chance('battle', share) ? 'A' : 'D';
    corpsAid(sim, corps[0], attackers, firstAid);
    corpsAid(sim, corps[1], defenders, firstAid);
    score[winner] += 1;
    const [winners, losers] = winner === 'A' ? [attackers, defenders] : [defenders, attackers];
    const report: BattleReport = { war: war.id, index: reports.length + 1, winner, winners, losers, down: fallen.down, killed: fallen.killed, captured: fallen.captured };
    reports.push(report);
    sim.emit('war_battle', [...winners, ...losers], {
      war: war.id, index: report.index, winner, winners: [...winners], losers: [...losers], down: [...report.down], killed: [...report.killed], captured: [...report.captured],
      from: winner === 'A' ? a.name : d.name, to: winner === 'A' ? d.name : a.name,
    }, volunteer !== null && [...winners, ...losers].includes(volunteer.person.id) ? 2 : 1);
  }
  const won = score.A === score.D ? sim.chance('battle', share) : score.A > score.D;
  return { won, reports, fought: [...turns.keys()] };
}
