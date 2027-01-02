import type { Board } from '../engine/types';
import { PLEDGES } from '../engine/types';
import { z } from 'zod';
import {
  AREAS, INDUSTRIES, CLINIC_PRICES, POP_CAUSES, POTION_IDS, SCALE_IDS, MED_FIELDS, ATTRS, AXES, BRANCH_MARKS, MOTION_KINDS, STANDS, CAREERS, CHAKRA_TRAITS, CONDITIONS, ENGINE_LINE, PROJECT_IDS, EYE_KINDS, NATURES, RELATION_DIMENSIONS, BOARDS, SKILLS, TOPICS, type GameEvent, type World, ARMS, BLOODS, GEAR_IDS, GOOD_IDS, EDGES, DUTY_ROLES, DUTY_POSTS, FORMATIONS, STRATEGIES , SCHOOL_FUNDS, SCHOOL_SKILLS, KIN_IDS, WAY_KINDS, SPY_AIMS_IDS, DUEL_MOVES, DUEL_STANCES } from '../engine/types';
import { MAX_MARKS } from '../engine/life';
import { PEACE } from '../engine/systems/envoys';
import { validSeekPlan } from '../engine/systems/seek-plan';
import { MAX_BELIEFS, validBeliefPeople } from '../engine/systems/beliefs';
import { MAX_RELAY_RECEIPTS, validRelayReceipts } from '../engine/systems/relay';
import { peopleIn } from '../engine/systems/contracts';
import type { Json } from '../engine/util';
import { CUSTOM_VALUES } from '../engine/systems/customs';

/** 外部文件里的世界在使用前必须逐字段通过这里。 */
const int = z.int();
const count = z.int().min(0);
const text = z.string().max(200);
const nullableInt = int.nullable();
const each = <K extends string, V extends z.ZodType>(keys: readonly K[], value: V) => z.strictObject(Object.fromEntries(keys.map((key) => [key, value])) as Record<K, V>);
const list = <V extends z.ZodType>(value: V, max = 4096) => z.array(value).max(max);
const skill = z.enum(SKILLS);
const progress = { left: count, total: count };

const make = z.strictObject({ edge: z.enum(EDGES), fine: z.literal(true).optional(), secret: z.literal(true).optional() });
const activity = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('train'), skill, intense: z.boolean(), squad: z.literal(true).optional(), ...progress }),
  z.strictObject({ kind: z.literal('travel'), path: list(text, 20), leg: count, legLeft: count, contract: text.nullable(), ...progress }),
  z.strictObject({ kind: z.literal('teach'), student: count, skill, ...progress }),
  z.strictObject({ kind: z.literal('learn'), nurture: z.literal(true).optional(), teacher: count, skill, ...progress, technique: text.optional(), art: text.optional() }),
  z.strictObject({ kind: z.literal('study'), art: text, ...progress }),
  z.strictObject({ kind: z.literal('sage'), ...progress }),
  z.strictObject({ kind: z.literal('project'), project: z.enum(PROJECT_IDS), ...progress }),
  z.strictObject({ kind: z.literal('rehearse'), combo: text, mates: list(count, 2), ...progress }),
  z.strictObject({ kind: z.literal('patrol'), contract: text, ...progress }),
  z.strictObject({ kind: z.literal('task'), contract: text, ...progress }),
  z.strictObject({ kind: z.literal('rest'), ...progress }),
  z.strictObject({ kind: z.literal('exam'), ...progress }),
  z.strictObject({ kind: z.literal('drill'), arm: z.enum(ARMS), ...progress }),
  z.strictObject({ kind: z.literal('gather'), good: z.enum(GOOD_IDS), ...progress }),
  z.strictObject({ kind: z.literal('forge'), item: z.enum(GEAR_IDS), make: make.optional(), ...progress }),
]);
const gene = z.tuple([int, int]);
const item = z.enum(GEAR_IDS);
const eye = z.strictObject({ kind: z.enum(EYE_KINDS), stage: z.int().min(0).max(3), art: text.optional(), wear: z.int().min(0).max(100), fights: count, foreign: z.literal(true).optional() });
const goods = z.partialRecord(z.enum(GOOD_IDS), count);
const makes = z.partialRecord(z.enum(GEAR_IDS), make);
const gear = z.strictObject({ worn: list(item, 5), pouch: list(item, 3), spare: z.partialRecord(item, count), make: makes.optional() });
const lead = z.strictObject({ doctor: count, place: text, source: z.union([z.literal('witness'), count]), learned: int });
const seek = { tried: list(lead, MAX_BELIEFS), review: count };
const seekPlan = z.discriminatedUnion('phase', [
  z.strictObject({ ...seek, phase: z.literal('travel'), lead }),
  z.strictObject({ ...seek, phase: z.literal('deferred'), reason: z.enum(['busy', 'contract', 'fever']) }),
  z.strictObject({ ...seek, phase: z.literal('waiting'), reason: z.enum(['no-lead', 'missed', 'local', 'no-route', 'outscored']) }),
]);
const relayReceipt = z.strictObject({ recipient: count, healer: count, value: text, source: z.union([z.literal('witness'), count]), learned: int });

