import type { DuelChoice, PendingDuel, Scale, GameEvent, World } from '../engine/types';
import type { Content } from '../engine/registry';
import { createWorldSteps } from '../engine/worldgen';
import { execute, type Command, type Outcome } from '../engine/commands';
import { advanceMonth, type Interrupt, type PauseReason } from '../engine/advance';
import { NeedChoice, type DuelView } from '../engine/systems/duel';
import { hashOf } from '../engine/util';
import { problems } from '../engine/invariants';
import { SHOP_HANDOVER_ENABLED } from '../engine/systems/projects';
import { buildContent, withNeeds, finishMod, modKey, orderMods, parseMod, type Change } from '../mods/load';
import { trialBuild, trialSteps, type TrialReport } from '../mods/trial';
import type { Mod, ModDraft } from '../mods/schema';
import type { Database} from './db';
import { CHUNK, chunkRange, type BranchRecord, type PointRecord, type SetRecord, type Summary, type TimelineRecord, type Tx } from './db';
import { otherLine, upgrade, legacyHandover, legacyProjectsInvalid } from './upgrade';
import { decodeWorld, encodeWorld, StoreError, verifyLocal } from './portable';
import { cleanName, setNameOf } from './names';
import { Sim } from '../engine/sim';
import { practiceBlock, practiceTerms, withinLimits, type PracticeRequest } from './practice';
import { MAX_BRANCHES, MAX_SNAPSHOTS } from './limits';
import { MAX_DECISION_TRACES, type DecisionTrace, type DecisionTraceSink } from '../engine/trace';

export const MAX_RECOVERIES = 3;
export const MAX_ADVANCE = 600;
const SAVE_EVERY_MONTHS = 12;
const CANCEL_PRACTICE = Symbol();

export type BranchInfo = Omit<BranchRecord, 'world' | 'hash'>;
/** 列表用的存档点信息；保留校验和，供界面核对世界是否真的回到该点。 */
export type PointInfo = Omit<PointRecord, 'world'>;
export interface ListedBranch extends BranchInfo { deletionVersion: string; pointCount: number }
export interface TimelineInfo { key: string; name: string; created: number; branches: ListedBranch[]; deletionVersion: string }
export interface Opened { branch: BranchInfo; world: World; events: GameEvent[]; mods: Mod[]; recovered: boolean; recoveryReason?: string }
export interface Delta { world: World; events: GameEvent[] }
export interface AdvanceResult extends Delta { months: number; reasons: PauseReason[]; cancelled: boolean; /** 本次推进携带的关注目标，只供界面归因，不进存档。 */ watched?: number | null }
export interface ModInfo { key: string; mod: Mod; usedBy: string[] }
export interface NewWorld { name: string; seed: string; start: number; scenario: string | null; mods: string[]; scale?: Scale; map?: 'five'; birth?: string }
export interface AdvanceOptions { months: number; interrupts: Interrupt[]; /** 受理时的界面来源分支键；与当前会话不符则拒绝。 */ expectedBranch: string; /** 打起来时停下，让玩家逐回合指挥。 */ manual?: boolean; /** 本分支关注的人物；其当月经真实死亡时停下。 */ watched?: number | null }
/** 开发诊断读取到的只读快照。记录只属于当前会话、分支与所查人物。 */
export interface DecisionTraceState { person: number | null; branch: string | null; traces: DecisionTrace[]; limit: number }

export interface Hooks {
  now: () => number;
  newId: () => string;
  /** 取得独占锁；返回释放函数，拿不到则返回 null。 */
  lock: (name: string) => Promise<(() => void) | null>;
  /** 让出线程，使取消请求能够进来。 */
  pause: () => Promise<void>;
  clock: () => number;
}

// 升级旧档时只有内存中的世界变了，首次写回仍须对照磁盘上的校验值。
type BranchHead = Pick<BranchRecord, 'hash' | 'events' | 'updated'>;
const headOf = ({ hash, events, updated }: BranchHead): BranchHead => ({ hash, events, updated });
const sameHead = (saved: BranchHead, expected: BranchHead) =>
  saved.hash === expected.hash && saved.events === expected.events && saved.updated === expected.updated;

interface Session { key: string; branch: BranchInfo; world: World; events: GameEvent[]; mods: Mod[]; content: Content; saved: BranchHead; unlock: () => void }

/** 无独占锁时也只能接着自己读到的版本写。检查与写入必须在同一事务。 */
async function requireCurrent(tx: Tx, key: string, expected: BranchHead): Promise<BranchRecord> {
  const saved = await tx.get('branches', key);
  if (saved === undefined) throw new StoreError('NOT_FOUND', '存档已被删除');
  if (!sameHead(saved, expected)) throw new StoreError('BRANCH_CHANGED', '另一处已更新存档，本次未写入。请重新打开存档后再试。');
  return saved;
}

const summarize = (world: World, mods: readonly Mod[]): Summary => ({
  month: world.month, startMonth: world.startMonth, seed: world.seed, player: world.player.id === null ? null : world.people[world.player.id].name,
  living: world.people.filter((person) => person.died === null).length, sandboxed: world.player.sandboxed, mods: mods.map((mod) => mod.manifest.title),
});
const infoOf = ({ world: _world, hash: _hash, ...rest }: BranchRecord): BranchInfo => rest;

// 分支和存档点按主键读取。菜单只取存档点的键，不读取每份世界副本。
function deletionInfo(key: string, name: string, branches: BranchRecord[], points: IDBValidKey[]) {
  const keys = points.filter((point) => typeof point === 'string' && point.startsWith(`${key}/`));
  const versions = branches.map((branch) => [branch.key, branch.name, branch.updated, branch.events, branch.hash]);
  return { pointCount: keys.length, deletionVersion: JSON.stringify([key, name, versions, keys]) };
}

