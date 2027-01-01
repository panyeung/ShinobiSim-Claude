import { decisionCounts } from '../engine/decisions';
import { moot } from '../engine/systems/life';
import { lifeDef } from '../engine/life';
import { Sim } from '../engine/sim';
import type { AdvanceResult } from '../store/service';
import type { afterPractice } from './practice';
import type { Content, GameEvent, PauseReason, World } from './model';
import { PAUSE, realmOf } from './text';
import { clearWatched } from './watched';
import { trainingData } from './training';

type Decision = keyof ReturnType<typeof decisionCounts>;
const decisions: Record<Decision, [string, string?]> = {
  pending: ['眼前的选择', 'rule_offered'], crossroads: ['人生的岔路'], spoils: ['分配缴获', 'combat'],
  summons: ['应召出战', 'war_summons'], peace: ['议和', 'peace_offer'], mission: ['使节来往', 'peace_mission'],
  challenge: ['应战', 'duel_challenge'], bid: ['上门定做', 'order_offered'], exam: ['中忍考试', 'exam_call'],
  breakthrough: ['突破时刻', 'breakthrough_open'], squad: ['小队邀约', 'squad_offer'], warning: ['职务受威胁', 'office_threatened'],
  claim: ['入主宗家', 'branch_offer'], vote: ['推举族长', 'clan_contest'],
  sealing: ['尾兽封印', 'beast_offer'], contest: ['族长之争', 'clan_contest'], motion: ['分家商议', 'branch_council'],
  anbu: ['暗部邀约', 'anbu_invited'], order: ['暗部命令', 'anbu_order'], spy: ['潜入与反间', 'spy_blown'],
  spyOffer: ['暗线邀约', 'turn_offer'], root: ['根的邀约', 'root_offer'], duty: ['地下组织差事', 'gang_order'],
  sale: ['尾兽买卖', 'gang_beast_offer'], projects: ['项目进展', 'project_event'], festival: ['过节', 'festival_here'],
  loan: ['族库借贷', 'clan_loan_ask'], story: ['故事里的决定', 'story_step'],
};
const anchors: Partial<Record<Decision, string>> = { mission: 'peace', order: 'anbu', spyOffer: 'spy' };
export const LEVELS = ['待办', '风险', '突破', '大事', '日常'] as const;
type Level = typeof LEVELS[number];
export interface NewsReport extends AdvanceResult {
  practice?: { text: string; key: string };
}
type Stop = PauseReason | 'practice';

export interface Entry {
  key: string;
  level: Level;
  month: number;
  event?: GameEvent;
  title?: string;
  jump?: string;
  pauses: Stop[];
}

// 同月主动交锋也可能换人。上一位的报告不能随人物切换而转交。
export function currentReport(report: NewsReport | null, world: World): NewsReport | null {
  return report && report.world.id === world.id && report.world.player.id === world.player.id ? report : null;
}

// 家族的几个决定在另一页处理。只为这次从近况发起的跳转记下来源。
export function familyOrigin(focus: string | null, branch: string, world: World) {
  if (focus !== 'branch:decision' && focus !== 'clan-loan:decision' && focus !== 'clan-contest:decision') return null;
  return { focus, branch, person: world.player.id, month: world.month };
}

export function familyReply(origin: ReturnType<typeof familyOrigin>, branch: string, sim: Sim) {
  const id = sim.w.player.id;
  if (!origin || id === null || origin.branch !== branch || origin.person !== id || origin.month !== sim.w.month) return 'leave';
  const counts = decisionCounts(sim, sim.c, sim.person(id));
  const waiting = origin.focus === 'branch:decision' ? counts.claim
    : origin.focus === 'clan-loan:decision' ? counts.loan : counts.contest || counts.vote;
  return waiting ? 'wait' : 'return';
}

const requestsPause = (event: GameEvent) => event.type === 'rule_fired' && Array.isArray(event.data.effects)
  && event.data.effects.some(effect => effect !== null && typeof effect === 'object' && 'request_pause' in effect);
const risk = new Set(['death', 'illness', 'captured', 'patrol_injury', 'road_ambush', 'ambush_sensed', 'encounter', 'combat', 'gang_crime', 'war_battle', 'training_stopped', 'office_threatened', 'contract_failed', 'spy_blown', 'spy_doomed']);
const decisionsWithEvents = new Set(Object.values(decisions).map(([, type]) => type));
const learned = new Set(['blood_awakened', 'breakthrough_made', 'breakthrough_open', 'eye_awakened', 'eye_advanced', 'awakening', 'talent_raised', 'technique_learned', 'qualified', 'promoted']);
function levelOf(event: GameEvent): Level {
  const data = trainingData(event);
  if (risk.has(event.type) || data?.stopped || (event.type === 'infiltrated' && event.data.outcome === 'hurt')
    || (event.type === 'creature_encounter' && event.data.outcome === 'mauled')) return '风险';
  if (learned.has(event.type) || (data && realmOf(data.xpBefore).name !== realmOf(data.xpAfter).name)) return '突破';
  return event.weight === 3 || requestsPause(event) || decisionsWithEvents.has(event.type) || ['story_begun', 'birth', 'expecting', 'couple_formed', 'couple_ended', 'life_choice'].includes(event.type) ? '大事' : '日常';
}

