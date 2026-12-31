import { Sim, energyCap } from '../engine/sim';
import { INTENSE_ENERGY, monthlyXp, TRAIN_ENERGY } from '../engine/systems/activity';
import { heirsOf } from '../engine/systems/death';
import { childrenOf, partnerOf } from '../engine/systems/family';
import { needsTeacher } from '../engine/systems/grade';
import { treatmentOptions } from '../engine/systems/health';
import { SKILLS, type GameEvent, type GoodId, type Skill, type World } from '../engine/types';
import type { AdvanceResult, Delta } from '../store/service';
import { practiceBlock, practiceTerms, withinLimits, type PracticeCommand } from '../store/practice';
import { trainingData } from './training';
import { PAUSE, REALMS, realmOf } from './text';

export const speeds = [1, 2, 5, 10] as const;
export interface PracticePlan {
  skill: Skill; intense: boolean; months: number; realm: number | null;
  elapsed: number; trained: number; rested: number; xp: number; spent: number;
  train: boolean; rest: boolean; work: boolean; pupil: number | null; good: GoodId | null; care: boolean;
  budget: number; risk: number; onRealm: boolean; onQualification: boolean; detailed: boolean;
}
export const newPlan = (skill: Skill, months: number): PracticePlan => ({
  skill, intense: false, months, realm: null, elapsed: 0, trained: 0, rested: 0, xp: 0, spent: 0,
  train: true, rest: true, work: false, pupil: null, good: null, care: false,
  budget: 0, risk: 0, onRealm: true, onQualification: true, detailed: true,
});

/** 只恢复目标和已结算的数量。打开存档不会恢复计时器、代办权限或可用预算。 */
export function planDraft(plan: PracticePlan, world: World) {
  const { skill, intense, months, realm, elapsed, trained, rested, xp, spent } = plan;
  return { skill, intense, months, realm, elapsed, trained, rested, xp, spent, month: world.month, id: world.player.id, revision: world.revision, nextEvent: world.nextEvent };
}

export function readPlan(json: string | null, world: World): PracticePlan | null {
  if (!json) return null;
  try {
    const p = JSON.parse(json) as ReturnType<typeof planDraft>;
    if (p.revision !== world.revision || p.nextEvent !== world.nextEvent || p.month !== world.month || world.player.id === null || p.id !== world.player.id || !SKILLS.includes(p.skill)
      || typeof p.intense !== 'boolean' || !Number.isSafeInteger(p.months) || p.months < 1 || p.months > 24
      || (p.realm !== null && !(Number.isInteger(p.realm) && p.realm > 0 && p.realm < REALMS.length))
      || ![p.elapsed, p.trained, p.rested, p.xp, p.spent].every(n => Number.isSafeInteger(n) && n >= 0)
      || p.trained + p.rested > p.elapsed || p.elapsed > 600) return null;
    const { intense, realm, elapsed, trained, rested, xp, spent } = p;
    return { ...newPlan(p.skill, p.months), intense, realm, elapsed, trained, rested, xp, spent };
  } catch { return null; }
}

export function reached(w: World, plan: PracticePlan): boolean {
  return plan.realm === null ? plan.trained >= plan.months
    : w.player.id !== null && w.people[w.player.id].skills[plan.skill] >= REALMS[plan.realm][1];
}

const draftKey = (key: string) => `shinobi-practice:${key}`;

export function storedPlan(key: string, world: World): PracticePlan | null {
  try { return readPlan(localStorage.getItem(draftKey(key)), world); } catch { return null; }
}

export function rememberPlan(key: string, value: ReturnType<typeof planDraft> | null): void {
  try {
    if (value) localStorage.setItem(draftKey(key), JSON.stringify(value));
    else localStorage.removeItem(draftKey(key));
  } catch { /* 偏好存储不可用时，仍可在当前页面推进。 */ }
}

