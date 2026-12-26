/**
 * 追求与结交：送礼、结伴练功、托人说媒。只有受控角色会用，NPC 之间照旧靠往来。
 * 规则见 docs/COURTSHIP.md。
 */
import { MARRIAGE_AGE, present, type Sim } from '../sim';
import type { Person } from '../types';
import { closeKin, compatibility, PARTNER_NEEDS, partnerOf } from './family';

export const COURT = {
  giftCost: 3,
  trainEnergy: 200,
  matchCost: 6,
  /** 两次说媒至少相隔的月数。 */
  matchCooldown: 12,
  /** 欠着媒人情请人时，下一次要等的月数。 */
  creditCooldown: 24,
  /** 相看的两人往来、练功时多添的好感。 */
  courtBonus: 75,
  /** 请来的人开头的好感与信任；欠着人情请来的要生分些。 */
  matchWarmth: 500,
  creditWarmth: 300,
  /** 请来的人这么多个月没被理会，就回原籍。 */
  matchPatience: 12,
  ageSpan: 180,
} as const;

/** 送礼添的好感：好感比信任高得越多，礼物越不顶用。一味送礼，很快只剩零头。 */
export function giftGain(sim: Sim, from: number, to: number): number {
  const { affection, trust } = sim.relation(from, to);
  const lead = affection - trust;
  return lead < 1000 ? 300 : lead < 1500 ? 200 : lead < 2000 ? 100 : 50;
}

/** 离结为伴侣还差多少，按两边里低的一方算。 */
export function partnerGap(sim: Sim, a: number, b: number): { affection: number; trust: number } {
  const [ab, ba] = [sim.relation(a, b), sim.relation(b, a)];
  return { affection: Math.max(0, PARTNER_NEEDS.affection - Math.min(ab.affection, ba.affection)), trust: Math.max(0, PARTNER_NEEDS.trust - Math.min(ab.trust, ba.trust)) };
}

/** 性情不合时，礼物和一起练功只收一半效果。 */
const worth = (a: Person, b: Person, amount: number): number => (compatibility(a, b) >= 5000 ? amount : Math.floor(amount / 2));

/** 对请来的人有来往，就重新起算等待的时间。 */
export function keptInTouch(sim: Sim, target: number): void {
  const { match } = sim.w.player;
  if (match !== null && match.person === target) match.seen = sim.w.month;
}

export function giveGift(sim: Sim, actor: Person, other: Person): void {
  actor.coins -= COURT.giftCost;
  other.coins += COURT.giftCost;
  for (const [from, to] of [[actor, other], [other, actor]] as const) {
    from.mingled = sim.w.month;
    sim.relate(from.id, to.id, { affection: worth(actor, other, giftGain(sim, from.id, to.id)) });
  }
  keptInTouch(sim, other.id);
  sim.emit('gift_given', [actor.id, other.id], {});
}

/** 两人正可以谈婚论嫁：自己单身成年，对方是相看得的人。 */
export const courting = (sim: Sim, actor: Person, other: Person): boolean =>
  sim.age(actor) >= MARRIAGE_AGE && partnerOf(sim, actor.id) === null && eligible(sim, actor, other);

/** 相看时处得来，好感长得快些。 */
export function warm(sim: Sim, actor: Person, other: Person): void {
  if (compatibility(actor, other) < 5000 || !courting(sim, actor, other)) return;
  for (const [from, to] of [[actor, other], [other, actor]] as const) sim.relate(from.id, to.id, { affection: COURT.courtBonus });
}

export function trainTogether(sim: Sim, actor: Person, other: Person): void {
  actor.energy -= COURT.trainEnergy;
  const affection = courting(sim, actor, other) ? 100 + COURT.courtBonus : 100;
  for (const [from, to] of [[actor, other], [other, actor]] as const) {
    from.mingled = sim.w.month;
    sim.relate(from.id, to.id, { trust: worth(actor, other, 200), affection: worth(actor, other, affection) });
  }
  keptInTouch(sim, other.id);
  sim.emit('trained_together', [actor.id, other.id], {});
}

