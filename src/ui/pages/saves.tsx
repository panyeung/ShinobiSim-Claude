import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { clearNews } from '../news';
import { rememberPlan } from '../practice';
import type { ListedBranch, Opened, PointInfo, TimelineInfo } from '../../store/service';
import { cleanName } from '../../store/names';
import { MAX_BRANCHES, MAX_SNAPSHOTS } from '../../store/limits';
import { StoreError } from '../../store/portable';
import { hashOf } from '../../engine/util';
import { RemoteError } from '../../worker/protocol';
import { attempt, download, enter, errorText, getState, isHolder, leave, openBranch, sameSource, say, service, set, sourceGame, syncGame, useGame, type Game } from '../store';
import { monthText } from '../text';
import { Button, Check, Explain, Section, TextField, useFocus } from '../parts';
import { PageHead } from '../page-head';
import { shareLimitText } from './saves-share';

export const dateText = (time: number): string => new Date(time).toLocaleString('zh-CN', { dateStyle: 'medium', timeStyle: 'short' });

/** 需要二次确认的本地操作按钮。 */
export function Ask({ children, question, onYes, tone }: { children: string; question: string; onYes: () => void; tone?: 'bad' }): JSX.Element {
  const [open, setOpen] = useState(false);
  if (!open) return <Button tone={tone} onClick={() => setOpen(true)}>{children}</Button>;
  return <span class="confirm" role="group" aria-label="确认"><span>{question}</span><Button tone={tone ?? 'main'} onClick={() => { setOpen(false); onYes(); }}>确定</Button><Button tone="plain" onClick={() => setOpen(false)}>算了</Button></span>;
}

function RenameBranch(): JSX.Element {
  const game = useGame();
  const [draft, setDraft] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const editing = draft !== null;
  const wasEditing = useRef(false);
  useLayoutEffect(() => {
    if (editing) form.current?.querySelector('input')?.select();
    else if (wasEditing.current) form.current?.querySelector('button')?.focus();
    wasEditing.current = editing;
  }, [editing]);
  const name = cleanName(draft ?? '', '');
  const valid = name !== '' && name !== game.branch.name;
  return (
    <form class="actions" ref={form} onKeyDown={(event) => {
      if (editing && event.key === 'Escape' && !event.isComposing) {
        event.preventDefault();
        setDraft(null);
      }
    }} onSubmit={(event) => {
      event.preventDefault();
      if (valid) void attempt('修改分支名', async (token) => {
        const source = sourceGame(token);
        if (source === null) return;
        await service.rename('branch', source.branch.key, name);
        if (!isHolder(token) || getState().game !== source) return;
        set({ game: { ...source, branch: { ...source.branch, name } } });
        setDraft(null);
        say(`分支已改名为「${name}」。`);
      });
    }}>
      {draft === null ? <Button onClick={() => setDraft(game.branch.name)}>修改分支名</Button> : <>
        <TextField label="新的分支名" value={draft} max={40} onChange={setDraft} />
        <Button type="submit" disabled={!valid}>保存名称</Button>
        <Button tone="plain" onClick={() => setDraft(null)}>取消改名</Button>
      </>}
    </form>
  );
}

export interface SavesApi {
  rewind(key: string, expectedBranch: string, confirmedLater?: readonly string[]): Promise<Opened>;
  points(): Promise<PointInfo[]>;
  list(): Promise<TimelineInfo[]>;
  open(key: string, recover?: boolean): Promise<Opened>;
}
export interface RewindRequest { key: string; later: readonly string[]; branchKey: string; timelineKey: string }
export interface RewindUi {
  points?: (points: PointInfo[]) => void;
  timeline?: (timeline: TimelineInfo | null) => void;
  failure?: (message: string | null) => void;
}
export type RewindResult =
  | { outcome: 'reverted'; opened: Opened; verified?: boolean }
  | { outcome: 'rejected'; error: unknown }
  | { outcome: 'unknown'; error: unknown; message: string; opened?: Opened };

export const REWIND_UNKNOWN = '未收到回退回执，重新读取后仍未能确认是否回到所选存档点。请重新打开存档后再试。';

/** 明确拒绝：服务已判定没有写入。传输中断、事务中止等结果未知，必须只读核对后再下结论。 */
export function definiteRejection(error: unknown): boolean {
  if (error instanceof StoreError) return true;
  return error instanceof RemoteError && error.code !== 'ERROR' && error.code !== 'WORKER_LOST';
}

