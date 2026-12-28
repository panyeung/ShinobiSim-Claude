/** 叛忍与悬赏。见 docs/ROGUE.md。系数都在这里；随机只用 rogue 这一条流（交手本身仍在 combat 里）。 */
import { move } from './treasury';
import { ADULT, masteryBP, present, type Sim } from '../sim';
import { COMBAT_SKILLS, type Person, type Rogue, type RogueCause } from '../types';
import { clamp } from '../util';
import { abandonActivity, fighterProblem, resolveCombat } from './combat';
import { startTravel } from './activity';
import { neighbours } from './civics';
import { cancelContract, contractOf } from './contracts';
import { addInjury, releaseCaptive } from './health';
import { CUSTOMS } from './customs';
import { nationAt, payEntry } from './nationality';
import { dropStrays as leaveAnbu } from './anbu';
import { dropStrays as leaveRoots } from './root';
import { outmatched } from './feud';
import { companions, leaveSquad, squadJoined, squadLedBy } from './squad';

export const ROGUE = {
  /** 不满十六岁不会成为叛忍。 */
  age: 192,
  /** 名声到这一步会被本国通缉；到提醒线先提醒受控角色。 */
  infamy: -100,
  warnAt: -60,
  /** 受控角色提醒后过这么多个月仍在线下才发榜。 */
  grace: 6,
  /** 在榜的叛忍全天下最多这么多。 */
  cap: 6,
  /** 按忍者等级的基本赏金，名声每再坏 50 加一文，最多加八文。 */
  base: [0, 6, 10, 16],
  step: 50,
  extra: 8,
  /** 镇库要留的钱；格杀只给几成。 */
  reserve: 4,
  killShare: 70,
  /** 忠心低于此、对某影积怨到此，每月出走的可能（万分比）。 */
  loyalty: 3000,
  grudge: 3000,
  distrust: -2000,
  leaveBP: 300,
  /** 服刑月数与每月越狱的可能。 */
  term: 24,
  escapeBP: 300,
  /** 旁人每月找上门的可能；隐匿时。 */
  huntBP: 2000,
  hiddenBP: 500,
  /** 受控角色避开追捕的把握。 */
  evadeBP: 6000,
  evadeHiddenBP: 9000,
  /** 黑活的报酬与失手受伤。 */
  shadowPay: 5,
  hurt: 200,
  /** 结伙最多几个人。 */
  band: 3,
  /** 赎罪金是悬赏的几倍。 */
  atonement: 2,
  /** 与本国没在打仗的国家，肯收名声不低于此的人。 */
  refugeRenown: -150,
} as const;

export const CAUSE_TEXT: Record<RogueCause, string> = { infamy: '恶名', grudge: '与某影结怨', chose: '自行叛逃', unpaid: '欠俸出走', plot: '结党谋逆', crime: '作案被认出', forbidden: '动用禁术' };

const list = (sim: Sim): Rogue[] => (sim.w.rogues ??= []);
export const rogueOf = (sim: Sim, id: number): Rogue | undefined => sim.w.rogues?.find((item) => item.person === id);
/** 在逃的叛忍：上了榜、没在服刑。 */
export const atLarge = (sim: Sim, id: number): boolean => {
  const entry = rogueOf(sim, id);
  return entry !== undefined && entry.jailed === undefined;
};
const nationName = (sim: Sim, id: string): string => sim.w.nations.find((item) => item.id === id)?.name ?? '';
const craft = (person: Person): number => masteryBP(Math.max(...COMBAT_SKILLS.map((skill) => person.skills[skill])));
const show = (sim: Sim, ...people: Person[]): 2 | 3 => (people.some((person) => sim.isPlayer(person)) ? 3 : 2);

export function bountyOf(sim: Sim, entry: Rogue): number {
  const person = sim.person(entry.person);
  return ROGUE.base[person.ninja] + Math.min(ROGUE.extra, Math.floor(Math.max(0, ROGUE.infamy - person.renown) / ROGUE.step));
}