const person = z.strictObject({
  seekPlan: seekPlan.optional(), relayReceipts: list(relayReceipt, MAX_RELAY_RECEIPTS).optional(),
  id: count, works: count.optional(), lines: z.partialRecord(z.enum(['trap', 'puppet', 'scroll']), z.strictObject({ xp: count, works: count })).optional(), goods: goods.optional(), name: z.string().min(1).max(40), surname: text, born: int, died: nullableInt, cause: z.enum(['age', 'combat', 'illness', 'executed']).nullable(),
  parents: list(count, 2), guardians: list(count, 4), clan: text.nullable(), branch: text.nullable(), loc: text, talent: each(SKILLS, z.int().min(0).max(7)), attr: each(ATTRS, count), genes: each([...ATTRS, ...CHAKRA_TRAITS] as const, gene), ninja: z.int().min(0).max(3), deeds: count, volume: count, control: count, chakra: count,
  bloodline: text.nullable(), nation: text.nullable(), settling: z.strictObject({ nation: text, since: int }).optional(), skills: each(SKILLS, count), lastTrained: each(SKILLS, int), techniques: list(text, 128), drilled: list(text, 16).optional(), natures: list(z.enum(NATURES), 2), blood: z.enum(BLOODS).nullable(), fused: nullableInt, omen: z.int().min(0).max(3), unveiled: z.boolean(), vitality: count, energy: count,
  injuries: list(z.strictObject({ area: z.enum(AREAS), level: z.int().min(1).max(3), months: count, tended: z.literal(true).optional(), worn: z.literal(true).optional() }), 4),
  scars: list(z.enum(AREAS), 4).optional(), clinic: z.enum(CLINIC_PRICES).optional(), venom: z.literal(true).optional(), shown: list(text, 128).optional(),
  potions: z.partialRecord(z.enum(POTION_IDS), count).optional(),
  honors: z.partialRecord(z.enum(BOARDS), count).optional(),
  doctor: z.strictObject({ arts: list(text, 12), cases: z.partialRecord(z.enum(MED_FIELDS), count), fame: z.int().min(0).max(1000) }).optional(),
  summon: z.strictObject({ family: text, bond: z.int().min(0).max(1000), heir: count, rest: int.optional(), sage: int.optional() }).optional(),
  way: z.strictObject({ kind: z.enum(WAY_KINDS), xp: z.int().min(0).max(1200), puppet: z.strictObject({ wear: z.int().min(0).max(100) }).optional() }).optional(),
  kin: z.strictObject({ sealed: z.literal(true).optional(), arts: z.partialRecord(z.enum(KIN_IDS), z.int().min(0).max(100)), primed: z.literal(true).optional(), armed: list(z.enum(KIN_IDS), 8).optional(), permit: int.optional(), caught: int.optional(), charge: int.optional(), corpse: z.literal(true).optional(), puppet: z.strictObject({ body: count, wear: z.int().min(1).max(100), dealt: count, taken: count }).optional(), shade: z.strictObject({ body: count, until: int, dealt: count, taken: count }).optional() }).optional(),
  captive: z.strictObject({ by: count, since: int, asked: int.optional(), war: text.optional() }).nullable(), ransomed: int.optional(), bartered: z.literal(true).optional(), escapeTried: nullableInt, freed: nullableInt,
  temper: each(AXES, count), temperDrift: each(AXES, int), stress: count, stressHigh: count,
  conditions: list(z.strictObject({ kind: z.enum(CONDITIONS), severity: z.int().min(1).max(3), since: int, until: int, calm: count }), 9), graft: z.strictObject({ donor: int, month: int, natures: list(z.enum(NATURES), 2), noBlood: z.literal(true).optional(), eye: z.literal(true).optional(), prior: eye.optional() }).optional(), eye: eye.optional(), stolen: list(z.strictObject({ clan: text, art: text, month: int, exposed: int.optional() }), 16).optional(), harvested: z.literal(true).optional(), immuneUntil: int, treated: nullableInt,
  beliefs: list(z.strictObject({ topic: z.enum(TOPICS), subject: text, value: text, confidence: count, source: z.union([z.literal('witness'), count]), learned: int }), 16),
  careers: list(z.strictObject({ career: z.enum(CAREERS), rank: z.int().min(1).max(3), since: int, issuer: text }), 3), taught: count, coins: count, gear, arms: each(ARMS, count),
  activity: activity.nullable(), goal: skill.nullable(), memories: list(z.strictObject({ event: count, month: int, salience: int }), 32), mingled: nullableInt, traits: list(text, 4), willing: z.boolean(),
  span: z.strictObject({ born: count, wounds: count.optional(), poison: count.optional(), illness: count.optional(), forbidden: count.optional(), care: count.optional(), stolen: z.int().min(1).max(240).optional(), nourished: int.optional() }), waning: z.int().min(1).max(100).optional(),
  renown: z.int().min(-1000).max(1000), life: list(z.strictObject({ event: text, option: text, month: int, other: count.nullable(), from: count.nullable(), about: text.nullable(), echo: nullableInt }), MAX_MARKS),
});
const wish = z.discriminatedUnion('kind', [z.strictObject({ kind: z.literal('technique'), technique: text }), z.strictObject({ kind: z.literal('ruin'), ruin: text }), z.strictObject({ kind: z.literal('defeat'), person: count })]);
const holder = z.discriminatedUnion('kind', [z.strictObject({ kind: z.literal('person'), id: count }), z.strictObject({ kind: z.literal('ruin'), id: text }), z.strictObject({ kind: z.literal('spoils') }), z.strictObject({ kind: z.literal('none') })]);
const permission = z.enum(['spend', 'contract', 'command']);
const resource = z.enum(['food', 'materials']);
const goal = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('courier'), province: text }), z.strictObject({ kind: z.literal('patrol'), province: text }),
  z.strictObject({ kind: z.literal('deliver'), resource, quantity: count, from: text, price: count, loaded: z.boolean() }),
  z.strictObject({ kind: z.literal('escort'), to: text, resource, quantity: count }), z.strictObject({ kind: z.literal('search'), person: count, by: count, seen: text, found: z.boolean() }),
  z.strictObject({ kind: z.literal('mediate'), a: count, b: count }), z.strictObject({ kind: z.literal('capture'), person: count, seen: text }), z.strictObject({ kind: z.literal('infiltrate'), settlement: text, done: z.boolean() }),
  z.strictObject({ kind: z.literal('errand'), errand: text, province: text }),
]);
const numbers = z.record(text, int);
const modRef = z.strictObject({ id: text, version: text, hash: text });

