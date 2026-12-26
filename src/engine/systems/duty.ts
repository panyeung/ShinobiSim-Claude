/** 军令：受控角色的国家打仗时问到本人。见 docs/WAR.md。随机只用 duty 这一条流，没有受控角色的世界不受影响。 */
import { ADULT, masteryBP, present, type Sim } from '../sim';
import { levy, type Volunteer } from './battle';
import { BORROW_BP } from './alliances';
import { COMBAT_SKILLS, type DutyCall, type DutyChoice, type Formation, type Nation, type Person, type War } from '../types';
import { byText, clamp } from '../util';
import { backing, frontline, nationById, strength } from './civics';
import { addInjury } from './health';
import { CUSTOMS } from './customs';

export const DUTY = {
  energy: { front: 150, hold: 100, escort: 100, stay: 0 },
  /** 本方赢下所在的战役时。 */
  renown: { front: 25, hold: 10, escort: 20 },
  pay: { front: 5, hold: 3 },
  /** 国都镇库至少留这么多钱。 */
  floor: 4,
  hurt: 100,
  /** 护送一次迁走前线镇子的人口（万分比）。 */
  moveBP: 1000,
  /** 本国任职的人不去，每场仗记一次。 */
  blameRenown: -10,
  blameTrust: -300,
  blamed: 5,
} as const;

/** 国主只认自己的国；别人认脚下这处地方所属的国。人不在本国境内时没有军令可接。 */
function homeOf(sim: Sim, person: Person): Nation | undefined {
  const local = sim.mainSettlement(person.loc);
  const nation = local === undefined ? undefined : sim.nationOf(local.id);
  if (nation !== undefined && person.nation !== nation.id && sim.w.rogues?.some((item) => item.person === person.id)) return undefined;
  const ruled = sim.w.nations.find((item) => item.ruler === person.id);
  return ruled !== undefined && ruled !== nation ? undefined : nation;
}

const fit = (sim: Sim, person: Person): boolean =>
  present(person) && sim.age(person) >= ADULT && person.vitality >= 500 && person.conditions.every((item) => item.severity < 3) && person.activity?.kind !== 'exam';

/** 本国在这场仗里的位置；援军只在盟国守方。 */
const roleIn = (war: War, nation: string): DutyCall['role'] | null =>
  war.aggressor === nation ? 'attack' : war.defender === nation ? 'defend' : war.aid === nation ? 'aid' : null;

/** 军令还作数：人没换，仗还在打。 */
export function liveCall(sim: Sim): { call: DutyCall; war: War; person: Person } | null {
  const call = sim.w.duty?.call;
  if (call === undefined || call === null || call.person !== sim.w.player.id) return null;
  const war = sim.w.wars.find((item) => item.id === call.war);
  const person = sim.person(call.person);
  return war === undefined || person.died !== null ? null : { call, war, person };
}

export const isRuler = (sim: Sim, person: number): boolean => sim.w.nations.some((item) => item.ruler === person);

/** 前线镇子能护送走的时候返回它：须是守方，且前线不是国都。 */
export function refuge(sim: Sim, war: War): { from: string; to: string } | null {
  const defender = nationById(sim, war.defender);
  const front = frontline(sim, defender);
  return front.id === defender.capital ? null : { from: front.id, to: defender.capital };
}

export function dutyChoices(sim: Sim, call: DutyCall, war: War): DutyChoice[] {
  if (call.role !== 'defend') return ['front', 'stay'];
  return refuge(sim, war) === null ? ['hold', 'stay'] : ['hold', 'escort', 'stay'];
}

/** 报名前给玩家看的：本方按兵力的胜算，和两边多半会出阵的人。 */
export function forecast(sim: Sim, war: War, role: DutyCall['role']): { share: number; ours: Person[]; theirs: Person[] } {
  const [a, d] = [nationById(sim, war.aggressor), nationById(sim, war.defender)];
  const ally = war.aid === undefined ? undefined : sim.w.nations.find((item) => item.id === war.aid);
  const attack = Math.floor(((strength(sim, a, false, false) + backing(sim, war)) * (war.via === undefined ? 10000 : BORROW_BP)) / 10000);
  const guard = strength(sim, d, false, true) + (ally === undefined ? 0 : Math.floor(strength(sim, ally, false, false) / 2));
  const share = Math.floor((10000 * attack) / Math.max(1, attack + guard));
  const [mine, foe] = role === 'attack' ? [a, d] : [d, a];
  return { share: role === 'attack' ? share : 10000 - share, ours: levy(sim, mine, role === 'attack' ? war.mercs : []).slice(0, 3), theirs: levy(sim, foe, role === 'attack' ? [] : war.mercs).slice(0, 5) };
}

/** 护送平安的把握（万分比）。 */
export function escortOdds(person: Person): number {
  return clamp(6000 + Math.floor(masteryBP(Math.max(...COMBAT_SKILLS.map((skill) => person.skills[skill]))) / 4), 3000, 9000);
}

/** 能不能自己定阵法：某影或任主事的人。 */
export const commands = (sim: Sim, person: Person): boolean => isRuler(sim, person.id) || sim.w.offices.some((office) => office.holder === person.id);

/** 不去会挨说的人：在本国任主事的人。 */
export function blamedFor(sim: Sim, person: Person, war: War, role: DutyCall['role']): boolean {
  const nation = role === 'attack' ? war.aggressor : role === 'defend' ? war.defender : war.aid!;
  return sim.w.offices.some((office) => office.holder === person.id && sim.nationOf(office.settlement)?.id === nation);
}

function payFrom(sim: Sim, nation: Nation, person: Person, amount: number): number {
  const { stock } = sim.settlement(nation.capital);
  const paid = Math.max(0, Math.min(amount, stock.coins - DUTY.floor));
  stock.coins -= paid;
  person.coins += paid;
  return paid;
}

