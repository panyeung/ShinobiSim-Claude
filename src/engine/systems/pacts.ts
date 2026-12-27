import { LIFE, shorten } from './lifespan';
import type { Creature, Pact, Person } from '../types';
import { present, type Sim } from '../sim';
import { giveMonth, wants } from './gives';

const DEPTH = 8;
/** 自己供奉的契约每月花的钱。 */
export const OFFERING = 1;
/** 八份契约里旁人最多占六份，一个对象旁人最多占两份；受控角色各多一些。 */
const CAPS = { npc: 6, npcPatron: 2, all: 8, patron: 3 } as const;

/** 立约前要连着供奉几个月；停下超过几个月就要从头来。 */
export const COURTING = { months: 3, lapse: 3 } as const;

/** 立过约的异兽认得人，再立只要供一回。 */
export const courtingMonths = (sim: Sim, person: Person, patron: string): number =>
  sim.w.creatures.some((item) => item.id === patron && item.memory.some((entry) => entry.kind === 'pacted' && entry.person === person.id)) ? 1 : COURTING.months;

/** 此人对这个对象连着供奉了几个月；断得太久算零。 */
export function offered(sim: Sim, person: Person, patron: string): number {
  const entry = sim.w.offerings?.find((item) => item.person === person.id && item.patron === patron);
  return entry === undefined || sim.w.month - entry.last > COURTING.lapse ? 0 : entry.streak;
}

export function offeringProblem(sim: Sim, person: Person, patron: string): string | null {
  const { w, c } = sim;
  if (!present(person)) return 'CHARACTER_UNAVAILABLE';
  if (w.pacts.some((item) => item.partner === person.id)) return 'PACT_LIMIT';
  if (!w.vows.some((kind) => c.get('pacts', kind).patron !== undefined && patronProvince(sim, kind, patron) === person.loc)) return 'PACT_PATRON_UNAVAILABLE';
  if (w.offerings?.some((item) => item.person === person.id && item.patron === patron && item.last === w.month)) return 'ALREADY_ACTED';
  return person.coins < OFFERING ? 'INSUFFICIENT_COINS' : null;
}

/** 摆上一份供奉。连着上个月的接着算，否则从头数；异兽闻着味多留一阵，供够了就来谈。 */
export function offer(sim: Sim, person: Person, patron: string): void {
  const { w } = sim;
  const before = w.offerings?.find((item) => item.person === person.id && item.patron === patron);
  const streak = before !== undefined && w.month - before.last === 1 ? before.streak + 1 : 1;
  w.offerings = [...(w.offerings ?? []).filter((item) => item !== before && w.month - item.last <= COURTING.lapse), { patron, person: person.id, streak, last: w.month }].slice(-64);
  person.coins -= OFFERING;
  offeringPlace(sim, person).stock.coins += OFFERING;
  const creature = w.creatures.find((item) => item.id === patron);
  if (creature !== undefined) {
    creature.goalUntil = Math.max(creature.goalUntil, w.month + 2);
    if (streak >= courtingMonths(sim, person, patron) && !creature.memory.some((item) => item.person === person.id && item.kind !== 'pacted' && item.kind !== 'sighted')) creature.goal = 'seek_pact';
  }
  sim.emit('offering_made', [person.id], { patron, months: streak }, 1);
}

/** 无权动用公中存量的人把供奉钱交在哪里。 */
export const offeringPlace = (sim: Sim, person: Person) => sim.mainSettlement(person.loc) ?? sim.w.settlements[0];
export function rememberCreature(sim: Sim, creature: Creature, kind: Creature['memory'][number]['kind'], person: number | null): void {
  creature.memory.push({ month: sim.w.month, kind, person });
  if (creature.memory.length > DEPTH) creature.memory.shift();
}