const boardLists = z.strictObject(Object.fromEntries(BOARDS.map((board) => [board, list(count, 10)])) as Record<Board, z.ZodArray<typeof count>>);

const projectAsk = z.strictObject({ event: count, month: int });
/** 1.104.0 项目记录的单项形状；字段与旧引擎逐项一致。 */
const legacyRunning = z.strictObject({
  id: z.enum(PROJECT_IDS), person: count, done: count, quality: count, next: count, asked: count,
  ask: projectAsk.optional(), name: text.optional(),
});
const legacyShop = z.strictObject({ owner: count, town: text, income: count });
const legacyNet = z.strictObject({ owner: count, income: count });
const legacyMove = z.strictObject({ id: text, name: text, owner: count, skill: z.enum(['ninjutsu', 'taijutsu', 'genjutsu']), power: count, hit: count });
/**
 * A：迁移前的严格字段、元素与未知键形状，不设数组长度上限。
 * 本地分支、恢复点与升级链只看它，不按外部文件限额判坏旧引擎写出的状态。
 */
const legacyProjects = z.strictObject({
  running: z.array(legacyRunning),
  shops: z.array(legacyShop),
  nets: z.array(legacyNet),
  moves: z.array(legacyMove),
});
/** B：A 加上 1.104.0 外部文件的数组限额，只在导入文件迁移拆分前使用。 */
const legacyProjectsFile = z.strictObject({
  running: z.array(legacyRunning).max(8),
  shops: z.array(legacyShop).max(64),
  nets: z.array(legacyNet).max(64),
  moves: z.array(legacyMove).max(64),
});
/** 旧档项目记录是否严格符合旧形状（无数组长度上限）；只判断，不改动传入对象。 */
export const legacyProjectsValid = (projects: unknown): boolean => legacyProjects.safeParse(projects).success;
/** 旧档项目记录是否符合旧形状与旧文件数组限额；只用于外部文件导入。 */
export const legacyProjectsFileValid = (projects: unknown): boolean => legacyProjectsFile.safeParse(projects).success;