/** 能和这个人谈婚论嫁的人选：单身成年、年龄相近、不是近亲。 */
function eligible(sim: Sim, me: Person, other: Person): boolean {
  return other.id !== me.id && present(other) && sim.age(other) >= MARRIAGE_AGE && Math.abs(other.born - me.born) <= COURT.ageSpan
    && partnerOf(sim, other.id) === null && !closeKin(sim, me, other);
}

/** 走得开：没事可做，或只是在练功、休养。 */
const free = (person: Person): boolean => person.activity === null || person.activity.kind === 'train' || person.activity.kind === 'drill' || person.activity.kind === 'rest';

/** 外省愿意来相看的人：手上没事、没有官职、性情合得来。 */
function willingToCome(sim: Sim, me: Person): Person[] {
  const settled = new Set<number | null>([...sim.w.offices.map((item) => item.holder), ...sim.w.nations.map((item) => item.ruler),
    ...sim.w.contracts.map((item) => item.taker), ...sim.w.institutions.flatMap((item) => item.roles)]);
  return sim.living.filter((other) => other.loc !== me.loc && other.loc.startsWith('p') && free(other) && !settled.has(other.id)
    && eligible(sim, me, other) && compatibility(me, other) >= 5000);
}

export function matchProblem(sim: Sim, me: Person): string | null {
  if (sim.age(me) < MARRIAGE_AGE) return 'PARTNERSHIP_AGE';
  if (!present(me)) return 'CHARACTER_UNAVAILABLE';
  if (partnerOf(sim, me.id) !== null) return 'ALREADY_PARTNERED';
  const { match } = sim.w.player;
  if (match !== null && sim.w.month - match.month < (match.credit ? COURT.creditCooldown : COURT.matchCooldown)) return 'MATCH_TOO_SOON';
  if (sim.living.some((other) => other.loc === me.loc && eligible(sim, me, other))) return 'CANDIDATE_NEARBY';
  if (sim.mainSettlement(me.loc) === undefined) return 'NO_MATCH';
  return willingToCome(sim, me).length === 0 ? 'NO_MATCH' : null;
}

/**
 * 托人说媒：从外省请一位单身的人来相看。来了只是认识，成不成还看往后。
 * 钱不够时先欠着媒人情：来人生分些，下一次说媒也要多等。
 */
export function matchmake(sim: Sim, me: Person): void {
  const other = sim.pick('match', willingToCome(sim, me));
  const credit = me.coins < COURT.matchCost;
  if (!credit) {
    me.coins -= COURT.matchCost;
    sim.mainSettlement(me.loc)!.stock.coins += COURT.matchCost;
  }
  sim.w.player.match = { month: sim.w.month, person: other.id, home: other.loc, seen: sim.w.month, ...(credit ? { credit: true as const } : {}) };
  other.loc = me.loc;
  other.activity = null;
  const warmth = credit ? COURT.creditWarmth : COURT.matchWarmth;
  for (const [from, to] of [[me, other], [other, me]] as const) sim.relate(from.id, to.id, { trust: warmth, affection: warmth });
  sim.emit('match_arrived', [other.id, me.id], {}, 3);
}

/** 请来的人成了家就留下；久不来往、手上又没事时回原籍。 */
export function courtshipMonth(sim: Sim): void {
  const { match } = sim.w.player;
  if (match === null || match.person === null) return;
  const guest = sim.person(match.person);
  if (guest.died !== null || partnerOf(sim, guest.id) !== null) {
    match.person = null;
    return;
  }
  if (sim.w.month - match.seen < COURT.matchPatience || !present(guest) || !free(guest) || sim.w.contracts.some((item) => item.taker === guest.id)) return;
  guest.loc = match.home;
  guest.activity = null;
  match.person = null;
  const { id } = sim.w.player;
  if (id !== null) sim.emit('match_left', [guest.id, id], {}, 2);
}
