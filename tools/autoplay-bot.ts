/**
 * 自动试玩的模拟玩家：每个月列出能做的事，按性情挑着做，并记下用到与见到的东西。
 * 只通过 check 与 execute 玩，和界面走同一条路。随机数用自己的流，同样的参数总得到同样的一局。
 */
import { DUTY_CHOICES } from '../src/engine/types';
import { barterable } from '../src/engine/systems/captivity';
import { advanceMonth } from '../src/engine/advance';
import { check, execute, type Command, type CommandType } from '../src/engine/commands';
import { problems } from '../src/engine/invariants';
import { lifeDef } from '../src/engine/life';
import type { Content } from '../src/engine/registry';
import { draw } from '../src/engine/rng';
import { choices } from '../src/engine/systems/branch';
import { MARRIAGE_AGE, Sim } from '../src/engine/sim';
import { ADDED, added, curiosity, LATER, nearby, RARE_ADDED, some, type Ctx } from './autoplay-commands';
import { closeKin, partnerOf } from '../src/engine/systems/family';
import { needsTeacher } from '../src/engine/systems/grade';
import { complete } from '../src/engine/systems/blood';
import { combosOf } from '../src/engine/systems/combo';
import { FESTIVAL_CHOICES, festivalFor, festivalOpen } from '../src/engine/systems/festival';
import { storyStep } from '../src/engine/story';
import { postings } from '../src/engine/systems/jobs';
import { wishChoices } from '../src/engine/systems/legacy';
import { heirsOf } from '../src/engine/systems/death';
import { incumbentScore, officeScore } from '../src/engine/systems/office';
import { challengeScore, reigningScore } from '../src/engine/systems/rise';
import { heldBy } from '../src/engine/systems/supernatural';
import { CAREERS, SKILLS, type GameEvent, type World } from '../src/engine/types';
import { createWorld } from '../src/engine/worldgen';
import { LORE_DATA } from '../src/content/lore';
import { experience, fitting, openParts } from '../src/ui/lore';
import { CUSTOM_KINDS, CUSTOM_VALUES } from '../src/engine/systems/customs';
import { NINJA } from '../src/engine/systems/ninja';
import { COMBAT_SKILLS } from '../src/engine/types';

/** 开局设置与沙盒用的命令，不算游戏里的功能，不试。 */
export const SETUP_COMMANDS: readonly string[] = ['sandbox', 'sandboxBirth', 'selectStart', 'observe', 'createProtagonist', 'assist', 'setOrders'];

type Make = (ctx: Ctx) => Command[];

/** 还没成家时，先找能结为伴侣、又处得来的人往来：总找最亲近的那个，关系才积得起来。 */
function courting(ctx: Ctx): number[] {
  const { sim, me } = ctx;
  if (partnerOf(sim, me.id) !== null || sim.age(me) < MARRIAGE_AGE) return [];
  return nearby(ctx).filter((id) => {
    const other = sim.person(id);
    return sim.age(other) >= MARRIAGE_AGE && Math.abs(other.born - me.born) <= 180 && partnerOf(sim, id) === null && !closeKin(sim, me, other)
      && (sim.relation(me.id, id).affection >= 0 && sim.relation(id, me.id).affection >= 0);
  });
}

/** 这个人能教给我的、要拜师才学得到的招式。 */
const lessons = ({ sim }: Ctx, teacher: Ctx['me'], student: Ctx['me']) => sim.c.techniques.filter((item) => needsTeacher(item) && teacher.techniques.includes(item.id) && !student.techniques.includes(item.id));

/** 能一起练组合招的人：信得过的排前面，往来和切磋都先找对方。 */
function comrades(ctx: Ctx): number[] {
  const { sim, me } = ctx;
  return combosOf(sim).flatMap((combo) => (combo.roles.some((role) => me.techniques.includes(role)) && (combo.clan === null || combo.clan === me.clan)
    ? nearby(ctx).filter((id) => { const other = sim.person(id); return combo.roles.some((role) => other.techniques.includes(role)) && (combo.clan === null || other.clan === combo.clan); }) : [])).slice(0, 3);
}

const wanted = ({ sim, me }: Ctx, id: number): boolean => sim.w.contracts.some((item) => item.taker === me.id && item.goal.kind === 'capture' && item.goal.person === id);

/** 还不会试的命令。引擎新添命令时，要么登记写法，要么写进这里，测试会提醒。 */
export const NOT_YET: readonly CommandType[] = [];