export function patronProvince(sim: Sim, kind: string, patron: string): string | null {
  const { w, c } = sim;
  const def = c.get('pacts', kind);
  if (def.with !== undefined && def.with !== patron) return null;
  switch (def.patron) {
    case 'creature': return w.creatures.find((item) => item.id === patron && item.alive)?.province ?? null;
    case 'ruin': return w.ruins.find((item) => item.id === patron && item.broken && item.status !== 'collapsed')?.province ?? null;
    case 'realm': {
      const realm = w.realms.find((item) => item.id === patron && item.open);
      return realm === undefined ? null : w.ruins.find((item) => item.id === c.get('realms', realm.id).ruin)!.province;
    }
  }
}

export function pactProblem(sim: Sim, person: Person, kind: string, patron: string, settlement: string): string | null {
  const { w, c } = sim;
  if (!w.vows.includes(kind)) return 'PACT_PATRON_UNAVAILABLE';
  const def = c.get('pacts', kind);
  if (!present(person)) return 'CHARACTER_UNAVAILABLE';
  if (w.pacts.some((item) => item.partner === person.id)) return 'PACT_LIMIT';
  const province = patronProvince(sim, kind, patron);
  if (province === null || province !== person.loc) return 'PACT_PATRON_UNAVAILABLE';
  if (def.patron === 'creature' && w.creatures.find((item) => item.id === patron)!.goal !== 'seek_pact') return 'CREATURE_NOT_WILLING';
  const mine = sim.isPlayer(person);
  const counted = mine ? w.pacts : w.pacts.filter((item) => item.partner !== w.player.id);
  if (w.pacts.length >= CAPS.all || (!mine && counted.length >= CAPS.npc) || counted.filter((item) => item.patron === patron).length >= (mine ? CAPS.patron : CAPS.npcPatron)) return 'PACT_CAP';
  if (!sim.can(person, 'spend', settlement)) {
    if (!mine) return 'NO_AUTHORITY';
    if (settlement !== offeringPlace(sim, person).id) return 'NOT_HERE';
    if (offered(sim, person, patron) < courtingMonths(sim, person, patron)) return 'PACT_UNPREPARED';
    return person.coins < OFFERING ? 'INSUFFICIENT_COINS' : null;
  }
  if (sim.settlement(settlement).stock[def.resource] < def.tithe) return 'INSUFFICIENT_STOCK';
  return null;
}

export function makePact(sim: Sim, person: Person, kind: string, patron: string, settlement: string): void {
  const def = sim.c.get('pacts', kind);
  sim.w.pacts.push({ id: sim.nextId('t'), kind, patron, partner: person.id, settlement, started: sim.w.month, until: sim.w.month + def.term, breaches: 0, ...(sim.can(person, 'spend', settlement) ? {} : { own: true as const }) });
  const creature = sim.w.creatures.find((item) => item.id === patron);
  if (creature !== undefined) {
    rememberCreature(sim, creature, 'pacted', person.id);
    creature.goal = 'wander';
    creature.goalUntil = sim.w.month + 3;
  }
  sim.remember(person, sim.emit('pact_made', [person.id], { kind, patron }, 2), 7500);
  if (kind === 'forbidden_bargain') shorten(sim, person, 'forbidden', LIFE.forbiddenPact);
}

export function endPact(sim: Sim, pact: Pact, reason: string): void {
  sim.w.pacts.splice(sim.w.pacts.indexOf(pact), 1);
  const creature = sim.w.creatures.find((item) => item.id === pact.patron);
  if (creature !== undefined && reason === 'broken') rememberCreature(sim, creature, 'broken', pact.partner);
  sim.emit('pact_ended', [pact.partner], { kind: pact.kind, patron: pact.patron, reason }, 2);
}

