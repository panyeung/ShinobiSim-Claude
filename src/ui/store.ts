import { useEffect, useState } from 'preact/hooks';
import { connectLazy, RemoteError } from '../worker/protocol';
import { Sim } from '../engine/sim';
import { clearNews, currentReport, practiceReport, type NewsReport } from './news';
import { readWatched, watchedOf } from './watched';
import { afterPractice, followPlan, rememberPlan, planDraft, reached, type PracticePlan } from './practice';
import { check } from '../engine/commands';
import { INTERRUPTS, type Interrupt } from '../engine/advance';
import { reasonText } from '../engine/reasons';
import { buildContent } from '../mods/build';
import type { PracticeRequest } from '../store/practice';
import type { BranchInfo, Opened } from '../store/service';
import type { DuelView } from '../engine/systems/duel';
import type { DuelChoice } from '../engine/types';
import type { Mod, ModDraft } from '../mods/schema';
import type { Command, Content, GameEvent, World } from './model';
import { type Cue, cuesFor } from './cues';
import { play, playAll, tune } from './sound';
import { tuneMusic } from './music';
import { INTRO, LESSONS, lessonsBy } from './guide';
import { eventText, Names, plain } from './text';

export const service = connectLazy(() => new Worker(new URL('../worker/worker.ts', import.meta.url), { type: 'module' }));

export type Screen = 'menu' | 'new' | 'game' | 'mods' | 'editor';
export const PAGES = {
  home: '近况', map: '地图', people: '人物', skills: '修行', projects: '项目', contracts: '合约', combat: '交锋', family: '家族', nations: '天下', ranks: '榜单', mystery: '秘境', intel: '情报', chronicle: '编年史', lore: '风物志', saves: '存档', settings: '设置',
} as const;
export type Page = keyof typeof PAGES;
/** 导航的六个大类。大类里不止一页时，页顶用页签切换。 */
export const NAV: readonly { name: string; pages: readonly Page[] }[] = [
  { name: '近况', pages: ['home'] },
  { name: '自己', pages: ['skills', 'projects', 'contracts', 'combat', 'family'] },
  { name: '世界', pages: ['map', 'nations', 'mystery', 'intel'] },
  { name: '人物', pages: ['people', 'ranks'] },
  { name: '记载', pages: ['chronicle', 'lore'] },
  { name: '系统', pages: ['saves', 'settings'] },
];
export type HomeTab = 'todo' | 'news' | 'goals';

export interface Game { branch: BranchInfo; world: World; content: Content; events: GameEvent[]; mods: Mod[] }
export interface Notice { command?: Command['type']; kind: 'ok' | 'bad'; text: string; id: number }
export interface Busy { label: string; done: number; total: number; cancel: (() => void) | null }
export type Theme = 'system' | 'light' | 'dark';
export interface Preferences { theme: Theme; view: 'known' | 'all'; interrupts: Interrupt[]; motion: boolean; guide: boolean; learned: string[]; seen: Page[]; open: string[]; hints: string[]; tabs: Record<string, Page>; groups: Record<string, string>; homeTab: HomeTab; sound: boolean; volume: number; music: boolean; musicVolume: number; manual: boolean; sandbox: boolean }
export interface State {
  screen: Screen; page: Page; game: Game | null; busy: Busy | null; notice: Notice | null; person: number | null; report: NewsReport | null;
  /** 打开下一页时要翻到的东西，例如 provinces:p4；那一页取走后清空。 */
  focus: string | null;
  /** 打到一半的局面，或打完后要看的结果。 */
  duel: { view: DuelView } | { events: GameEvent[] } | null;
  prefs: Preferences; draft: { key: string; draft: ModDraft } | null;
}

