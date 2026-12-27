/** 决斗之前的盘算：估强弱、找外援、避战、暗杀，以及问到受控角色时的答复。见 docs/FEUD.md。随机只用 feud 这一条流（交手本身仍在 combat 里）。 */
import { ROGUE } from './rogue';
import { MATCH, type MatchBoard, playMatch } from './rank-match';
import { raided } from './underground';
import { sameSquad } from './squad';
import { COMBAT_SKILLS, type Challenge, type Order, type Person } from '../types';
import { effective, masteryBP, present, relationOf, type Sim } from '../sim';
import { clamp } from '../util';
import { fighterProblem, resolveCombat, runCombat, type CombatMode } from './combat';
import { resolveDeaths } from './death';
import { childrenOf, partnerOf } from './family';
import { addInjury } from './health';
import { bears } from './gear';
import { teamsOf } from './combo';

export const FEUD = {
  /** 每边最多的帮手人数，连本人三个。 */
  helpers: 2,
  /** 雇一个帮手的钱，付给本人。 */
  price: 6,
  /** 对面估出来高过这么多，才算打不过。 */
  margin: 800,
  /** 没有深交也肯帮的信任或好感。 */
  friend: 1500,
  /** 暗杀：恻隐低于此、仇怨高于此。 */
  ruthless: 4000,
  hatred: 4000,
} as const;

type Power = (person: Person) => number;

const craft = (person: Person): number => masteryBP(Math.max(...COMBAT_SKILLS.map((skill) => person.skills[skill])));

const taught = (sim: Sim, a: number, b: number): boolean => sim.w.mentors.includes(`${a}>${b}`) || sim.w.mentors.includes(`${b}>${a}`);
const teamed = (sim: Sim, a: number, b: number): boolean => teamsOf(sim, a).some((team) => team.members.includes(b));

/** 知根知底的人看得准；不熟的只能凭忍者等级、名声和办过的事去猜。 */
export function estimate(sim: Sim, observer: Person, target: Person): number {
  const familiar = observer.id === target.id || taught(sim, observer.id, target.id) || teamed(sim, observer.id, target.id) || sameSquad(sim, observer.id, target.id)
    || (observer.clan !== null && observer.clan === target.clan) || relationOf(sim.w, observer.id, target.id).fear > 0;
  // 中忍考试上亮过招的人，谁都估得准。
  if (familiar || sim.w.exam?.seen.includes(target.id) === true) return craft(target);
  return clamp([1500, 3000, 4500, 6000][target.ninja] + Math.abs(target.renown) * 3 + Math.min(1500, target.deeds * 100), 0, 9500);
}

/** 一边的分量：最强的一个算足，其余各算一半。 */
function weight(values: number[]): number {
  const sorted = [...values].sort((a, b) => b - a);
  return sorted.reduce((total, value, index) => total + (index === 0 ? value : Math.floor(value / 2)), 0);
}

/** 在 observer 看来，自己这边是不是打不过。帮手的本事是当面问得到的。 */
export function outmatched(sim: Sim, observer: Person, mine: readonly Person[], theirs: readonly Person[]): boolean {
  return weight(theirs.map((person) => estimate(sim, observer, person))) > weight(mine.map(craft)) + FEUD.margin;
}

/** 有交情：师徒、同族、组合忍术的搭档、好友。 */
export function tied(sim: Sim, helper: Person, person: Person): boolean {
  const bond = relationOf(sim.w, helper.id, person.id);
  const band = sim.w.rogues?.find((item) => item.person === person.id)?.band;
  if (band !== undefined && sim.w.rogues!.some((item) => item.person === helper.id && item.band === band)) return true;
  return taught(sim, helper.id, person.id) || teamed(sim, helper.id, person.id) || sameSquad(sim, helper.id, person.id)
    || (helper.clan !== null && helper.clan === person.clan && bond.trust >= 0)
    || bond.trust >= FEUD.friend || bond.affection >= FEUD.friend;
}

const fit = (sim: Sim, person: Person): boolean => present(person) && person.vitality >= 600 && fighterProblem(sim, person, 'hostile') === null;

/**
 * 能请来帮手的人：同省、能动手、不在交手双方里，也不向着对面。
 * 有交情的排在前面且不要钱，其余要雇。
 */