/** 全部存取与推进都经过这里。它运行在 worker 中，测试中可直接调用。 */
export class GameService {
  private session: Session | null = null;
  private cancelled = false;
  /** 只保存在内存里的开发诊断记录，不写世界、存档、事件或导出包。 */
  private trace: { branch: string | null; person: number | null; traces: DecisionTrace[] } = { branch: null, person: null, traces: [] };

  constructor(private readonly db: Database, private readonly hooks: Hooks) {}

  // ---------- 时间线 ----------

  async list(): Promise<TimelineInfo[]> {
    return this.db.run('readonly', async (tx) => {
      const [timelines, branches] = [await tx.all('timelines'), await tx.all('branches')];
      const points = await tx.keys('points');
      return timelines.map((item) => {
        const own = branches.filter((branch) => branch.timeline === item.key);
        const listed = own.map((branch) => ({ ...infoOf(branch), ...deletionInfo(branch.key, branch.name, [branch], points) }));
        return { ...item, branches: listed.sort((a, b) => a.created - b.created), deletionVersion: deletionInfo(item.key, item.name, own, points).deletionVersion };
      }).sort((a, b) => Math.max(...b.branches.map((x) => x.updated), b.created) - Math.max(...a.branches.map((x) => x.updated), a.created));
    });
  }

  // 后台必须让出事件循环才能收到中止消息。中止时丢弃内存中的推演，不提交部分结果。
  private async simulate<T>(steps: Generator<number, T>, total: number, onProgress: (done: number, total: number) => void): Promise<T | null> {
    let tick = this.hooks.clock();
    while (!this.cancelled) {
      const step = steps.next();
      if (step.done) return step.value;
      if (this.hooks.clock() - tick > 60 || step.value === total) {
        onProgress(step.value, total);
        await this.hooks.pause();
        tick = this.hooks.clock();
      }
    }
    return null;
  }

  async create(options: NewWorld, onProgress: (done: number, total: number) => void = () => undefined): Promise<Opened | null> {
    this.cancelled = false;
    const mods = await this.loadMods(options.mods);
    const { content } = buildContent(mods);
    const scenario = options.scenario === null ? null : content.scenarios.find((item) => item.id === options.scenario) ?? null;
    if (options.scenario !== null && scenario === null) throw new StoreError('SCENARIO_NOT_FOUND', '找不到剧本');
    const seed = scenario?.seed ?? options.seed.trim();
    if (seed === '' || seed.length > 128) throw new StoreError('INVALID_SEED', '种子须为 1–128 字');
    const start = scenario?.start ?? options.start;
    const steps = createWorldSteps(content, { seed, start, scenario: options.scenario, scale: options.scale, map: options.map, birth: options.birth });
    const created = await this.simulate(steps, start, onProgress);
    if (created === null) return null;
    if (created.world.player.id === null) throw new StoreError('SCENARIO_CHARACTER_UNAVAILABLE', '开局时没有合适的主角，请更换种子');
    return this.adopt(cleanName(options.name, seed), created.world, created.events, mods);
  }

  private async adopt(name: string, world: World, events: GameEvent[], mods: Mod[], branchName = '主线'): Promise<Opened> {
    const now = this.hooks.now();
    const timeline = this.hooks.newId();
    const key = `${timeline}/main`;
    const record: BranchRecord = { key, timeline, name: branchName, created: now, updated: now, from: null, summary: summarize(world, mods), world, events: events.length, hash: hashOf(world), mods: mods.map(modKey) };
    await this.db.run('readwrite', async (tx) => {
      tx.put('timelines', { key: timeline, name, created: now });
      tx.put('branches', record);
      putChunks(tx, key, events, 0);
      return Promise.resolve();
    });
    return this.open(key);
  }

  async open(key: string, recover = false): Promise<Opened> {
    // 重读同一分支时沿用独占锁。浏览器释放锁是异步的，立即重抢可能失败。
    const held = this.session?.key === key ? this.session.unlock : null;
    const unlock = held ?? await this.hooks.lock(`shinobi:${key}`);
    if (unlock === null) throw new StoreError('ALREADY_OPEN', '这个世界正在另一个标签页中打开');
    try {
      let record = await this.db.run('readonly', (tx) => tx.get('branches', key));
      if (record === undefined) throw new StoreError('NOT_FOUND', '存档不存在');
      const mods = await this.loadMods(record.mods);
      const { content } = buildContent(mods);
      let data: Delta;
      let recoveryReason: string | undefined;
      try {
        data = await this.validated(key, record, mods);
      } catch (error) {
        if (!recover || !(error instanceof StoreError) || error.code !== 'CORRUPT') throw error;
        ({ record, data } = await this.restore(record, mods));
        recoveryReason = error.message;
      }
      const branch = infoOf(record);
      // 目标分支可用后再交接，切换失败时原分支仍可继续游玩。
      if (held === null) this.close();
      this.resetTrace();
      this.session = { key, branch, ...data, mods, content, saved: headOf(record), unlock };
      return { ...data, branch, mods, recovered: recoveryReason !== undefined, recoveryReason };
    } catch (error) {
      if (held === null) unlock();
      throw error;
    }
  }

  private async validated(key: string, record: BranchRecord | PointRecord, mods: Mod[]): Promise<Delta> {
    if (hashOf(record.world) !== record.hash) throw new StoreError('CORRUPT', '存档校验和不符');
    if (otherLine(record.world)) throw new StoreError('ENGINE_MISMATCH', '这个世界来自另一条开发线的版本，这里打不开');
    if (legacyHandover(record.world)) throw new StoreError('CORRUPT', '旧存档含有不该有的交接记录');
    if (legacyProjectsInvalid(record.world)) throw new StoreError('CORRUPT', '旧存档的项目记录不符合旧格式');
    const world = upgrade(record.world);
    const events = await this.readEvents(key, record.events, world.nextEvent);
    verifyLocal(world, events, mods);
    return { world, events };
  }