/** 每种命令可以试的写法。后来补上的命令登记在 autoplay-commands.ts 的表里。 */
export const MAKERS: Partial<Record<CommandType, Make>> = {
  ...Object.fromEntries(Object.entries(ADDED).map(([type, entry]) => [type, entry[2]])),
  train: ({ roll }) => roll(SKILLS).flatMap((skill) => roll([true, false]).map((intense) => ({ type: 'train', skill, months: roll([3, 6, 12])[0], intense }))),
  rest: ({ roll }) => [{ type: 'rest', months: roll([1, 2, 3])[0] }],
  travel: ({ sim, roll }) => roll(sim.c.provinces).map((item) => ({ type: 'travel', to: item.id })),
  teach: (ctx) => some(ctx).flatMap((student) => [
    ...ctx.roll(lessons(ctx, ctx.me, ctx.sim.person(student))).slice(0, 2).map((item): Command => ({ type: 'teach', student, skill: item.skill, technique: item.id })),
    ...ctx.roll(SKILLS).slice(0, 3).map((skill): Command => ({ type: 'teach', student, skill })),
  ]),
  // 先拜师：身边谁会我不会、要人教的招式，就指名求那一招；没有才请教本领。
  requestLesson: (ctx) => {
    const all = some(ctx);
    const named = all.flatMap((teacher) => ctx.roll(lessons(ctx, ctx.sim.person(teacher), ctx.me)).slice(0, 2)
      .map((item): Command => ({ type: 'requestLesson', teacher, skill: item.skill, technique: item.id })));
    return [...named, ...all.flatMap((teacher) => ctx.roll(SKILLS).slice(0, 3).map((skill): Command => ({ type: 'requestLesson', teacher, skill })))];
  },
  rehearse: (ctx) => combosOf(ctx.sim).flatMap((combo) => {
    const near = [...new Set(comrades(ctx))];
    const groups = combo.roles.length === 2 ? near.map((id) => [id]) : near.flatMap((a, i) => near.slice(i + 1).map((b) => [a, b]));
    return groups.map((partners): Command => ({ type: 'rehearse', combo: combo.id, partners }));
  }),
  cancelActivity: () => [{ type: 'cancelActivity' }],
  spendTime: (ctx) => [...comrades(ctx), ...courting(ctx), ...some(ctx)].map((target) => ({ type: 'spendTime', target })),
  giveGift: (ctx) => courting(ctx).map((target) => ({ type: 'giveGift', target })),
  trainTogether: (ctx) => [...comrades(ctx), ...courting(ctx)].map((target) => ({ type: 'trainTogether', target })),
  matchmake: () => [{ type: 'matchmake' }],
  proposePartner: (ctx) => nearby(ctx).map((target) => ({ type: 'proposePartner', target })),
  endPartner: () => [{ type: 'endPartner' }],
  setWilling: ({ me }) => [{ type: 'setWilling', willing: !me.willing }],
  acceptContract: ({ sim, roll }) => roll(sim.w.contracts).map((item) => ({ type: 'acceptContract', contract: item.id })),
  pursueContract: () => [{ type: 'pursueContract' }],
  abandonContract: () => [{ type: 'abandonContract' }],
  createContract: ({ sim, me, roll }) => roll(sim.w.settlements.filter((item) => sim.can(me, 'contract', item.id))).flatMap((own) => roll([
    ...postings(sim, own).map((offer): Command => ({ type: 'createContract', settlement: own.id, goal: offer.goal, reward: offer.reward, months: offer.months })),
    { type: 'createContract', settlement: own.id, goal: { kind: 'patrol', province: own.province }, reward: 3, months: 6 },
    ...sim.c.provinces.filter((item) => item.id !== own.province).map((item): Command => ({ type: 'createContract', settlement: own.id, goal: { kind: 'courier', province: item.id }, reward: 3, months: 12 })),
  ])),
  transfer: ({ sim, me, roll }) => roll(sim.w.settlements.filter((item) => sim.can(me, 'spend', item.id))).flatMap((from) => roll(sim.w.settlements)
    .flatMap((to) => roll(['food', 'materials', 'coins'] as const).map((resource) => ({ type: 'transfer' as const, from: from.id, to: to.id, resource, amount: 5 })))),
  delegate: (ctx) => ctx.roll(ctx.sim.w.offices.filter((item) => item.holder === ctx.me.id)).flatMap((office) => some(ctx).map((to) => (
    { type: 'delegate', to, settlement: office.settlement, permissions: ctx.roll(['spend', 'contract', 'command'] as const).slice(0, 2), months: 24 }))),
  revoke: ({ sim, me }) => sim.w.delegations.filter((item) => item.from === me.id).map((item) => ({ type: 'revoke', delegation: item.id })),
  resign: () => [{ type: 'resign' }],
  takeRole: ({ sim, roll }) => roll(sim.w.institutions).flatMap((item) => item.roles.map((_, slot) => ({ type: 'takeRole', institution: item.id, slot }))),
  // 要追捕的人就在眼前时，先找此人。
  fight: (ctx) => [...nearby(ctx).filter((id) => wanted(ctx, id)), ...some(ctx)].flatMap((enemy) => ctx.roll(['sparring', 'hostile'] as const).map((mode): Command => {
    const capture = wanted(ctx, enemy);
    const allies = ctx.roll(nearby(ctx).filter((id) => id !== enemy)).slice(0, ctx.roll([0, 0, 1])[0]);
    // 敌对时有一半是冲着拿人去的，否则试不到俘虏那一套。
    return { type: 'fight', mode: capture ? 'hostile' : mode, objective: capture || (mode === 'hostile' && ctx.roll([true, false])[0]) ? 'capture' : 'defeat', allies, enemies: [enemy] };
  })),
  escape: () => [{ type: 'escape' }],
  release: ({ sim, me }) => sim.living.filter((item) => item.captive?.by === me.id).map((item) => ({ type: 'release', captive: item.id })),
  ransom: ({ sim, me }) => sim.living.filter((item) => item.captive !== null && item.loc === me.loc && item.id !== me.id).map((item) => ({ type: 'ransom', captive: item.id })),
  persuade: ({ sim, me }) => sim.living.filter((item) => item.captive?.by === me.id).map((item) => ({ type: 'persuade', captive: item.id })),
  barter: ({ sim, me }) => sim.living.filter((item) => item.captive?.by === me.id).flatMap((item) => barterable(sim, me, item).map((def): Command => ({ type: 'barter', captive: item.id, technique: def.id }))),
  buyFreedom: () => [{ type: 'buyFreedom' }],
  surrender: () => [{ type: 'surrender' }],
  treat: (ctx) => [ctx.me.id, ...nearby(ctx)].flatMap((patient) => {
    const person = ctx.sim.person(patient);
    return [...person.conditions.map((item) => item.kind), ...person.injuries.map((item) => `injury:${item.area}` as const)].map((target): Command => ({ type: 'treat', patient, target }));
  }),
  // 看得到结果的人只在能胜时自荐。
  seekOffice: ({ sim, me, roll }) => roll(sim.w.offices.filter((item) => item.holder !== null && officeScore(sim, me, item.settlement) > incumbentScore(sim, sim.person(item.holder), item.settlement)))
    .map((item) => ({ type: 'seekOffice', settlement: item.settlement })),
  seekKage: ({ sim, me }) => sim.w.nations.filter((item) => item.ruler !== null && item.ruler !== me.id && challengeScore(sim, item, me) > reigningScore(sim, item))
    .map((item) => ({ type: 'seekKage', nation: item.id })),
  declareIndependence: ({ sim, me }) => sim.w.offices.filter((item) => item.holder === me.id).map((item) => ({ type: 'declareIndependence', settlement: item.settlement })),
  qualify: ({ roll }) => roll(CAREERS).map((career) => ({ type: 'qualify', career })),
  foundVillage: (ctx) => ctx.roll(ctx.sim.w.settlements.filter((item) => ctx.sim.can(ctx.me, 'spend', item.id))).flatMap((parent) => ctx.roll(ctx.sim.c.provinces)
    .flatMap((province) => [ctx.me.id, ...some(ctx)].map((governor): Command => ({ type: 'foundVillage', parent: parent.id, province: province.id, governor })))),
  foundInstitution: ({ sim, me, roll }) => roll(sim.w.settlements.filter((item) => sim.can(me, 'spend', item.id)))
    .flatMap((item) => roll(sim.w.blueprints).map((blueprint) => ({ type: 'foundInstitution', settlement: item.id, blueprint }))),
  research: ({ sim, roll }) => roll(sim.w.institutions).flatMap((item) => roll(sim.w.knowledge).map((knowledge) => ({ type: 'research', institution: item.id, knowledge: knowledge.id }))),
  declareWar: ({ sim, roll }) => roll(sim.w.nations).map((item) => ({ type: 'declareWar', target: item.id })),
  proposePeace: () => [{ type: 'proposePeace' }],
  proposeAlliance: ({ sim, roll }) => roll(sim.w.nations).map((item) => ({ type: 'proposeAlliance', target: item.id })),
  decreeCustom: ({ roll }) => roll(CUSTOM_KINDS).flatMap((kind) => roll(CUSTOM_VALUES[kind]).map((to) => ({ type: 'decreeCustom' as const, kind, to: to as never }))),
  petitionCustom: ({ sim, roll }) => roll(sim.w.nations).flatMap((item) => roll(CUSTOM_KINDS).flatMap((kind) => roll(CUSTOM_VALUES[kind]).map((to) => ({ type: 'petitionCustom' as const, nation: item.id, kind, to: to as never })))),
  breakAlliance: () => [{ type: 'breakAlliance' }],
  foundBranch: () => [{ type: 'foundBranch' }],
  inviteBranch: ({ sim, me, roll }) => (me.branch === null ? [] : roll(sim.living.filter((item) => item.clan === me.clan && item.branch === null && item.id !== me.id))
    .map((item) => ({ type: 'inviteBranch', target: item.id }))),
  dissolveBranch: () => [{ type: 'dissolveBranch' }],
  claimClan: ({ roll }) => roll([true, false]).map((accept) => ({ type: 'claimClan', accept })),
  festival: ({ sim, me, roll }) => festivalOpen(sim, me) ? roll(FESTIVAL_CHOICES).map((choice) => ({ type: 'festival', choice })) : [],
  council: ({ sim, roll }) => (sim.w.council.motion === null ? [] : roll(choices(sim, sim.w.council.motion)).map((choice) => ({ type: 'council', choice }))),
  answerChallenge: ({ roll }) => roll([true, false]).map((accept) => ({ type: 'answerChallenge', accept, helpers: [] })),
  warDuty: ({ roll }) => roll(DUTY_CHOICES).map((choice) => ({ type: 'warDuty', choice })),
  explore: ({ sim, roll }) => roll(sim.w.ruins).map((item) => ({ type: 'explore', ruin: item.id, bold: roll([true, false])[0] })),
  confront: ({ sim, roll }) => roll(sim.w.creatures).map((item) => ({ type: 'confront', creature: item.id, slay: roll([true, false])[0] })),
  offerPact: ({ sim, roll }) => roll(sim.c.pacts).flatMap((pact) => roll([...sim.w.creatures.map((item) => item.id), ...sim.w.ruins.map((item) => item.id), ...sim.w.realms.map((item) => item.id), ...sim.c.pacts.map((item) => item.id)])
    .flatMap((patron) => sim.w.settlements.map((item): Command => ({ type: 'offerPact', kind: pact.id, patron, settlement: item.id })))),
  breakPact: () => [{ type: 'breakPact' }],
  studyScroll: () => [{ type: 'studyScroll' }],
  setRenew: () => [{ type: 'setRenew', renew: false }],
  study: ({ sim, roll }) => roll(sim.w.knowledge).map((item) => ({ type: 'study', knowledge: item.id })),
  dropStudy: () => [{ type: 'dropStudy' }],
  offering: ({ sim, roll }) => roll([...sim.w.creatures, ...sim.w.ruins, ...sim.w.realms]).map((item) => ({ type: 'offering', patron: item.id })),
  giveArtifact: (ctx) => heldBy(ctx.sim, ctx.me.id).flatMap((item) => some(ctx).map((to) => ({ type: 'giveArtifact', artifact: item.id, to }))),
  enterRealm: ({ sim, roll }) => roll(sim.w.realms).map((item) => ({ type: 'enterRealm', realm: item.id })),
  leaveRealm: () => [{ type: 'leaveRealm' }],
  ruleChoice: ({ sim, roll }) => roll(sim.w.pending).flatMap((pending) => roll(sim.c.modRules.find((item) => item.id === pending.rule)?.choices ?? [])
    .map((option) => ({ type: 'ruleChoice', choice: pending.id, option: option.id }))),
  lifeChoice: ({ sim, me, roll }) => roll(sim.w.crossroads.filter((item) => item.person === me.id)).flatMap((road) => roll(lifeDef(sim.c, road.event)?.options ?? [])
    .map((option) => ({ type: 'lifeChoice', choice: road.id, option: option.id }))),
  storyChoice: ({ sim, roll }) => {
    const { story } = sim.w;
    const step = story === null ? undefined : storyStep(sim.c, story);
    return step?.kind === 'choice' ? roll(step.options).map((option) => ({ type: 'storyChoice', step: story!.step, option: option.id })) : [];
  },
  storyAttempt: ({ sim }) => (sim.w.story === null ? [] : [{ type: 'storyAttempt', step: sim.w.story.step }]),
  storyDrop: () => [{ type: 'storyDrop' }],
  retire: ({ sim, me, roll }) => [...roll(heirsOf(sim, me.id)).slice(0, 4).map((item) => item.id), null].map((successor) => ({ type: 'retire', successor })),
  setHeir: ({ sim, me, roll }) => (sim.w.player.heir !== null ? [] : roll(heirsOf(sim, me.id)).slice(0, 4).map((item) => ({ type: 'setHeir', heir: item.id }))),
  setWill: ({ sim, me, roll }) => (sim.w.player.will !== null ? [] : roll(wishChoices(sim, me)).slice(0, 4).map((wish) => ({ type: 'setWill', wish }))),
};

