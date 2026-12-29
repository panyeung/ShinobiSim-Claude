/**
 * 瞳术，见 docs/EYES.md。三种眼各归一族，血脉里带着，靠实战和重大打击开眼、进阶；
 * 每双开了的眼另有一个独有能力，方向由开眼的经历定，在世的人里不重复。随机只用 eye 这一条流。
 */
import { EYE_ARTS } from '../../content/eyes';
import type { TechniqueDef } from '../content';
import type { Sim } from '../sim';
import { EYE_KINDS, type EyeKind, type Person, type World } from '../types';
import { shorten } from './lifespan';
import { inLine } from './lineage';
import type { EyeSchool } from './eye-types';

export const EYES: Record<EyeKind, { name: string; clan: string; bloodline: string; desc: string }> = {
  mirror: { name: '澄镜瞳', clan: 'c2', bloodline: 'b2', desc: '瞳仁清得像井水，看得穿虚实。' },
  gale: { name: '追风瞳', clan: 'c1', bloodline: 'b1', desc: '瞳色发青，连风里的沙粒都数得清。' },
  ember: { name: '余烬瞳', clan: 'c4', bloodline: 'b4', desc: '瞳底像压着没灭的炭。' },
};

export const EYE = {
  /** 开眼要到的年纪（月）。 */
  age: 144,
  /** 承继（百分数）：双亲一方、双方带着。 */
  one: 45, both: 75,
  /** 开局时本族血脉里带着眼的百分比。 */
  founding: 40,
  /** 各阶段打斗里多出的命中与闪避（万分比）。下标是阶段。 */
  sight: [0, 300, 500, 700], evade: [0, 200, 300, 500],
  /** 三阶能力额外的威力与命中。 */
  peakPower: 25, peakHit: 300,
  /** 开眼：濒死、至亲过世的机会（万分比）。 */
  wakeBrink: 2000, wakeGrief: 1500,
  /** 进二阶、三阶要打过几场，以及受打击时的机会。 */
  fights: [0, 4, 12], growBrink: 2500, growGrief: 2000, peakBP: 1000,
  /** 全世界同时活着的三阶眼上限。 */
  peakCap: 2,
  /** 用一次能力伤几分眼，按阶段；一百为盲。每一分扣的命中与闪避。 */
  wear: [0, 0, 4, 8], blind: 100, dim: 12,
  /** 进三阶折的寿（月）。 */
  peakShorten: 36,
} as const;

export const eyeArtOf = (id: string) => EYE_ARTS.find((item) => item.id === id);
export const eyeMoveName = (id: string): string | undefined => (id.startsWith('eye-') ? eyeArtOf(id.slice(4))?.name : undefined);
/** 眼是换来的、又不是自家血脉：进不了阶，能力也更费力气。 */
const foreign = (person: Person): boolean => person.eye?.foreign === true;
const stageOf = (person: Person): number => (person.eye === undefined || person.eye.wear >= EYE.blind ? 0 : person.eye.stage);

/** 这双眼此刻能用出的招。二阶起才有。 */
export function eyeMoves(person: Person): TechniqueDef[] {
  const art = person.eye?.art === undefined ? undefined : eyeArtOf(person.eye.art);
  const stage = stageOf(person);
  if (art === undefined || stage < 2) return [];
  const peak = stage >= 3;
  return [{
    id: `eye-${art.id}`, name: art.name, desc: art.desc, skill: art.skill, minXp: 0, clan: null, area: art.area, distances: art.distances,
    energy: art.energy * (foreign(person) ? 2 : 1), hit: art.hit + (peak ? EYE.peakHit : 0), power: art.power + (peak ? EYE.peakPower : 0),
    ...(art.effect === undefined ? {} : { effect: art.effect }),
  }];
}

const dimmed = (person: Person): number => (person.eye?.wear ?? 0) * EYE.dim;
export const eyeSight = (person: Person): number => (person.eye === undefined ? 0 : EYE.sight[stageOf(person)] - dimmed(person));
export const eyeEvade = (person: Person): number => (person.eye === undefined ? 0 : EYE.evade[stageOf(person)] - dimmed(person));
/** 人生事件改视力损耗；没有瞳术的人略过。 */
export function shiftWear(sim: Sim, person: Person, amount: number): void {
  const eye = person.eye;
  if (eye === undefined || amount === 0) return;
  const before = eye.wear;
  eye.wear = Math.max(0, Math.min(EYE.blind, before + amount));
  if (before < EYE.blind && eye.wear >= EYE.blind) sim.emit('eye_blind', [person.id], { eye: eye.kind }, sim.isPlayer(person) ? 3 : 2);
}

/** 同一时代不重复：在世的人占着的能力不再给别人。 */
function pickArt(people: readonly Person[], school: EyeSchool, roll: (bound: number) => number): string | undefined {
  const taken = new Set(people.filter((person) => person.died === null).map((person) => person.eye?.art));
  const free = EYE_ARTS.filter((item) => !taken.has(item.id));
  const same = free.filter((item) => item.school === school);
  const pool = same.length > 0 ? same : free;
  return pool.length === 0 ? undefined : pool[roll(pool.length)].id;
}