  close(): void {
    this.session?.unlock();
    this.session = null;
    this.resetTrace();
  }

  private current(): Session {
    if (this.session === null) throw new StoreError('NOT_OPEN', '没有打开的世界');
    return this.session;
  }

  /** 依赖当前会话的写入必须携带受理时的来源分支键；缺失或不符在产生副作用前拒绝。 */
  private guarded(expectedBranch: string): Session {
    const session = this.current();
    if (expectedBranch !== session.key) {
      throw new StoreError('BRANCH_CHANGED', '当前存档已切换，本次未写入。请重新打开存档后再试。');
    }
    return session;
  }

  private async readEvents(key: string, count: number, nextEvent: number): Promise<GameEvent[]> {
    if (!Number.isSafeInteger(count) || count < 0) throw new StoreError('CORRUPT', '历史记录数量无效');
    return this.db.run('readonly', async (tx) => {
      const events: GameEvent[] = [];
      // 记录条数不在世界校验和内。多看一条，防止条数偏小时截掉属于该世界的历史。
      for (let i = 0; i * CHUNK <= count; i += 1) {
        const chunk = await tx.get('chunks', [key, i]);
        const needed = Math.min(CHUNK, count - events.length);
        if (!chunk && needed === 0) break;
        if (!Array.isArray(chunk?.events) || chunk.events.length < needed || chunk.events.length > CHUNK) {
          throw new StoreError('CORRUPT', '历史记录缺失');
        }
        const next = chunk.events[needed];
        if (next !== undefined && next.id < nextEvent) throw new StoreError('CORRUPT', '存档与历史记录不符');
        events.push(...chunk.events.slice(0, needed));
      }
      return events;
    });
  }

  /** 先写盘后更新内存：写入失败时内存与存档仍然一致。 */
  private async commit(session: Session, world: World, events: GameEvent[], recovery?: string, traces?: { person: number; traces: DecisionTrace[] }): Promise<void> {
    const hash = hashOf(world);
    const branch = await this.db.run('readwrite', async (tx) => {
      const saved = await requireCurrent(tx, session.key, session.saved);
      if (recovery !== undefined) {
        await this.putPoint(tx, session, 'recovery', recovery);
        if (this.cancelled) throw CANCEL_PRACTICE;
      }
      // 同期改名不改变世界，沿用库里的名字。即使时钟没动，回退后也能辨认出旧会话。
      const updated = Math.max(this.hooks.now(), saved.updated + 1);
      const next: BranchInfo = { ...infoOf(saved), updated, events: events.length, summary: summarize(world, session.mods) };
      tx.put('branches', { ...next, world, hash });
      putChunks(tx, session.key, events, session.saved.events);
      return next;
    });
    Object.assign(session, { world, events, branch, saved: headOf({ ...branch, hash }) });
    if (traces !== undefined) this.publishTraces(session.key, traces.person, traces.traces);
  }

  // ---------- 游玩 ----------

  /** manual 为真时，这条命令里打起来的架由玩家逐回合指挥：返回的 duel 不为空就是停在半路。 */
  async command(command: Command, expectedBranch: string, manual = false): Promise<(Delta & { duel?: DuelView }) | { code: string }> {
    const session = this.guarded(expectedBranch);
    let result: Outcome;
    try {
      result = execute(session.world, session.content, command, manual ? { choices: [], used: 0 } : undefined);
    } catch (error) {
      if (!(error instanceof NeedChoice)) throw error;
      const world = await this.hold(session, { command: { ...command }, choices: [] });
      return { world, events: [], duel: error.view };
    }
    if (!result.ok) return { code: result.code };
    const found = problems(result.world, session.content);
    if (found.length > 0) throw new StoreError('INVARIANT', `命令产生了无效状态，已放弃：${found[0]}`);
    await this.commit(session, result.world, [...session.events, ...result.events]);
    return { world: result.world, events: result.events };
  }

  private async hold(session: Session, duel: PendingDuel): Promise<World> {
    const world = structuredClone(session.world);
    world.player.duel = duel;
    world.revision += 1;
    await this.commit(session, world, session.events);
    return world;
  }

  /** 照存下的指令重放打到一半的事。打完就给出结果，否则给出下一回合的局面。 */
  private replay(session: Session, pending: PendingDuel, sink?: DecisionTraceSink): { view: DuelView } | { world: World; events: GameEvent[]; reasons: PauseReason[] } {
    const clean = structuredClone(session.world);
    delete clean.player.duel;
    const script = { choices: pending.choices, used: 0 };
    try {
      if (pending.command === null) {
        const step = advanceMonth(clean, session.content, script, null, sink);
        return { world: clean, events: step.events, reasons: step.reasons };
      }
      const result = execute(clean, session.content, pending.command as unknown as Command, script);
      if (!result.ok) throw new StoreError('INVALID_REQUEST', '这场架已经打不成了');
      return { world: result.world, events: result.events, reasons: [] };
    } catch (error) {
      if (error instanceof NeedChoice) return { view: error.view };
      throw error;
    }
  }

  duel(): DuelView | null {
    const session = this.current();
    const pending = session.world.player.duel;
    if (pending === undefined) return null;
    const step = this.replay(session, pending);
    return 'view' in step ? step.view : null;
  }