const peaceTerms = z.strictObject({ payer: text, coins: count.max(PEACE.coins), town: z.boolean(), vassal: z.boolean(), captives: z.boolean(), years: int.min(1).max(PEACE.years) });
export const worldSchema: z.ZodType<World> = z.strictObject({
  format: z.literal(1), engine: text, line: z.literal(ENGINE_LINE), id: text, seed: text, contentHash: text, mods: list(modRef, 16), startMonth: count, month: count, revision: count, nextEvent: count, serial: count,
  scale: z.enum(SCALE_IDS).optional(), rng: numbers, bloods: list(z.enum(BLOODS), 5), people: list(person, 20_000), relations: z.record(z.string().regex(/^\d+>\d+$/), each(RELATION_DIMENSIONS, int)), mentors: list(z.string().regex(/^\d+>\d+$/), 100_000),
  player: z.strictObject({
    id: count.nullable(), chosen: z.boolean(), unrestricted: z.boolean(), sandboxed: z.boolean(), retired: nullableInt, former: list(count, 256), heir: count.nullable(), will: wish.nullable(), charge: z.strictObject({ wish, from: count, month: int }).nullable(),
    match: z.strictObject({ month: int, person: count.nullable(), home: z.string(), seen: int, credit: z.literal(true).optional() }).nullable(),
    assist: z.strictObject({ enabled: z.boolean(), focus: skill.nullable(), allowTravel: z.boolean(), restBelow: count, seekTreatment: z.boolean(), requestQualifications: z.boolean() }),
    orders: list(z.strictObject({ when: z.enum(['always', 'energy_below', 'vitality_below', 'ally_down', 'enemy_exposed']), threshold: count, action: z.enum(['advance', 'strike', 'guard', 'feint', 'restrain', 'assist', 'retreat', 'finish', 'tool', 'aid', 'summon', 'sage', 'puppet']), technique: text.nullable() }), 8),
    loot: z.strictObject({ gear: z.boolean(), coins: z.boolean(), artifacts: z.boolean() }),
    dossiers: list(z.strictObject({ person: count, month: int, arts: list(text, 160), full: z.literal(true).optional() }), 100).optional(),
    duel: z.strictObject({ command: z.record(z.string(), z.json()).nullable(), choices: list(z.strictObject({ move: z.enum([...DUEL_MOVES, 'auto']), technique: text.nullable(), target: count.nullable(), stance: z.enum(DUEL_STANCES), focus: count.nullable() }), 600) }).optional(),
  }),
  settings: z.strictObject({ lifespanBP: z.int().min(5000).max(20000), manualBirth: z.boolean() }),
  provinces: list(text, 64),
  settlements: list(z.strictObject({ id: text, name: text, province: text, population: count, trend: z.strictObject({ delta: int, causes: list(z.enum(POP_CAUSES), 4) }).optional(), stock: each(['food', 'materials', 'coins'] as const, count), goods: goods.optional(), mines: goods.optional(), parent: text.nullable(), founded: int, short: z.boolean(), arrears: count.optional(), books: z.strictObject({ commission: count, industry: count, tax: count, stipend: count, upkeep: count, remit: count, grant: count }).optional() }), 64),
  money: z.strictObject({ in: count, out: count }),
  loans: list(z.strictObject({
    id: text, borrower: z.strictObject({ kind: z.enum(['village', 'nation', 'clan', 'person']), id: text }),
    lender: z.union([z.strictObject({ kind: z.enum(['daimyo', 'merchant']) }), z.strictObject({ kind: z.enum(['nation', 'clan', 'person']), id: text })]),
    principal: count, owed: count, rate: count, since: int, missed: count, pledge: z.enum(PLEDGES).optional(), land: text.optional(),
  }), 32).optional(),
  defaulters: list(text, 32).optional(),
  offices: list(z.strictObject({ settlement: text, holder: count.nullable(), threat: int.optional() }), 64),
  delegations: list(z.strictObject({ id: text, settlement: text, from: count, to: count, permissions: list(permission, 3), until: int }), 64),
  clans: list(z.strictObject({ mines: goods.optional(), id: text, leader: count.nullable(), vacant: count, calm: count, elders: list(count, 3).optional(), backed: count.optional(), contest: z.strictObject({ until: int, stand: z.literal(true).optional(), vote: count.optional() }).optional(), purse: z.strictObject({ coins: count }).optional(), loanAsk: z.strictObject({ person: count, amount: count, until: int }).optional(), industries: list(z.strictObject({ kind: z.enum(INDUSTRIES), level: z.int().min(1).max(3), staff: list(count, 3) }), 5).optional(), house: z.strictObject({ name: text, surname: text, home: text, bloodline: text, technique: text, founded: int }).optional(), budget: z.strictObject({ stipend: z.boolean(), training: z.boolean(), healing: z.boolean(), gear: z.boolean() }).optional() }), 32),
  clanAllies: list(z.strictObject({ a: text, b: text, since: int }), 16).optional(),
  clanWars: list(z.strictObject({ a: text, b: text, since: int, score: int, rounds: count, joined: z.literal(true).optional() }), 16).optional(),
  clanTruces: z.record(text, int).optional(),
  clanTies: z.record(text, z.int().min(-100).max(100)).optional(),
  clanMerit: z.record(text, count).optional(),
  guests: list(z.strictObject({ person: count, clan: text }), 4096).optional(),
  clanCooldown: z.record(text, int).optional(),
  branches: list(z.strictObject({ id: text, clan: text, name: text, founder: count, head: count, seat: text, founded: int, marks: list(z.enum(BRANCH_MARKS), 2), claim: nullableInt }), 32),
  council: z.strictObject({ motion: z.strictObject({ kind: z.enum(MOTION_KINDS), clan: text, person: count, player: count, branch: text.nullable(), expires: int, stand: z.enum(STANDS).nullable() }).nullable(), after: int }),
  contracts: list(z.strictObject({ id: text, issuer: text, goal, reward: count, escrow: count, created: int, deadline: int, taker: count.nullable() }), 48),
  lastEncounter: int, acted: numbers,
  teams: list(z.strictObject({ combo: text, members: list(count, 3), since: int }), 4096).optional(),
  squads: list(z.strictObject({ medic: count.optional(), leader: count, members: list(z.strictObject({ id: count, since: int, apart: count }), 3), since: int, cautious: z.boolean().optional() }), 24).optional(),
  exam: z.strictObject({
    next: int, turn: count, seen: list(count, 4096),
    session: z.strictObject({
      host: text, stage: z.union([z.literal(1), z.literal(2), z.literal(3)]), judge: z.enum(['strict', 'normal', 'lenient']),
      show: z.boolean(), keep: z.boolean(), joined: z.boolean(), wins: numbers, domestic: z.literal(true).optional(),
      teams: list(z.strictObject({ nation: text, members: list(count, 3), squad: count.optional() }), 48),
      ask: z.strictObject({ person: count, role: z.enum(['entrant', 'leader', 'examiner']) }).optional(),
    }).nullable(),
  }).optional(),
  hospitals: list(z.strictObject({ settlement: text, staff: list(count, 3), owner: count.optional() }), 64).optional(),
  schools: list(z.strictObject({ settlement: text, major: z.enum(SCHOOL_SKILLS), teachers: list(count, 3) }), 64).optional(),
  bonds: list(z.strictObject({ pupil: count, mentor: count, skill, heir: z.literal(true).optional(), last: int.optional(), honored: z.literal(true).optional() }), 4096).optional(),
  breakthrough: z.strictObject({ pupil: count, mentor: count, kind: z.enum(['fight', 'setback', 'heart']), expires: int }).optional(),
  squadOffer: z.strictObject({ from: count, to: count, kind: z.enum(['invite', 'ask']), expires: int }).optional(),
  beasts: list(z.strictObject({ id: z.int().min(1).max(9), host: count.nullable(), province: text.nullable(), tame: z.int().min(0).max(1000), since: int, back: int.optional(), rampaged: int.optional() }), 9).optional(),
  sealing: z.strictObject({ after: z.record(text, int), offer: z.strictObject({ beast: z.int().min(1).max(9), person: count, nation: text, expires: int }).optional(), wish: z.strictObject({ person: count, until: int }).optional() }).optional(),
  blades: z.strictObject({ nation: text, swords: list(z.strictObject({ holder: count.nullable(), member: z.boolean(), lost: text.optional() }), 7), disbanded: int.optional(), lonely: count.optional() }).optional(),
  wards: list(z.strictObject({ settlement: text, level: z.int().min(0).max(3), until: int }), 64).optional(),
  roots: list(z.strictObject({ nation: text, leader: count, aim: z.enum(['seize', 'guard']), members: list(count, 8), since: int, exposure: z.int().min(0).max(100) }), 16).optional(),
  rootCooldown: z.record(text, int).optional(),
  rootOffer: z.strictObject({ person: count, nation: text, expires: int }).optional(),
  spying: z.strictObject({
    op: z.strictObject({ person: count, settlement: text, aim: z.enum(SPY_AIMS_IDS), stage: z.int().min(0).max(3), exposure: z.int().min(0).max(100), contract: text.optional(), blown: z.literal(true).optional() }).optional(),
    plants: list(z.strictObject({ person: count, by: text, at: text, since: int }), 128),
    cases: list(z.strictObject({ person: count, nation: text, from: text, since: int, doomed: int.optional() }), 4096),
    found: list(count, 128), cooldown: z.record(text, int).optional(),
    offer: z.strictObject({ person: count, nation: text, expires: int }).optional(),
    turned: z.strictObject({ person: count, nation: text, handler: count, since: int, exposure: z.int().min(0).max(100) }).optional(),
  }).optional(),
  anbu: z.strictObject({
    members: list(z.strictObject({ person: count, nation: text, since: int, exposure: z.int().min(0).max(100), refusals: list(int, 16), victims: list(count, 512).optional() }), 256),
    exposed: list(count, 4096), captains: z.record(text, count), direct: z.literal(true).optional(),
    offer: z.strictObject({ person: count, nation: text, expires: int }).optional(),
    order: z.strictObject({ kind: z.enum(['kill', 'hunt', 'guard', 'spy']), target: count, person: count, expires: int }).optional(),
    board: z.strictObject({ person: count, missions: list(z.strictObject({ kind: z.enum(['kill', 'hunt', 'guard', 'spy']), target: count }), 8) }).optional(),
    retry: z.strictObject({ person: count, month: int }).optional(),
  }).optional(),
  underground: z.strictObject({
    gangs: list(z.strictObject({ id: count, name: text, leader: count, members: list(count, 8), base: text, founded: int, coins: count, aim: z.enum(['money', 'grudge', 'ambition', 'idle']).optional(), split: z.int().min(0).max(100).optional(), patron: text.optional(), hunt: z.strictObject({ beast: count, since: int }).optional(), huntAfter: int.optional() }), 8),
    markets: list(z.strictObject({ settlement: text, gang: count.nullable() }), 3),
    orders: list(z.strictObject({ kind: z.enum(['rob', 'kidnap', 'kill']), client: count, target: count, gang: count, price: count, expires: int, nation: text.optional() }), 64), next: count.optional(),
    sale: z.strictObject({ beast: count, gang: count, nation: text, price: count, expires: int }).optional(),
    duty: z.strictObject({ board: list(z.strictObject({ kind: z.enum(['rob', 'kidnap', 'kill']), target: count }), 4), order: z.strictObject({ kind: z.enum(['rob', 'kidnap', 'kill']), target: count, expires: int }).optional(), refusals: list(int, 16) }).optional(),
  }).optional(),
  rankings: z.strictObject({ month: int, all: boardLists, nations: z.record(text, boardLists), houses: list(text, 10).optional(), villages: list(text, 10).optional(), tally: z.record(text, count).optional() }).optional(),
  rogues: list(z.strictObject({ person: count, from: text, since: int, cause: z.enum(['infamy', 'grudge', 'chose', 'unpaid', 'crime', 'plot', 'forbidden']), lying: z.literal(true).optional(), band: count.optional(), jailed: int.optional() }), 64), warned: int.optional(),
  kinCases: list(z.strictObject({ person: count, art: z.enum(KIN_IDS), month: int, victims: list(count, 8), own: z.literal(true).optional() }), 64).optional(),
  nations: list(z.strictObject({ healthFund: z.enum(SCHOOL_FUNDS).optional(), id: text, name: text, capital: text, members: list(text, 32), clan: text, legitimacy: count, ruler: count.nullable(), vacant: count, founded: int, lastSecession: nullableInt, schooling: z.strictObject({ fund: z.enum(SCHOOL_FUNDS), war: z.boolean() }).optional(), purse: z.strictObject({ coins: count }), embargo: list(text, 8).optional(), allowed: list(z.enum(KIN_IDS), 8).optional(), rank: z.enum(['great', 'small']).optional(), overlord: text.optional(), bound: int.optional(), tax: z.enum(['low', 'mid', 'high']), arrears: count.optional(), customs: z.strictObject({
    succession: z.enum(CUSTOM_VALUES.succession), captives: z.enum(CUSTOM_VALUES.captives), contracts: z.enum(CUSTOM_VALUES.contracts), outsiders: z.enum(CUSTOM_VALUES.outsiders),
    changed: z.strictObject({ succession: int.optional(), captives: int.optional(), contracts: int.optional(), outsiders: int.optional() }), peace: int, decreed: int.optional(), petitioned: int.optional(),
  }) }), 12),
  blueprints: list(text, 32),
  institutions: list(z.strictObject({ id: text, blueprint: text, settlement: text, status: z.enum(['active', 'declining']), founded: int, roles: list(count.nullable(), 4), unpaid: count, vacant: count, declining: count }), 30),
  knowledge: list(z.strictObject({ id: text, status: z.enum(['known', 'unknown', 'lost']), invented: nullableInt, inventor: count.nullable(), carriers: list(count, 8), archive: text.nullable(), refined: count.optional() }), 64),
  research: list(z.strictObject({ id: text, institution: text, knowledge: text, started: int, points: count, stalled: count, overshoot: count }), 32),
  wars: list(z.strictObject({ id: text, aggressor: text, defender: text, declared: int, score: int, foodA: count, foodD: count, materialsA: count, materialsD: count, casualtiesA: count, casualtiesD: count, vacantA: count, vacantD: count, via: text.optional(), aid: text.optional(), backer: text.optional(), mercs: list(count, 3).optional(), morale: z.tuple([int, int]).optional(), trampled: list(text, 12).optional() }), 4),
  truces: list(z.strictObject({ a: text, b: text, until: int, treaty: z.literal(true).optional() }), 64), alliances: list(z.strictObject({ a: text, b: text, since: int, until: int }), 8), casualties: count, distrust: list(z.strictObject({ nation: text, until: int }), 64).optional(), parley: z.strictObject({ offer: z.strictObject({ war: text, nation: text, terms: peaceTerms, expires: int }).optional(), mission: z.strictObject({ war: text, nation: text, person: count, role: z.enum(['envoy', 'escort']), terms: peaceTerms, expires: int }).optional() }).optional(), popChange: int.optional(), foundingCooldown: numbers, bidCooldown: numbers,
  ruins: list(z.strictObject({ id: text, province: text, status: z.enum(['sealed', 'open', 'depleted', 'collapsed']), broken: z.boolean(), held: text.nullable(), relic: text.nullable(), explorations: count, erosion: count, lastExplored: nullableInt }), 8),
  artifacts: list(z.strictObject({
    id: text, status: z.enum(['intact', 'lost', 'destroyed']), holder,
    forged: z.strictObject({ item, name: z.string().min(1).max(16), maker: count, deeds: count, namer: count.optional(), make: make.optional() }).optional(),
    provenance: list(z.strictObject({ month: int, kind: z.enum(['forged', 'recorded', 'recovered', 'granted', 'inherited', 'gifted', 'taken', 'lost', 'destroyed']), from: holder, to: holder })),
  }), 256),
  creatures: list(z.strictObject({
    id: text, province: text, alive: z.boolean(), goal: z.enum(['guard', 'hoard', 'seek_pact', 'hunt', 'wander']), target: count.nullable(), goalUntil: int, huntCooldown: int,
    memory: list(z.strictObject({ month: int, kind: z.enum(['attacked', 'pacted', 'broken', 'driven_off', 'sighted']), person: count.nullable() }), 8),
  }), 8),
  vows: list(text, 32), paths: list(text, 32),
  pacts: list(z.strictObject({ id: text, kind: text, patron: text, partner: count, settlement: text, started: int, until: int, breaches: count, own: z.literal(true).optional(), lapses: z.literal(true).optional() }), 8),
  realms: list(z.strictObject({ id: text, open: z.boolean(), visitor: count.nullable(), inside: count, trap: count, passes: count, fails: count }), 8),
  omens: list(text, 512).optional(),
  duty: z.strictObject({ call: z.strictObject({ war: text, person: count, role: z.enum(DUTY_ROLES), expires: int }).nullable(), join: z.strictObject({ war: text, person: count, post: z.enum(DUTY_POSTS), formation: z.enum(FORMATIONS).optional() }).nullable(), war: text.nullable(), strategy: z.enum(STRATEGIES).optional() }).optional(),
  challenge: z.strictObject({ from: count, to: count, player: count, side: z.union([z.literal(0), z.literal(1)]), mode: z.enum(['sparring', 'hostile']), ours: list(count, 2), theirs: list(count, 2), hired: list(count, 4), expires: int, hunt: z.literal(true).optional(), raid: z.strictObject({ gang: count, job: z.enum(['rob', 'kidnap', 'kill', 'suppress', 'takeover']) }).optional(), board: z.enum(BOARDS).optional() }).optional(),
  offerings: list(z.strictObject({ patron: text, person: count, streak: count, last: int }), 64).optional(),
  study: z.strictObject({ person: count, knowledge: text, points: count, away: count }).optional(),
  projects: z.strictObject({
    running: list(z.strictObject({
      runId: z.string().min(1).max(200), id: z.enum(PROJECT_IDS), person: count, owner: count, previous: count.optional(),
      town: text.nullable(), fee: count, revision: count, done: count, quality: count, next: count, asked: count,
      ask: projectAsk.optional(), name: text.optional(),
    }), 8),
    pending: list(z.strictObject({
      runId: z.string().min(1).max(200), id: z.literal('shop'), person: count, owner: count, previous: count,
      town: text.nullable(), fee: count, revision: z.int().min(1), done: count, quality: count, next: count, asked: count, name: text.optional(),
    }), 8),
    sealed: list(z.strictObject({
      runId: z.string().min(1).max(200), id: z.literal('shop'), owner: count, previous: count,
      town: text.nullable(), fee: count, revision: z.int().min(1), done: count, quality: count, next: count, asked: count, name: text.optional(),
    }), 256),
    shops: list(z.strictObject({ owner: count, town: text, income: count }), 64),
    nets: list(z.strictObject({ owner: count, income: count }), 64),
    moves: list(z.strictObject({ id: text, name: text, owner: count, skill: z.enum(['ninjutsu', 'taijutsu', 'genjutsu']), power: count, hit: count }), 64),
  }).optional(),
  kindling: list(z.strictObject({ person: count, path: text, months: count, spent: z.literal(true).optional() }), 8).optional(),
  awakenings: list(z.strictObject({ person: count, path: text, achieved: int, wear: count, active: z.boolean(), own: z.literal(true).optional() }), 256),
  spoils: list(z.strictObject({ taker: count, from: count, killed: z.boolean(), owed: z.boolean(), gear: list(item, 1000), coins: count, artifacts: list(text, 16), goods: goods.optional(), make: makes.optional() }), 256),
  grudges: list(z.strictObject({ from: count, to: count, value: count }), 64),
  commissions: list(z.strictObject({ crafter: count, client: count, item, fee: count, wage: count, town: text, short: z.literal(true).optional(), make: make.optional() }), 128).optional(),
  workshops: list(z.strictObject({ owner: count, town: text, since: int, apprentices: list(count, 1000) }), 1000).optional(),
  secrets: list(z.strictObject({ id: text, name: text, item: z.enum(GEAR_IDS), inventor: count, holders: list(count, 16) }), 256).optional(),
  bid: z.strictObject({ client: count, item, expires: int }).optional(),
  couples: list(z.strictObject({ a: count, b: count, since: int, lastBirth: nullableInt, due: nullableInt }), 1024),
  counters: numbers, ruleStates: list(z.strictObject({ rule: text, subject: text, last: int, count })), pending: list(z.strictObject({ id: text, rule: text, person: count, expires: int }), 4),
  scenario: z.strictObject({ id: text, done: list(nullableInt, 8), finished: z.boolean() }).nullable(),
  crossroads: list(z.strictObject({ id: text, event: text, person: count, other: count.nullable(), about: text.nullable(), expires: int }), 256),
  story: z.strictObject({ story: text, person: count, roles: z.record(text, count), step: text, begun: int, since: int, expires: int, place: text.nullable(), lost: list(text, 8) }).nullable(),
  told: list(z.strictObject({ story: text, person: count, month: int, end: text.nullable() }), 4096),
});