const PREFS = 'shinobi-preferences';
const loudness = (value: unknown, base: number): number => (typeof value === 'number' && value >= 0 && value <= 100 ? value : base);
function loadPrefs(): Preferences {
  const base: Preferences = { theme: 'system', view: 'known', interrupts: [...INTERRUPTS], motion: true, guide: true, learned: [], seen: [], open: [], hints: [], tabs: {}, groups: {}, homeTab: 'todo', sound: false, volume: 60, music: false, musicVolume: 50, manual: true, sandbox: false };
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS) ?? '{}') as Partial<Preferences>;
    // 页内分组。值必须是字符串；未知的组在打开页面时会被忽略。
    const groups = saved.groups !== null && typeof saved.groups === 'object'
      ? Object.entries(saved.groups).filter((entry): entry is [string, string] => typeof entry[1] === 'string')
      : [];
    return {
      theme: saved.theme === 'light' || saved.theme === 'dark' ? saved.theme : base.theme,
      groups: Object.fromEntries(groups),
      manual: saved.manual !== false,
      sandbox: saved.sandbox === true,
      view: saved.view === 'all' ? 'all' : 'known', motion: saved.motion !== false, guide: saved.guide !== false,
      sound: saved.sound === true, volume: loudness(saved.volume, base.volume),
      music: saved.music === true, musicVolume: loudness(saved.musicVolume, base.musicVolume),
      learned: LESSONS.map((item) => item.id).filter((id) => Array.isArray(saved.learned) && saved.learned.includes(id)),
      seen: (Object.keys(INTRO) as Page[]).filter((page) => Array.isArray(saved.seen) && saved.seen.includes(page)),
      open: Array.isArray(saved.open) ? saved.open.filter((id): id is string => typeof id === 'string') : [],
      hints: Array.isArray(saved.hints) ? saved.hints.filter((id): id is string => typeof id === 'string') : [],
      // 各大类上次打开的那一页。
      tabs: Object.fromEntries(NAV.flatMap((group) => {
        const last = group.pages.find((page) => page === saved.tabs?.[group.name]);
        return last === undefined ? [] : [[group.name, last]];
      })),
      homeTab: saved.homeTab === 'news' || saved.homeTab === 'goals' ? saved.homeTab : 'todo',
      interrupts: Array.isArray(saved.interrupts) ? INTERRUPTS.filter((item) => saved.interrupts!.includes(item)) : base.interrupts,
    };
  } catch {
    return base;
  }
}

let state: State = { screen: 'menu', page: 'home', game: null, busy: null, notice: null, person: null, report: null, focus: null, duel: null, prefs: loadPrefs(), draft: null };
tune(state.prefs);
tuneMusic(state.prefs);
const listeners = new Set<() => void>();
export const getState = (): State => state;
export function set(patch: Partial<State>): void {
  // 只有玩家自己换页才出声；开始、离开和推进时的换页都带着 game。
  if (state.screen === 'game' && patch.page !== undefined && patch.page !== state.page && !('game' in patch)) play('page');
  // 换页时没带目标，就清掉上一页没有取走的，免得以后翻到不相干的地方。
  // 修习的安排提示只对刚下令的状态有效。过月或切换存档后不再显示。
  const clear = patch.game !== undefined && state.notice?.command === 'train';
  state = { ...state, ...(clear ? { notice: null } : {}), ...(patch.page === undefined ? {} : { focus: null }), ...patch };
  for (const listener of [...listeners]) listener();
}
export function useStore(): State {
  const [, bump] = useState(0);
  useEffect(() => {
    const listener = (): void => bump((value) => value + 1);
    listeners.add(listener);
    return () => void listeners.delete(listener);
  }, []);
  return state;
}
export function useGame(): Game {
  const { game } = useStore();
  if (game === null) throw new Error('没有打开的世界');
  return game;
}

let notices = 0;
export function say(text: string, kind: Notice['kind'] = 'ok', command?: Command['type']): void {
  notices += 1;
  const id = notices;
  set({ notice: { kind, text, id, command } });
  setTimeout(() => {
    if (state.notice?.id === id) set({ notice: null });
  }, kind === 'ok' ? 6000 : 12000);
}
export const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** 运行一个需要等待的操作；出错时统一提示，并返回 undefined。 */
export async function attempt<T>(label: string, work: (signal: AbortSignal) => Promise<T>, cancellable = false): Promise<T | undefined> {
  if (state.busy !== null) return undefined;
  // 一次操作可能包含多个后台请求，中止后也要阻止还未发出的请求。
  const controller = new AbortController();
  const cancel = (): void => {
    if (state.busy?.cancel !== cancel) return;
    controller.abort();
    set({ busy: { ...state.busy, label: '正在中止', cancel: null } });
    void service.cancel().catch(() => undefined);
  };
  set({ busy: { label, done: 0, total: 0, cancel: cancellable ? cancel : null } });
  try {
    return await work(controller.signal);
  } catch (error) {
    say(errorText(error), 'bad');
    return undefined;
  } finally {
    set({ busy: null });
  }
}
export const progress = (done: number, total: number): void => {
  if (state.busy !== null) set({ busy: { ...state.busy, done, total } });
};