export function defectProblem(sim: Sim, person: Person): string | null {
  if (rogueOf(sim, person.id) !== undefined) return 'ALREADY_ROGUE';
  if (person.nation === null) return 'NO_NATION';
  if (person.ninja < 1) return 'NINJA_RANK_TOO_LOW';
  if (sim.age(person) < ROGUE.age) return 'TOO_YOUNG';
  if (sim.w.nations.some((nation) => nation.ruler === person.id)) return 'RULER_CANNOT';
  if (person.activity?.kind === 'exam') return 'IN_EXAM';
  return null;
}

/** 出走上榜：丢掉归属、主事之位、合约和小队。现任某影不上本国的榜，否则被擒时会交给自己看押。 */
export function declare(sim: Sim, person: Person, cause: RogueCause, from = person.nation!): void {
  if (sim.w.nations.some((nation) => nation.id === from && nation.ruler === person.id)) return;
  person.nation = null;
  delete person.settling;
  for (const office of sim.w.offices) if (office.holder === person.id) office.holder = null;
  const led = squadLedBy(sim, person.id);
  for (const member of [...(led?.members ?? [])]) leaveSquad(sim, led!, member.id, 'quit');
  const joined = squadJoined(sim, person.id);
  if (joined !== undefined) leaveSquad(sim, joined, person.id, 'quit');
  const contract = contractOf(sim, person.id);
  if (contract !== undefined) {
    cancelContract(sim, contract, 'defected');
    abandonActivity(sim, person);
  }
  const entry: Rogue = { person: person.id, from, since: sim.w.month, cause };
  list(sim).push(entry);
  delete sim.w.warned;
  leaveAnbu(sim);
  leaveRoots(sim);
  sim.emit('rogue_declared', [person.id], { from: nationName(sim, from), cause, bounty: bountyOf(sim, entry) }, show(sim, person));
}

export function defect(sim: Sim, person: Person): void {
  declare(sim, person, 'chose');
}

function drop(sim: Sim, entry: Rogue): void {
  sim.w.rogues = list(sim).filter((item) => item !== entry);
}

/** 赦免：下榜，重新算作发榜国的人。 */
export function pardon(sim: Sim, entry: Rogue): void {
  sim.person(entry.person).nation = entry.from;
  drop(sim, entry);
}

/** 榜上的人该交给谁看押：发榜国的某影。旧存档里有某影还挂在本国榜上，这样的人没处可交。 */
function wardenOf(sim: Sim, entry: Rogue): number | null {
  const ruler = sim.w.nations.find((item) => item.id === entry.from)?.ruler ?? null;
  return ruler === entry.person ? null : ruler;
}

/** 榜上的钱由发榜国的国都出，库钱不够少给。 */
function payBounty(sim: Sim, entry: Rogue, hunter: Person, share: number): void {
  const nation = sim.w.nations.find((item) => item.id === entry.from);
  if (nation === undefined) return;
  const due = Math.floor((bountyOf(sim, entry) * share) / 100);
  const paid = move(nation.purse, hunter, due);
  sim.emit('bounty_claimed', [hunter.id, entry.person], { from: nation.name, paid, due }, show(sim, hunter, sim.person(entry.person)));
}

export function handOverProblem(sim: Sim, actor: Person, captive: Person): string | null {
  const entry = rogueOf(sim, captive.id);
  if (entry === undefined || entry.jailed !== undefined) return 'NOT_WANTED';
  if (captive.captive?.by !== actor.id) return 'NOT_CAPTIVE';
  if (nationAt(sim, actor.loc) !== entry.from) return 'NOT_HERE';
  return wardenOf(sim, entry) === null ? 'KAGE_VACANT' : null;
}

/** 关进某影手里：放下手上的事，自己看着的俘虏也放走。 */
function imprison(sim: Sim, prisoner: Person, ruler: number, since: number): void {
  for (const held of sim.living) if (held.captive?.by === prisoner.id) releaseCaptive(sim, held, 'captor_captured');
  abandonActivity(sim, prisoner);
  const contract = contractOf(sim, prisoner.id);
  if (contract !== undefined) cancelContract(sim, contract, 'captured');
  prisoner.captive = { by: ruler, since };
}