  /** 给打到一半的那场下一条指令。传 null 只是把已经能算完的结果落盘。 */
  async choose(choice: DuelChoice, expectedBranch: string): Promise<Delta & { duel?: DuelView; reasons: PauseReason[] }> {
    const session = this.guarded(expectedBranch);
    const pending = session.world.player.duel;
    if (pending === undefined) throw new StoreError('INVALID_REQUEST', '现在没有打到一半的架');
    const next: PendingDuel = { command: pending.command, choices: [...pending.choices, choice] };
    const batch = this.traceBatch(session);
    const sink = batch === null ? undefined : { person: batch.person, push: (trace: DecisionTrace) => batch.traces.push(trace) };
    const step = this.replay(session, next, sink);
    if ('view' in step) {
      // 这一回合还没打完：丢弃重放草稿，只保存打到一半的局面。
      return { world: await this.hold(session, next), events: [], duel: step.view, reasons: [] };
    }
    const found = problems(step.world, session.content);
    if (found.length > 0) throw new StoreError('INVARIANT', `这场架产生了无效状态，已放弃：${found[0]}`);
    await this.commit(session, step.world, [...session.events, ...step.events], undefined, batch === null ? undefined : { person: batch.person, traces: batch.traces });
    return { world: step.world, events: step.events, reasons: step.reasons };
  }

  cancel(): void {
    this.cancelled = true;
  }

  /** 一次代办只有一次提交。暂停、写入失败时不遗留一条尚待执行的命令。 */
  async practice(request: PracticeRequest): Promise<AdvanceResult> {
    const session = this.current();
    const { world, content, key, events } = session;
    if (request.key !== key || request.id !== world.player.id || request.revision !== world.revision) {
      throw new StoreError('INVALID_REQUEST', '存档或人物变了，请重新核对计划。');
    }
    const sim = new Sim(world, content);
    const blocked = practiceBlock(sim);
    if (blocked) throw new StoreError('INVALID_REQUEST', blocked);
    const terms = practiceTerms(sim, request.command);
    if (typeof terms === 'string') throw new StoreError('INVALID_REQUEST', terms);
    const reason = withinLimits(terms, request);
    if (reason) throw new StoreError('INVALID_REQUEST', reason);
    this.cancelled = false;
    const batch = this.traceBatch(session);
    const sink = batch === null ? undefined : { person: batch.person, push: (trace: DecisionTrace) => batch.traces.push(trace) };
    const order = execute(world, content, request.command, { choices: [], used: 0 });
    if (!order.ok) throw new StoreError('INVALID_REQUEST', '安排已经失效。');
    let draft = order.world;
    let months = 0;
    let reasons: PauseReason[] = [];
    const added = [...order.events];
    if (!terms.instant) {
      // 指挥战斗要从月初重放。只保留已下达的安排，丢弃推演到一半的月份。
      const advancing = structuredClone(draft);
      try {
        const step = advanceMonth(advancing, content, { choices: [], used: 0 }, null, sink);
        draft = advancing;
        months = 1;
        added.push(...step.events);
        reasons = step.reasons;
      } catch (error) {
        if (!(error instanceof NeedChoice)) throw error;
        if (batch !== null) batch.traces.length = 0;
        draft.player.duel = { command: null, choices: [] };
        draft.revision += 1;
        reasons = ['duel'];
      }
    }
    const found = problems(draft, content);
    if (found.length) throw new StoreError('INVARIANT', `安排未保存，${found[0]}`);
    await this.hooks.pause();
    const stopped: AdvanceResult = { world, events: [], months: 0, reasons: [], cancelled: true };
    if (this.cancelled) return stopped;
    try {
      await this.commit(session, draft, [...events, ...added], `连续修习前 · 第 ${world.month} 月`, batch === null ? undefined : { person: batch.person, traces: batch.traces });
    } catch (error) {
      if (error === CANCEL_PRACTICE) return stopped;
      throw error;
    }
    return { world: draft, events: added, months, reasons, cancelled: false };
  }

  async advance({ months, interrupts, manual = false, watched = null, expectedBranch }: AdvanceOptions, onProgress: (done: number, total: number, month: number) => void = () => undefined): Promise<AdvanceResult> {
    const session = this.guarded(expectedBranch);
    if (!Number.isInteger(months) || months < 1 || months > MAX_ADVANCE) throw new StoreError('INVALID_REQUEST', '每次可推进 1–600 个月');
    this.cancelled = false;
    if (session.world.player.duel !== undefined) throw new StoreError('DUEL_PENDING', '先把打到一半的这场打完');
    await this.addPoint(session, 'recovery', `推进前 · 第 ${session.world.month} 月`);
    const first = session.events.length;
    let world = structuredClone(session.world);
    let pending: GameEvent[] = [];
    const start = session.world.month;
    let done = 0;
    let reasons: PauseReason[] = [];
    let tick = this.hooks.clock();
    const batch = this.traceBatch(session);
    const sink = batch === null ? undefined : { person: batch.person, push: (trace: DecisionTrace) => batch.traces.push(trace) };
    const save = async (): Promise<void> => {
      const found = problems(world, session.content);
      if (found.length > 0) throw new StoreError('INVARIANT', `推进产生了无效状态，已停在上次保存处：${found[0]}`);
      const traces = batch === null || batch.traces.length === 0 ? undefined : { person: batch.person, traces: [...batch.traces] };
      await this.commit(session, world, [...session.events, ...pending], undefined, traces);
      if (batch !== null) batch.traces.length = 0;
      pending = [];
      world = structuredClone(world);
    };
    while (done < months && !this.cancelled) {
      let step: ReturnType<typeof advanceMonth>;
      try {
        step = advanceMonth(world, session.content, manual ? { choices: [], used: 0 } : undefined, watched, sink);
      } catch (error) {
        if (!(error instanceof NeedChoice)) throw error;
        // 这个月打到一半，world 已经走脏了：从上次保存处重走到这个月之前，再记下待打的架。
        world = structuredClone(session.world);
        pending = [];
        if (batch !== null) batch.traces.length = 0;
        for (let month = session.world.month - start; month < done; month += 1) pending.push(...advanceMonth(world, session.content, undefined, watched, sink).events);
        if (session.world.month !== world.month) await save();
        await this.hold(session, { command: null, choices: [] });
        return { world: session.world, events: session.events.slice(first), months: done, reasons: ['duel'], cancelled: false, watched };
      }
      done += 1;
      pending.push(...step.events);
      reasons = step.reasons.filter((reason) => reason === 'succession' || reason === 'scenario' || reason === 'rule' || reason === 'watched' || interrupts.includes(reason as Interrupt));
      if (reasons.length > 0) break;
      if (this.hooks.clock() - tick > 60) {
        onProgress(done, months, world.month);
        await this.hooks.pause();
        tick = this.hooks.clock();
      }
      if (done % SAVE_EVERY_MONTHS === 0 && done < months) await save();
    }
    if (done > 0 && (pending.length > 0 || session.world.month !== world.month)) await save();
    return { world: session.world, events: session.events.slice(first), months: done, reasons, cancelled: this.cancelled, watched };
  }