function wake(sim: Sim, person: Person, school: EyeSchool, why: 'brink' | 'grief'): void {
  const eye = person.eye!;
  eye.stage = 1;
  eye.art = pickArt(sim.w.people, school, (bound) => sim.int('eye', bound));
  sim.emit('eye_awakened', [person.id], { eye: eye.kind, why }, sim.isPlayer(person) ? 3 : 2);
}

function grow(sim: Sim, person: Person): void {
  const eye = person.eye!;
  eye.stage += 1;
  if (eye.stage >= 3) shorten(sim, person, 'wounds', EYE.peakShorten);
  sim.emit('eye_advanced', [person.id], { eye: eye.kind, stage: eye.stage, art: eye.art ?? '' }, sim.isPlayer(person) ? 3 : 2);
}

const peaks = (sim: Sim): number => sim.living.filter((person) => person.eye?.stage === 3).length;

/** 受到打击：没开的可能开眼，开了的可能进阶。 */
function shock(sim: Sim, person: Person, why: 'brink' | 'grief', school: EyeSchool): void {
  const eye = person.eye;
  if (eye === undefined || sim.age(person) < EYE.age || eye.wear >= EYE.blind) return;
  if (eye.stage === 0) {
    if (person.ninja > 0 && sim.chance('eye', why === 'brink' ? EYE.wakeBrink : EYE.wakeGrief)) wake(sim, person, school, why);
    return;
  }
  if (foreign(person) || eye.stage >= 3 || eye.fights < EYE.fights[eye.stage]) return;
  if (eye.stage === 2 && peaks(sim) >= EYE.peakCap) return;
  if (sim.chance('eye', eye.stage === 2 ? EYE.peakBP : why === 'brink' ? EYE.growBrink : EYE.growGrief)) grow(sim, person);
}

export interface EyeFight { used: boolean; brink: boolean; allyDown: boolean; felled: boolean; fled: boolean }

/** 一场真打之后：记场数、伤眼、也许开眼或进阶。 */
export function eyeAfter(sim: Sim, person: Person, fight: EyeFight): void {
  const eye = person.eye;
  if (eye === undefined) return;
  eye.fights = Math.min(999, eye.fights + 1);
  if (fight.used) {
    const before = eye.wear;
    eye.wear = Math.min(EYE.blind, eye.wear + EYE.wear[eye.stage]);
    if (before < EYE.blind && eye.wear >= EYE.blind) sim.emit('eye_blind', [person.id], { eye: eye.kind }, sim.isPlayer(person) ? 3 : 2);
  }
  // 开眼的经历定方向：护着倒下的同伴主守，脱身主时空，放倒过对手主攻，其余是幻。
  if (fight.brink || fight.allyDown) shock(sim, person, 'brink', fight.allyDown ? 'guard' : fight.fled ? 'space' : fight.felled ? 'attack' : 'illusion');
}

/** 出生时承继。随机数单开一流。 */
export function bornEye(sim: Sim, person: Person, parents: readonly Person[]): void {
  const kinds = parents.map((parent) => (parent.eye === undefined || parent.eye.foreign === true ? null : parent.eye.kind)).filter((kind): kind is EyeKind => kind !== null);
  if (kinds.length === 0 || sim.int('eye', 100) >= (kinds.length > 1 ? EYE.both : EYE.one)) return;
  person.eye = { kind: kinds[kinds.length > 1 ? sim.int('eye', 2) : 0], stage: 0, wear: 0, fights: 0 };
}

/** 每月：至亲过世的打击。 */
export function eyesMonth(sim: Sim): void {
  const bearers = sim.living.filter((person) => person.eye !== undefined);
  if (bearers.length === 0) return;
  const dead = sim.w.people.filter((person) => person.died === sim.w.month);
  for (const person of bearers) {
    const lost = dead.some((other) => other.parents.includes(person.id) || person.parents.includes(other.id) || sim.relation(person.id, other.id).affection >= 5000);
    if (lost) shock(sim, person, 'grief', 'illusion');
  }
}

/**
 * 世界开局与旧存档升级：三族血脉里的一部分人带着眼，每族有一位忍者已经开到二阶。
 * 受控角色只会带着，不会凭空开好。随机数由调用处给。
 */
export function initEyes(world: World, roll: (bound: number) => number): void {
  const spared = new Set([...(world.player.id === null ? [] : [world.player.id]), ...world.player.former]);
  for (const kind of EYE_KINDS) {
    const { clan, bloodline } = EYES[kind];
    const line = world.people.filter((person) => person.died === null && person.clan === clan && person.eye === undefined && inLine(world.people, person, bloodline));
    for (const person of line) if (roll(100) < EYE.founding) person.eye = { kind, stage: 0, wear: 0, fights: 0 };
    const grown = line.filter((person) => !spared.has(person.id) && person.ninja >= 1 && world.month - person.born >= 216);
    if (grown.length === 0) continue;
    const person = grown[roll(grown.length)];
    const art = pickArt(world.people, (['illusion', 'space', 'attack'] as const)[EYE_KINDS.indexOf(kind)], roll);
    person.eye = { kind, stage: 2, ...(art === undefined ? {} : { art }), wear: 0, fights: 4 };
  }
}
