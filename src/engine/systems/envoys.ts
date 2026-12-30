/** 使节与和谈、和约与毁约。见 docs/PEACE.md。随机只用 envoy 这一条流。 */
import { fiveMap } from '../realm';
import { masteryBP, present, type Sim } from '../sim';
import { COMBAT_SKILLS, type Nation, type Parley, type PeaceTerms, type Person, type Truce, type War, type World } from '../types';
import { byText, clamp } from '../util';
import { addInjury, releaseCaptive } from './health';
import { caseOf, free } from './espionage';
import { adjacent, endWar, frontline, nationById, nationPair, strength, truceOf, warOf } from './civics';
import { escortOdds, fit, homeOf } from './duty';
import { sway } from './customs';
import { move } from './treasury';
import { allyOf } from './alliances';
import { freeVassal, isSmall, overlordOf, submit } from './vassal';

export const PEACE = {
  /** 各项条件在谈判桌上的分量；赔款一文算一分。 */
  town: 45,
  vassal: 70,
  year: 2,
  /** 出让的一方肯多给几分，索取的一方肯少要几分。 */
  give: 10,
  take: 30,
  coins: 30,
  years: 5,
  /** 电脑国主战后几个月才肯议和，每月议一次的机会。 */
  months: 3,
  talkBP: 800,
  offerBP: 1500,
  missionBP: 2000,
  /** 担得起使节的名声或行政学问；护送要的战力。 */
  envoyRenown: 100,
  envoyWits: 200,
  escortSkill: 100,
  ambushBP: 3500,
  renown: { envoy: 30, escort: 25 },
  energy: 100,
  /** 毁约：本国合法性、国主名声，和各国记多少个月。 */
  breakLegitimacy: -800,
  breakRenown: -100,
  distrustMonths: 60,
  distrust: 20,
  betrayBP: 30,
  betrayAmbition: 7500,
} as const;

const rulers = (...nations: Nation[]): number[] => nations.map((item) => item.ruler).filter((id): id is number => id !== null);
const might = (sim: Sim, nation: Nation): number => strength(sim, nation, false, false);
const played = (sim: Sim, nation: Nation): boolean => nation.ruler !== null && nation.ruler === sim.w.player.id;
export const foeOf = (sim: Sim, war: War, nation: string): Nation => nationById(sim, war.aggressor === nation ? war.defender : war.aggressor);
export const distrusted = (sim: Sim, nation: string): boolean => (sim.w.distrust ?? []).some((item) => item.nation === nation && item.until > sim.w.month);

/** nation 在这场仗里占多大上风，-100 到 100：战局、战意、兵力和存粮。 */
export function edge(sim: Sim, war: War, nation: Nation): number {
  const foe = foeOf(sim, war, nation.id);
  const side = war.aggressor === nation.id ? 0 : 1;
  const morale = war.morale ?? [100, 100];
  const [mine, theirs] = [might(sim, nation), might(sim, foe)];
  const hungry = (item: Nation): number => (sim.settlement(item.capital).short ? 20 : 0);
  return clamp(15 * (side === 0 ? war.score : -war.score) + Math.trunc((morale[side] - morale[1 - side]) / 2)
    + Math.trunc((40 * (mine - theirs)) / Math.max(mine, theirs)) + hungry(foe) - hungry(nation), -100, 100);
}

export const cost = (terms: PeaceTerms): number =>
  terms.coins + (terms.town ? PEACE.town : 0) + (terms.vassal ? PEACE.vassal : 0) + PEACE.year * (terms.years - 1);