  // ---------- 开发诊断：只读决策记录 ----------

  private resetTrace(): void {
    this.trace = { branch: null, person: null, traces: [] };
  }

  private traceBatch(session: Session): { person: number; traces: DecisionTrace[] } | null {
    return this.trace.branch === session.key && this.trace.person !== null ? { person: this.trace.person, traces: [] } : null;
  }

  private traceView(session: Session): DecisionTraceState {
    const tracked = this.trace.branch === session.key && this.trace.person !== null ? this.trace.person : null;
    return { person: tracked, branch: tracked === null ? null : session.key, traces: tracked === null ? [] : structuredClone(this.trace.traces), limit: MAX_DECISION_TRACES };
  }

  private publishTraces(branch: string, person: number, traces: readonly DecisionTrace[]): void {
    if (traces.length === 0 || this.trace.branch !== branch || this.trace.person !== person) return;
    for (const trace of traces) {
      const copy = structuredClone(trace);
      // 同一人物同月只留一条决定：重放得到相同结果时不重复登记，结果不同则替换。
      const index = this.trace.traces.findIndex((item) => item.month === copy.month && item.person === copy.person);
      if (index >= 0) {
        if (JSON.stringify(this.trace.traces[index]) === JSON.stringify(copy)) continue;
        this.trace.traces[index] = copy;
      } else this.trace.traces.push(copy);
    }
    this.trace.traces.sort((a, b) => a.month - b.month);
    if (this.trace.traces.length > MAX_DECISION_TRACES) this.trace.traces.splice(0, this.trace.traces.length - MAX_DECISION_TRACES);
  }

  async getDecisionTrace(person: number | null, expectedBranch: string, dev = false): Promise<DecisionTraceState> {
    if (dev !== true) throw new StoreError('DEV_ONLY', '决策观察仅用于开发诊断。');
    const session = this.current();
    if (expectedBranch !== session.key) return { person: null, branch: null, traces: [], limit: MAX_DECISION_TRACES };
    const state = this.traceView(session);
    return { ...state, traces: state.person === person ? state.traces : [] };
  }

  /** 选择要观察的人物并清空旧记录；传 null 关闭跟踪并清空记录。 */
  async trackDecision(person: number | null, expectedBranch: string, dev = false): Promise<DecisionTraceState> {
    if (dev !== true) throw new StoreError('DEV_ONLY', '决策观察仅用于开发诊断。');
    const session = this.guarded(expectedBranch);
    if (person === null) {
      this.resetTrace();
      return this.traceView(session);
    }
    if (!Number.isInteger(person) || person < 0 || person >= session.world.people.length) throw new StoreError('INVALID_REQUEST', '找不到这个人物。');
    this.trace = { branch: session.key, person, traces: [] };
    return this.traceView(session);
  }

  /** 清除已记录的观察快照，保留当前跟踪的人物。 */
  async clearDecisionTrace(expectedBranch: string, dev = false): Promise<DecisionTraceState> {
    if (dev !== true) throw new StoreError('DEV_ONLY', '决策观察仅用于开发诊断。');
    const session = this.guarded(expectedBranch);
    if (this.trace.branch === session.key) this.trace.traces = [];
    else this.resetTrace();
    return this.traceView(session);
  }

  // ---------- 快照、恢复点与分支 ----------

  async points(): Promise<PointInfo[]> {
    const { key } = this.current();
    const all = await this.db.run('readonly', (tx) => tx.all('points'));
    return all.filter((item) => item.branch === key).map(({ world: _world, ...rest }) => rest).sort((a, b) => b.created - a.created || b.month - a.month);
  }

  private async addPoint(session: Session, kind: PointRecord['kind'], name: string): Promise<void> {
    await this.db.run('readwrite', async tx => {
      await requireCurrent(tx, session.key, session.saved);
      await this.putPoint(tx, session, kind, name);
    });
  }

  private async putPoint(tx: Tx, session: Session, kind: PointRecord['kind'], name: string): Promise<void> {
    const record: PointRecord = {
      key: `${session.key}/${this.hooks.newId()}`, branch: session.key, kind, name, month: session.world.month, created: this.hooks.now(), world: session.world, events: session.events.length, hash: hashOf(session.world),
    };
    const same = (await tx.all('points')).filter((item) => item.branch === session.key && item.kind === kind).sort((a, b) => a.created - b.created || a.events - b.events);
    if (kind === 'snapshot' && same.length >= MAX_SNAPSHOTS) throw new StoreError('SNAPSHOT_LIMIT', `每条分支最多 ${MAX_SNAPSHOTS} 个快照，请先删除一个`);
    if (kind === 'recovery') {
      for (const item of same.filter((point) => point.events === record.events && point.month === record.month)) {
        tx.del('points', item.key);
        same.splice(same.indexOf(item), 1);
      }
      for (const item of same.slice(0, Math.max(0, same.length - MAX_RECOVERIES + 1))) tx.del('points', item.key);
    }
    tx.put('points', record);
  }