/** 交给发榜国的某影，领全额，开始服刑。 */
export function handOver(sim: Sim, hunter: Person, captive: Person): void {
  const entry = rogueOf(sim, captive.id)!;
  const ruler = wardenOf(sim, entry)!;
  payBounty(sim, entry, hunter, 100);
  entry.jailed = sim.w.month;
  delete entry.band;
  delete entry.lying;
  imprison(sim, captive, ruler, sim.w.month);
  sim.emit('rogue_jailed', [captive.id], { from: nationName(sim, entry.from), months: ROGUE.term }, show(sim, captive, hunter));
}

/** 交手中制住或杀死了榜上的人。旁人制住了当场交人；受控角色自己决定交不交。 */
export function onDefeat(sim: Sim, victor: Person, loser: Person, fate: 'captured' | 'killed'): void {
  const entry = rogueOf(sim, loser.id);
  if (entry === undefined || entry.jailed !== undefined || atLarge(sim, victor.id)) return;
  if (fate === 'killed') {
    payBounty(sim, entry, victor, ROGUE.killShare);
    drop(sim, entry);
  } else if (!sim.isPlayer(victor) && loser.captive?.by === victor.id && wardenOf(sim, entry) !== null) {
    handOver(sim, victor, loser);
  }
}

/** 放走榜上的人：对方欠下人情；本国人这么做，某影记一笔。返回名声的变化。 */
export function letGo(sim: Sim, actor: Person, other: Person): number | null {
  const entry = rogueOf(sim, other.id);
  if (entry === undefined) return null;
  const nation = sim.w.nations.find((item) => item.id === entry.from);
  if (entry.jailed !== undefined) {
    // 某影放人就是赦免。
    if (nation?.ruler !== actor.id) return null;
    pardon(sim, entry);
    return null;
  }
  sim.relate(other.id, actor.id, { trust: 2000, obligation: 3000, affection: 500 });
  if (actor.nation !== entry.from || nation?.ruler == null || nation.ruler === actor.id) return 0;
  sim.relate(nation.ruler, actor.id, { trust: -500 });
  return -20;
}

export const bandOf = (sim: Sim, id: number): Person[] => {
  const band = rogueOf(sim, id)?.band;
  return band === undefined ? [] : list(sim).filter((item) => item.band === band && item.person !== id).map((item) => sim.person(item.person));
};

/** 同伙里此刻在身边、能动手的。 */
export const backup = (sim: Sim, person: Person): Person[] =>
  bandOf(sim, person.id).filter((mate) => mate.loc === person.loc && present(mate) && mate.vitality >= 600 && fighterProblem(sim, mate, 'hostile') === null).slice(0, ROGUE.band - 1);

export function bandProblem(sim: Sim, actor: Person, other: Person): string | null {
  if (!atLarge(sim, actor.id) || !atLarge(sim, other.id)) return 'NOT_ROGUE';
  if (actor.id === other.id || actor.loc !== other.loc || !present(other)) return 'PARTNER_UNAVAILABLE';
  if (rogueOf(sim, actor.id)!.band !== undefined) return 'BAND_JOINED';
  if (bandOf(sim, other.id).length >= ROGUE.band - 1) return 'BAND_FULL';
  return sim.relation(other.id, actor.id).trust < 0 ? 'ALLY_UNWILLING' : null;
}

export function joinBand(sim: Sim, actor: Person, other: Person): void {
  const theirs = rogueOf(sim, other.id)!;
  theirs.band ??= other.id;
  rogueOf(sim, actor.id)!.band = theirs.band;
  sim.relate(actor.id, other.id, { trust: 500 });
  sim.relate(other.id, actor.id, { trust: 500 });
  sim.emit('band_joined', [actor.id, other.id], {}, show(sim, actor, other));
}