/** 这几项条件在眼下这场仗里谈不谈得出口；不论对方肯不肯。 */
export function termsProblem(sim: Sim, war: War, terms: PeaceTerms): string | null {
  if (terms.payer !== war.aggressor && terms.payer !== war.defender) return 'PEACE_TERMS';
  if (!Number.isInteger(terms.coins) || terms.coins < 0 || terms.coins > PEACE.coins || !Number.isInteger(terms.years) || terms.years < 1 || terms.years > PEACE.years) return 'PEACE_TERMS';
  const payer = nationById(sim, terms.payer);
  const taker = foeOf(sim, war, payer.id);
  if (payer.ruler === null || taker.ruler === null) return 'ALLIANCE_NO_RULER';
  if (terms.coins > payer.purse.coins + sim.settlement(payer.capital).stock.coins) return 'PEACE_NO_COINS';
  if (terms.town && payer.members.length < 2) return 'PEACE_NO_TOWN';
  if (terms.vassal && !(fiveMap(sim.w) && isSmall(payer) && !isSmall(taker) && payer.overlord === undefined && taker.overlord === undefined && adjacent(sim, payer, taker))) return 'PEACE_NO_VASSAL';
  return null;
}

/** 两国国主的私交，和谁毁过约，折成分数。 */
function regard(sim: Sim, from: Nation, to: Nation): number {
  const liking = from.ruler === null || to.ruler === null ? 0 : Math.trunc(sim.relation(from.ruler, to.ruler).affection / 1000);
  return liking - (distrusted(sim, to.id) ? PEACE.distrust : 0);
}

/** nation 肯不肯按这些条件停战。sway 是使节替对面说话添的分。 */
export function accepts(sim: Sim, war: War, nation: Nation, terms: PeaceTerms, plea = 0): boolean {
  const mine = edge(sim, war, nation) - regard(sim, nation, foeOf(sim, war, nation.id)) - plea;
  return terms.payer === nation.id ? cost(terms) <= -mine + PEACE.give : cost(terms) >= mine - PEACE.take;
}

/** 处在上风的一方开得出的最重条件。 */
export function bestTerms(sim: Sim, war: War, taker: Nation): PeaceTerms {
  const payer = foeOf(sim, war, taker.id);
  let room = Math.max(0, edge(sim, war, taker) + PEACE.give - 5);
  const terms: PeaceTerms = { payer: payer.id, coins: 0, town: false, vassal: false, captives: true, years: 3 };
  room -= PEACE.year * 2;
  const can = (more: Partial<PeaceTerms>): boolean => termsProblem(sim, war, { ...terms, ...more }) === null;
  if (room >= PEACE.vassal && can({ vassal: true })) { terms.vassal = true; room -= PEACE.vassal; }
  if (room >= PEACE.town && can({ town: true })) { terms.town = true; room -= PEACE.town; }
  terms.coins = clamp(room, 0, Math.min(PEACE.coins, payer.purse.coins + sim.settlement(payer.capital).stock.coins));
  return terms;
}

/** 签约：停战，照条件交割。 */
export function makePeace(sim: Sim, war: War, terms: PeaceTerms): void {
  const payer = nationById(sim, terms.payer);
  const taker = foeOf(sim, war, payer.id);
  const paid = move(payer.purse, taker.purse, terms.coins);
  move(sim.settlement(payer.capital).stock, taker.purse, terms.coins - paid);
  const prize = terms.town ? frontline(sim, payer).id : null;
  sim.emit('peace_signed', rulers(taker, payer), { from: payer.name, to: taker.name, coins: terms.coins, settlement: prize, vassal: terms.vassal, captives: terms.captives, years: terms.years }, 3);
  endWar(sim, war, 'treaty');
  // 罢兵时记下的休战换成和约定的年数。
  const [a, b] = nationPair(payer.id, taker.id);
  sim.w.truces = [...sim.w.truces.filter((item) => item.a !== a || item.b !== b), { a, b, until: sim.w.month + terms.years * 12, treaty: true }];
  if (terms.captives) {
    for (const person of sim.living) {
      // 服刑的叛忍不是俘虏，和约管不着。
      if (person.captive === null || sim.w.rogues.some((item) => item.person === person.id && item.jailed !== undefined)) continue;
      const spy = caseOf(sim.w, person.id);
      const holder = spy?.nation ?? sim.person(person.captive.by).nation;
      if (!((person.nation === payer.id && holder === taker.id) || (person.nation === taker.id && holder === payer.id))) continue;
      if (spy === undefined) releaseCaptive(sim, person, 'truce');
      else free(sim, spy, 'truce');
    }
  }
  if (prize !== null) {
    payer.members = payer.members.filter((id) => id !== prize);
    taker.members.push(prize);
    sim.emit('settlement_taken', [], { settlement: prize, from: payer.name, to: taker.name }, 3);
    sway(sim, payer, 'contracts', 'levy', 'defeat');
  }
  if (terms.vassal) submit(sim, taker, payer);
}