type Habits = Partial<Record<CommandType, number>>;
export interface Persona { name: string; about: string; habits: Habits; rest: number; home: boolean; study?: 'administration' | 'scholarship' | 'ninjutsu' | 'craft' | 'medicine'; child?: true; /** 挑带血继的人开局。 */ blood?: true; /** 盯着异兽和学问走，不瞎逛。 */ seek?: true }

/** 这几样每个玩家都做：手上的选择、接下的事。 */
const ALWAYS: Habits = { claimClan: 0.8, festival: 0.8, council: 0.8, warDuty: 0.8, answerChallenge: 0.9, ruleChoice: 1, buyFreedom: 0.5, surrender: 0.2, ransom: 0.5, persuade: 0.4, barter: 0.5, lifeChoice: 0.9, storyChoice: 0.9, storyAttempt: 0.7, pursueContract: 0.95, escape: 0.8, leaveRealm: 0.5, treat: 0.6 };
/** 偶尔好奇一下，免得哪样功能只因性情不合就没人碰。越难反悔的越少做。 */
const CURIOUS = 0.02;
const RARELY: readonly CommandType[] = ['cancelActivity', 'abandonContract', 'endPartner', 'resign', 'revoke', 'breakPact', 'storyDrop', 'retire', 'setWilling', 'breakAlliance', 'dissolveBranch', 'setRenew', 'dropStudy'];
/** 一个月里依次考虑的顺序。占时间的事排在后面。 */
const ORDER: readonly CommandType[] = [
  'ruleChoice', 'lifeChoice', 'storyChoice', 'claimClan', 'council', 'warDuty', 'answerChallenge', 'festival', 'leaveRealm', 'escape', 'storyAttempt', 'rehearse', 'setWilling', 'proposePartner', 'matchmake', 'giveGift', 'trainTogether', 'spendTime', 'qualify', 'seekOffice', 'declareIndependence', 'seekKage', 'takeRole', 'setHeir', 'setWill', 'retire',
  'transfer', 'delegate', 'revoke', 'createContract', 'foundInstitution', 'research', 'foundVillage', 'declareWar', 'proposePeace', 'proposeAlliance', 'decreeCustom', 'petitionCustom', 'breakAlliance', 'foundBranch', 'inviteBranch', 'dissolveBranch', 'ransom', 'persuade', 'barter', 'release', 'buyFreedom', 'surrender', 'giveArtifact', 'offering', 'offerPact', 'breakPact', 'setRenew', 'studyScroll', 'study', 'dropStudy',
  'endPartner', 'resign', 'storyDrop', 'abandonContract', 'cancelActivity', 'acceptContract', 'fight', 'treat', 'confront', 'explore', 'enterRealm', 'pursueContract', 'teach', 'requestLesson', 'travel', 'rest', 'train',
];