export function candidates(sim: Sim, person: Person, foes: readonly Person[], taken: readonly number[]): { person: Person; paid: boolean }[] {
  return sim.living
    .filter((other) => other.id !== person.id && other.loc === person.loc && !taken.includes(other.id) && !foes.some((foe) => foe.id === other.id) && fit(sim, other))
    .filter((other) => !foes.some((foe) => tied(sim, other, foe)))
    .map((other) => ({ person: other, paid: !tied(sim, other, person) }))
    .filter((item) => !item.paid || relationOf(sim.w, item.person.id, person.id).trust > -1000)
    .sort((a, b) => Number(a.paid) - Number(b.paid) || craft(b.person) - craft(a.person) || a.person.id - b.person.id);
}

/**
 * 受控角色主动动手时，这个人要不要钱才肯来：false 是白来，true 要雇，null 是请不动。
 * 与被人找上时一个规矩：有交情的不要钱，真刀真枪才雇得到人。
 */
export function hireCost(sim: Sim, me: Person, other: Person, foes: readonly Person[], mode: CombatMode, willing: boolean): boolean | null {
  if (willing || tied(sim, other, me)) return false;
  return mode === 'hostile' && candidates(sim, me, foes, []).some((item) => item.person.id === other.id) ? true : null;
}

/** 在 observer 看来己方分量占几成（百分数）。只是估计，对面还可能叫人。 */
export function prospect(sim: Sim, observer: Person, mine: readonly Person[], theirs: readonly Person[]): number {
  const ours = weight(mine.map(craft));
  const other = weight(theirs.map((person) => estimate(sim, observer, person)));
  return Math.round((100 * ours) / Math.max(1, ours + other));
}

interface Party { helpers: number[]; hired: number[]; weak: boolean; /** 受控角色是自己人，要问一声。 */ ask: boolean }

/** 打不过才找人：先叫有交情的，不够再花钱雇，够了就停。这里只盘算，钱到动手时才付。 */
export function gather(sim: Sim, person: Person, foes: readonly Person[], limit: number = FEUD.helpers): Party {
  const party: Party = { helpers: [], hired: [], weak: outmatched(sim, person, [person], foes), ask: false };
  if (!party.weak) return party;
  const mine = [person];
  let coins = person.coins;
  for (const item of candidates(sim, person, foes, [])) {
    if (sim.isPlayer(item.person)) {
      party.ask = !item.paid;
      continue;
    }
    if (!party.weak || party.helpers.length >= limit) break;
    if (item.paid) {
      if (coins < FEUD.price) break;
      coins -= FEUD.price;
      party.hired.push(item.person.id);
    }
    party.helpers.push(item.person.id);
    mine.push(item.person);
    party.weak = outmatched(sim, person, mine, foes);
  }
  return party;
}

function pay(sim: Sim, payer: Person, helper: number): boolean {
  if (payer.coins < FEUD.price) return false;
  payer.coins -= FEUD.price;
  sim.person(helper).coins += FEUD.price;
  return true;
}

/** 付钱并记下谁来帮忙。 */
export function summon(sim: Sim, person: Person, foe: Person, helpers: readonly number[], hired: readonly number[]): number[] {
  const came = helpers.filter((id) => !hired.includes(id) || pay(sim, person, id));
  if (came.length === 0) return came;
  for (const id of came) if (!hired.includes(id)) sim.relate(person.id, id, { obligation: 500, trust: 100 });
  sim.emit('duel_helpers', [person.id, ...came], { against: foe.id, hired: hired.filter((id) => came.includes(id)).length }, [person.id, foe.id, ...came].includes(sim.w.player.id ?? -1) ? 2 : 1);
  return came;
}

function cool(sim: Sim, from: number, to: number): void {
  const relation = sim.w.relations[`${from}>${to}`];
  if (relation !== undefined) relation.rivalry = Math.floor(relation.rivalry / 2);
}

function avoid(sim: Sim, avoider: Person, other: Person): void {
  sim.emit('duel_avoided', [avoider.id, other.id], {}, sim.isPlayer(avoider) || sim.isPlayer(other) ? 2 : 1);
}

interface Plan { from: Person; to: Person; mode: CombatMode; ours: Party; theirs: Party; objective?: 'defeat' | 'capture' }

function fight(sim: Sim, plan: Plan, power: Power): ReturnType<typeof runCombat> {
  const { from, to, mode, ours, theirs } = plan;
  const a = summon(sim, from, to, ours.helpers, ours.hired);
  const b = summon(sim, to, from, theirs.helpers, theirs.hired);
  const sides: [number[], number[]] = [[from.id, ...a], [to.id, ...b]];
  const player = sim.w.player.id;
  const orders: Record<number, Order[]> = player !== null && sides.flat().includes(player) ? { [player]: sim.w.player.orders } : {};
  const result = runCombat(sim, { mode, objective: plan.objective ?? 'defeat', sides, orders }, power);
  // 交过手后挑战者的怨气减半，避免同两人反复决斗。
  cool(sim, from.id, to.id);
  return result;
}