/** 两国之间还在期内的和约；和约就是议和定下的那段休战。 */
export function treatyOf(sim: Sim, a: string, b: string): Truce | undefined {
  const truce = truceOf(sim, a, b);
  return truce?.treaty === true ? truce : undefined;
}

const bound = (a: Nation, b: Nation): boolean => a.overlord === b.id || b.overlord === a.id;
export function tearProblem(sim: Sim, by: Nation, target: string): string | null {
  if (treatyOf(sim, by.id, target) === undefined) return 'NO_TREATY';
  if (allyOf(sim, by.id)?.id === target) return 'WAR_ALLIED';
  return bound(by, nationById(sim, target)) ? 'TREATY_VASSAL' : null;
}

/** 一国失信：各国都记着。 */
export function mistrust(sim: Sim, by: Nation): void {
  sim.w.distrust = [...(sim.w.distrust ?? []).filter((item) => item.nation !== by.id), { nation: by.id, until: sim.w.month + PEACE.distrustMonths }];
  if (by.ruler !== null) sim.fame(sim.person(by.ruler), PEACE.breakRenown);
}

/** 撕毁和约：停战作废，失人心、伤名声。 */
export function tearTreaty(sim: Sim, by: Nation, other: Nation): void {
  sim.w.truces.splice(sim.w.truces.indexOf(treatyOf(sim, by.id, other.id)!), 1);
  by.legitimacy = clamp(by.legitimacy + PEACE.breakLegitimacy, 0, 10000);
  mistrust(sim, by);
  if (by.ruler !== null && other.ruler !== null) sim.relate(other.ruler, by.ruler, { affection: -2000, trust: -3000 });
  sim.emit('treaty_torn', rulers(by, other), { from: by.name, to: other.name }, 3);
}

/** 附庸自己离开宗主。和约还在期内就算毁约。 */
export function leaveLord(sim: Sim, small: Nation): void {
  const lord = overlordOf(sim, small)!;
  freeVassal(sim, small, 'broke');
  if (treatyOf(sim, small.id, lord.id) !== undefined) tearTreaty(sim, small, lord);
}

/** 每月电脑国家之间议和、到期与毁约。 */
export function peaceMonth(sim: Sim): void {
  const { w } = sim;
  for (const war of [...w.wars]) {
    if (w.month - war.declared < PEACE.months || !w.wars.includes(war)) continue;
    const sides = [nationById(sim, war.aggressor), nationById(sim, war.defender)];
    if (sides.some((nation) => nation.ruler === null || played(sim, nation))) continue;
    const taker = edge(sim, war, sides[0]) >= 0 ? sides[0] : sides[1];
    if (edge(sim, war, taker) < 30 || !sim.chance('envoy', PEACE.talkBP)) continue;
    const terms = bestTerms(sim, war, taker);
    if (sides.every((nation) => accepts(sim, war, nation, terms))) makePeace(sim, war, terms);
  }
  for (const treaty of w.truces.filter((item) => item.treaty === true)) {
    const both = [nationById(sim, treaty.a), nationById(sim, treaty.b)];
    const traitor = both.find((nation, index) => nation.ruler !== null && !played(sim, nation) && warOf(sim, nation.id) === undefined && tearProblem(sim, nation, both[1 - index].id) === null
      && sim.person(nation.ruler).temper.ambition >= PEACE.betrayAmbition && might(sim, nation) >= 2 * might(sim, both[1 - index]));
    if (traitor !== undefined && sim.chance('envoy', PEACE.betrayBP)) tearTreaty(sim, traitor, both.find((item) => item !== traitor)!);
  }
  if (w.distrust !== undefined) w.distrust = w.distrust.filter((item) => item.until > w.month);
}