  async snapshot(name: string, expectedBranch: string): Promise<PointInfo[]> {
    const session = this.guarded(expectedBranch);
    await this.addPoint(session, 'snapshot', cleanName(name, `第 ${session.world.month} 月`));
    return this.points();
  }

  async deletePoint(key: string, expectedBranch: string): Promise<PointInfo[]> {
    const session = this.guarded(expectedBranch);
    await this.db.run('readwrite', async (tx) => {
      await requireCurrent(tx, session.key, session.saved);
      const point = await tx.get('points', key);
      if (point?.branch !== session.key) throw new StoreError('NOT_FOUND', '找不到这个存档点');
      tx.del('points', key);
    });
    return this.points();
  }

  /** 从某个点（null 表示当前）新建分支并打开。 */
  async branch(point: string | null, name: string, expectedBranch: string): Promise<Opened> {
    const session = this.guarded(expectedBranch);
    const { world, events } = point === null ? session : (await this.readPoint(point)).data;
    const now = this.hooks.now();
    const key = `${session.branch.timeline}/${this.hooks.newId()}`;
    await this.db.run('readwrite', async (tx) => {
      await requireCurrent(tx, session.key, session.saved);
      const siblings = (await tx.all('branches')).filter((item) => item.timeline === session.branch.timeline);
      if (siblings.length >= MAX_BRANCHES) throw new StoreError('BRANCH_LIMIT', `每条时间线最多 ${MAX_BRANCHES} 条分支，请先删除一条`);
      tx.put('branches', {
        key, timeline: session.branch.timeline, name: cleanName(name, `分支 ${siblings.length}`), created: now, updated: now, from: { branch: session.key, month: world.month },
        summary: summarize(world, session.mods), world, events: events.length, hash: hashOf(world), mods: session.branch.mods,
      });
      putChunks(tx, key, events, 0);
    });
    return this.open(key);
  }

  private async readPoint(key: string): Promise<{ point: PointRecord; data: Delta }> {
    const session = this.current();
    const point = await this.db.run('readonly', (tx) => tx.get('points', key));
    if (point === undefined || point.branch !== session.key) throw new StoreError('NOT_FOUND', '找不到这个存档点');
    if (point.events > session.events.length) throw new StoreError('CORRUPT', '存档点与历史记录不符');
    const data = await this.validated(session.key, point, session.mods);
    return { point, data };
  }

  /** 回退只删除已确认的后续存档点。未传列表时不能删除任何点。 */
  async rewind(key: string, expectedBranch: string, confirmedLater: readonly string[] = []): Promise<Opened> {
    const session = this.guarded(expectedBranch);
    const { point, data } = await this.readPoint(key);
    const record = await this.applyPoint(point, session.saved, confirmedLater);
    const branch = infoOf(record);
    Object.assign(session, data, { branch, saved: headOf(record) });
    this.resetTrace();
    return { ...data, branch, mods: session.mods, recovered: false };
  }

  private async applyPoint(point: PointRecord, expected: BranchHead, confirmedLater: readonly string[]): Promise<BranchRecord> {
    return this.db.run('readwrite', async (tx) => {
      const record = await requireCurrent(tx, point.branch, expected);
      const points = await tx.all('points');
      if (!points.some(item => item.key === point.key && item.branch === point.branch && item.hash === point.hash && item.events === point.events)) {
        throw new StoreError('NOT_FOUND', '存档点已变动，请重新打开存档后再试。');
      }
      // 另一个窗口增删快照不会改动世界，必须在截断历史前单独核对。
      const later = points.filter(item => item.branch === point.branch && item.events > point.events);
      if (later.length !== confirmedLater.length || later.some(item => !confirmedLater.includes(item.key))) {
        throw new StoreError('POINTS_CHANGED', '后续存档点已变动，未回退。请核对列表后重新确认。');
      }
      const lastIndex = Math.floor(point.events / CHUNK);
      const tail = (await tx.get('chunks', [point.branch, lastIndex]))?.events ?? [];
      tx.del('chunks', chunkRange(point.branch, lastIndex));
      if (point.events % CHUNK > 0) tx.put('chunks', { key: [point.branch, lastIndex], events: tail.slice(0, point.events % CHUNK) });
      for (const item of later) tx.del('points', item.key);
      const restored = { ...record, updated: Math.max(this.hooks.now(), record.updated + 1), world: point.world, events: point.events, hash: point.hash, summary: { ...record.summary, ...summarize(point.world, []), mods: record.summary.mods } };
      tx.put('branches', restored);
      return restored;
    });
  }

  /** 先在锁内重读主记录，避免把已修复的分支回退到更早的月份。 */
  async repair(key: string): Promise<Opened> {
    return this.open(key, true);
  }

  private async restore(record: BranchRecord, mods: Mod[]): Promise<{ record: BranchRecord; data: Delta }> {
    const { key } = record;
    const points = (await this.db.run('readonly', (tx) => tx.all('points'))).filter((item) => item.branch === key).sort((a, b) => b.events - a.events);
    for (const point of points) {
      let data: Delta;
      try {
        data = await this.validated(key, point, mods);
      } catch (error) {
        if (error instanceof StoreError && (error.code === 'CORRUPT' || error.code === 'ENGINE_MISMATCH')) continue;
        throw error;
      }
      // 候选通过校验后才截断历史。写盘失败时不能继续尝试更早的点。
      const later = points.filter(item => item.events > point.events).map(item => item.key);
      return { record: await this.applyPoint(point, record, later), data };
    }
    throw new StoreError('NO_RECOVERY', '没有可用的恢复点');
  }