const eventKey = (event: GameEvent) => 'event-' + event.id;
const choiceKey = (id: string) => 'choice-' + id;
const involved = (event: GameEvent, id: number | null) => id !== null && event.who.includes(id);
const visible = (event: GameEvent, id: number | null) => id === null ? event.weight >= 2 : event.weight === 3 || involved(event, id);
const sources: Partial<Record<PauseReason, string[]>> = {
  succession: ['control_changed'], scenario: ['objective_done'], rule: ['rule_fired'], watched: ['death'],
  injury: ['patrol_injury', 'road_ambush', 'infiltrated', 'combat', 'creature_encounter'],
  illness: ['illness'], captured: ['captured'], family: ['birth', 'expecting'],
  choice: ['story_begun', 'story_step', 'story_ended', 'story_lapsed', 'rule_offered', 'branch_offer', 'office_threatened', 'branch_council', 'war_summons', 'peace_offer', 'peace_mission', 'spy_blown', 'turn_offer', 'spy_doomed', 'project_event', 'duel_challenge', 'encounter', 'squad_offer', 'exam_call', 'festival_here', 'office_taken', 'work_offered'],
  done: ['activity_done', 'arrived', 'teaching_finished', 'contract_completed', 'training_stopped', 'mediated', 'person_found', 'lead_found', 'errand_done', 'wish_fulfilled', 'wish_lapsed', 'project_done', 'infiltrated'],
};

// 与逐月推进的中断条件对应。例如同月两场交锋，只有实际受伤的那场才可定位为伤情。
function causedPause(item: GameEvent, reason: PauseReason, id: number | null, watched: number | null = null): boolean {
  if (!sources[reason]?.includes(item.type)) return false;
  if (reason === 'watched') return watched !== null && item.who[0] === watched;
  if (reason === 'scenario' || reason === 'succession') return visible(item, id);
  if (!involved(item, id)) return false;
  const self = item.who[0] === id;
  switch (item.type) {
    case 'rule_fired': return self && requestsPause(item);
    case 'festival_here': return item.data.pause === true;
    case 'work_offered': return self && item.data.long === true;
    case 'office_taken': return item.who[1] === id;
    case 'captured': return self;
    case 'illness': return self && (item.data.kind !== 'fever' || Number(item.data.severity) >= 2);
    case 'combat': return Array.isArray(item.data.injured) && item.data.injured.includes(id);
    case 'road_ambush': return self && item.data.repelled === false;
    case 'creature_encounter': return self && item.data.outcome === 'mauled';
    case 'infiltrated': return self && item.data.outcome === (reason === 'done' ? 'done' : 'hurt');
    default: return true;
  }
}

// 连续修习每一步都会结清一次单月安排。只展示真正让计划停下的原因。
export function practiceReport(result: AdvanceResult, outcome: ReturnType<typeof afterPractice>, content: Content): NewsReport {
  const reasons = result.reasons.filter(reason => reason !== 'done' && (reason !== 'qualification' || outcome.plan.onQualification));
  if (reasons.length || !outcome.message) return { ...result, reasons };
  // 定做、暗部等邀约会让下一步无法开始，却不单独触发当月的引擎中断。
  const task = 'blocked' in outcome && news(new Sim(result.world, content), result.events, null).find(item => item.jump);
  const key = task ? task.key : outcome.source && visible(outcome.source, result.world.player.id)
    ? eventKey(outcome.source) : 'pause-' + result.world.month + '-practice';
  return { ...result, reasons, practice: { text: outcome.message, key } };
}

/** 只关联实际已结算的最后一个月。岔路在选择之后才写事件，出现时用选项本身的编号。 */
export function pauseSources(report: NewsReport): { reason: Stop; key: string; text: string }[] {
  if (report.practice) return [{ reason: 'practice', ...report.practice }];
  const { world, events } = report;
  const id = world.player.id;
  const watched = report.watched ?? null;
  return report.reasons.map(reason => {
    const event = events.findLast(item => item.month === world.month && causedPause(item, reason, id, watched));
    const road = reason === 'choice' ? world.crossroads.findLast(item => item.person === id) : undefined;
    const key = event ? eventKey(event) : road ? choiceKey(road.id) : 'pause-' + world.month + '-' + reason;
    return { reason, key, text: PAUSE[reason] };
  });
}