/** 只认本月收到、双方确实在打的那一仗。读档与答复共用。 */
export function parleyWar(world: World, item: NonNullable<Parley['offer']>): War | undefined {
  if (item.expires !== world.month + 1) return undefined;
  const war = world.wars.find((entry) => entry.id === item.war);
  if (war === undefined) return undefined;
  const sides = [war.aggressor, war.defender];
  return sides.includes(item.nation) && sides.includes(item.terms.payer) ? war : undefined;
}

function canReceive(sim: Sim, ruler: Person, own: Nation): boolean {
  return present(ruler) && homeOf(sim, ruler) === own;
}

/** 敌国递来、等受控角色这位某影答复的条件。仗没了、人换了或被俘就作废。 */
export function liveOffer(sim: Sim): { offer: NonNullable<Parley['offer']>; war: War; own: Nation; from: Nation } | null {
  const offer = sim.w.parley?.offer;
  if (offer === undefined) return null;
  const war = parleyWar(sim.w, offer);
  const own = sim.w.nations.find((item) => item.ruler !== null && item.ruler === sim.w.player.id && item.id === offer.nation);
  return war === undefined || own === undefined || !canReceive(sim, sim.person(own.ruler!), own) || termsProblem(sim, war, offer.terms) !== null ? null : { offer, war, own, from: foeOf(sim, war, own.id) };
}

/** 受控角色身在自己的国家时，是哪一国。潜入别国的人不替那一国办差。 */
function serving(sim: Sim, person: Person): Nation | undefined {
  const home = homeOf(sim, person);
  return home?.id === person.nation ? home : undefined;
}

/** 本国派给受控角色的差事：出使或护送。人不在本国了、仗没了、条件兑现不了就作废。 */
export function liveMission(sim: Sim): { mission: NonNullable<Parley['mission']>; war: War; person: Person; own: Nation; foe: Nation } | null {
  const mission = sim.w.parley?.mission;
  if (mission === undefined || mission.person !== sim.w.player.id) return null;
  const war = parleyWar(sim.w, mission);
  const person = sim.person(mission.person);
  if (war === undefined || person.died !== null || person.captive !== null) return null;
  const own = serving(sim, person);
  if (own?.id !== mission.nation || termsProblem(sim, war, mission.terms) !== null || !accepts(sim, war, own, mission.terms)) return null;
  return { mission, war, person, own, foe: foeOf(sim, war, own.id) };
}

/** 使节凭名声和口才能多争几分。 */
export const eloquence = (person: Person): number =>
  Math.min(25, Math.floor(person.renown / 50) + Math.floor(Math.max(person.skills.administration, person.skills.scholarship) / 100));
export const canSpeak = (person: Person): boolean =>
  person.renown >= PEACE.envoyRenown || Math.max(person.skills.administration, person.skills.scholarship) >= PEACE.envoyWits;
const canGuard = (person: Person): boolean => Math.max(...COMBAT_SKILLS.map((skill) => person.skills[skill])) >= PEACE.escortSkill;
/** 路上遇袭时脱身的把握。 */
export const passOdds = (person: Person, role: 'envoy' | 'escort'): number =>
  role === 'escort' ? escortOdds(person) : clamp(5000 + Math.floor(masteryBP(Math.max(...COMBAT_SKILLS.map((skill) => person.skills[skill]))) / 4), 3000, 9000);