/** 主事立一份新添的契约：当地用得着它的回报，又供得起半年。用自己的随机流，不改变自带那几种的次序。 */
function pledge(sim: Sim): boolean {
  const { w, c } = sim;
  for (const def of c.pacts) {
    if (def.power === undefined) continue;
    const patrons = def.patron === 'creature' ? w.creatures : def.patron === 'ruin' ? w.ruins : w.realms;
    for (const { holder, settlement } of w.offices) {
      if (holder === null) continue;
      const person = sim.person(holder);
      const place = sim.settlement(settlement);
      if (sim.isPlayer(person) || place.stock[def.resource] < def.tithe * 6 || (def.patron === 'realm' && person.temper.caution > 6000)) continue;
      const patron = patrons.find((item) => pactProblem(sim, person, def.id, item.id, settlement) === null);
      if (patron === undefined || (def.gives !== undefined && !wants(sim, place, def.gives)) || !sim.chance('pledges', c.rules.npcPactBP * 2)) continue;
      makePact(sim, person, def.id, patron.id, settlement);
      return true;
    }
  }
  return false;
}

/**
 * 受控角色自己供奉的兽契：还没觉醒、从没欠过、身上有下个月的钱、异兽还在，到期就自己续上。
 * 省的只是回异兽跟前的那趟路，钱照付。
 */
function renews(sim: Sim, pact: Pact): boolean {
  const person = sim.person(pact.partner);
  return pact.kind === 'beast_bond' && pact.own === true && pact.lapses !== true && pact.breaches === 0 && sim.isPlayer(person) && person.died === null
    && person.coins >= OFFERING && patronProvince(sim, pact.kind, pact.patron) !== null && !sim.w.awakenings.some((item) => item.person === person.id);
}

export function pactsMonth(sim: Sim): void {
  const { w, c } = sim;
  for (const pact of [...w.pacts]) {
    const def = c.get('pacts', pact.kind);
    if (w.month >= pact.until && renews(sim, pact)) {
      pact.until = w.month + def.term;
      sim.emit('pact_renewed', [pact.partner], { kind: pact.kind, patron: pact.patron }, 2);
    }
    if (w.month >= pact.until) {
      endPact(sim, pact, 'fulfilled');
      continue;
    }
    if (patronProvince(sim, pact.kind, pact.patron) === null) {
      endPact(sim, pact, 'patron_gone');
      continue;
    }
    const { stock } = sim.settlement(pact.settlement);
    const person = sim.person(pact.partner);
    if (pact.own ? person.coins >= OFFERING : stock[def.resource] >= def.tithe) {
      if (pact.own) {
        person.coins -= OFFERING;
        stock.coins += OFFERING;
      } else stock[def.resource] -= def.tithe;
      if (def.gives !== undefined && pact.breaches === 0) giveMonth(sim, sim.settlement(pact.settlement), [def.gives]);
    }
    else {
      pact.breaches += 1;
      sim.emit('pact_breached', [pact.partner], { kind: pact.kind, patron: pact.patron, breaches: pact.breaches }, 2);
      if (pact.breaches >= 3) endPact(sim, pact, 'broken');
    }
  }
  // NPC 每月全世界至多缔结一份。
  if (pledge(sim)) return;
  for (const person of sim.living) {
    if (sim.isPlayer(person)) continue;
    const office = w.offices.find((item) => item.holder === person.id);
    if (office === undefined) continue;
    for (const def of c.pacts) {
      if (def.power !== undefined) continue;
      const patrons = def.patron === 'creature' ? w.creatures : def.patron === 'ruin' ? w.ruins : w.realms;
      const patron = patrons.find((item) => pactProblem(sim, person, def.id, item.id, office.settlement) === null);
      if (patron === undefined) continue;
      if (sim.settlement(office.settlement).stock[def.resource] < def.tithe * 6) continue;
      // 谨慎的人不愿与灵界做交易。
      if (def.id === 'forbidden_bargain' && person.temper.caution > 3000) continue;
      if (sim.chance('pact', c.rules.npcPactBP)) {
        makePact(sim, person, def.id, patron.id, office.settlement);
        return;
      }
      break;
    }
  }
}