/** 同月处理待办不会丢目标。中途出招并未过月，只在最终一次落盘时认领实际成果。 */
export function carryPlan(plan: PracticePlan, before: World, result: Delta): PracticePlan | null {
  const { world, events } = result;
  const id = before.player.id;
  if (id === null || id !== world.player.id) return null;
  if (world.month === before.month) return plan;
  if (before.player.duel?.command !== null || world.month !== before.month + 1) return null;
  const next = { ...plan, elapsed: plan.elapsed + 1 };
  const event = events.find(e => e.type === 'training_month' && e.who[0] === id);
  const data = event && trainingData(event);
  if (data && !data.stopped && data.skill === plan.skill) {
    next.trained++;
    next.xp += data.xpAfter - data.xpBefore;
    next.spent += data.spent;
  } else if (before.people[id].activity?.kind === 'rest') next.rested++;
  return next;
}

export function followPlan(key: string, before: World, result: Delta): void {
  const prior = storedPlan(key, before);
  if (prior === null) return;
  const plan = carryPlan(prior, before, result);
  rememberPlan(key, plan ? planDraft(plan, result.world) : null);
}

export type PracticeStep = { command: PracticeCommand; cost: number; risk: number };

/** 先核对目标和当前选择，再看本次授权。任何阻碍都不能用空过一月绕过。 */
export function nextPractice(sim: Sim, plan: PracticePlan): PracticeStep | string {
  const blocked = practiceBlock(sim);
  if (blocked) return blocked;
  const me = sim.person(sim.w.player.id!);
  if (reached(sim.w, plan)) return '已达到目标。';
  if (!plan.train) return '尚未授权修习。';
  if (plan.elapsed >= 600) return '已过六百个月，请重新安排。';
  const need = plan.intense ? INTENSE_ENERGY : TRAIN_ENERGY;
  if (energyCap(me) < need) return '能量上限不足，休养也无法开始。';
  const gap = plan.realm === null ? 1 : REALMS[plan.realm][1] - me.skills[plan.skill];
  if (sim.allowedXp(me, plan.skill, gap) < gap) return '成年前的经验上限不足，请调整目标。';
  if (monthlyXp(sim, me, plan.skill, plan.intense) <= 0) return '目前修习不会增加经验。';
  const prepare = (command: PracticeCommand): PracticeStep | string => {
    const terms = practiceTerms(sim, command);
    if (typeof terms === 'string') return terms;
    return withinLimits(terms, plan) ?? { command, cost: terms.cost, risk: terms.risk };
  };
  if (plan.work) return prepare({ type: 'pursueContract' });
  if (plan.care) {
    const option = treatmentOptions(me).find(t => t.severity === 1 && (t.target === 'fever' || t.target.startsWith('injury:')));
    if (!option) return '目前没有需诊治的轻伤或轻微热病。';
    const offers = sim.living.filter(p => p.id !== me.id && p.loc === me.loc)
      .map(p => prepare({ type: 'seekCare', target: option.target, healer: p.id }))
      .filter((term): term is PracticeStep => typeof term !== 'string');
    return offers.sort((a, b) => a.risk - b.risk || a.cost - b.cost)[0] ?? '同地没有符合诊金和风险上限的医师。';
  }
  if (plan.good !== null) return prepare({ type: 'buyGood', good: plan.good });
  if (plan.pupil !== null) return prepare({ type: 'accompany', pupil: plan.pupil });
  if (plan.intense && me.coins < 1) return '苦修每月需要一钱，手头的钱不够。';
  if (plan.intense && plan.budget < 1) return '苦修每月需要一钱，请先授权预算。';
  if (plan.intense && !sim.mainSettlement(me.loc)) return '此处没有城镇，无法苦修。';
  if (me.energy < need) return plan.rest ? prepare({ type: 'rest', months: 1 }) : '能量不足，尚未授权休养。';
  return prepare({ type: 'train', skill: plan.skill, intense: plan.intense, months: 1 });
}

