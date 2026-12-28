import { idle, present, type Sim } from '../sim';
import { COMBAT_SKILLS, type Beast, type Gang, type Person } from '../types';
import { beastName, drive, fightBeast, hasSeal, holdings, huntOdds, knowsSeal, mayHost, SEAL_ART, seal, sealByNation, sealHost, TAILED } from './tailed';
import { move } from './treasury';
import { aimOf, freeToAct, gangOf, gangsOf, muster, underground } from './underground';

/** 地下组织猎尾兽：地下组织第三期，也是尾兽第二期。见 docs/UNDERGROUND.md。随机只用 underground 一条流。 */
export const HUNT = {
  /** 每月每个够格的组织起意的可能（万分比），起意后多久不成就算了，办过一次隔多久。 */
  planBP: 300, window: 12, rest: 36,
  /** 起意要几个人、几成把握（万分比）。 */
  members: 3, odds: 2500, party: 4,
  /** 从黑市弄锁灵印残卷的价钱，公账出。 */
  scroll: 40,
  /** 受控角色在队里时，头目等几个月让人赶到。 */
  wait: 3,
  /** 卖价：底价加每条尾巴，国库至多拿出一半；出不到最低价的不算。 */
  price: 40, perTail: 15, floor: 30,
  /** 一国手里不到这么多头才肯买。比某影自己派人收服的上限多一头。 */
  hold: 3,
  offerMonths: 3,
} as const;

const craft = (person: Person): number => Math.max(...COMBAT_SKILLS.map((skill) => person.skills[skill]));
const byCraft = (a: Person, b: Person): number => craft(b) - craft(a) || a.id - b.id;
const beastOf = (sim: Sim, id: number): Beast | undefined => sim.w.beasts?.find((item) => item.id === id);
export const isWild = (beast: Beast | undefined): beast is Beast & { province: string } => beast !== undefined && beast.host === null && beast.province !== null;

/** 能随队动手的同伙（不含受控角色）。会锁灵印的排在前头。 */
function hands(sim: Sim, gang: Gang, province: string | null, count: number): Person[] {
  const able = gang.members.map((id) => sim.person(id)).filter((person) => !sim.isPlayer(person) && (province === null ? person.died === null && person.captive === null : person.loc === province && freeToAct(sim, person)));
  return able.sort((a, b) => Number(knowsSeal(b)) - Number(knowsSeal(a)) || byCraft(a, b)).slice(0, count);
}

const scrollReady = (gang: Gang, party: readonly Person[]): boolean => party.some(knowsSeal) || gang.coins >= HUNT.scroll;

/** 队里没人会锁灵印时，公账出钱从黑市弄一份残卷，让本事最好的人学。钱进老巢的镇库。 */
function learn(sim: Sim, gang: Gang, party: readonly Person[]): void {
  if (party.some(knowsSeal)) return;
  const pupil = [...party].sort(byCraft)[0];
  move(gang, (sim.mainSettlement(gang.base) ?? sim.w.settlements[0]).stock, HUNT.scroll);
  pupil.techniques.push(SEAL_ART);
  sim.emit('technique_learned', [pupil.id], { technique: SEAL_ART, from: null }, sim.isPlayer(pupil) ? 3 : 1);
}

export const beastPrice = (beast: Beast, coins: number): number => Math.min(Math.floor(coins / 2), HUNT.price + HUNT.perTail * beast.id);

/** 出价最高、手里还容得下、有人可封的国家。 */
function topBidder(sim: Sim, beast: Beast, skip: string | null): { nation: string; price: number } | undefined {
  return sim.w.nations
    .filter((nation) => nation.id !== skip && nation.ruler !== null && holdings(sim, nation.id).length < HUNT.hold && sealHost(sim, nation.id, null) !== undefined)
    .map((nation) => ({ nation: nation.id, price: beastPrice(beast, nation.purse.coins) }))
    .filter((bid) => bid.price >= HUNT.floor)
    .sort((a, b) => b.price - a.price || (a.nation < b.nation ? -1 : 1))[0];
}

function pay(sim: Sim, gang: Gang, beast: Beast, nationId: string, price: number): void {
  const nation = sim.w.nations.find((item) => item.id === nationId)!;
  move(nation.purse, gang, price);
  sim.emit('gang_beast_sold', [gang.leader], { name: gang.name, beast: beastName(beast.id), nation: nation.name, price }, 3);
  sealByNation(sim, beast, nation.id, null);
}