export function savePrefs(patch: Partial<Preferences>): void {
  const prefs = { ...state.prefs, ...patch };
  try { localStorage.setItem(PREFS, JSON.stringify(prefs)); } catch { /* 即使偏好无法写入，也要完成这一步。 */ }
  tune(prefs);
  tuneMusic(prefs);
  set({ prefs });
}

/** 学会一步就记下；关掉指引后不再记。 */
export function learn(...ids: string[]): void {
  const { guide, learned } = state.prefs;
  const fresh = ids.filter((id) => !learned.includes(id));
  if (guide && fresh.length > 0) savePrefs({ learned: [...learned, ...fresh] });
}

export function enter(opened: Opened, page: Page = 'home'): void {
  set({ screen: 'game', page, person: null, report: null, duel: null, game: { branch: opened.branch, world: opened.world, events: opened.events, mods: opened.mods, content: buildContent(opened.mods).content } });
}

export async function openBranch(key: string): Promise<void> {
  await attempt('打开世界', async () => {
    const opened = await service.open(key, true);
    if (opened.recoveryReason !== undefined) {
      rememberPlan(opened.branch.key, null);
      clearNews(opened.branch.key);
    }
    enter(opened);
    if (opened.recoveryReason !== undefined) say(`存档受损，已从恢复点还原到较早的月份。原因：${opened.recoveryReason}`, 'bad');
  });
}

/** 重开界面中的分支并同步最新状态；核锁由服务层完成，失败时原样抛出。 */
export async function reopenBranch(key: string): Promise<Opened> {
  const opened = await service.open(key);
  const game = state.game;
  if (game !== null && game.branch.key === key) {
    set({ game: { ...game, branch: opened.branch, world: opened.world, events: opened.events } });
  }
  return opened;
}

/** 命令能否执行；能则为 null，否则为中文原因。 */
export const problem = (game: Game, command: Command): string | null => {
  const code = check(game.world, game.content, command);
  return code === null ? null : reasonText(code);
};

/** 命令执行或推进之后，为发生的事出声。quiet 是没有要紧事时的声音。 */
function sound(before: World, after: World, events: readonly GameEvent[], quiet: readonly Cue[] = []): void {
  const me = before.player.id;
  const roads = new Set(before.crossroads.map((item) => item.id));
  const met = after.crossroads.some((item) => item.person === me && !roads.has(item.id));
  const cues = cuesFor(events, me, met ? ['choice'] : []);
  playAll(cues.length > 0 ? cues : quiet);
}

export async function loadDuel(): Promise<void> {
  const view = await service.duel().catch(() => null);
  if (view !== null) set({ duel: { view } });
}
export const closeDuel = (): void => set({ duel: null });

export async function choose(choice: DuelChoice): Promise<void> {
  const result = await attempt('出手', () => service.choose(choice));
  if (result === undefined || state.game === null) return;
  followPlan(state.game.branch.key, state.game.world, result);
  const game = { ...state.game, world: result.world, events: [...state.game.events, ...result.events] };
  if (result.duel !== undefined) {
    set({ game, duel: { view: result.duel } });
    play('page');
    return;
  }
  sound(state.game.world, result.world, result.events);
  // 交锋重放只在最后一次出手后结算。不要把「等你下指令」留到战后。
  const months = result.world.month - state.game.world.month;
  const report = months > 0 ? { ...result, months, cancelled: false } : currentReport(state.report, game.world);
  set({ game, duel: { events: result.events }, report });
}