/** 只以当前主角所知、已保存的编年史和仍有效的待办建表。读消息不执行命令。 */
export function news(sim: Sim, events: readonly GameEvent[], report: NewsReport | null): Entry[] {
  const { w, c } = sim;
  const id = w.player.id;
  const rows = new Map<string, Entry>();
  const recent: Entry[] = [];
  // 保留最近两百条可见记录。更早的照常在编年史查。
  for (let i = events.length - 1; i >= 0 && recent.length < 200; --i) {
    const event = events[i];
    if (!visible(event, id)) continue;
    recent.push({ key: eventKey(event), event, month: event.month, level: levelOf(event), pauses: [] });
  }
  if (id !== null) {
    const me = sim.person(id);
    const counts = decisionCounts(sim, c, me);
    for (const topic of Object.keys(decisions) as Decision[]) {
      const count = counts[topic];
      if (!count) continue;
      const [title, type] = decisions[topic];
      const add = (key: string, caption: string, jump: string, source?: Entry) => {
        rows.set(key, { key, level: '待办', month: source?.month ?? w.month, title: caption, jump, event: source?.event, pauses: [] });
      };
      if (topic === 'crossroads') {
        for (const road of w.crossroads) if (road.person === id && !moot(sim, road)) {
          add(choiceKey(road.id), lifeDef(c, road.event)?.title ?? title, 'choice-' + road.id);
        }
      } else if (topic === 'loan') {
        // 族长看到的是借钱请求，不能借此读取借方的私人记录。
        const ask = w.clans.find(clan => clan.leader === id)?.loanAsk;
        if (ask) add('loan-' + ask.person + '-' + ask.until, title, 'clan-loan');
      } else if (topic === 'pending') {
        for (const item of w.pending) if (item.person === id) {
          const source = recent.find(row => row.event?.type === type && row.event?.data.rule === item.rule && involved(row.event, id) && !rows.has(row.key));
          add(source?.key ?? choiceKey(item.id), c.modRules.find(rule => rule.id === item.rule)?.title ?? title, 'choice-' + item.id, source);
        }
      } else {
        const source = recent.find(({ event }) => {
          if (!event || !involved(event, id)) return false;
          if (topic === 'spoils') {
            if (event.type !== type || event.month !== w.month || event.data.mode !== 'hostile') return false;
            return w.spoils.some(spoil => {
              const defeated = spoil.killed ? event.data.killed : event.data.captured;
              return spoil.taker === id && event.who.includes(spoil.from) && Array.isArray(defeated) && defeated.includes(spoil.from);
            });
          }
          if (topic === 'bid') return event.type === type && event.who[1] === w.bid?.client && event.data.item === w.bid?.item;
          if (topic === 'story') return ['story_step', 'story_begun'].includes(event.type) && event.data.story === w.story?.story;
          if (topic === 'spy') return ['spy_blown', 'spy_op_started', 'spy_step'].includes(event.type);
          if (topic === 'projects') return event.type === type && w.projects?.running.some(run => run.ask && run.person === id && run.id === event.data.project);
          return event.type === type;
        });
        const anchor = anchors[topic] ?? topic;
        const jump = topic === 'claim' ? 'branch' : topic === 'vote' || topic === 'contest' ? 'clan-contest'
          : 'decision-' + anchor;
        add(source?.key ?? 'task-' + w.month + '-' + topic, count > 1 ? title + '（' + count + '件）' : title, jump, source);
      }
    }
  }
  for (const row of recent) if (!rows.has(row.key)) rows.set(row.key, row);
  const active = currentReport(report, w);
  if (active) {
    for (const { reason, key, text } of pauseSources(active)) {
      const found = rows.get(key);
      if (found) {
        if (!found.pauses.includes(reason)) found.pauses.push(reason);
      } else if (key.startsWith('pause-') && reason !== 'done') {
        const level = reason === 'qualification' ? '突破' : reason === 'contract' ? '风险' : '大事';
        rows.set(key, { key, level, month: active.world.month, title: text, pauses: [reason] });
      }
    }
  }
  return [...rows.values()].sort((a, b) => Number(!!b.jump) - Number(!!a.jump) || b.month - a.month);
}

export interface Batch { entries: Entry[]; level: Level }
export function batches(items: Entry[], read: ReadonlySet<string>, filter: Level | '全部' | '未读'): Batch[] {
  const result: Batch[] = [];
  for (const row of items) {
    if (filter === '未读' ? read.has(row.key) : filter !== '全部' && filter !== row.level) continue;
    const last = result.at(-1);
    if (row.level === '日常' && last?.level === '日常' && last.entries[0].month - row.month < 12) last.entries.push(row);
    else result.push({ entries: [row], level: row.level });
  }
  return result;
}

// 已读只存编号。换分支、换人不共用。回退或删除时丢弃对应分支的编号。
const readKey = (key: string) => 'shinobi-news:' + key;
export function readNews(key: string, id: number | null): Set<string> {
  try {
    const data = JSON.parse(localStorage.getItem(readKey(key)) ?? 'null');
    if (data?.id === id && Array.isArray(data.read)) return new Set(data.read.filter((value: unknown) => typeof value === 'string').slice(-300));
  } catch { /* 偏好不可用也能读消息。 */ }
  return new Set();
}
export function saveNews(key: string, id: number | null, read: Set<string>): void {
  try { localStorage.setItem(readKey(key), JSON.stringify({ id, read: [...read].slice(-300) })); } catch { /* 当前页仍保留已读。 */ }
}
export function clearNews(key: string): void {
  try { localStorage.removeItem(readKey(key)); } catch { /* 无本机偏好时不阻塞存档。 */ }
  clearWatched(key);
}
