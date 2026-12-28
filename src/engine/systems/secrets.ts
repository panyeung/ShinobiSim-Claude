/** 秘传的请授、偷卷轴与追究，见 docs/SECRETS.md。随机只用 secret 这一条流。 */
import type { TechniqueDef } from '../content';
import { present, type Sim } from '../sim';
import type { Person } from '../types';
import { clamp } from '../util';
import { clanState } from './clan';
import { bornTo, clanOfArt, expose, hasBody, joined } from './clan-art';
import { runCombat } from './combat';
import { bodyReady } from './grade';

export const SECRET = {
  /** 族长肯点头的信任。 */
  trust: 1500,
  /** 偷卷轴：体力、起步成算、上下限（万分比）。 */
  energy: 300, base: 2500, least: 1000, most: 6000,
  caughtRenown: 60,
  /** 每月败露的机会，身在那一族本家所在的省翻三倍。 */
  exposeBP: 200,
  /** 败露后每月有人找上门的机会；追究几个月后作罢。 */
  huntBP: 800, pursue: 36,
  /** 电脑角色请授、偷学的机会。 */
  npcAskBP: 30, npcStealBP: 10,
} as const;

export const artOfClan = (sim: Sim, clan: string): TechniqueDef | undefined => {
  const def = sim.c.clans.find((item) => item.id === clan);
  const art = def === undefined ? undefined : sim.c.techniques.find((item) => item.id === def.technique);
  // 自立的家族拿公开的招当家传，没有秘传可言。
  return art?.clan === clan ? art : undefined;
};

const homeOfClan = (sim: Sim, clan: string): string => sim.settlement(sim.c.get('clans', clan).home).province;

/** 两条路共同的门槛。 */
function artProblemFor(sim: Sim, actor: Person, art: TechniqueDef | undefined): string | null {
  if (art === undefined) return 'INVALID_VALUE';
  if (actor.techniques.includes(art.id)) return 'CLAN_ART_KNOWN';
  if (bornTo(sim, actor, clanOfArt(sim, art)!)) return 'CLANART_NATIVE';
  if (!hasBody(sim, actor, art)) return 'CLANART_BODY';
  return actor.skills[art.skill] * 2 >= art.minXp && bodyReady(actor, art) ? null : 'CLAN_ART_EARLY';
}

export function askProblem(sim: Sim, actor: Person, clan: string): string | null {
  const problem = artProblemFor(sim, actor, artOfClan(sim, clan));
  if (problem !== null) return problem;
  if (!joined(sim, actor, clan)) return 'CLANART_NOT_KIN';
  const id = clanState(sim, clan)?.leader ?? null;
  if (id === null) return 'CLAN_NO_LEADER';
  const leader = sim.person(id);
  if (!present(leader) || leader.loc !== actor.loc) return 'CLANART_ASK_AWAY';
  return sim.relation(id, actor.id).trust >= SECRET.trust ? null : 'CLANART_DECLINED';
}

export function ask(sim: Sim, actor: Person, clan: string): void {
  const art = artOfClan(sim, clan)!;
  const leader = clanState(sim, clan)!.leader!;
  actor.techniques.push(art.id);
  sim.relate(actor.id, leader, { obligation: 1000, trust: 300 });
  sim.emit('technique_learned', [actor.id, leader], { technique: art.id, from: leader }, sim.isPlayer(actor) ? 3 : 1);
}

export const stealOdds = (person: Person): number =>
  clamp(SECRET.base + Math.floor((person.attr.agi + person.attr.foc - 8000) / 4), SECRET.least, SECRET.most);

export function scrollStealProblem(sim: Sim, actor: Person, clan: string): string | null {
  const problem = artProblemFor(sim, actor, artOfClan(sim, clan));
  if (problem !== null) return problem;
  if (sim.minor(actor) || actor.ninja < 1) return 'CLAN_ART_EARLY';
  if (actor.loc !== homeOfClan(sim, clan)) return 'CLANART_NOT_HERE';
  if (sim.isPlayer(actor) && sim.acted('scroll')) return 'ALREADY_ACTED';
  return actor.energy < SECRET.energy ? 'INSUFFICIENT_ENERGY' : null;
}