export async function act(command: Command, done?: string, manual = state.prefs.manual): Promise<boolean> {
  const result = await attempt('执行', () => service.command(command, manual));
  if (result === undefined || state.game === null) return false;
  if ('code' in result) {
    play('refuse');
    say(reasonText(result.code), 'bad');
    return false;
  }
  followPlan(state.game.branch.key, state.game.world, result);
  if (result.duel !== undefined) {
    set({ game: { ...state.game, world: result.world }, duel: { view: result.duel } });
    learn(...lessonsBy(command.type));
    return true;
  }
  sound(state.game.world, result.world, result.events);
  const game = { ...state.game, world: result.world, events: [...state.game.events, ...result.events] };
  set({ game, ...(game.world.player.id !== state.game.world.player.id ? { report: null } : {}) });
  // 选定新主角时先看眼前的决定。重开存档仍沿用上次的页签。
  if ((command.type === 'selectStart' || command.type === 'createProtagonist') && state.prefs.homeTab !== 'todo') savePrefs({ homeTab: 'todo' });
  learn(...lessonsBy(command.type));
  const names = new Names(game.world, game.content);
  const text = result.events.slice(0, 3).map((event) => plain(game.world, eventText(names, event))).join(' ');
  say(text !== '' ? text : done ?? '已完成。', 'ok', command.type);
  return true;
}

/** 只接收当前存档发出的这一步。失败时后台仍停在开始前的已保存状态。 */
export async function practiceStep(request: PracticeRequest, plan: PracticePlan) {
  const game = state.game;
  if (game === null || game.branch.key !== request.key || game.world.player.id !== request.id || game.world.revision !== request.revision) return;
  const result = await attempt('结算安排', () => service.practice(request), true);
  if (!result || state.game !== game) return;
  const outcome = afterPractice(plan, request.command, new Sim(game.world, game.content), result);
  if (result.cancelled) return { result, outcome };
  const stopped = result.world.player.id !== request.id || reached(result.world, outcome.plan);
  rememberPlan(request.key, stopped ? null : planDraft(outcome.plan, result.world));
  sound(game.world, result.world, result.events, result.months ? ['month'] : []);
  set({ game: { ...game, world: result.world, events: [...game.events, ...result.events] }, report: result.months ? practiceReport(result, outcome, game.content) : state.report });
  if (result.months) learn('who', 'month');
  return { result, outcome };
}

export async function advance(months: number): Promise<void> {
  if (state.busy !== null || state.game === null) return;
  const before = state.game;
  const viewer = before.world.player.id === null ? null : before.world.people[before.world.player.id];
  const watched = watchedOf(before.world, viewer, state.prefs.view === 'all' || viewer === null, readWatched(before.branch.key));
  const result = await attempt('推进', () => service.advance({ months, interrupts: state.prefs.interrupts, manual: state.prefs.manual, watched }, progress).catch(error => {
    // 另一窗口的进度不属于这次推进，等玩家重新打开，不能静默接手。
    if (!(error instanceof RemoteError) || error.code !== 'BRANCH_CHANGED') throw error;
    say(error.message, 'bad');
    return null;
  }), true);
  if (state.game !== before || result === null) return;
  if (result === undefined) {
    // 推进途中失败：worker 已停在上次保存处，重新读取以保持一致。
    set({ report: null });
    await reopenBranch(before.branch.key).catch(() => undefined);
    return;
  }
  sound(state.game.world, result.world, result.events, result.months > 0 ? ['month'] : []);
  // 单练结束仍在原页读收支，其他需要拿主意的事照常回近况。
  const stay = !result.cancelled && state.page === 'skills' && (state.prefs.groups.skills ?? 'practice') === 'practice'
    && result.reasons.every((reason) => reason === 'done')
    && result.events.some((event) => event.type === 'training_month' && event.who[0] === result.world.player.id);
  const page = !stay && (months > 1 || result.reasons.length > 0) ? 'home' : state.page;
  set({ game: { ...state.game, world: result.world, events: [...state.game.events, ...result.events] }, report: result, page, ...(stay ? { focus: 'train' } : page === 'home' && result.reasons.some(reason => reason !== 'done') ? { focus: 'decisions' } : {}) });
  // 直接推进等于默认了开局的人选。
  if (result.months > 0) learn('who', 'month');
}

export function leave(): void {
  void service.close().catch(() => undefined);
  set({ screen: 'menu', game: null, person: null, report: null, page: 'home', duel: null });
}

export function download(name: string, content: BlobPart, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