/** 存档点的真实状态：月、历史条数与世界校验和都要一致，不能只看月与条数。 */
export function atPoint(opened: Opened, point: Pick<PointInfo, 'month' | 'events' | 'hash'>): boolean {
  return opened.world.month === point.month && opened.events.length === point.events && hashOf(opened.world) === point.hash;
}

export async function settleRewind(api: SavesApi, request: RewindRequest, ui?: RewindUi): Promise<RewindResult> {
  const { key, later, branchKey, timelineKey } = request;
  let opened: Opened | null = null;
  let failed: unknown = null;
  try {
    opened = await api.rewind(key, branchKey, later);
  } catch (error) {
    failed = error;
  }
  if (opened !== null) return { outcome: 'reverted', opened };
  const definite = definiteRejection(failed);
  // 结果未知时先安全重开原分支（核锁并同步最新状态），再只读重读；不重放任何写入。
  const reopened = definite ? null : await api.open(branchKey).catch(() => null);
  let listedPoints: PointInfo[] | null = null;
  try {
    listedPoints = await api.points();
    ui?.points?.(listedPoints);
    const listed = await api.list();
    ui?.timeline?.(listed.find((entry) => entry.key === timelineKey) ?? null);
    ui?.failure?.(null);
  } catch (error) {
    ui?.failure?.(errorText(error));
  }
  if (definite) return { outcome: 'rejected', error: failed };
  if (reopened !== null && listedPoints !== null) {
    const target = listedPoints.find((point) => point.key === key && point.branch === branchKey);
    const laterLeft = later.some((pointKey) => listedPoints.some((point) => point.key === pointKey));
    if (target !== undefined && !laterLeft && atPoint(reopened, target)) {
      return { outcome: 'reverted', opened: reopened, verified: true };
    }
  }
  return { outcome: 'unknown', error: failed, message: REWIND_UNKNOWN, ...(reopened !== null ? { opened: reopened } : {}) };
}

export async function rewindFromPoint(api: SavesApi, request: RewindRequest, ui?: RewindUi): Promise<RewindResult> {
  const result = await settleRewind(api, request, ui);
  if (result.outcome === 'reverted') {
    rememberPlan(result.opened.branch.key, null);
    clearNews(result.opened.branch.key);
    enter(result.opened, 'saves');
    if (result.verified === true) say('未收到回退回执，重新读取核实：已回到所选存档点。');
    return result;
  }
  if (result.outcome === 'rejected') throw result.error;
  if (result.opened !== undefined) {
    // 已只读重开并核对到最新状态：同步画面，不让旧画面继续写入。
    enter(result.opened, 'saves');
  } else {
    // 无法确认同步：清除旧画面，要求明确重新打开。
    set({ screen: 'menu', game: null, person: null, report: null, page: 'home', duel: null });
  }
  throw new Error(result.message);
}

export interface SavesSnapshot {
  points: PointInfo[];
  timeline: TimelineInfo | null;
}

/** 读取存档页所需列表。 */
export async function readSaves(timelineKey: string): Promise<SavesSnapshot> {
  const [nextPoints, listed] = [await service.points(), await service.list()];
  return { points: nextPoints, timeline: listed.find((item) => item.key === timelineKey) ?? null };
}

export interface SavesViewSink {
  apply: (snapshot: SavesSnapshot) => void;
  fail: (message: string | null) => void;
}
export type RetryOutcome =
  | { status: 'loaded'; snapshot: SavesSnapshot; game: Game }
  | { status: 'failed'; error: unknown; message: string }
  | { status: 'stale' }
  | { status: 'busy' };
export interface SavesView {
  /** 页面卸载：只阻止以后更新页面；已获准的全局会话同步仍会完成。 */
  unmount: () => void;
  /** 页面自己改了列表时，让更早的只读读取失效。 */
  invalidate: () => void;
  /** 普通只读列表读取，可并发，不得触发 open。 */
  load: (game: Game) => Promise<void>;
  /** 页面写操作后强制重读。 */
  refresh: (game: Game) => Promise<void>;
  /** 重试读取属于会话切换：走唯一命令入口，按钮直接调用。 */
  retry: (source: Game) => Promise<RetryOutcome>;
}