export function stealScroll(sim: Sim, actor: Person, clan: string): void {
  const art = artOfClan(sim, clan)!;
  actor.energy -= SECRET.energy;
  if (sim.isPlayer(actor)) sim.markActed('scroll');
  if (sim.chance('secret', stealOdds(actor))) {
    actor.techniques.push(art.id);
    (actor.stolen ??= []).push({ clan, art: art.id, month: sim.w.month });
    sim.emit('scroll_stolen', [actor.id], { clan, technique: art.id }, sim.isPlayer(actor) ? 3 : 1);
    return;
  }
  sim.fame(actor, -SECRET.caughtRenown);
  for (const other of sim.living) if (other.clan === clan && other.id !== actor.id) sim.relate(other.id, actor.id, { rivalry: 2000, trust: -1500 });
  sim.emit('scroll_caught', [actor.id], { clan }, sim.isPlayer(actor) ? 3 : 2);
}

/** 追到了：打得过偷学的人，就废掉偷去的那一招。 */
function hunt(sim: Sim, thief: Person, clan: string, art: string, power: (person: Person) => number): void {
  const hunters = sim.living.filter((other) => other.id !== thief.id && other.clan === clan && !sim.isPlayer(other) && other.loc === thief.loc && present(other)
    && other.activity === null && other.ninja > 0 && !sim.minor(other));
  if (hunters.length === 0) return;
  const hunter = sim.pick('secret', hunters);
  sim.emit('secret_hunt', [hunter.id, thief.id], { clan }, sim.isPlayer(thief) ? 3 : 1);
  const { down } = runCombat(sim, { mode: 'hostile', objective: 'defeat', sides: [[hunter.id], [thief.id]], orders: sim.isPlayer(thief) ? { [thief.id]: sim.w.player.orders } : {} }, power);
  if (hunter.died !== null || thief.died !== null || down.includes(hunter.id) || !down.includes(thief.id)) return;
  thief.techniques = thief.techniques.filter((id) => id !== art);
  if (sim.isPlayer(thief)) sim.w.player.orders = sim.w.player.orders.filter((order) => order.technique !== art);
  drop(thief, clan);
  sim.emit('secret_reclaimed', [thief.id, hunter.id], { clan, technique: art }, sim.isPlayer(thief) ? 3 : 2);
}

function drop(person: Person, clan: string): void {
  person.stolen = person.stolen!.filter((item) => item.clan !== clan);
  if (person.stolen.length === 0) delete person.stolen;
}

export function secretsMonth(sim: Sim, power: (person: Person) => number): void {
  for (const person of sim.living.slice()) {
    for (const entry of [...(person.stolen ?? [])]) {
      if (person.died !== null) break;
      if (entry.exposed === undefined) {
        if (sim.chance('secret', SECRET.exposeBP * (person.loc === homeOfClan(sim, entry.clan) ? 3 : 1))) expose(sim, person, entry.clan);
      } else if (sim.w.month - entry.exposed >= SECRET.pursue) drop(person, entry.clan);
      else if (present(person) && sim.chance('secret', SECRET.huntBP)) hunt(sim, person, entry.clan, entry.art, power);
    }
    if (person.died !== null || sim.isPlayer(person) || !present(person) || person.ninja < 1 || sim.minor(person)) continue;
    // 嫁进来的人偶尔求到族长面前；野心大、心肠硬的人偶尔动卷轴的念头。
    const own = person.clan;
    if (own !== null && askProblem(sim, person, own) === null && sim.chance('secret', SECRET.npcAskBP)) ask(sim, person, own);
    if (person.temper.ambition < 8000 || person.temper.empathy >= 3500) continue;
    const near = sim.c.clans.find((clan) => homeOfClan(sim, clan.id) === person.loc && scrollStealProblem(sim, person, clan.id) === null);
    if (near !== undefined && sim.chance('secret', SECRET.npcStealBP)) stealScroll(sim, person, near.id);
  }
}