export function leaveBand(sim: Sim, actor: Person): void {
  const entry = rogueOf(sim, actor.id)!;
  const mates = bandOf(sim, actor.id);
  delete entry.band;
  if (mates.length === 1) delete rogueOf(sim, mates[0].id)!.band;
  sim.emit('band_left', [actor.id], {}, show(sim, actor, ...mates));
}

export function shadowProblem(sim: Sim, person: Person): string | null {
  const entry = rogueOf(sim, person.id);
  if (entry === undefined || entry.jailed !== undefined) return 'NOT_ROGUE';
  if (entry.lying === true) return 'LYING_LOW';
  const town = sim.mainSettlement(person.loc);
  if (town === undefined || !present(person)) return 'NOT_HERE';
  if (nationAt(sim, person.loc) === entry.from) return 'HOME_GROUND';
  if (town.stock.coins <= ROGUE.reserve) return 'TOWN_SHORT';
  return sim.acted(`shadow/${person.id}`) ? 'ALREADY_ACTED' : null;
}

export const shadowOdds = (person: Person): number => clamp(4000 + Math.floor(craft(person) / 2), 500, 9000);

export function shadowWork(sim: Sim, person: Person): void {
  const town = sim.mainSettlement(person.loc)!;
  sim.markActed(`shadow/${person.id}`);
  const done = sim.chance('rogue', shadowOdds(person));
  let paid = 0;
  if (done) {
    paid = Math.min(ROGUE.shadowPay, town.stock.coins - ROGUE.reserve);
    town.stock.coins -= paid;
    person.coins += paid;
  } else {
    sim.hurt(person, ROGUE.hurt);
    addInjury(sim, person, { area: sim.pick('rogue', ['head', 'torso', 'arm', 'leg'] as const), level: 1, months: 2 });
  }
  sim.emit('shadow_work', [person.id], { settlement: town.id, paid, done }, sim.isPlayer(person) ? 2 : 1);
}

export function lieLow(sim: Sim, person: Person, on: boolean): void {
  const entry = rogueOf(sim, person.id)!;
  if (on) entry.lying = true;
  else delete entry.lying;
}

export function refugeProblem(sim: Sim, person: Person): string | null {
  const entry = rogueOf(sim, person.id);
  if (entry === undefined || entry.jailed !== undefined) return 'NOT_ROGUE';
  const here = nationAt(sim, person.loc);
  if (here === undefined || !present(person)) return 'NOT_HERE';
  if (here === entry.from) return 'HOME_GROUND';
  if (here === person.nation) return 'ALREADY_NATIONAL';
  const [a, b] = [here, entry.from];
  if (sim.w.alliances.some((item) => (item.a === a && item.b === b) || (item.a === b && item.b === a))) return 'REFUGE_ALLIED';
  const war = sim.w.wars.some((item) => (item.aggressor === a && item.defender === b) || (item.aggressor === b && item.defender === a));
  const rule = sim.w.nations.find((item) => item.id === here)!.customs.outsiders;
  if (rule === 'closed') return 'OUTSIDER_SHUT';
  if (!war && person.renown < (rule === 'open' ? CUSTOMS.openRefuge : ROGUE.refugeRenown)) return 'RENOWN_TOO_LOW';
  return rule === 'tax' && person.coins < CUSTOMS.entryFee ? 'INSUFFICIENT_COINS' : null;
}

export function seekRefuge(sim: Sim, person: Person): void {
  const here = nationAt(sim, person.loc)!;
  payEntry(sim, person, here);
  person.nation = here;
  delete person.settling;
  sim.emit('rogue_refuge', [person.id], { name: nationName(sim, here) }, show(sim, person));
}

export function atoneProblem(sim: Sim, person: Person): string | null {
  const entry = rogueOf(sim, person.id);
  if (entry === undefined || entry.jailed !== undefined) return 'NOT_ROGUE';
  if (person.renown <= ROGUE.infamy) return 'TOO_INFAMOUS';
  return person.coins < ROGUE.atonement * bountyOf(sim, entry) ? 'INSUFFICIENT_COINS' : null;
}