  async rename(kind: 'timeline' | 'branch', key: string, name: string): Promise<void> {
    await this.db.run('readwrite', async (tx) => {
      if (kind === 'timeline') {
        const record = await tx.get('timelines', key);
        if (record !== undefined) tx.put('timelines', { ...record, name: cleanName(name, record.name) });
        return;
      }
      const record = await tx.get('branches', key);
      if (record !== undefined) tx.put('branches', { ...record, name: cleanName(name, record.name) });
    });
    if (kind === 'branch' && this.session?.key === key) this.session.branch = { ...this.session.branch, name: cleanName(name, this.session.branch.name) };
  }

  async deleteBranch(key: string, confirmedVersion?: string): Promise<void> {
    // 删除事务提交前沿用当前会话的锁，确认过期时仍可继续保存。
    const held = this.session?.key === key ? this.session.unlock : null;
    const unlock = held ?? await this.hooks.lock(`shinobi:${key}`);
    if (unlock === null) throw new StoreError('ALREADY_OPEN', '这条分支正在另一个标签页中打开');
    try {
      await this.db.run('readwrite', async (tx) => {
        const branches = await tx.all('branches');
        const record = branches.find((item) => item.key === key);
        if (record === undefined) return;
        // 保护判定必须在同一写事务内复核，且先于确认版本核对。
        if (record.from === null) throw new StoreError('BRANCH_PROTECTED', '主线分支不能删除');
        if (branches.some((item) => item.key !== key && item.from?.branch === key)) throw new StoreError('BRANCH_PROTECTED', '这条分支还有子分支，不能删除');
        const points = await tx.all('points');
        if (confirmedVersion !== undefined && confirmedVersion !== deletionInfo(key, record.name, [record], points.map((point) => point.key)).deletionVersion) {
          throw new StoreError('BRANCH_CHANGED', '分支存档已有变动，未删除。请核对最新列表。');
        }
        tx.del('branches', key);
        tx.del('chunks', chunkRange(key));
        for (const point of points) if (point.branch === key) tx.del('points', point.key);
        if (branches.filter((item) => item.timeline === record.timeline).length === 1) tx.del('timelines', record.timeline);
      });
      if (held !== null) this.close();
    } finally {
      if (held === null) unlock();
    }
  }

  async deleteTimeline(timeline: string, confirmedVersion?: string): Promise<void> {
    const heldKey = this.session?.branch.timeline === timeline ? this.session.key : null;
    const expected = (await this.db.run('readonly', (tx) => tx.all('branches'))).filter((item) => item.timeline === timeline).map((item) => item.key);
    const unlocks: (() => void)[] = [];
    try {
      for (const key of expected) {
        if (key === heldKey) continue;
        const unlock = await this.hooks.lock(`shinobi:${key}`);
        if (unlock === null) throw new StoreError('ALREADY_OPEN', '这条时间线有分支正在另一个标签页中打开');
        unlocks.push(unlock);
      }
      await this.db.run('readwrite', async (tx) => {
        const branches = (await tx.all('branches')).filter((item) => item.timeline === timeline);
        const present = new Set(branches.map((item) => item.key));
        if (branches.length !== expected.length || expected.some((key) => !present.has(key))) throw new StoreError('TIMELINE_CHANGED', '这条时间线刚刚有了变动，请再试一次');
        const points = await tx.all('points');
        if (confirmedVersion !== undefined) {
          const current = await tx.get('timelines', timeline);
          if (!current || confirmedVersion !== deletionInfo(timeline, current.name, branches, points.map((point) => point.key)).deletionVersion) {
            throw new StoreError('TIMELINE_CHANGED', '世界存档已有变动，未删除。请核对最新列表。');
          }
        }
        for (const branch of branches) {
          tx.del('branches', branch.key);
          tx.del('chunks', chunkRange(branch.key));
        }
        for (const point of points) if (present.has(point.branch)) tx.del('points', point.key);
        tx.del('timelines', timeline);
      });
      if (heldKey !== null) this.close();
    } finally {
      for (const unlock of unlocks) unlock();
    }
  }

  async exportWorld(embed: boolean): Promise<Uint8Array> {
    const session = this.current();
    const timeline = await this.db.run('readonly', (tx) => tx.get('timelines', session.branch.timeline));
    return encodeWorld(timeline?.name ?? session.world.seed, session.world, session.events, session.mods, embed, session.branch.name);
  }

  async importWorld(bytes: Uint8Array): Promise<Opened> {
    const installed = new Map((await this.db.run('readonly', (tx) => tx.all('mods'))).map((item) => [item.key, item.mod]));
    const file = await decodeWorld(bytes, installed);
    if (!SHOP_HANDOVER_ENABLED && (file.world.projects?.pending.length ?? 0) > 0) {
      throw new StoreError('FILE_INVALID', '这个存档含有当前版本还不能处理的待接手铺子');
    }
    await this.db.run('readwrite', async (tx) => {
      for (const mod of file.mods) if (!installed.has(modKey(mod))) tx.put('mods', { key: modKey(mod), mod, installed: this.hooks.now() });
      return Promise.resolve();
    });
    return this.adopt(file.name, file.world, file.events, file.mods, file.branchName);
  }

  // ---------- 模组 ----------

  private async loadMods(keys: readonly string[]): Promise<Mod[]> {
    if (keys.length === 0) return [];
    const mods: Mod[] = [];
    const missing: string[] = [];
    const records = await this.db.run('readonly', async (tx) => {
      const out = [];
      for (const key of keys) out.push(await tx.get('mods', key));
      return out;
    });
    records.forEach((record, index) => {
      if (record === undefined) missing.push(keys[index].split('#')[0]);
      // 重新解析会重算哈希，被改动的包在这里被拦下。
      else mods.push(parseMod(JSON.stringify(record.mod)));
    });
    if (missing.length > 0) throw new StoreError('MISSING_MODS', `缺少模组：${missing.join('、')}`);
    return orderMods(mods);
  }