const json: z.ZodType<Json> = z.lazy(() => z.union([z.null(), z.boolean(), int, z.string().max(2000), z.array(json).max(2000), z.record(z.string().max(100), json)]));
export const eventSchema: z.ZodType<GameEvent> = z.strictObject({ id: count, month: int, type: z.string().max(40), who: list(count, 32), data: z.record(z.string().max(100), json), weight: z.union([z.literal(1), z.literal(2), z.literal(3)]) });

/** 引用完整性：所有人物编号都必须存在，否则后续代码会越界。 */
export function danglingPeople(world: World): boolean {
  const size = world.people.length;
  const bad = (id: number | null): boolean => id !== null && id >= size;
  return bad(world.player.id)
    || (world.story !== null && [world.story.person, ...Object.values(world.story.roles)].some(bad)) || world.told.some((item) => bad(item.person)) || world.player.former.some(bad)
    || world.crossroads.some((item) => bad(item.person) || bad(item.other))
    || (world.challenge !== undefined && [world.challenge.from, world.challenge.to, world.challenge.player, ...world.challenge.ours, ...world.challenge.theirs, ...world.challenge.hired].some(bad))
    || world.wars.some((item) => (item.mercs ?? []).some(bad))
    || world.people.some((item) => [...item.parents, ...item.guardians].some(bad) || item.life.some((mark) => bad(mark.other) || bad(mark.from)) || (item.captive !== null && bad(item.captive.by))
      || (item.activity?.kind === 'teach' && bad(item.activity.student)) || (item.activity?.kind === 'learn' && bad(item.activity.teacher)) || (item.activity?.kind === 'rehearse' && item.activity.mates.some(bad))
      || !validSeekPlan(world, item)
      || !validRelayReceipts(item, size, world.provinces)
      || item.beliefs.some((belief) => !validBeliefPeople(belief, size)))
    || [...Object.keys(world.relations), ...world.mentors].some((key) => key.split('>').some((id) => Number(id) >= size))
    || (world.projects?.running ?? []).some((run) => bad(run.person) || bad(run.owner) || (run.previous !== undefined && bad(run.previous)))
    || (world.projects?.pending ?? []).some((run) => bad(run.person) || bad(run.owner) || bad(run.previous))
    || (world.projects?.sealed ?? []).some((run) => bad(run.owner) || bad(run.previous))
    || [...world.offices.map((item) => item.holder), ...world.clans.map((item) => item.leader), ...world.clans.flatMap((item) => [...(item.elders ?? []), item.backed ?? null, item.contest?.vote ?? null, ...(item.industries ?? []).flatMap((industry) => industry.staff)]), ...(world.guests ?? []).map((item) => item.person), ...world.branches.flatMap((item) => [item.founder, item.head]), ...(world.council.motion === null ? [] : [world.council.motion.person, world.council.motion.player]), ...(world.duty?.call == null ? [] : [world.duty.call.person]), ...world.contracts.flatMap((item) => [item.taker, ...peopleIn(item.goal)]), ...world.institutions.flatMap((item) => item.roles),
      ...world.knowledge.flatMap((item) => [...item.carriers, item.inventor]), ...world.delegations.flatMap((item) => [item.from, item.to]), ...world.couples.flatMap((item) => [item.a, item.b]),
      ...world.pacts.map((item) => item.partner), ...world.realms.map((item) => item.visitor), ...world.awakenings.map((item) => item.person), ...(world.teams ?? []).flatMap((item) => item.members), ...(world.squads ?? []).flatMap((item) => [item.leader, ...item.members.map((member) => member.id)]), ...(world.schools ?? []).flatMap((item) => item.teachers), ...(world.bonds ?? []).flatMap((item) => [item.pupil, item.mentor]), ...(world.breakthrough === undefined ? [] : [world.breakthrough.pupil, world.breakthrough.mentor]), ...(world.squadOffer === undefined ? [] : [world.squadOffer.from, world.squadOffer.to]), ...(world.parley?.mission === undefined ? [] : [world.parley.mission.person]), ...(world.exam?.seen ?? []), ...(world.exam?.session?.teams ?? []).flatMap((item) => item.members), ...world.creatures.map((item) => item.target), ...world.pending.map((item) => item.person),
      ...world.nations.map((item) => item.ruler)].some(bad);
}
