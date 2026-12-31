import { decisionCounts } from '../engine/decisions';
import { storyStep } from '../engine/story';
import { candidates, clanRank } from '../engine/systems/clan';
import { check, type Command } from '../engine/commands';
import { reasonText } from '../engine/reasons';
import { idle, type Sim } from '../engine/sim';
import { GOOD_IDS, SKILLS } from '../engine/types';
import { contractOf } from '../engine/systems/contracts';
import { errandOf } from '../engine/systems/errands';
import { jobOdds, nextStep } from '../engine/systems/jobs';
import { charge, treatmentChance, treatmentOptions } from '../engine/systems/health';
import { priceAt } from '../engine/systems/supply';
import { bondOf } from '../engine/systems/mentor';

/** 连续修习每次只获准执行一个动作。诊疗、采购当场结清，其余最多走一个月。 */
export type PracticeCommand = Extract<Command, { type: 'train' | 'rest' | 'accompany' | 'pursueContract' | 'buyGood' | 'seekCare' }>;
export interface PracticeRequest {
  key: string; revision: number; id: number; command: PracticeCommand;
  /** 尚可使用的钱与可接受的最高失败率（万分比）。 */
  budget: number; risk: number;
}
interface Terms { cost: number; risk: number; instant: boolean }

export function practiceBlock(sim: Sim): string | null {
  const w = sim.w;
  if (w.player.id === null) return '请先选择人物。';
  const me = sim.person(w.player.id);
  if (w.player.duel) return '有一场交锋还没打完。';
  if (Object.values(decisionCounts(sim, sim.c, me)).some(n => n > 0)) return '有事等你决定，请先查看待办。';
  if (w.story?.person === me.id && storyStep(sim.c, w.story)?.kind !== 'wait') return '故事还在进行，请先查看下一步。';
  if (w.branches.some(item => item.head === me.id && item.claim !== null)) return '请先决定支系入主的事。';
  const clan = w.clans.find(item => item.id === me.clan);
  if (clan?.contest && clan.contest.vote === undefined && clanRank(sim, me) === 'elder' && candidates(sim, clan).length) return '请先到家族投票。';
  if (me.injuries.some(i => i.level >= 2) || me.conditions.some(c => c.severity >= 2)) return '伤病较重，请先处理伤病。';
  if ((me.clinic ?? 'closed') !== 'closed') return '请先暂停坐诊，免得诊治耗尽能量。';
  return null;
}

export const supplies = GOOD_IDS.filter(id => !['herbPoison', 'powder', 'sulfur'].includes(id));

export function practiceTerms(sim: Sim, command: PracticeCommand): Terms | string {
  const { w } = sim;
  if (w.player.id === null) return '先选一位人物。';
  const me = sim.person(w.player.id);
  if (w.player.assist.enabled) return '请先在设置中关闭代为打理，免得月末另排事情。';
  if (!idle(me)) return '手头还有安排，请先办完或手动停下。';
  const job = contractOf(sim, me.id);
  if (job && command.type !== 'pursueContract') return '还有合约在身，请先处理合约。';
  if (!['train', 'rest', 'accompany', 'buyGood', 'seekCare', 'pursueContract'].includes(command.type)) return '计划不能代办这件事。';
  if ((command.type === 'train' || command.type === 'rest') && command.months !== 1) return '一次只能推进一个月。';
  if (command.type === 'train' && (!SKILLS.includes(command.skill) || typeof command.intense !== 'boolean')) return '修习安排无效。';
  if (command.type === 'buyGood' && !supplies.includes(command.good)) return '只能代购日常用品。';
  if (command.type === 'train' && sim.allowedXp(me, command.skill, 1) === 0) return '已到当前年龄的经验上限。';
  const code = check(w, sim.c, command);
  if (code !== null) return reasonText(code);
  switch (command.type) {
    case 'train':
      if (command.intense && !sim.mainSettlement(me.loc)) return '此处没有城镇，无法苦修。';
      return { cost: command.intense ? 1 : 0, risk: 0, instant: false };
    case 'rest': return { cost: 0, risk: 0, instant: false };
    case 'accompany':
      if (bondOf(sim, command.pupil)?.heir) return '陪练可能传下技艺，请亲自指点嫡传弟子。';
      return { cost: 0, risk: 0, instant: false };
    case 'buyGood':
      return { cost: priceAt(sim, sim.mainSettlement(me.loc)!, command.good), risk: 0, instant: true };
    case 'seekCare': {
      const option = treatmentOptions(me).find(item => item.target === command.target);
      if (option?.severity !== 1 || !(option.target === 'fever' || option.target.startsWith('injury:'))) return '只代办轻伤和轻微热病的诊治。';
      const healer = sim.person(command.healer);
      return { cost: charge(sim, healer, me, option.target)!, risk: 10000 - treatmentChance(healer, me, option.target), instant: true };
    }
    case 'pursueContract': {
      if (job?.goal.kind !== 'errand' || nextStep(sim, me, job) !== 'work') return '只代办已接下的本地差事。';
      const def = errandOf(sim, job.goal);
      if (def.months !== 1 || def.skill === 'combat' || def.when?.creature || def.done.effects.hurt || def.failed.effects.hurt) return '只代办当月能做完、没有伤害的日常差事。';
      return { cost: 0, risk: 10000 - jobOdds(sim, me, job)!, instant: false };
    }
  }
}

export function withinLimits(terms: Terms, { budget, risk }: Pick<PracticeRequest, 'budget' | 'risk'>): string | null {
  if (!Number.isSafeInteger(budget) || budget < terms.cost) return '剩余预算不足，请重新核对花费。';
  if (!Number.isInteger(risk) || risk > 10000 || risk < terms.risk) return '失败风险超过授权上限。';
  return null;
}