  async listMods(): Promise<ModInfo[]> {
    return this.db.run('readonly', async (tx) => {
      const [mods, branches, timelines] = [await tx.all('mods'), await tx.all('branches'), await tx.all('timelines')];
      return mods.sort((a, b) => a.installed - b.installed).map(({ key, mod }) => ({ key, mod, usedBy: modUsedBy(key, branches, timelines) }));
    });
  }

  async installMod(bytes: Uint8Array): Promise<{ key: string; mod: Mod; already: boolean }> {
    const mod = parseMod(bytes);
    const key = modKey(mod);
    const already = await this.db.run('readwrite', async (tx) => {
      if ((await tx.get('mods', key)) !== undefined) return true;
      if ((await tx.keys('mods')).length >= 64) throw new StoreError('MOD_STORE_LIMIT', '最多安装 64 个模组');
      tx.put('mods', { key, mod, installed: this.hooks.now() });
      return false;
    });
    return { key, mod, already };
  }

  async removeMod(key: string): Promise<void> {
    await this.db.run('readwrite', async (tx) => {
      const [branches, timelines] = [await tx.all('branches'), await tx.all('timelines')];
      const usedBy = modUsedBy(key, branches, timelines);
      if (usedBy.length > 0) throw new StoreError('MOD_IN_USE', `仍被使用：${usedBy.join('、')}`);
      tx.del('mods', key);
      for (const set of await tx.all('sets')) if (set.mods.includes(key)) tx.put('sets', { ...set, mods: set.mods.filter((item) => item !== key) });
    });
  }

  async checkSet(keys: string[]): Promise<{ order: Mod[]; changes: Change[] }> {
    const order = await this.loadMods(keys);
    const { content, changes } = buildContent(order);
    trialBuild(content);
    return { order, changes };
  }

  async listSets(): Promise<SetRecord[]> {
    return this.db.run('readonly', (tx) => tx.all('sets'));
  }

  async saveSet(name: string, mods: string[], expected?: SetRecord): Promise<SetRecord[]> {
    await this.checkSet(mods);
    await this.db.run('readwrite', async (tx) => {
      const sets = await tx.all('sets');
      const label = setNameOf(name);
      const same = sets.find((item) => item.name === label);
      // 在写入事务内核对确认时看到的组合，防止另一标签页的改动被覆盖。
      if (same?.key !== expected?.key || (same && expected && (
        same.name !== expected.name || same.mods.length !== expected.mods.length || same.mods.some((key, i) => key !== expected.mods[i])
      ))) throw new StoreError('SET_CHANGED', '组合已变动，请核对后再保存。');
      if (same === undefined && sets.length >= 8) throw new StoreError('SET_LIMIT', '最多保存 8 个组合');
      tx.put('sets', { key: same?.key ?? this.hooks.newId(), name: label, mods });
    });
    return this.listSets();
  }

  async deleteSet(key: string): Promise<SetRecord[]> {
    await this.db.run('readwrite', async (tx) => Promise.resolve(tx.del('sets', key)));
    return this.listSets();
  }

  async listDrafts(): Promise<{ key: string; draft: ModDraft; updated: number }[]> {
    return (await this.db.run('readonly', (tx) => tx.all('drafts'))).sort((a, b) => b.updated - a.updated);
  }

  async saveDraft(key: string, draft: ModDraft): Promise<void> {
    await this.db.run('readwrite', async (tx) => {
      const keys = await tx.keys('drafts');
      if (!keys.includes(key) && keys.length >= 16) throw new StoreError('DRAFT_LIMIT', '最多保存 16 份草稿');
      tx.put('drafts', { key, draft, updated: this.hooks.now() });
    });
  }

  async deleteDraft(key: string): Promise<void> {
    await this.db.run('readwrite', async (tx) => Promise.resolve(tx.del('drafts', key)));
  }

  /** 导出草稿：补权限、算哈希、完整校验并试建。 */
  async exportDraft(draft: ModDraft): Promise<{ mod: Mod; text: string }> {
    const mod = finishMod(draft);
    const { content } = buildContent(await this.withNeeds(mod));
    trialBuild(content);
    return { mod, text: `${JSON.stringify(mod, null, 2)}\n` };
  }

  async tryDraft(draft: ModDraft, months: number, onProgress: (done: number, total: number) => void = () => undefined): Promise<TrialReport | null> {
    this.cancelled = false;
    const mod = finishMod(draft);
    const { content } = buildContent(await this.withNeeds(mod));
    const duration = Math.min(240, Math.max(1, months));
    return this.simulate(trialSteps(content, duration, 'trial'), (content.scenarios[0]?.start ?? 0) + duration, onProgress);
  }

  private async withNeeds(mod: Mod): Promise<Mod[]> {
    return mod.manifest.dependencies.length === 0 ? [mod] : withNeeds(mod, (await this.listMods()).map((item) => item.mod));
  }
}

function putChunks(tx: Tx, key: string, events: readonly GameEvent[], from: number): void {
  for (let i = Math.floor(from / CHUNK); i * CHUNK < events.length; i += 1) tx.put('chunks', { key: [key, i], events: events.slice(i * CHUNK, (i + 1) * CHUNK) });
}

// 模组被哪些分支引用：精确到模组键，列出「时间线 · 分支名」。
const modUsedBy = (key: string, branches: BranchRecord[], timelines: TimelineRecord[]): string[] =>
  branches.filter((item) => item.mods.includes(key))
    .map((item) => `${timelines.find((timeline) => timeline.key === item.timeline)?.name ?? ''} · ${item.name}`);