/** 上面那张顺序加上后来登记的命令：答复最先，随手办的排在收尾那批之前，占身子的排在出行之前。 */
export const TURN: readonly CommandType[] = [
  ...added('reply'),
  ...ORDER.flatMap((type) => (type === 'endPartner' ? [...added('deed'), type] : type === 'travel' ? [...added('work'), type] : [type])),
];

export const PERSONAS: readonly Persona[] = [
  { name: '修行', about: '守着家练功，偶尔接事', rest: 300, home: true, habits: { train: 0.9, requestLesson: 0.3, qualify: 1, acceptContract: 0.2, spendTime: 0.2, giveGift: 0.1, trainTogether: 0.2, matchmake: 0.1, proposePartner: 0.3, fight: 0.1, takeRole: 0.2 } },
  { name: '差事', about: '有合约就接，四处奔走', rest: 250, home: false, habits: { acceptContract: 1, travel: 0.6, qualify: 1, train: 0.4, spendTime: 0.3, giveGift: 0.1, trainTogether: 0.2, matchmake: 0.1, proposePartner: 0.3, fight: 0.05, setHeir: 0.2 } },
  { name: '传家', about: '交朋友、成家、教人、交代后事', rest: 350, home: true, habits: { spendTime: 0.9, giveGift: 0.5, trainTogether: 0.5, matchmake: 0.5, proposePartner: 0.8, foundBranch: 0.6, inviteBranch: 0.5, teach: 0.6, requestLesson: 0.2, giveArtifact: 0.5, setHeir: 0.6, setWill: 0.4, retire: 0.05, setWilling: 0.05, acceptContract: 0.3, train: 0.3 } },
  { name: '冒险', about: '探遗迹、斗异兽、进秘境、动手', rest: 250, home: false, habits: { explore: 0.9, confront: 0.8, enterRealm: 0.8, offering: 0.8, offerPact: 0.8, studyScroll: 0.8, fight: 0.3, travel: 0.7, train: 0.5, acceptContract: 0.4, storyAttempt: 0.9 } },
  { name: '经营', about: '任职、办制度、治理一方', rest: 300, home: true, habits: { takeRole: 0.9, qualify: 1, foundInstitution: 0.7, research: 0.7, createContract: 0.4, transfer: 0.2, delegate: 0.3, foundVillage: 0.6, declareWar: 0.05, proposePeace: 0.6, proposeAlliance: 0.6, foundBranch: 0.3, inviteBranch: 0.3, release: 0.5, train: 0.6, acceptContract: 0.3, spendTime: 0.6, giveGift: 0.1, trainTogether: 0.2, matchmake: 0.1, proposePartner: 0.3, seekOffice: 1, seekKage: 1, declareIndependence: 0.5, decreeCustom: 0.05, petitionCustom: 0.1 }, study: 'administration' },
  { name: '童年', about: '六岁开局，学艺、往来、做差事', rest: 300, home: true, child: true, habits: { train: 0.6, requestLesson: 0.3, spendTime: 0.5, proposePartner: 0.5, qualify: 1, acceptContract: 0.5, explore: 0.2, fight: 0.1 } },
  { name: '结伴', about: '找合得来的同伴练组合忍术', rest: 300, home: true, habits: { rehearse: 1, train: 0.6, requestLesson: 0.3, spendTime: 0.8, trainTogether: 0.8, giveGift: 0.3, acceptContract: 0.3, fight: 0.1, qualify: 1 } },
  { name: '求索', about: '钻研学问、供奉异兽、守着兽契', rest: 250, home: false, seek: true, study: 'scholarship', habits: { offering: 1, offerPact: 1, travel: 1, study: 1, studyScroll: 1, train: 0.7, acceptContract: 1, spendTime: 0.2, proposePartner: 0.3 } },
  { name: '血继', about: '挑带血继的年轻人开局，苦练忍术', rest: 300, home: true, blood: true, study: 'ninjutsu', habits: { train: 0.9, requestLesson: 0.3, spendTime: 0.5, proposePartner: 0.6, qualify: 1, acceptContract: 0.2, fight: 0.05 } },
  { name: '乱试', about: '什么都随手试试', rest: 200, home: false, habits: Object.fromEntries(TURN.map((type) => [type, LATER.has(type) ? (RARE_ADDED.includes(type) ? 0.01 : 0.08) : RARELY.includes(type) ? 0.03 : 0.25])) },
  { name: '匠人', about: '练手艺、开工坊、收学徒、买卖货物与装备', rest: 300, home: true, study: 'craft', habits: { train: 0.6, requestLesson: 0.2, qualify: 1, openWorkshop: 0.9, takeApprentice: 0.5, joinWorkshop: 0.5, deviseSecret: 0.6, passSecret: 0.5, forge: 0.8, gather: 0.5, buyGood: 0.3, sellGood: 0.2, buyGear: 0.2, sellGear: 0.5, equip: 0.5, commission: 0.2, openMine: 0.3, acceptContract: 0.3, spendTime: 0.4, proposePartner: 0.3 } },
  { name: '医者', about: '学医、制药、开医馆、治病', rest: 300, home: true, study: 'medicine', habits: { train: 0.6, requestLesson: 0.4, qualify: 1, treat: 0.9, studyArt: 0.6, teachArt: 0.3, brew: 0.6, usePotion: 0.5, sellPotion: 0.4, clinic: 0.3, hospitalOpen: 0.6, hospitalApply: 0.6, hospitalHire: 0.4, schoolApply: 0.3, squadAsk: 0.3, gather: 0.4, buyGood: 0.3, acceptContract: 0.3, spendTime: 0.4, proposePartner: 0.3 } },
];