/** 答复差事。去的话当场办完：路上可能遇袭，到了就谈。 */
export function answerMission(sim: Sim, choice: 'go' | 'decline'): void {
  const { mission, war, person, foe } = liveMission(sim)!;
  delete sim.w.parley!.mission;
  const { role, terms } = mission;
  if (choice === 'decline') return void sim.emit('peace_mission', [person.id], { role, outcome: 'declined', to: foe.name }, 1);
  person.energy -= PEACE.energy;
  const ambushed = sim.chance('envoy', PEACE.ambushBP);
  if (ambushed && !sim.chance('envoy', passOdds(person, role))) {
    sim.hurt(person, 150);
    addInjury(sim, person, { area: sim.pick('envoy', ['head', 'torso', 'arm', 'leg'] as const), level: 1, months: 2 });
    return void sim.emit('peace_mission', [person.id], { role, outcome: 'ambushed', to: foe.name }, 3);
  }
  const ok = accepts(sim, war, foe, terms, role === 'envoy' ? eloquence(person) : 0);
  if (ok) sim.fame(person, PEACE.renown[role]);
  sim.emit('peace_mission', [person.id], { role, outcome: ok ? 'agreed' : 'refused', ambushed, to: foe.name }, 3);
  if (ok) makePeace(sim, war, terms);
}

export function answerPeaceOffer(sim: Sim, accept: boolean): void {
  const live = liveOffer(sim)!;
  delete sim.w.parley!.offer;
  if (!accept) return void sim.emit('peace_refused', rulers(live.own, live.from), { from: live.own.name, to: live.from.name }, 2);
  makePeace(sim, live.war, live.offer.terms);
}

/** 过期的作废；向受控角色递条件、派差事。 */
export function parleyMonth(sim: Sim): void {
  const { w } = sim;
  if (w.parley?.offer !== undefined && liveOffer(sim) === null) delete w.parley.offer;
  if (w.parley?.mission !== undefined && liveMission(sim) === null) delete w.parley.mission;
  if (w.player.id === null) return;
  const person = sim.person(w.player.id);
  for (const war of [...w.wars].sort((a, b) => a.declared - b.declared || byText(a.id, b.id))) {
    if (w.month - war.declared < 2) continue;
    const sides = [nationById(sim, war.aggressor), nationById(sim, war.defender)];
    const own = sides.find((nation) => played(sim, nation));
    if (own !== undefined) {
      const foe = foeOf(sim, war, own.id);
      if (foe.ruler === null || !canReceive(sim, person, own) || w.parley?.offer !== undefined || !sim.chance('envoy', PEACE.offerBP)) continue;
      // 占上风就开价，落下风就出价，相持便各自罢兵。
      const lead = edge(sim, war, foe);
      const terms = lead >= 15 ? bestTerms(sim, war, foe) : lead <= -15 ? bestTerms(sim, war, own) : { payer: foe.id, coins: 0, town: false, vassal: false, captives: true, years: 2 };
      if (!accepts(sim, war, foe, terms)) continue;
      w.parley = { ...w.parley, offer: { war: war.id, nation: own.id, terms, expires: w.month + 1 } };
      sim.emit('peace_offer', [person.id], { from: foe.name }, 3);
      continue;
    }
    const home = serving(sim, person);
    const mine = sides.find((nation) => nation === home);
    if (mine === undefined || !fit(sim, person) || mine.ruler === null || w.parley?.mission !== undefined) continue;
    const role = canSpeak(person) ? 'envoy' : canGuard(person) ? 'escort' : null;
    if (role === null || !sim.chance('envoy', PEACE.missionBP)) continue;
    const foe = foeOf(sim, war, mine.id);
    if (foe.ruler === null) continue;
    const lead = edge(sim, war, mine);
    const terms = bestTerms(sim, war, lead >= 0 ? mine : foe);
    if (!accepts(sim, war, mine, terms)) continue;
    w.parley = { ...w.parley, mission: { war: war.id, nation: mine.id, person: person.id, role, terms, expires: w.month + 1 } };
    sim.emit('peace_mission', [person.id], { role, outcome: 'called', to: foe.name }, 3);
  }
}