/** 败露：动手的人名声扫地，死者或伤者的亲人记下这笔账。 */
function expose(sim: Sim, killer: Person, victim: Person): void {
  sim.fame(killer, -200);
  const partner = partnerOf(sim, victim.id);
  const kin = [victim.id, ...victim.parents, ...childrenOf(sim, victim.id).map((child) => child.id), ...(partner === null ? [] : [partner])];
  for (const id of kin) if (sim.person(id).died === null) sim.relate(id, killer.id, { rivalry: 6000, trust: -4000 });
}

/** 暗杀：目标叫不了帮手。被察觉就成了一对一的恶斗；没察觉则一击定生死。 */
function assassinate(sim: Sim, killer: Person, victim: Person, power: Power): void {
  const noticed = sim.chance('feud', clamp(2500 + Math.floor((effective(victim, 'foc') - effective(killer, 'foc')) / 2), 800, 6000));
  const shown = sim.isPlayer(victim) ? 3 : 2;
  sim.w.lastEncounter = sim.w.month;
  if (noticed) {
    sim.emit('assassination', [victim.id, killer.id], { noticed: true, killed: false, exposed: true }, shown);
    expose(sim, killer, victim);
    resolveCombat(sim, { mode: 'hostile', objective: 'defeat', sides: [[killer.id], [victim.id]], orders: sim.isPlayer(victim) ? { [victim.id]: sim.w.player.orders } : {} }, power);
  } else {
    const killed = sim.chance('feud', clamp(5000 + Math.floor((craft(killer) - craft(victim)) / 2), 2000, 7500));
    // 失手必定留下痕迹。
    const exposed = !killed || sim.chance('feud', 4000);
    if (!killed) addInjury(sim, victim, { area: sim.pick('feud', ['head', 'torso', 'arm', 'leg'] as const), level: 2, months: 4 });
    sim.emit('assassination', exposed ? [victim.id, killer.id] : [victim.id], { noticed: false, killed, exposed }, shown);
    if (exposed) expose(sim, killer, victim);
    if (killed) resolveDeaths(sim, [{ person: victim, cause: 'combat' }]);
  }
  cool(sim, killer.id, victim.id);
}

/** 问到受控角色的那一场：此刻还打得成吗。 */
export function liveChallenge(sim: Sim): { challenge: Challenge; from: Person; to: Person; me: Person } | null {
  const challenge = sim.w.challenge;
  if (challenge === undefined || challenge.player !== sim.w.player.id) return null;
  const from = sim.person(challenge.from);
  const to = sim.person(challenge.to);
  const me = sim.person(challenge.player);
  const able = [from, to, me].every((person) => person.died === null && present(person) && person.loc === from.loc);
  return able && fighterProblem(sim, from, challenge.mode) === null && fighterProblem(sim, me, challenge.mode) === null ? { challenge, from, to, me } : null;
}

/** 受控角色被找上时能请的帮手。 */
export function myCandidates(sim: Sim): { person: Person; paid: boolean }[] {
  const live = liveChallenge(sim);
  if (live === null || live.to.id !== live.me.id || live.challenge.mode !== 'hostile') return [];
  const foes = [live.from, ...live.challenge.ours.map((id) => sim.person(id))];
  return candidates(sim, live.me, foes, []);
}