/** 一局里看见过什么：键是「种类:编号」。 */
export type Seen = Set<string>;
export interface Game {
  persona: string; seed: string; months: number; generations: number; over: boolean; error: string | null;
  used: Record<string, number>;
  available: Record<string, number>;
  refused: Record<string, Record<string, number>>;
  world: Seen;
  player: Seen;
  /** 前十年里没有可接合约、手上也没有事的月数。 */
  earlyEmpty: number;
  /** 最长连续多少个月没有新鲜事可做。 */
  longestEmpty: number;
  emptyMonths: number;
  /** 本来算空月、但人正在赶路，或正在教人、受教的月数。分开记，不算进空月。 */
  travelMonths: number;
  lessonMonths: number;
  firstContract: number | null;
  /** 头一次当上主事的月数。 */
  firstOffice: number | null;
  /** 眼前摆着人生抉择或故事抉择的月份里，有多少个月至少一个选项因为没钱选不了。 */
  choiceMonths: number;
  brokeMonths: number;
  /** 新功能与战争的次数，键见 report 里的表。 */
  tally: Record<string, number>;
}

/** 玩家有这些事可做时，这个月不算空等。练功、休息、闲聊天天都能做，不算。 */
const FRESH: readonly CommandType[] = ['acceptContract', 'pursueContract', 'lifeChoice', 'storyChoice', 'storyAttempt', 'ruleChoice', 'festival', 'explore', 'confront', 'enterRealm', 'offerPact', 'research', 'foundInstitution', 'foundVillage', 'escape', 'leaveRealm', 'council', 'warDuty', 'answerChallenge'];