/** 当地几个成年人对受控角色的信任与好感。 */
function neighboursFeel(sim: Sim, person: Person, province: string, change: { trust: number; affection?: number }): void {
  const locals = sim.living.filter((other) => other.id !== person.id && other.loc === province && present(other) && sim.age(other) >= ADULT)
    .sort((a, b) => a.id - b.id).slice(0, DUTY.blamed);
  for (const other of locals) sim.relate(other.id, person.id, change);
}

const sideOf = (war: War, role: DutyCall['role']): Nation['id'] => (role === 'attack' ? war.aggressor : role === 'defend' ? war.defender : war.aid!);

function stayHome(sim: Sim, person: Person, war: War, role: DutyCall['role'], ruler: boolean): void {
  const blamed = blamedFor(sim, person, war, role) && sim.w.duty!.war !== war.id;
  if (blamed) {
    sim.fame(person, DUTY.blameRenown);
    neighboursFeel(sim, person, person.loc, { trust: DUTY.blameTrust });
  }
  sim.w.duty!.war = war.id;
  sim.emit('war_duty', [person.id], { choice: 'stay', ruler, blamed }, blamed ? 2 : 1);
}

/** 答复军令。应征与守城记下名字，下一场战役上阵；护送当场办完。 */
export function answerDuty(sim: Sim, choice: DutyChoice, formation?: Formation): void {
  const { call, war, person } = liveCall(sim)!;
  const nation = nationById(sim, sideOf(war, call.role));
  const ruler = nation.ruler === person.id;
  sim.w.duty!.call = null;
  if (choice === 'stay') return stayHome(sim, person, war, call.role, ruler);
  sim.w.duty!.war = war.id;
  person.energy = Math.max(0, person.energy - DUTY.energy[choice]);
  if (choice !== 'escort') {
    sim.w.duty!.join = { war: war.id, person: person.id, post: choice, ...(formation === undefined ? {} : { formation }) };
    sim.emit('war_duty', [person.id], { choice, ruler }, 2);
    return;
  }
  const move = refuge(sim, war)!;
  const [from, to] = [sim.settlement(move.from), sim.settlement(move.to)];
  const moved = Math.min(Math.max(0, from.population - 1), Math.max(1, Math.floor((from.population * DUTY.moveBP) / 10000)));
  from.population -= moved;
  to.population += moved;
  const won = sim.chance('duty', escortOdds(person));
  sim.fame(person, DUTY.renown.escort);
  neighboursFeel(sim, person, from.province, { trust: 500, affection: 500 });
  if (!won) {
    sim.hurt(person, DUTY.hurt);
    addInjury(person, { area: sim.pick('duty', ['head', 'torso', 'arm', 'leg'] as const), level: 1, months: 2 });
    sim.strain(person, 150);
  }
  sim.emit('war_duty', [person.id], { choice, ruler, won, from: from.id, to: to.id, moved }, 3);
}

/** 这场战役里报了名、人还在本国的受控角色。 */
export function enlisted(sim: Sim, war: War): Volunteer | null {
  const join = sim.w.duty?.join;
  if (join === undefined || join === null || join.war !== war.id || join.person !== sim.w.player.id) return null;
  const person = sim.person(join.person);
  const nation = homeOf(sim, person);
  const role = nation === undefined ? null : roleIn(war, nation.id);
  return role === null || !present(person) ? null : { person, nation: nation!, side: role === 'attack' ? 'A' : 'D', post: join.post, formation: join.formation ?? null };
}

/** 战役打完：本方赢了、人也确实上过阵，得名声和赏钱。 */
export function reward(sim: Sim, volunteer: Volunteer, won: boolean, fought: boolean): void {
  const { person, nation, post } = volunteer;
  sim.w.duty!.join = null;
  if (!fought || person.died !== null) return;
  let paid = 0;
  if (won) {
    sim.fame(person, nation.customs.succession === 'merit' ? Math.floor((DUTY.renown[post] * CUSTOMS.meritRenown) / 100) : DUTY.renown[post]);
    paid = payFrom(sim, nation, person, DUTY.pay[post]);
  }
  sim.emit('war_return', [person.id], { post, ruler: nation.ruler === person.id, won, paid }, 3);
}

/** 撤下过期的军令，发出下一场战役的。每场战役问一次。 */
export function dutyMonth(sim: Sim): void {
  const { w } = sim;
  const pending = w.duty?.call;
  if (pending !== undefined && pending !== null) {
    const live = liveCall(sim);
    if (live === null || live.person.captive !== null) w.duty!.call = null;
    else if (w.month >= pending.expires) answerDuty(sim, 'stay');
  }
  // 报了名但没赶上（仗打完了，或人不在本国了）。
  if (w.duty !== undefined && w.duty.join !== null) w.duty.join = null;
  if (w.player.id === null || w.wars.length === 0 || (w.duty?.call ?? null) !== null) return;
  const person = sim.person(w.player.id);
  if (!fit(sim, person)) return;
  const nation = homeOf(sim, person);
  if (nation === undefined) return;
  for (const war of [...w.wars].sort((a, b) => a.declared - b.declared || byText(a.id, b.id))) {
    const role = roleIn(war, nation.id);
    if (role === null) continue;
    w.duty = { ...w.duty, call: { war: war.id, person: person.id, role, expires: w.month + 1 }, join: null, war: w.duty?.war ?? null };
    sim.emit('war_summons', [person.id], { role, ruler: nation.ruler === person.id, from: nationById(sim, war.aggressor).name, to: nationById(sim, war.defender).name }, 3);
    return;
  }
}
