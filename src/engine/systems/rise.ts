/** 受控角色的掌权之路：争某影、带着一地自立、自掏腰包建村。见 docs/RISE.md。 */
import { ADULT, type Sim } from '../sim';
import type { Nation, Person, Settlement } from '../types';
import { LIMITS, nationName, warOf } from './civics';
import { ratesOf } from './economy';
import { closeKin, partnerOf } from './family';
import { kageStanding, kageTitle } from './kage';
import { OFFICE, supportersOf } from './office';
import { NINJA } from './ninja';

export const RISE = {
  /** 争某影：每名支持自己的本国主事加多少分。 */
  backer: 20,
  /** 现任多占的分，另加合法性除以 legitimacyDivisor。 */
  incumbent: 50,
  legitimacyDivisor: 200,
  /** 即位时合法性下降：固定一份，加每处定居点一份。 */
  accession: 2000,
  accessionEach: 400,
  cooldown: 12,
  /** 自立：名声、当地支持者、本国合法性要低于多少、新国开局合法性、休战月数。 */
  renown: 40,
  supporters: 5,
  legitimacy: 6000,
  newLegitimacy: 5000,
  truce: 24,
  /** 原国至少留下几处定居点。 */
  remain: 2,
  /** 买一份粮几文钱；卖粮的定居点至少留多少口粮。 */
  foodPrice: 1,
  foodKeep: 8,
} as const;

// ---------- 争某影 ----------

const officesIn = (sim: Sim, nation: Nation) => sim.w.offices.filter((office) => office.holder !== null && nation.members.includes(office.settlement));

/** 支持此人的本国主事。 */
export function backersOf(sim: Sim, nation: Nation, person: Person): Person[] {
  return officesIn(sim, nation)
    .filter((office) => office.holder !== person.id && office.holder !== nation.ruler)
    .map((office) => sim.person(office.holder!))
    .filter((other) => {
      const { trust, affection } = sim.relation(other.id, person.id);
      return trust + affection >= OFFICE.warmth;
    });
}

export const challengeScore = (sim: Sim, nation: Nation, person: Person): number =>
  kageStanding(sim, nation, person).score + RISE.backer * backersOf(sim, nation, person).length;

export const reigningScore = (sim: Sim, nation: Nation): number =>
  kageStanding(sim, nation, sim.person(nation.ruler!)).score + RISE.incumbent + Math.floor(nation.legitimacy / RISE.legitimacyDivisor);

export function challengeProblem(sim: Sim, person: Person, nation: Nation): string | null {
  if (nation.ruler === person.id) return 'ALREADY_RULER';
  if (nation.ruler === null) return 'KAGE_VACANT';
  if (!officesIn(sim, nation).some((office) => office.holder === person.id)) return 'KAGE_NO_OFFICE';
  if ((sim.w.bidCooldown[person.id] ?? -1) > sim.w.month) return 'OFFICE_COOLDOWN';
  if (person.ninja < NINJA.jonin) return 'KAGE_NEEDS_JONIN';
  if (!kageStanding(sim, nation, person).eligible) return 'KAGE_NOT_ELIGIBLE';
  return null;
}

/** 按眼下的评分挑战现任，结果不靠运气。落败的一方对胜者生出嫌隙。 */
export function challenge(sim: Sim, person: Person, nation: Nation): void {
  const ruler = sim.person(nation.ruler!);
  const won = challengeScore(sim, nation, person) > reigningScore(sim, nation);
  const [winner, loser] = won ? [person, ruler] : [ruler, person];
  sim.relate(loser.id, winner.id, { rivalry: 2500, trust: -500 });
  sim.w.bidCooldown[person.id] = sim.w.month + RISE.cooldown;
  const data = { title: kageTitle(sim, nation), nation: nation.name };
  if (!won) {
    sim.emit('kage_refused', [person.id, ruler.id], data, 3);
    return;
  }
  nation.ruler = person.id;
  nation.legitimacy = Math.max(0, nation.legitimacy - RISE.accession - RISE.accessionEach * nation.members.length);
  sim.emit('kage_taken', [person.id, ruler.id], data, 3);
  sim.fame(person, 60);
}

// ---------- 自立 ----------