/** 卖掉。出价最高的是受控角色执掌的国家时，先押着等答复。没人买就放它走。 */
function sell(sim: Sim, gang: Gang, beast: Beast, skip: string | null = null): void {
  const under = underground(sim);
  const bid = topBidder(sim, beast, skip);
  if (bid === undefined) {
    beast.province = sim.mainSettlement(gang.base)?.province ?? gang.base;
    delete beast.back;
    drive(sim, beast);
    sim.emit('gang_beast_freed', [gang.leader], { name: gang.name, beast: beastName(beast.id) }, 2);
    return;
  }
  const ruler = sim.w.nations.find((item) => item.id === bid.nation)!.ruler;
  if (ruler !== null && ruler === sim.w.player.id && under.sale === undefined) {
    beast.province = null;
    beast.back = sim.w.month + HUNT.offerMonths + 2;
    under.sale = { beast: beast.id, gang: gang.id, nation: bid.nation, price: bid.price, expires: sim.w.month + HUNT.offerMonths };
    sim.emit('gang_beast_offer', [ruler, gang.leader], { name: gang.name, beast: beastName(beast.id), price: bid.price }, 3);
    return;
  }
  pay(sim, gang, beast, bid.nation, bid.price);
}

/** 打一场。赢了按 keep 封给自己人，或者卖掉。 */
function assault(sim: Sim, gang: Gang, beast: Beast, party: readonly Person[], keep: number | null, power: (person: Person) => number): void {
  muster(party);
  learn(sim, gang, party);
  delete gang.hunt;
  gang.huntAfter = sim.w.month + HUNT.rest;
  if (!fightBeast(sim, beast, party, power)) return;
  const host = keep === null ? undefined : sim.person(keep);
  if (host !== undefined && mayHost(sim, host)) seal(sim, beast, host, 'hunt');
  else sell(sim, gang, beast);
}

/** 旁人当头目时：野心大的留给自己人做人柱力，其余卖掉。受控角色不会被不声不响地封进去。 */
function keeper(sim: Sim, gang: Gang, party: readonly Person[]): number | null {
  if (aimOf(sim, gang) !== 'ambition') return null;
  const fit = party.filter((person) => !sim.isPlayer(person) && mayHost(sim, person));
  return (fit.find((person) => person.id === gang.leader) ?? fit.sort(byCraft)[0])?.id ?? null;
}

function plan(sim: Sim, gang: Gang, power: (person: Person) => number): void {
  if (gang.leader === sim.w.player.id || gang.members.length < HUNT.members || sim.w.month < (gang.huntAfter ?? 0)) return;
  const aim = aimOf(sim, gang);
  if (aim !== 'money' && aim !== 'ambition') return;
  // 同一时间只有一伙在猎。
  if (gangsOf(sim).some((item) => item.hunt !== undefined) || !sim.chance('underground', HUNT.planBP)) return;
  const party = hands(sim, gang, null, HUNT.party);
  if (!scrollReady(gang, party)) return;
  const beast = sim.w.beasts!.filter((item) => isWild(item) && huntOdds(item, party, power) >= HUNT.odds)[0];
  if (!isWild(beast)) return;
  gang.hunt = { beast: beast.id, since: sim.w.month };
  gang.base = beast.province;
  sim.emit('gang_hunt', [gang.leader], { name: gang.name, beast: beastName(beast.id), province: beast.province }, gang.members.includes(sim.w.player.id ?? -1) ? 3 : 2);
}

function pursue(sim: Sim, gang: Gang, power: (person: Person) => number): void {
  const hunt = gang.hunt!;
  const beast = beastOf(sim, hunt.beast);
  if (!isWild(beast) || sim.w.month - hunt.since >= HUNT.window) {
    delete gang.hunt;
    gang.huntAfter = sim.w.month + HUNT.rest;
    return;
  }
  gang.base = beast.province;
  // 受控角色在队里时等一等；头目是受控角色时由本人下手。
  if (gang.leader === sim.w.player.id || (gang.members.includes(sim.w.player.id ?? -1) && sim.w.month - hunt.since < HUNT.wait)) return;
  const party = hands(sim, gang, beast.province, HUNT.party);
  if (party.length < 2 || !scrollReady(gang, party)) return;
  assault(sim, gang, beast, party, keeper(sim, gang, party), power);
}