export function atone(sim: Sim, person: Person): void {
  const entry = rogueOf(sim, person.id)!;
  const price = ROGUE.atonement * bountyOf(sim, entry);
  const nation = sim.w.nations.find((item) => item.id === entry.from)!;
  person.coins -= price;
  nation.purse.coins += price;
  person.nation = entry.from;
  drop(sim, entry);
  sim.emit('rogue_cleared', [person.id], { from: nation.name, coins: price }, show(sim, person));
}

/** 死人下榜，发榜国没了榜就作废。 */
export function prune(sim: Sim): void {
  for (const entry of [...list(sim)]) {
    const person = sim.person(entry.person);
    const gone = !sim.w.nations.some((item) => item.id === entry.from);
    if (person.died === null && !gone) continue;
    if (gone && person.died === null) {
      if (entry.jailed !== undefined) releaseCaptive(sim, person, 'released');
      sim.emit('bounty_void', [person.id], {}, show(sim, person));
    }
    drop(sim, entry);
  }
  // 只剩一个人就不算一伙。
  for (const entry of list(sim)) if (entry.band !== undefined && list(sim).filter((item) => item.band === entry.band).length < 2) delete entry.band;
}

function jails(sim: Sim): void {
  for (const entry of [...list(sim)]) {
    if (entry.jailed === undefined) continue;
    const person = sim.person(entry.person);
    const nation = sim.w.nations.find((item) => item.id === entry.from)!;
    if (sim.w.month - entry.jailed >= ROGUE.term) {
      releaseCaptive(sim, person, 'served');
      person.nation = entry.from;
      drop(sim, entry);
      sim.emit('rogue_cleared', [person.id], { from: nation.name, coins: 0 }, show(sim, person));
    } else if (sim.chance('rogue', ROGUE.escapeBP)) {
      releaseCaptive(sim, person, 'escaped');
    } else {
      // 换了某影，犯人跟着移交。
      const warden = wardenOf(sim, entry);
      if (warden !== null && person.captive?.by !== warden) imprison(sim, person, warden, entry.jailed);
    }
  }
}

/** 受控角色名声坏到发榜之前先提醒，给几个月挽回。 */
function warnPlayer(sim: Sim): void {
  const { w } = sim;
  if (w.player.id === null) return;
  const me = sim.person(w.player.id);
  if (me.renown > ROGUE.warnAt || defectProblem(sim, me) !== null) {
    delete w.warned;
    return;
  }
  if (w.warned === undefined) {
    if (me.renown > ROGUE.infamy) return;
    w.warned = w.month;
    sim.emit('rogue_warning', [me.id], { months: ROGUE.grace }, 3);
  } else if (me.renown <= ROGUE.infamy && w.month - w.warned >= ROGUE.grace && me.captive === null && list(sim).filter((item) => item.jailed === undefined).length < ROGUE.cap) {
    declare(sim, me, 'infamy');
  }
}

/** 每月至多一个旁人上榜。 */
function outcasts(sim: Sim): void {
  const { w } = sim;
  if (list(sim).filter((item) => item.jailed === undefined).length >= ROGUE.cap) return;
  const able = sim.living.filter((person) => !sim.isPlayer(person) && person.captive === null && present(person) && defectProblem(sim, person) === null);
  const [worst] = able.filter((person) => person.renown <= ROGUE.infamy && !w.offices.some((office) => office.holder === person.id))
    .sort((a, b) => a.renown - b.renown || a.id - b.id);
  if (worst !== undefined) return declare(sim, worst, 'infamy');
  for (const person of able) {
    if (person.temper.loyalty >= ROGUE.loyalty) continue;
    const ruler = w.nations.find((item) => item.id === person.nation)?.ruler;
    if (ruler == null) continue;
    const bond = sim.relation(person.id, ruler);
    if (bond.rivalry < ROGUE.grudge && bond.trust > ROGUE.distrust) continue;
    if (sim.chance('rogue', ROGUE.leaveBP)) return declare(sim, person, 'grudge');
  }
}