/**
 * 一个存档页挂载实例的读取视图。成功和失败都按挂载实例、来源 game 身份（含同键重开）、
 * 分支与时间线、最新读取序号过滤；卸载或被新操作取代即失效。
 */
export function createSavesView(sink: SavesViewSink): SavesView {
  let mounted = true;
  let seq = 0;
  let settled: Game | null = null;
  let pending: { game: Game; promise: Promise<SavesSnapshot> } | null = null;

  const valid = (source: Game, key: string, timeline: string, mine: number): boolean => {
    const now = getState().game;
    return mounted && seq === mine && now === source && source.branch.key === key
      && source.branch.timeline === timeline && now.branch.key === key && now.branch.timeline === timeline;
  };

  const start = (game: Game, mine: number): Promise<SavesSnapshot> => {
    const key = game.branch.key;
    const timeline = game.branch.timeline;
    const promise = (async () => {
      try {
        const snapshot = await readSaves(timeline);
        if (valid(game, key, timeline, mine)) {
          settled = game;
          sink.apply(snapshot);
        }
        return snapshot;
      } catch (error) {
        if (valid(game, key, timeline, mine)) {
          settled = game;
          sink.fail(errorText(error));
        }
        throw error;
      }
    })();
    pending = { game, promise };
    const clear = (): void => { if (pending?.promise === promise) pending = null; };
    void promise.then(clear, clear);
    return promise;
  };

  const load = async (game: Game, force: boolean): Promise<SavesSnapshot | undefined> => {
    if (!mounted || getState().game !== game) return undefined;
    if (!force && settled === game) return undefined;
    if (!force && pending?.game === game) {
      try { return await pending.promise; } catch { return undefined; }
    }
    const mine = ++seq;
    try { return await start(game, mine); } catch { return undefined; }
  };

  return {
    unmount: () => { mounted = false; },
    invalidate: () => { seq += 1; },
    load: (game) => load(game, false).then(() => undefined),
    refresh: (game) => load(game, true).then(() => undefined),
    retry: async (source) => {
      const outcome = await attempt('重试读取', async (token) => {
        const key = source.branch.key;
        const timeline = source.branch.timeline;
        // 受理时核对令牌与渲染时来源；过期直接返回，不改绑到当前分支。
        if (!isHolder(token) || !sameSource(token, source, key, timeline)) return { status: 'stale' as const };
        const mine = ++seq;
        try {
          if (!sameSource(token, source, key, timeline)) return { status: 'stale' as const };
          const opened = await service.open(key, false);
          if (opened.branch.key !== key) throw new Error('当前存档已切换，请重新打开存档后再试。');
          if (!sameSource(token, source, key, timeline)) return { status: 'stale' as const };
          // 同步替换 game（页面卸载也照常完成），再以新身份续读并等有效页面应用或报错。
          const next = syncGame(opened, source);
          const snapshot = await start(next, mine);
          return { status: 'loaded' as const, snapshot, game: next };
        } catch (error) {
          const message = errorText(error);
          if (valid(source, key, timeline, mine)) {
            settled = source;
            sink.fail(message);
          }
          return { status: 'failed' as const, error, message };
        }
      });
      return outcome ?? { status: 'busy' as const };
    },
  };
}