const WARRING: readonly string[] = ['war_declared', 'war_ended', 'war_passage', 'settlement_taken', 'alliance_formed', 'alliance_ended'];

/** 事件里指到的东西记进见闻。 */
function note(seen: Seen, event: GameEvent): void {
  const add = (kind: string, id: unknown): void => { if (typeof id === 'string') seen.add(`${kind}:${id}`); };
  const { type, data } = event;
  add('event', type);
  if (type === 'life_choice') add('life', data.event);
  if (type === 'life_echo') add('echo', `${String(data.event)}.${String(data.option)}`);
  if (type === 'story_begun') add('story', data.story);
  if (type === 'story_ended') add('ending', `${String(data.story)}.${String(data.step)}`);
  if (type === 'contract_created') { add('posted', data.kind); add('errandPosted', data.errand); }
  if (type === 'contract_completed') { add('completed', data.kind); add('errand', data.errand); }
  if (type === 'errand_done') add('errand', data.errand);
  add('technique', data.technique);
  add('creature', data.creature);
  add('ruin', data.ruin);
  add('realm', data.realm);
  add('artifact', data.artifact);
  add('blueprint', data.blueprint);
  add('knowledge', data.knowledge);
  if (type === 'pact_made') add('pact', data.kind);
  if (type === 'awakening') add('path', data.path);
}

/** 求索者的去处：没立兽契就守着一只异兽，立了约就守着学院。一件事做到底，不乱换题目。 */
function sought({ sim, me }: Ctx, commands: Command[]): Command[] {
  const bonded = sim.w.pacts.some((item) => item.partner === me.id);
  const courted = sim.w.offerings?.find((item) => item.person === me.id)?.patron;
  const creature = sim.w.creatures.find((item) => item.alive && item.id === courted) ?? sim.w.creatures.find((item) => item.alive && item.province === me.loc) ?? sim.w.creatures.find((item) => item.alive);
  const academies = sim.w.institutions.filter((item) => item.blueprint === 'academy' && item.status === 'active').map((item) => sim.settlement(item.settlement).province);
  const goal = bonded || creature === undefined ? (academies.includes(me.loc) ? me.loc : academies[0]) : creature.province;
  return commands.filter((command) => {
    // 手上有差事先办完；出远门的路由差事自己走。
    if (command.type === 'travel') return command.to === goal && !sim.w.contracts.some((item) => item.taker === me.id);
    if (command.type === 'offering') return command.patron === creature?.id;
    if (command.type === 'offerPact') return command.kind === 'beast_bond';
    if (command.type === 'study') return sim.w.study === undefined;
    // 供奉每月都要钱，手头紧了就接差事。
    if (command.type === 'acceptContract') return me.coins < 12;
    return true;
  });
}

export type AutoplayMap = 'five' | 'legacy';

/** 这几样拒绝出自行动的人本身，同一种命令换哪种写法都一样，记一笔总数就不必逐个再查。 */
const GATES: readonly string[] = ['CAPTIVE', 'IN_REALM', 'TRAVELING'];
/** 这几样的写法之间会有差别（途中见闻在路上能答，有的选项被俘才拒绝），照旧逐个查。 */
const UNGATED: readonly CommandType[] = ['lifeChoice', 'claimClan', 'council'];