/** 旁人接榜拿人。与决斗、追捕共用每月一场的限制；找上受控角色时先问一声。 */
function hunts(sim: Sim, power: (person: Person) => number): void {
  const { w } = sim;
  for (const entry of [...list(sim)]) {
    if (w.lastEncounter === w.month) return;
    if (entry.jailed !== undefined) continue;
    const target = sim.person(entry.person);
    if (!present(target) || target.captive !== null || fighterProblem(sim, target, 'hostile') !== null) continue;
    const mine = sim.isPlayer(target);
    if (mine && w.challenge !== undefined) continue;
    const [hunter] = sim.living.filter((person) => !sim.isPlayer(person) && person.loc === target.loc && person.ninja >= 1 && sim.age(person) >= ADULT
      && person.activity === null && person.captive === null && person.vitality >= 700 && person.temper.ambition > 5000 && !atLarge(sim, person.id)
      && (person.nation === entry.from || person.coins < 5) && target.nation !== person.nation
      && sim.relation(person.id, target.id).trust < 1000 && fighterProblem(sim, person, 'hostile') === null
      && !outmatched(sim, person, [person, ...companions(sim, person, 'capture')], [target]))
      .sort((a, b) => craft(b) - craft(a) || a.id - b.id);
    if (hunter === undefined || !sim.chance('rogue', entry.lying === true ? ROGUE.hiddenBP : ROGUE.huntBP)) continue;
    if (mine) {
      w.lastEncounter = w.month;
      w.challenge = { from: hunter.id, to: target.id, player: target.id, side: 1, mode: 'hostile', ours: [], theirs: backup(sim, target).map((mate) => mate.id), hired: [], expires: w.month + 1, hunt: true };
      sim.emit('rogue_hunted', [target.id, hunter.id], {}, 3);
      return;
    }
    const friends = companions(sim, hunter, 'capture').filter((item) => item.loc === hunter.loc && item.vitality >= 600 && fighterProblem(sim, item, 'hostile') === null).slice(0, 2);
    resolveCombat(sim, { mode: 'hostile', objective: 'capture', sides: [[hunter.id, ...friends.map((item) => item.id)], [target.id, ...backup(sim, target).map((mate) => mate.id)]], orders: {} }, power);
    w.lastEncounter = w.month;
  }
}

/** 旁人做了叛忍以后怎么过。 */
function drift(sim: Sim): void {
  for (const entry of [...list(sim)]) {
    if (entry.jailed !== undefined) continue;
    const person = sim.person(entry.person);
    if (sim.isPlayer(person) || !present(person) || person.captive !== null || person.activity !== null) continue;
    if (person.temper.loyalty > 6000 && atoneProblem(sim, person) === null) {
      atone(sim, person);
      continue;
    }
    if (person.nation === null && refugeProblem(sim, person) === null && sim.chance('rogue', 1000)) seekRefuge(sim, person);
    if (entry.band === undefined) {
      const mate = sim.living.find((other) => bandProblem(sim, person, other) === null);
      if (mate !== undefined && sim.chance('rogue', 2000)) joinBand(sim, person, mate);
    }
    // 手头紧就做黑活，宽裕了就躲着。
    lieLow(sim, person, person.coins >= 5);
    if (entry.lying !== true && shadowProblem(sim, person) === null) shadowWork(sim, person);
    if (nationAt(sim, person.loc) !== entry.from || !sim.chance('rogue', 5000)) continue;
    const away = neighbours(sim, person.loc).filter((province) => nationAt(sim, province) !== entry.from);
    if (away.length > 0) startTravel(sim, person, sim.pick('rogue', away));
  }
}

export function rogueMonth(sim: Sim, power: (person: Person) => number): void {
  prune(sim);
  jails(sim);
  warnPlayer(sim);
  outcasts(sim);
  hunts(sim, power);
  drift(sim);
}
