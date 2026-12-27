/** 自立新家族。新家族记在世界里，读内容时和自带的家族一样看得到。见 docs/CLAN.md。 */
import type { ClanState, Person } from '../types';
import { ADULT, present, type Sim } from '../sim';
import { unseat } from './clan';
import { childrenOf, partnerOf } from './family';

export const HOUSE = {
  age: 300,
  renown: 50,
  /** 安家的本钱，全数进新家的族库。 */
  cost: 40,
  followers: 2,
  most: 6,
  /** 外人信得过到这个数才肯跟。 */
  trust: 2000,
  /** 一个世界里最多自立几家；旁人只占其中两家。 */
  limit: 3,
  npcLimit: 2,
  npcRenown: 80,
  npcBP: 2000,
} as const;

export const founded = (sim: Sim): ClanState[] => sim.w.clans.filter((item) => item.house !== undefined);

/** 肯跟着另立门户的人：没有家族的伴侣、子女，和同处一地信得过的人。 */
export function retainers(sim: Sim, founder: Person): Person[] {
  const partner = partnerOf(sim, founder.id);
  const kin = new Set([...(partner === null ? [] : [partner]), ...childrenOf(sim, founder.id).map((child) => child.id)]);
  const free = sim.living.filter((person) => person.id !== founder.id && person.clan === null && person.captive === null
    && !sim.w.rogues.some((item) => item.person === person.id) && !(sim.isPlayer(person)));
  const family = free.filter((person) => kin.has(person.id));
  const others = free.filter((person) => !kin.has(person.id) && present(person) && person.loc === founder.loc && sim.age(person) >= ADULT
    && sim.relation(person.id, founder.id).trust >= HOUSE.trust)
    .sort((a, b) => sim.relation(b.id, founder.id).trust - sim.relation(a.id, founder.id).trust || a.id - b.id);
  return [...family, ...others].slice(0, HOUSE.most);
}

/** 能立为家传秘术的招：自己会、要下功夫、不是别家秘传。 */
export const heirlooms = (sim: Sim, founder: Person): string[] =>
  sim.c.techniques.filter((item) => item.clan === null && item.minXp > 0 && founder.techniques.includes(item.id)).map((item) => item.id);

export function houseProblem(sim: Sim, actor: Person, technique: string): string | null {
  if (actor.clan !== null) return 'CLAN_HAS_HOUSE';
  if (sim.age(actor) < HOUSE.age) return 'TOO_YOUNG';
  if (sim.w.rogues.some((item) => item.person === actor.id)) return 'WANTED_HERE';
  if (founded(sim).length >= HOUSE.limit) return 'HOUSE_FULL';
  if (actor.renown < HOUSE.renown) return 'HOUSE_UNKNOWN';
  if (actor.coins < HOUSE.cost) return 'INSUFFICIENT_COINS';
  if (!present(actor) || sim.mainSettlement(actor.loc) === undefined) return 'BRANCH_NO_TOWN';
  if (!heirlooms(sim, actor).includes(technique)) return 'HOUSE_NO_ART';
  return retainers(sim, actor).length < HOUSE.followers ? 'HOUSE_FOLLOWERS' : null;
}

export function foundHouse(sim: Sim, founder: Person, technique: string): string {
  const followers = retainers(sim, founder);
  const names = new Set(sim.c.clans.map((item) => item.name));
  let name = `${founder.surname}氏`;
  while (names.has(name)) name = `新${name}`;
  const id = sim.nextId('fc');
  const guest = sim.w.guests?.find((item) => item.person === founder.id)?.clan;
  if (guest !== undefined) unseat(sim.w.clans.find((item) => item.id === guest)!, founder.id);
  const gone = new Set([founder.id, ...followers.map((person) => person.id)]);
  if (sim.w.guests !== undefined) sim.w.guests = sim.w.guests.filter((item) => !gone.has(item.person));
  founder.coins -= HOUSE.cost;
  sim.w.clans.push({
    id, leader: founder.id, vacant: 0, calm: 0, elders: [], purse: { coins: HOUSE.cost }, industries: [],
    house: { name, surname: founder.surname, home: sim.mainSettlement(founder.loc)!.id, bloodline: founder.bloodline ?? '', technique, founded: sim.w.month },
  });
  sim.refresh();
  for (const person of [founder, ...followers]) {
    person.clan = id;
    person.branch = null;
    if (person.id !== founder.id) sim.relate(person.id, founder.id, { trust: 500, obligation: 500 });
  }
  sim.emit('clan_founded', [founder.id], { clan: id, count: followers.length + 1 }, 3);
  return id;
}

/** 每年看一次：有名望、没有家族的旁人偶尔自立门户。 */
export function npcHouses(sim: Sim): void {
  if (founded(sim).length >= HOUSE.npcLimit) return;
  for (const person of sim.living) {
    if (sim.isPlayer(person) || person.clan !== null || person.renown < HOUSE.npcRenown) continue;
    const art = heirlooms(sim, person).at(-1);
    if (art === undefined || houseProblem(sim, person, art) !== null || !sim.chance('house', HOUSE.npcBP)) continue;
    foundHouse(sim, person, art);
    return;
  }
}