export function SavesPage(): JSX.Element {
  const game = useGame();
  const focus = useFocus();
  const [points, setPoints] = useState<PointInfo[]>([]);
  const [timeline, setTimeline] = useState<TimelineInfo | null>(null);
  const [name, setName] = useState('');
  const [embed, setEmbed] = useState(true);
  const [failure, setFailure] = useState<string | null>(null);
  // 读取失败时保留已有的快照与分支视图，只标出错误并允许重试。
  const view = useMemo(() => createSavesView({
    apply: (loaded) => { setPoints(loaded.points); setTimeline(loaded.timeline); setFailure(null); },
    fail: (message) => setFailure(message),
  }), []);
  useEffect(() => () => view.unmount(), [view]);
  useEffect(() => {
    if (focus === undefined) return undefined;
    const anchor = focus.includes(':') ? focus.slice(0, focus.indexOf(':')) : focus;
    const timer = setTimeout(() => document.getElementById(anchor)?.scrollIntoView(), 50);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => { void view.load(game); }, [view, game, game.branch.key, game.branch.timeline, game.branch.name, game.world]);
  const removeBranch = (item: ListedBranch): void => void attempt('删除分支', async (token) => {
    const source = sourceGame(token);
    if (source === null) return;
    let failed: unknown = null;
    try {
      await service.deleteBranch(item.key, item.deletionVersion);
    } catch (error) {
      failed = error;
    }
    // 回执丢失时结果未知：先重读核实，不谎称没删，也不自动重放删除。
    let listed: TimelineInfo[] | null = null;
    try {
      listed = await service.list();
    } catch (error) {
      if (failed === null) throw error;
    }
    if (listed !== null) {
      const now = listed.find((entry) => entry.key === item.timeline) ?? null;
      setTimeline(now);
      const removed = now === null || !now.branches.some((entry) => entry.key === item.key);
      if (removed) {
        rememberPlan(item.key, null);
        clearNews(item.key);
        if (failed !== null) say(`未收到删除回执，重新读取核实：分支「${item.name}」已删除。`);
        await view.refresh(source);
        return;
      }
    }
    if (failed !== null) throw failed;
    await view.refresh(source);
  });
  const branch = (point: string | null): void => void attempt('建立分支', async (token) => {
    const source = sourceGame(token);
    if (source === null) return;
    const opened = await service.branch(point, name, source.branch.key);
    if (!isHolder(token) || getState().game !== source) return;
    setName('');
    enter(opened, 'saves');
    say(`已建立并打开分支「${opened.branch.name}」。`);
  });
  const rewind = (key: string, later: string[]): void => void attempt('回到过去', async (token) => {
    const source = sourceGame(token);
    if (source === null) return;
    const api: SavesApi = {
      rewind: (pointKey, expectedBranch, confirmedLater) => service.rewind(pointKey, expectedBranch, confirmedLater),
      points: () => service.points(),
      list: () => service.list(),
      open: (target, recover) => service.open(target, recover),
    };
    await rewindFromPoint(
      api,
      { key, later, branchKey: source.branch.key, timelineKey: source.branch.timeline },
      { points: (nextPoints) => { view.invalidate(); setPoints(nextPoints); }, timeline: (nextTimeline) => setTimeline(nextTimeline), failure: (message) => setFailure(message) },
    );
  });
  const snapshot = (): void => void attempt('保存快照', async (token) => {
    const source = sourceGame(token);
    if (source === null) return;
    const nextPoints = await service.snapshot(name, source.branch.key);
    if (!isHolder(token) || getState().game !== source) return;
    view.invalidate();
    setPoints(nextPoints);
    setName('');
    say('快照已保存。');
  });
  const removePoint = (pointKey: string): void => void attempt('删除', async (token) => {
    const source = sourceGame(token);
    if (source === null) return;
    const nextPoints = await service.deletePoint(pointKey, source.branch.key);
    if (!isHolder(token) || getState().game !== source) return;
    view.invalidate();
    setPoints(nextPoints);
  });
  const share = (): void => void attempt('导出', async () => {
    const bytes = await service.exportWorld(embed);
    // 两段名称都可能含多字节字符，给月份和扩展名留出空间。
    const part = (value: string): string => [...value.replace(/[\\/:*?"<>|\s]+/gu, '-')].slice(0, 28).join('');
    const file = `${part(timeline?.name ?? game.world.seed)}-${part(game.branch.name)}-${game.world.month}.shinobi`;
    download(file, bytes as BlobPart, 'application/gzip');
    say(`已导出「${file}」。`);
  });
  const current = points.filter((item) => item.branch === game.branch.key);
  const snapshots = current.filter((item) => item.kind === 'snapshot');
  const recoveries = current.filter((item) => item.kind === 'recovery');
  const row = (point: PointInfo): JSX.Element => {
    const target = `${point.kind === 'snapshot' ? '快照' : '自动恢复点'}「${point.name}」（${monthText(point.month)}）`;
    // 与存储层回退规则一致，同一个月也可能留下多个进度不同的存档点。
    const later = current.filter((item) => item.events > point.events).map((item) => item.key);
    const confirmation = JSON.stringify([game.world.revision, game.events.length, later]);
    return (
      <li key={point.key}><span><strong>{point.name}</strong><small>{monthText(point.month)}，保存于 {dateText(point.created)}</small></span>
        <span class="actions"><Button onClick={() => branch(point.key)}>由此另开分支</Button>
          <Ask key={confirmation} question={`回到${target}？将抹去之后的历史${later.length > 0 ? `和 ${later.length} 个存档点` : ''}。`} onYes={() => rewind(point.key, later)} tone="bad">回到此刻</Ask>
          <Ask question={`删除${target}？`} tone="bad" onYes={() => removePoint(point.key)}>删除</Ask></span></li>
    );
  };
  return (
    <>
      <PageHead page="saves" />
      {failure !== null && (
        <Section title="读取存档失败" id="saves-error">
          <p class="error" role="alert">读取存档信息失败：{failure}。下面显示的可能不是最新，已保留上次读到的内容。</p>
          <Button onClick={() => void view.retry(game)}>重试读取</Button>
        </Section>
      )}
      <Section title="存档" id="saves" aside={<>
        <Explain title="存档">
          <p>每次行动和推进都会自动保存在这台设备的浏览器里。清除浏览器数据会一并清掉存档，重要的世界请导出一份。</p>
        </Explain>
        <Button onClick={() => void leave()}>回到主菜单</Button>
      </>}>
        <TextField label="给新的快照或分支起名（可不填）" value={name} max={40} onChange={setName} />
        <div class="actions">
          <Button tone="main" disabled={snapshots.length >= MAX_SNAPSHOTS} onClick={snapshot}>保存快照</Button>
          <Button disabled={(timeline?.branches.length ?? 0) >= MAX_BRANCHES} onClick={() => branch(null)}>从现在另开分支</Button>
          <span class="muted">快照 {snapshots.length}/{MAX_SNAPSHOTS}，分支 {timeline?.branches.length ?? 1}/{MAX_BRANCHES}</span>
        </div>
      </Section>
      <Section title="快照" id="snapshots" aside={<Explain title="快照">
        <p>每条分支最多存 {MAX_SNAPSHOTS} 个快照，可以给新的快照起名。由此另开分支、回到此刻或删除都记在这里。</p>
      </Explain>}>
        {snapshots.length === 0 ? <p class="muted">还没有快照。做重大决定之前，不妨存一个。</p> : <ul class="rows">{snapshots.map(row)}</ul>}
      </Section>
      <Section title="自动恢复点" id="recoveries" aside={<Explain title="自动恢复点">
        <p>每次推进前会自动留下一个，最多三个，免得走错了退不回来。</p>
      </Explain>}>
        {recoveries.length === 0 ? <p class="muted">还没有自动恢复点。</p> : <ul class="rows">{recoveries.map(row)}</ul>}
      </Section>
      <Section title="这条时间线的分支" id="branches">
        <ul class="rows">{(timeline?.branches ?? []).map((item) => {
          const hasChild = (timeline?.branches ?? []).some((other) => other.key !== item.key && other.from?.branch === item.key);
          const protectedReason = item.from === null ? '主线分支不能删除' : hasChild ? '这条分支还有子分支，不能删除' : null;
          return (
            <li key={item.key}><span><strong>{item.key === game.branch.key ? game.branch.name : item.name}</strong>{item.key === game.branch.key && '（正在进行）'}<small>{monthText(item.summary.month)}，{item.summary.player ?? '旁观'}{item.from !== null && `，自${monthText(item.from.month)}分出`}</small></span>
              {item.key === game.branch.key ? <RenameBranch /> : <span class="actions">
                <Button onClick={() => void openBranch(item.key, game)}>切换到此</Button>
                {protectedReason === null
                  ? <Ask key={item.deletionVersion} question={`永久删除分支「${item.name}」（${monthText(item.summary.month)}，${item.summary.player ?? '旁观'}）及其 ${item.pointCount} 个存档点？`} tone="bad" onYes={() => removeBranch(item)}>删除</Ask>
                  : <><Button disabled>删除</Button><small>{protectedReason}</small></>}
              </span>}
            </li>
          );
        })}</ul>
      </Section>
      <Section title="分享" id="share" aside={<Explain title="分享">
        <p>导出当前分支「{game.branch.name}」的世界和历史，不含其他分支、快照和自动恢复点。导入后会新建一个世界，保留分支名。分享前请检查自取的名字。</p>
      </Explain>}>
        <p class="muted">{shareLimitText}</p>
        {game.mods.length > 0 && <Check label="附带所用模组" hint="分享前请确认模组许可允许再分发。不附带时，对方须先自行安装。" value={embed} onChange={setEmbed} />}
        <Button onClick={share}>导出世界文件</Button>
      </Section>
    </>
  );
}