function settle(sim: Sim): void {
  const under = underground(sim);
  const sale = under.sale;
  if (sale === undefined) return;
  const gang = under.gangs.find((item) => item.id === sale.gang);
  const beast = beastOf(sim, sale.beast)!;
  const ruler = sim.w.nations.find((item) => item.id === sale.nation)?.ruler;
  if (gang !== undefined && ruler === sim.w.player.id && sim.w.month <= sale.expires) return;
  delete under.sale;
  if (gang === undefined) beast.back = sim.w.month;
  else sell(sim, gang, beast, sale.nation);
}

export function beastHuntMonth(sim: Sim, power: (person: Person) => number): void {
  if (sim.w.beasts === undefined || !hasSeal(sim)) return;
  settle(sim);
  for (const gang of [...underground(sim).gangs]) {
    if (!underground(sim).gangs.includes(gang)) continue;
    if (gang.hunt === undefined) plan(sim, gang, power);
    else pursue(sim, gang, power);
  }
}

// ---------- 受控角色 ----------

/** 受控角色动手时的队伍：本人加身边的同伙。 */
export const huntParty = (sim: Sim, gang: Gang, actor: Person): Person[] => [actor, ...hands(sim, gang, actor.loc, HUNT.party - 1)];

/** keep 是要封给谁，null 表示卖掉。只有头目能挑；手下随队时照头目的性子办。 */
export function gangHuntProblem(sim: Sim, actor: Person, id: number, keep: number | null): string | null {
  const gang = gangOf(sim, actor.id);
  if (gang === undefined) return 'GANG_NOT_MEMBER';
  const head = gang.leader === actor.id;
  if (!head && gang.hunt?.beast !== id) return 'GANG_NOT_HEAD';
  const beast = beastOf(sim, id);
  if (!hasSeal(sim) || !isWild(beast) || beast.province !== actor.loc) return 'BEAST_GONE';
  if (sim.age(actor) < TAILED.hostAge) return 'TOO_YOUNG';
  if (!present(actor) || !idle(actor)) return 'CHARACTER_BUSY';
  if (actor.vitality < 500) return 'TOO_WEAK';
  if (actor.energy < TAILED.huntEnergy) return 'INSUFFICIENT_ENERGY';
  if (sim.acted(`hunt:${actor.id}`)) return 'ALREADY_ACTED';
  const party = huntParty(sim, gang, actor);
  if (party.length < 2) return 'GANG_NO_HANDS';
  if (!scrollReady(gang, party)) return 'NO_SEALER';
  if (head && keep !== null) {
    const host = party.find((person) => person.id === keep);
    if (host === undefined || !mayHost(sim, host)) return 'HOST_UNFIT';
  }
  return null;
}

export function gangHunt(sim: Sim, actor: Person, id: number, keep: number | null, power: (person: Person) => number): void {
  const gang = gangOf(sim, actor.id)!;
  const party = huntParty(sim, gang, actor);
  actor.energy -= TAILED.huntEnergy;
  sim.markActed(`hunt:${actor.id}`);
  assault(sim, gang, beastOf(sim, id)!, party, gang.leader === actor.id ? keep : keeper(sim, gang, party), power);
}

export function buyBeastProblem(sim: Sim, actor: Person, accept: boolean): string | null {
  const sale = sim.w.underground?.sale;
  if (sale === undefined) return 'NOTHING_TO_CHANGE';
  const nation = sim.w.nations.find((item) => item.id === sale.nation);
  if (nation?.ruler !== actor.id) return 'GANG_NOT_KAGE';
  return accept && nation.purse.coins < sale.price ? 'INSUFFICIENT_COINS' : null;
}

export function buyBeast(sim: Sim, _actor: Person, accept: boolean): void {
  const under = underground(sim);
  const sale = under.sale!;
  const gang = under.gangs.find((item) => item.id === sale.gang);
  const beast = beastOf(sim, sale.beast)!;
  delete under.sale;
  if (gang === undefined) beast.back = sim.w.month;
  else if (accept) pay(sim, gang, beast, sale.nation, sale.price);
  else sell(sim, gang, beast, sale.nation);
}

/** 界面上估把握用。 */
export const gangOdds = (sim: Sim, beast: Beast, gang: Gang, actor: Person, power: (person: Person) => number): number => huntOdds(beast, huntParty(sim, gang, actor), power);