export function afterPractice(plan: PracticePlan, command: PracticeCommand, before: Sim, result: AdvanceResult) {
  const { world, events, reasons } = result;
  const id = before.w.player.id!;
  const next = { ...plan, elapsed: plan.elapsed + result.months };
  const stop = (message: string | null, source?: GameEvent) => ({ plan: next, message, source });
  if (result.cancelled) return stop('已暂停，未结算这一步。');
  if (world.player.id !== id) return stop('已换人，原计划结束。');
  if (world.player.duel) return stop(PAUSE.duel);
  const mine = events.filter(e => e.who.includes(id));
  const trained = mine.find(e => e.type === 'training_month' && e.who[0] === id);
  let cost = 0;
  switch (command.type) {
    case 'train': {
      const data = trained && trainingData(trained);
      if (!data || data.stopped !== null) return stop('修习中断，请查看本月记录。', trained);
      next.trained++;
      next.xp += data.xpAfter - data.xpBefore;
      cost = data.spent;
      break;
    }
    case 'rest': next.rested++; break;
    case 'pursueContract': next.work = false; break;
    case 'accompany': next.pupil = null; break;
    case 'buyGood':
      next.good = null;
      cost = Number(mine.find(e => e.type === 'goods_bought' && e.who[0] === id)?.data.paid);
      break;
    case 'seekCare':
      next.care = false;
      cost = Number(mine.find(e => e.type === 'treatment' && e.who[1] === id)?.data.fee);
  }
  if (!Number.isSafeInteger(cost) || cost < 0 || cost > next.budget) {
    next.budget = 0;
    return stop('请核对最新收支并重新授权。');
  }
  next.spent += cost;
  next.budget -= cost;
  const old = before.person(id), me = world.people[id];
  const pause = reasons.find(r => r !== 'done' && (r !== 'qualification' || plan.onQualification));
  if (pause) return stop(PAUSE[pause]);
  const after = new Sim(world, before.c);
  const nextHeir = (sim: Sim) => sim.w.player.heir ?? heirsOf(sim, id)[0]?.id;
  if (world.player.heir !== before.w.player.heir || nextHeir(before) !== nextHeir(after)) return stop('接手人有变，请亲自查看。');
  const family = [...old.parents, ...old.guardians, partnerOf(before, id), ...childrenOf(before, id).map(child => child.id)];
  const loss = events.find(e => e.type === 'death' && family.includes(e.who[0]));
  if (loss) return stop('家中有人离世，请亲自查看。', loss);
  const fight = mine.find(e => ['combat', 'encounter', 'ambush_sensed', 'road_ambush', 'gang_crime', 'war_battle'].includes(e.type));
  if (fight) return stop('遇到袭击或交锋，请亲自查看。', fight);
  const change = mine.find(e => ['couple_formed', 'couple_ended', 'birth', 'expecting'].includes(e.type));
  if (change) return stop(PAUSE.family, change);
  const breakthrough = mine.find(e => ['blood_awakened', 'breakthrough_made', 'breakthrough_open', 'eye_awakened', 'eye_advanced', 'awakening'].includes(e.type));
  if (breakthrough) return stop('有重大突破，请亲自查看。', breakthrough);
  const learning = mine.find(e => e.who[0] === id && (e.type === 'talent_raised' || (e.type === 'technique_learned'
    && before.c.techniques.some(t => t.id === e.data.technique && needsTeacher(t)))));
  if (learning) return stop('修习有了新的领悟，请亲自查看。', learning);
  const blocked = practiceBlock(after);
  if (blocked) return { ...stop(blocked), blocked: true };
  if (command.type === 'rest' && me.energy <= old.energy) return stop('休养未能恢复能量，请检查身体状况。');
  if (command.type === 'train' && next.xp === plan.xp) return stop('本月未能增加经验，请调整安排。', trained);
  if (command.type === 'seekCare' && mine.some(e => e.type === 'treatment' && e.data.success === false)) return stop('诊治未成，请亲自查看伤病。');
  if (reached(world, next)) return stop('已达到目标。', trained);
  if (plan.onRealm && realmOf(old.skills[plan.skill]).name !== realmOf(me.skills[plan.skill]).name) return stop('突破到新境界，请查看修习成果。', trained);
  return stop(null);
}