/**
 * 照常走 execute，只是这一下不复制世界。execute 为了界面能保住旧世界，每条命令先用 structuredClone 复制一份；
 * 试玩从不回头用旧世界，复制却占了三成多时间。引擎仍先检查再动手，机器人能做的事和原来一样。
 */
function run(world: World, content: Content, command: Command): ReturnType<typeof execute> {
  const native = globalThis.structuredClone;
  globalThis.structuredClone = ((value: unknown) => (value === world ? value : native(value))) as typeof structuredClone;
  try {
    return execute(world, content, command);
  } finally {
    globalThis.structuredClone = native;
  }
}

export function playGame(content: Content, persona: Persona, seed: string, months: number, map: AutoplayMap = 'five'): Game {
  const created = createWorld(content, { seed, start: 0, scenario: null, ...(map === 'five' ? { map, scale: 'mid' as const } : {}) })!;
  let world: World = created.world;
  const events: GameEvent[] = [...created.events];
  const rng: Record<string, number> = {};
  const roll = <T>(items: readonly T[]): T[] => {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = draw(`${seed}/${persona.name}`, rng, 'autoplay', i + 1);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  const chance = (p: number): boolean => draw(`${seed}/${persona.name}`, rng, 'habit', 1000) < p * 1000;
  const game: Game = { persona: persona.name, seed, months: 0, generations: 1, over: false, error: null, used: {}, available: {}, refused: {}, world: new Set(), player: new Set(), earlyEmpty: 0, longestEmpty: 0, emptyMonths: 0, travelMonths: 0, lessonMonths: 0, firstContract: null, firstOffice: null, choiceMonths: 0, brokeMonths: 0, tally: {} };
  const count = (key: string, by = 1): void => { game.tally[key] = (game.tally[key] ?? 0) + by; };
  /** 玩家所在地属于哪一国。 */
  const homeland = (): string | undefined => {
    if (world.player.id === null) return undefined;
    const sim = new Sim(world, content);
    const town = sim.mainSettlement(sim.person(world.player.id).loc);
    return town === undefined ? undefined : sim.nationOf(town.id)?.name;
  };
  /** 事件落到玩家身上：本人在场，或牵涉玩家所在的国家。 */
  const follow = (event: GameEvent): void => {
    const player = world.player.id;
    const mine = player !== null && event.who.includes(player);
    const land = homeland();
    const near = mine || (land !== undefined && [event.data.from, event.data.to, event.data.via].includes(land));
    count(`world:${event.type}`);
    if (mine) count(`mine:${event.type}`);
    if (mine && event.type === 'festival_joined') count(`festival:joined:${event.data.festival}`);
    // 血继觉醒：本人或子女。
    if (event.type === 'blood_awakened' && player !== null && (mine || world.people[event.who[0]].parents.includes(player))) count('blood:kin');
    if (near) count(`near:${event.type}`);
    if (event.weight === 3) count(WARRING.includes(event.type) ? 'headline:war' : 'headline:other');
    if (event.type === 'technique_learned' && mine && event.who[0] === player) {
      const technique = content.techniques.find((item) => item.id === event.data.technique);
      if (technique !== undefined && technique.clan === null && needsTeacher(technique)) count(event.data.from === null ? 'high:insight' : 'high:taught');
    }
  };
  const record = (list: readonly GameEvent[]): void => {
    for (const event of list) {
      events.push(event);
      // 开局之前的旧事不算。
      if (game.months > 0 || event.month >= world.startMonth) follow(event);
      note(game.world, event);
      if (world.player.id !== null && event.who.includes(world.player.id)) note(game.player, event);
      if (event.type === 'control_changed' && event.data.observer !== true) game.generations += 1;
    }
  };
  record(created.events);
  if (persona.blood === true) {
    // 带血继的人里最年轻的成年人，两种属性齐备的优先。
    const heir = world.people.filter((person) => person.died === null && person.blood !== null && world.month - person.born >= 168)
      .sort((a, b) => Number(complete(b)) - Number(complete(a)) || b.born - a.born)[0];
    const outcome = heir === undefined ? null : run(world, content, { type: 'selectStart', person: heir.id });
    if (outcome?.ok) {
      world = outcome.world;
      record(outcome.events);
    }
  }
  if (persona.child === true) {
    const outcome = run(world, content, { type: 'createProtagonist', protagonist: { mode: 'child', couple: null } });
    if (outcome.ok) {
      world = outcome.world;
      record(outcome.events);
    }
  }
  let streak = 0;
  let fighting = 0;
  try {
    for (let month = 0; month < months; month += 1) {
      if (world.player.id === null) { game.over = true; break; }
      const sim = new Sim(world, content);
      const ctx: Ctx = { sim, me: sim.person(world.player.id), roll };
      // 先看这个月哪些事做得成，与挑不挑它无关。
      const open = new Set<CommandType>();
      for (const type of TURN) {
        const make = MAKERS[type];
        if (make === undefined) continue;
        const candidates = make(ctx);
        for (let i = 0; i < candidates.length; i += 1) {
          const code = check(world, content, candidates[i]);
          if (code === null) { open.add(type); break; }
          const codes = (game.refused[type] ??= {});
          const rest = GATES.includes(code) && !UNGATED.includes(type) ? candidates.length - i - 1 : 0;
          codes[code] = (codes[code] ?? 0) + 1 + rest;
          if (rest > 0) break;
        }
        if (open.has(type)) game.available[type] = (game.available[type] ?? 0) + 1;
      }
      const festival = open.has('festival') ? festivalFor(sim, ctx.me) : undefined;
      if (festival !== undefined) count(`festival:available:${festival.festival.name}`);
      // 开局就会的招式没有事件，从人身上看。
      for (const technique of ctx.me.techniques) { game.player.add(`technique:${technique}`); game.world.add(`technique:${technique}`); }
      const choices = [...MAKERS.lifeChoice!(ctx), ...MAKERS.storyChoice!(ctx)];
      if (choices.length > 0) {
        game.choiceMonths += 1;
        if (choices.some((command) => check(world, content, command) === 'INSUFFICIENT_COINS')) game.brokeMonths += 1;
      }
      const busyWithContract = world.contracts.some((item) => item.taker === world.player.id);
      const quiet = !busyWithContract && !FRESH.some((type) => open.has(type));
      const doing = ctx.me.activity?.kind;
      if (quiet && doing === 'travel') game.travelMonths += 1;
      if (quiet && (doing === 'teach' || doing === 'learn')) game.lessonMonths += 1;
      const empty = quiet && doing !== 'travel' && doing !== 'teach' && doing !== 'learn';
      streak = empty ? streak + 1 : 0;
      game.longestEmpty = Math.max(game.longestEmpty, streak);
      if (empty) game.emptyMonths += 1;
      if (month < 120 && !busyWithContract && !open.has('acceptContract')) game.earlyEmpty += 1;

      for (const type of TURN) {
        const make = MAKERS[type];
        if (make === undefined || world.player.id === null) continue;
        const me = world.people[world.player.id];
        let want = persona.habits[type] ?? ALWAYS[type] ?? (LATER.has(type) ? curiosity(type) : RARELY.includes(type) ? CURIOUS / 10 : CURIOUS);
        if (type === 'rest') want = me.energy < persona.rest || me.vitality < 500 ? 0.8 : CURIOUS;
        if (!chance(want)) continue;
        const now = new Sim(world, content);
        const context: Ctx = { sim: now, me: now.person(world.player.id), roll };
        let commands = make(context);
        // 有志于治理的人多半在练行政。
        if (type === 'train' && persona.study !== undefined && chance(0.7)) commands = [{ type: 'train', skill: persona.study, months: 12, intense: false }, ...commands];
        // 想当某影的人知道要先升上忍，还没升到时一半工夫花在战技上。
        if (type === 'train' && persona.habits.seekKage !== undefined && me.ninja < NINJA.jonin && chance(0.5)) {
          const skill = COMBAT_SKILLS.reduce((a, b) => (me.talent[b] > me.talent[a] ? b : a));
          commands = [{ type: 'train', skill, months: 12, intense: false }, ...commands];
        }
        if (persona.seek === true) commands = sought(context, commands);
        if (type === 'travel' && persona.home) {
          // 守家的人出门办完事就回来。
          const home = content.settlements.find((item) => item.id === content.clans.find((entry) => entry.id === me.clan)?.home)?.province;
          commands = chance(0.1) ? commands : commands.filter((command) => command.type === 'travel' && command.to === home);
        }
        const command = commands.find((item) => check(world, content, item) === null);
        if (command === undefined) continue;
        const outcome = run(world, content, command);
        if (!outcome.ok) continue;
        world = outcome.world;
        game.used[type] = (game.used[type] ?? 0) + 1;
        if ((command.type === 'requestLesson' || command.type === 'teach') && command.technique !== undefined) count(`named:${command.type}`);
        if (type === 'acceptContract') game.firstContract ??= month;
        record(outcome.events);
      }
      record(advanceMonth(world, content).events);
      if (game.firstOffice === null && world.offices.some((item) => item.holder === world.player.id && item.holder !== null)) game.firstOffice = month;
      game.months += 1;
      if (world.wars.length > 0) count('months:anyWar');
      if (world.player.id !== null) {
        const after = new Sim(world, content);
        fighting = after.atWar(after.person(world.player.id)) ? fighting + 1 : 0;
        if (fighting > 0) count('months:playerWar');
        game.tally['months:longestWar'] = Math.max(game.tally['months:longestWar'] ?? 0, fighting);
      }
      if (month % 60 === 59) {
        const found = problems(world, content);
        if (found.length > 0) throw new Error(`第 ${world.month} 月不变量不成立：${found.slice(0, 3).join('；')}`);
      }
    }
  } catch (error) {
    game.error = (error as Error).message;
    return game;
  }
  count('blood:living', world.people.filter((person) => person.died === null && person.fused !== null).length);
  count('blood:carriers', world.people.filter((person) => person.died === null && person.blood !== null).length);
  const known = experience(world, content, events);
  for (const entry of fitting(world, content, LORE_DATA)) {
    game.world.add(`lore:${entry.id}`);
    const parts = openParts(known, entry);
    parts.forEach((shown, index) => { if (shown) game.player.add(`lorePart:${entry.id}.${index}`); });
  }
  return game;
}