export function independenceProblem(sim: Sim, person: Person, settlement: string): string | null {
  const nation = sim.nationOf(settlement);
  if (nation === undefined) return 'INVALID_VALUE';
  if (sim.age(person) < ADULT) return 'TOO_YOUNG';
  if (sim.w.offices.find((office) => office.settlement === settlement)?.holder !== person.id) return 'SPLIT_NOT_HEAD';
  if (sim.w.nations.some((item) => item.ruler === person.id)) return 'ALREADY_RULER';
  const { province } = sim.settlement(settlement);
  if (person.loc !== province) return 'NOT_HERE';
  if (nation.capital === settlement) return 'SPLIT_CAPITAL';
  if (nation.members.length - 1 < RISE.remain) return 'SPLIT_NATION_SMALL';
  if (person.clan === null || person.clan === nation.clan) return 'SPLIT_CLAN';
  if (sim.w.nations.length >= LIMITS.nations) return 'NATION_CAP';
  if (nation.lastSecession !== null && sim.w.month - nation.lastSecession < 24) return 'SPLIT_RECENT';
  if (warOf(sim, nation.id) !== undefined) return 'SPLIT_WAR';
  if (nation.legitimacy >= RISE.legitimacy) return 'SPLIT_LEGITIMACY';
  if (person.renown < RISE.renown) return 'OFFICE_RENOWN';
  if (supportersOf(sim, person, province).length < RISE.supporters) return 'OFFICE_SUPPORT';
  return null;
}

/** 国主与国主的父母、子女、手足、伴侣。 */
function household(sim: Sim, ruler: Person): Person[] {
  const partner = partnerOf(sim, ruler.id);
  return sim.living.filter((other) => other.id === ruler.id || other.id === partner || closeKin(sim, ruler, other));
}

export function declareIndependence(sim: Sim, person: Person, settlement: string): void {
  const from = sim.nationOf(settlement)!;
  const ruler = from.ruler === null ? null : sim.person(from.ruler);
  from.members = from.members.filter((id) => id !== settlement);
  from.lastSecession = sim.w.month;
  const created: Nation = {
    id: sim.nextId('n'), name: nationName(sim, sim.settlement(settlement).name), capital: settlement, members: [settlement], clan: person.clan!,
    legitimacy: RISE.newLegitimacy, ruler: person.id, vacant: 0, founded: sim.w.month, lastSecession: null,
  };
  sim.w.nations.push(created);
  const [a, b] = [created.id, from.id].sort();
  sim.w.truces.push({ a, b, until: sim.w.month + RISE.truce });
  if (ruler !== null) {
    for (const other of household(sim, ruler)) if (other.id !== person.id) sim.relate(other.id, person.id, { rivalry: 3000, trust: -1500 });
  }
  sim.emit('nation_formed', [person.id], { name: created.name, from: from.name, settlement }, 3);
  sim.emit('kage_named', [person.id], { title: kageTitle(sim, created), nation: created.name }, 3);
  sim.fame(person, 60);
}

// ---------- 自掏腰包建村 ----------

export interface Funding { coins: number; food: number; seller: Settlement | null; cost: number }

/** 库房缺的钱由本人补，缺的粮向本国存粮最多处买。补不上返回 null。 */
export function villageFunding(sim: Sim, parent: Settlement, person: Person): Funding | null {
  const rules = sim.c.rules;
  const coins = Math.max(0, rules.villageCostCoins - parent.stock.coins);
  const food = Math.max(0, rules.villageCostFood - parent.stock.food);
  let seller: Settlement | null = null;
  if (food > 0) {
    const members = sim.nationOf(parent.id)?.members ?? [];
    seller = members.filter((id) => id !== parent.id).map((id) => sim.settlement(id))
      .filter((item) => item.stock.food - food >= Math.max(RISE.foodKeep, ratesOf(sim, item.id).foodUsed))
      .sort((a, b) => b.stock.food - a.stock.food || (a.id < b.id ? -1 : 1))[0] ?? null;
    if (seller === null) return null;
  }
  const cost = coins + food * RISE.foodPrice;
  return cost <= person.coins ? { coins, food, seller, cost } : null;
}

export function payShortfall(sim: Sim, parent: Settlement, person: Person): void {
  const funding = villageFunding(sim, parent, person)!;
  person.coins -= funding.cost;
  parent.stock.coins += funding.coins;
  if (funding.seller !== null) {
    funding.seller.stock.food -= funding.food;
    funding.seller.stock.coins += funding.food * RISE.foodPrice;
    parent.stock.food += funding.food;
  }
}