/** 答复。accept 为假：本人被找上就是避战，被请帮忙就是推辞。 */
export function answerChallenge(sim: Sim, accept: boolean, helpers: readonly number[], power: Power): void {
  const live = liveChallenge(sim);
  delete sim.w.challenge;
  if (live === null) return;
  const { challenge, from, to, me } = live;
  // 为名次来的：应了就比一场，不应丢一点名声。
  if (challenge.board !== undefined) {
    if (accept) playMatch(sim, from, to, challenge.board as MatchBoard, power);
    else {
      sim.fame(me, -MATCH.decline);
      avoid(sim, me, from);
    }
    return;
  }
  const still = (ids: readonly number[]): number[] => ids.filter((id) => id !== me.id && sim.person(id).loc === from.loc && fit(sim, sim.person(id)));
  const keep = (ids: readonly number[], hired: readonly number[]): Party => ({ helpers: still(ids), hired: hired.filter((id) => still(ids).includes(id)), weak: false, ask: false });
  const ours = keep(challenge.ours, challenge.hired);
  const theirs = keep(challenge.theirs, challenge.hired);
  if (to.id === me.id) {
    // 来拿人的，避得开避不开看藏得深不深。
    const hidden = sim.w.rogues?.find((item) => item.person === me.id)?.lying === true;
    if (!accept && (challenge.hunt !== true || sim.chance('rogue', hidden ? ROGUE.evadeHiddenBP : ROGUE.evadeBP))) {
      avoid(sim, me, from);
      cool(sim, from.id, me.id);
      return;
    }
    theirs.helpers = still(challenge.hunt === true ? [...new Set([...challenge.theirs, ...helpers])] : helpers).slice(0, FEUD.helpers);
    theirs.hired = theirs.helpers.filter((id) => !tied(sim, sim.person(id), me));
  } else {
    const side = challenge.side === 0 ? ours : theirs;
    const [asker, foe] = challenge.side === 0 ? [from, to] : [to, from];
    if (accept) {
      side.helpers = [me.id, ...side.helpers].slice(0, FEUD.helpers);
      sim.relate(asker.id, me.id, { obligation: 500, trust: 300 });
    } else {
      sim.relate(asker.id, me.id, { trust: -300 });
      const foes = [foe, ...(challenge.side === 0 ? theirs : ours).helpers.map((id) => sim.person(id))];
      if (outmatched(sim, asker, [asker, ...side.helpers.map((id) => sim.person(id))], foes)) {
        avoid(sim, asker, foe);
        return;
      }
    }
  }
  if (to.died !== null || fighterProblem(sim, to, challenge.mode) !== null) return;
  const { raid } = challenge;
  const result = fight(sim, { from, to, mode: challenge.mode, ours, theirs, objective: raid?.job === 'kidnap' ? 'capture' : 'defeat' }, power);
  if (raid !== undefined) raided(sim, raid.gang, raid.job, [from, ...ours.helpers.map((id) => sim.person(id))], me, result.down);
}

/** NPC 之间的决斗：仇怨很深且同省时才可能，全世界每月至多一场。打不过先找人，找不到就避开。 */
export function duelsMonth(sim: Sim, power: Power): void {
  if (sim.w.challenge !== undefined) {
    // 到期不答复，按推辞算。
    if (sim.w.month >= sim.w.challenge.expires || liveChallenge(sim) === null) answerChallenge(sim, false, [], power);
    return;
  }
  if (sim.w.lastEncounter === sim.w.month) return;
  const keys = Object.keys(sim.w.relations).filter((key) => sim.w.relations[key].rivalry >= 2000).sort();
  for (const key of keys) {
    const [from, to] = key.split('>').map(Number);
    const [a, b] = [sim.person(from), sim.person(to)];
    // 旁人不会无故找上受控角色，被拿走过东西的会来寻仇。
    if (sim.isPlayer(a) || (sim.isPlayer(b) && !bears(sim, from, to)) || a.loc !== b.loc) continue;
    const rivalry = sim.w.relations[key].rivalry;
    const hostile = rivalry >= 4000 && a.temper.empathy < 5000;
    const mode: CombatMode = hostile ? 'hostile' : 'sparring';
    if (fighterProblem(sim, a, mode) !== null || fighterProblem(sim, b, mode) !== null || a.vitality < 700) continue;
    if (!sim.chance('duel', Math.floor((sim.c.rules.duelBP * (3000 + a.temper.ambition)) / 5000))) continue;
    const none: Party = { helpers: [], hired: [], weak: false, ask: false };
    let ours = none;
    let theirs = none;
    // 切磋点到为止，不找帮手。
    if (hostile) {
      if (outmatched(sim, a, [a], [b])) {
        if (a.temper.empathy < FEUD.ruthless && rivalry >= FEUD.hatred) return assassinate(sim, a, b, power);
        ours = gather(sim, a, [b]);
        // 打不过又凑不齐人，忍下来，仇还记着。
        if (ours.weak && !ours.ask) continue;
      }
      if (!sim.isPlayer(b)) {
        theirs = gather(sim, b, [a, ...ours.helpers.map((id) => sim.person(id))]);
        if (theirs.weak && !theirs.ask) {
          avoid(sim, b, a);
          cool(sim, from, to);
          return;
        }
      }
    }
    const asked = sim.isPlayer(b) ? 1 : ours.ask ? 0 : theirs.ask ? 1 : null;
    if (asked === null) {
      fight(sim, { from: a, to: b, mode, ours, theirs }, power);
      return;
    }
    const player = sim.w.player.id!;
    sim.w.challenge = { from, to, player, side: asked, mode, ours: ours.helpers, theirs: theirs.helpers, hired: [...ours.hired, ...theirs.hired], expires: sim.w.month + 1 };
    sim.emit('duel_challenge', [player, from, to], { target: sim.isPlayer(b) }, 3);
    return;
  }
}
