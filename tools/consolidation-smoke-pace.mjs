// 合仓 GAP-EVID-PACE 真浏览器补证：B02 修行对账、B24 长推进取消（含 A3 前缀）与 M10-13 同 profile 双页补证。
// 需先 npm run build。默认端口 4191，可用 EVIDENCE_PORT 覆盖；产物只写 .tmp/，不提交。
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { gunzipSync } from 'node:zlib';
import { chromium } from 'playwright-core';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.EVIDENCE_PORT ?? 4191);
const BASE_URL = `http://localhost:${PORT}/`;
const TMP = join(ROOT, '.tmp');
if (!existsSync(join(ROOT, 'dist', 'index.html'))) {
  console.error('没有 dist：请先执行 npm run build。');
  process.exit(2);
}
mkdirSync(TMP, { recursive: true });

const GROUPS = {
  自己: ['修行', '项目', '合约', '交锋', '家族'],
  世界: ['地图', '天下', '秘境', '情报'],
  人物: ['人物', '榜单'],
  记载: ['编年史', '风物志'],
  系统: ['存档', '设置'],
};
const PAUSES = ['你受了伤', '你病了', '你被俘了', '合约还剩两个月', '家中有新消息', '可以申请新的资格', '有事等你决定', '手头的事做完了'];
const failures = [];
const pageErrors = [];
const screenshots = [];
let checks = 0;
let crashed = false;
let server = null;
let browser = null;

const ok = (condition, text) => {
  checks += 1;
  if (condition) console.log(`  通过：${text}`);
  else {
    failures.push(text);
    console.log(`  失败：${text}`);
  }
};
const step = (text) => console.log(`\n${text}`);
const button = (page, name, exact = true) => page.getByRole('button', { name, exact });
const when = (page) => page.locator('.when strong').innerText();
const settled = (page) => page.locator('.busy').waitFor({ state: 'detached' });
const eventsFingerprint = (events) => createHash('sha256').update(JSON.stringify(events), 'utf8').digest('hex');
const monthText = (month) => `${Math.floor(month / 12) + 1} 年 ${(month % 12) + 1} 月`;
const parseMonth = (text) => {
  const match = /^(\d+) 年 (\d+) 月$/.exec(text.trim());
  if (match === null) throw new Error(`无法解析年月：${text}`);
  return (Number(match[1]) - 1) * 12 + (Number(match[2]) - 1);
};
const spanText = (months) => {
  const [years, rest] = [Math.floor(months / 12), months % 12];
  return years === 0 ? `${rest} 个月` : rest === 0 ? `${years} 年` : `${years} 年 ${rest} 个月`;
};

const listen = (page, tag) => {
  page.on('pageerror', (error) => pageErrors.push(`${tag}：${error.message}`));
  page.on('console', (message) => { if (message.type() === 'error') pageErrors.push(`${tag}：${message.text()}`); });
  page.setDefaultTimeout(20000);
};

const open = async (viewport, extra = {}) => {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, locale: 'zh-CN', acceptDownloads: true, ...extra });
  const page = await context.newPage();
  listen(page, '页面');
  await page.goto(BASE_URL);
  return { context, page };
};

const newTab = async (context, tag) => {
  const page = await context.newPage();
  listen(page, tag);
  await page.goto(BASE_URL);
  return page;
};

const nav = async (page, name) => {
  const group = Object.keys(GROUPS).find((key) => GROUPS[key].includes(name)) ?? name;
  const rail = page.locator('.rail');
  await rail.waitFor();
  const compact = await button(rail, '更多').isVisible();
  if (compact && ['人物', '记载', '系统'].includes(group)) {
    await button(rail, '更多').click();
    await button(page.getByRole('dialog', { name: '更多页面' }), name).click();
    return;
  }
  if (compact && name === '家族') {
    await button(rail, '家族').click();
    return;
  }
  await button(rail, compact && group === '自己' ? '角色' : group).click();
  if (name === '近况') await page.locator('main .subtabs').getByRole('button', { name: /^待办/ }).click();
  else await page.locator('main .page-tabs').getByRole('button', { name: new RegExp(`^${name}`) }).click();
};

const createWorldUI = async (page, { name, seed }) => {
  await button(page, '开始新的世界').click();
  await page.getByLabel('世界的名字（可不填）').fill(name);
  await page.getByRole('textbox', { name: '种子' }).fill(seed);
  await button(page, '创建世界').click();
  await page.locator('.start').waitFor({ timeout: 90000 });
  await page.getByRole('button', { name: /^直接用/ }).click();
  await page.locator('.shell').waitFor({ timeout: 90000 });
};

const advanceMonthPage = async (page) => {
  const before = await when(page);
  await button(page, '过一个月').click();
  await page.waitForFunction((text) => {
    const now = document.querySelector('.when strong')?.textContent ?? '';
    return now !== text && document.querySelector('.busy') === null;
  }, before, { timeout: 40000 });
  await settled(page);
  return when(page);
};

const advanceMonthsViaMore = async (page, months) => {
  await button(page, '更久').click();
  const popover = page.locator('.advance .popover');
  await popover.waitFor();
  await popover.getByLabel('月数').fill(String(months));
  const before = await when(page);
  await button(popover, `推进 ${months} 个月`).click();
  await page.waitForFunction((text) => {
    const now = document.querySelector('.when strong')?.textContent ?? '';
    return now !== text && document.querySelector('.busy') === null;
  }, before, { timeout: 120000 });
  await settled(page);
  return when(page);
};

const exportWorld = async (page, tag) => {
  await page.locator('#share').waitFor();
  const target = join(TMP, `pace-${process.pid}-${tag}.shinobi`);
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 120000 }),
    button(page, '导出世界文件').click(),
  ]);
  await download.saveAs(target);
  const json = JSON.parse(gunzipSync(readFileSync(target)).toString('utf8'));
  return { file: target, json, worldHash: json.hash, fingerprint: eventsFingerprint(json.events) };
};

// A3 共用比对：原生载荷、同版 shinobi-world/1、engine、hash、world/events 深等，事件数等于 world.nextEvent 且 id 从 0 连续。
// hash === hashOf(world) 由重新打开时 service.open 的 validated 校验兜底（页面重开成功即已通过）。
const continuityIssues = (json) => {
  const issues = [];
  if (json.format !== 'shinobi-world' || json.formatVersion !== 1) issues.push(`格式/版本不是 shinobi-world/1：${json.format}/${json.formatVersion}`);
  if (typeof json.engine !== 'string' || json.engine === '') issues.push('缺少引擎版本');
  if (typeof json.hash !== 'string' || json.hash === '') issues.push('缺少 hash');
  const events = json.events;
  if (!Array.isArray(events)) return [...issues, 'events 不是数组'];
  if (json.world?.nextEvent !== events.length) issues.push(`world.nextEvent=${json.world?.nextEvent} 与事件数 ${events.length} 不等`);
  for (let i = 0; i < events.length; i += 1) {
    if (events[i]?.id !== i) { issues.push(`events[${i}].id=${events[i]?.id} 不是连续编号`); break; }
  }
  return issues;
};

const a3Mismatches = (left, right) => {
  const issues = [];
  for (const [tag, item] of [['左', left], ['右', right]]) {
    for (const issue of continuityIssues(item.json)) issues.push(`${tag}：${issue}`);
  }
  if (left.json.format !== right.json.format || left.json.formatVersion !== right.json.formatVersion) issues.push('format/formatVersion 不同');
  if (left.json.engine !== right.json.engine) issues.push('engine 不同');
  if (left.json.hash !== right.json.hash) issues.push(`hash 不同（${left.json.hash} / ${right.json.hash}）`);
  if (!isDeepStrictEqual(left.json.world, right.json.world)) issues.push('world 深等不成立');
  if (!isDeepStrictEqual(left.json.events, right.json.events)) issues.push('events 深等不成立');
  if (left.json.branchName !== right.json.branchName) issues.push('branchName 不同');
  return issues;
};

const shot = async (page, name) => {
  const target = join(TMP, name);
  await page.screenshot({ path: target, fullPage: true });
  screenshots.push(target);
  return target;
};

// 后台线程消息观测：只读记录进度（done/total/month）、结果摘要与 ≤30ms 的界面忙态帧。
const instrumentPace = async (context) => {
  await context.addInitScript(() => {
    window.__paceLog = [];
    window.__paceFrames = [];
    const NativeWorker = window.Worker;
    window.Worker = class PaceWorker extends NativeWorker {
      constructor(...args) {
        super(...args);
        this.addEventListener('message', (event) => {
          const data = event.data;
          if (data === null || typeof data !== 'object' || typeof data.id !== 'number') return;
          if (Array.isArray(data.progress)) {
            window.__paceLog.push({ id: data.id, kind: 'progress', progress: data.progress.slice(), at: Math.round(performance.now()) });
          } else if ('result' in data) {
            const result = data.result;
            const object = result !== null && typeof result === 'object';
            window.__paceLog.push({
              id: data.id, kind: 'result', at: Math.round(performance.now()),
              summary: object ? {
                months: typeof result.months === 'number' ? result.months : undefined,
                cancelled: typeof result.cancelled === 'boolean' ? result.cancelled : undefined,
                reasons: Array.isArray(result.reasons) ? result.reasons : undefined,
                events: Array.isArray(result.events) ? result.events.length : undefined,
                worldMonth: result.world !== null && typeof result.world === 'object' && typeof result.world.month === 'number' ? result.world.month : undefined,
              } : null,
            });
          } else if ('error' in data) {
            window.__paceLog.push({ id: data.id, kind: 'error', error: data.error, at: Math.round(performance.now()) });
          }
        });
      }
    };
    setInterval(() => {
      const text = document.querySelector('.busy span')?.textContent ?? '';
      const match = /^推进，(\d+) \/ (\d+) 个月$/.exec(text);
      if (match === null) return;
      const done = Number(match[1]);
      const total = Number(match[2]);
      const last = window.__paceFrames.at(-1);
      if (last === undefined || last.done !== done || last.total !== total) window.__paceFrames.push({ done, total, at: Math.round(performance.now()) });
    }, 20);
  });
};

const readSkillProgress = async (practice) => {
  const root = practice.locator('.training-skill');
  await root.waitFor();
  const text = await root.innerText();
  const match = /本境经验\s+(\d+)\/(\d+)（(\d+)%），距(.+?)还差\s+(\d+)/.exec(text);
  if (match === null) return { text, realm: '', next: '', a: -1, b: -1, pct: -1, gap: -1, meter: -1 };
  const realm = (await root.locator('.realm > span').first().innerText()).trim();
  const meter = Number(await root.locator('.realm [role=meter]').getAttribute('aria-valuenow'));
  return { text, realm, next: match[4], a: Number(match[1]), b: Number(match[2]), pct: Number(match[3]), gap: Number(match[5]), meter };
};

// 直接引擎对照入口：用 node_modules/.bin/tsx 跑 tools/consolidation-pace-direct-engine.mts，输入走 stdin，输出走 stdout。
const runDirect = (mode, payload) => {
  const result = spawnSync(join(ROOT, 'node_modules', '.bin', 'tsx'), [join(ROOT, 'tools', 'consolidation-pace-direct-engine.mts'), mode], {
    cwd: ROOT, input: JSON.stringify(payload), encoding: 'utf8', maxBuffer: 128 * 1024 * 1024,
  });
  if (result.error !== undefined) throw result.error;
  if (result.status !== 0) throw new Error(`直接引擎对照入口 ${mode} 退出码 ${result.status}：${String(result.stderr).slice(0, 800)}`);
  return JSON.parse(result.stdout);
};

// M10-03 逐步比较器：对照期望（独立基准）与实测（浏览器回包、界面、持久分支、持久历史）。
const directStepIssues = (expected, actual) => {
  const issues = [];
  if (actual.uiMonth !== expected.month) issues.push(`界面月 ${actual.uiMonth} 不等于 ${expected.month}`);
  if (actual.result === null || typeof actual.result !== 'object') return [...issues, '缺少结果回包'];
  if (actual.result.months !== 1) issues.push(`实际推进月数 ${actual.result.months} 不是 1`);
  if (actual.result.cancelled !== false) issues.push(`cancelled=${actual.result.cancelled} 不是 false`);
  if (actual.result.world?.month !== expected.month) issues.push(`result.world.month=${actual.result.world?.month} 不等于 ${expected.month}`);
  if (actual.result.world?.revision !== expected.revision) issues.push(`result.world.revision=${actual.result.world?.revision} 不等于 ${expected.revision}`);
  if (!isDeepStrictEqual(actual.result.world, expected.world)) issues.push('result.world 含 revision 与独立基准深等不成立');
  if (!isDeepStrictEqual(actual.result.events, expected.added)) issues.push('当步新增事件与独立基准增量深等不成立');
  if (actual.persisted.key !== expected.branchKey) issues.push(`持久分支键 ${actual.persisted.key} 不等于 ${expected.branchKey}`);
  if (actual.persisted.month !== expected.month || actual.persisted.revision !== expected.revision) issues.push(`持久分支月/修订 ${actual.persisted.month}/${actual.persisted.revision} 不等于 ${expected.month}/${expected.revision}`);
  if (actual.persisted.hash !== expected.hash) issues.push(`持久分支 hash ${actual.persisted.hash} 不等于基准 ${expected.hash}`);
  if (actual.persisted.events !== expected.historyLength) issues.push(`持久分支事件数 ${actual.persisted.events} 不等于 ${expected.historyLength}`);
  if (!isDeepStrictEqual(actual.history, expected.history)) issues.push('持久历史不等于推进前前缀加各步增量');
  return issues;
};

// 在导航前旁听真实 worker：记录线程实例、请求号、方法、参数与回包；可在原 onmessage 入口扣住真实终包，
// 之后把原事件原样交回保存的原处理函数一次。只读观测，不构造回包。
const instrumentBridge = async (context) => {
  await context.addInitScript(() => {
    const NativeWorker = window.Worker;
    const events = [];
    let seq = 0;
    const push = (entry) => {
      seq += 1;
      const full = { seq, at: Math.round(performance.now()), ...entry };
      events.push(full);
      return full;
    };
    const bridge = {
      workers: [], events, requests: [], replies: [], handlerEntries: [], deliveries: [], held: null, hold: null,
    };
    bridge.seq = () => seq;
    bridge.mark = (label) => push({ kind: 'mark', label });
    bridge.arm = (method, workerInstance) => {
      bridge.held = null;
      bridge.hold = { method, worker: workerInstance ?? null, requestId: null, request: null };
      return push({ kind: 'arm', method, worker: workerInstance ?? null });
    };
    bridge.deliver = () => {
      const held = bridge.held;
      if (held === null) return { ok: false, reason: 'no-held' };
      if (held.delivered) return { ok: false, reason: 'already-delivered', worker: held.worker, id: held.id };
      if (typeof held.handler !== 'function') return { ok: false, reason: 'no-handler', worker: held.worker, id: held.id };
      held.delivered = true;
      const enter = push({ kind: 'handler-enter', worker: held.worker, id: held.id, via: 'held-delivery', capturedSeq: held.capturedSeq, isTrusted: held.isTrusted });
      bridge.handlerEntries.push({ seq: enter.seq, worker: held.worker, id: held.id, via: 'held-delivery', replyKind: 'result' });
      try {
        held.handler(held.event);
      } finally {
        push({ kind: 'handler-exit', worker: held.worker, id: held.id, via: 'held-delivery' });
      }
      const record = { worker: held.worker, id: held.id, capturedSeq: held.capturedSeq, enterSeq: enter.seq, isTrusted: held.isTrusted };
      bridge.deliveries.push(record);
      return { ok: true, ...record };
    };
    class BridgeWorker {
      constructor(...args) {
        const real = new NativeWorker(...args);
        const meta = { instance: bridge.workers.length + 1, terminated: false, createdAt: Math.round(performance.now()) };
        bridge.workers.push(meta);
        this._real = real;
        this._meta = meta;
        this._onmessage = null;
        this._onerror = null;
        this._onmessageerror = null;
        push({ kind: 'worker-created', worker: meta.instance });
        real.addEventListener('message', (event) => {
          const data = event.data;
          const kind = data !== null && typeof data === 'object'
            ? ('progress' in data ? 'progress' : 'result' in data ? 'result' : 'error' in data ? 'error' : 'unknown')
            : 'unknown';
          const replyId = data !== null && typeof data === 'object' ? (data.id ?? null) : null;
          const record = push({ kind: 'reply', worker: meta.instance, id: replyId, replyKind: kind });
          bridge.replies.push({ seq: record.seq, worker: meta.instance, id: replyId, kind, data });
          const hold = bridge.hold;
          if (hold !== null && kind === 'result' && hold.requestId !== null && hold.requestId === replyId && (hold.worker === null || hold.worker === meta.instance)) {
            const captured = push({ kind: 'held', worker: meta.instance, id: replyId, request: hold.request });
            bridge.held = {
              worker: meta.instance, id: replyId, event, handler: this._onmessage, data: event.data, request: hold.request,
              isTrusted: event.isTrusted, capturedSeq: captured.seq, delivered: false,
            };
            bridge.hold = null;
            return;
          }
          if (typeof this._onmessage === 'function') {
            const enter = push({ kind: 'handler-enter', worker: meta.instance, id: replyId, via: 'normal' });
            bridge.handlerEntries.push({ seq: enter.seq, worker: meta.instance, id: replyId, via: 'normal', replyKind: kind });
            try {
              this._onmessage(event);
            } finally {
              push({ kind: 'handler-exit', worker: meta.instance, id: replyId, via: 'normal' });
            }
          }
        });
        real.addEventListener('error', (event) => {
          push({ kind: 'worker-error', worker: meta.instance });
          if (typeof this._onerror === 'function') this._onerror(event);
        });
        real.addEventListener('messageerror', (event) => {
          push({ kind: 'worker-messageerror', worker: meta.instance });
          if (typeof this._onmessageerror === 'function') this._onmessageerror(event);
        });
      }
      set onmessage(handler) { this._onmessage = handler; }
      get onmessage() { return this._onmessage; }
      set onerror(handler) { this._onerror = handler; }
      get onerror() { return this._onerror; }
      set onmessageerror(handler) { this._onmessageerror = handler; }
      get onmessageerror() { return this._onmessageerror; }
      postMessage(message) {
        const record = push({ kind: 'request', worker: this._meta.instance, id: message?.id ?? null, method: message?.method ?? null });
        const request = { seq: record.seq, worker: this._meta.instance, id: message?.id, method: message?.method, args: message?.args };
        bridge.requests.push(request);
        const hold = bridge.hold;
        if (hold !== null && hold.requestId === null && hold.method === message?.method && (hold.worker === null || hold.worker === this._meta.instance)) {
          hold.requestId = message.id;
          hold.request = { worker: this._meta.instance, id: message.id, method: message.method, args: message.args };
          push({ kind: 'armed-request', worker: this._meta.instance, id: message.id, method: message.method });
        }
        this._real.postMessage(message);
      }
      terminate() {
        if (!this._meta.terminated) {
          this._meta.terminated = true;
          push({ kind: 'terminate', worker: this._meta.instance });
        }
        this._real.terminate();
      }
    }
    window.Worker = BridgeWorker;
    window.__bridge = bridge;
  });
};

const readBranchState = (page, timelineName) => page.evaluate(async (name) => {
  const db = await new Promise((resolveOpen, rejectOpen) => {
    const request = indexedDB.open('shinobi-chronicles-rebuild');
    request.onsuccess = () => resolveOpen(request.result);
    request.onerror = () => rejectOpen(request.error);
  });
  try {
    const tx = db.transaction(['timelines', 'branches', 'chunks', 'points'], 'readonly');
    const all = (store) => new Promise((resolveAll, rejectAll) => {
      const request = tx.objectStore(store).getAll();
      request.onsuccess = () => resolveAll(request.result);
      request.onerror = () => rejectAll(request.error);
    });
    const [timelines, branches, chunks, points] = await Promise.all([all('timelines'), all('branches'), all('chunks'), all('points')]);
    const timeline = timelines.find((item) => item.name === name);
    if (timeline === undefined) throw new Error(`找不到时间线：${name}`);
    const branch = branches.find((item) => item.timeline === timeline.key);
    if (branch === undefined) throw new Error(`找不到分支：${name}`);
    const ownChunks = chunks.filter((item) => item.key[0] === branch.key).sort((a, b) => a.key[1] - b.key[1]);
    const playerId = branch.world.player.id;
    const events = ownChunks.flatMap((item) => item.events);
    return {
      timelineKey: timeline.key,
      branchKey: branch.key,
      branch: {
        key: branch.key, timeline: branch.timeline, name: branch.name, hash: branch.hash, events: branch.events, updated: branch.updated,
        month: branch.world.month, revision: branch.world.revision, nextEvent: branch.world.nextEvent, startMonth: branch.world.startMonth,
        seed: branch.world.seed, scale: branch.world.scale ?? null,
        player: playerId === null ? null : { id: playerId, name: branch.world.people[playerId].name, born: branch.world.people[playerId].born },
      },
      events,
      chunkCount: ownChunks.length,
      chunkKeys: ownChunks.map((item) => item.key),
      points: points.filter((item) => item.branch === branch.key).map((item) => ({ key: item.key, kind: item.kind, month: item.month, events: item.events, hash: item.hash })),
    };
  } finally {
    db.close();
  }
}, timelineName);

const readDbDigest = (page) => page.evaluate(async () => {
  const db = await new Promise((resolveOpen, rejectOpen) => {
    const request = indexedDB.open('shinobi-chronicles-rebuild');
    request.onsuccess = () => resolveOpen(request.result);
    request.onerror = () => rejectOpen(request.error);
  });
  try {
    const tx = db.transaction(['timelines', 'branches', 'chunks', 'points'], 'readonly');
    const all = (store) => new Promise((resolveAll, rejectAll) => {
      const request = tx.objectStore(store).getAll();
      request.onsuccess = () => resolveAll(request.result);
      request.onerror = () => rejectAll(request.error);
    });
    const [timelines, branches, chunks, points] = await Promise.all([all('timelines'), all('branches'), all('chunks'), all('points')]);
    const text = JSON.stringify({ timelines, branches, chunks, points });
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    const digest = [...new Uint8Array(bytes)].map((value) => value.toString(16).padStart(2, '0')).join('');
    return {
      digest,
      bytes: text.length,
      timelines: timelines.map((item) => ({ key: item.key, name: item.name })),
      branches: branches.map((item) => ({
        key: item.key, timeline: item.timeline, name: item.name, hash: item.hash, events: item.events, updated: item.updated,
        month: item.world.month, revision: item.world.revision, nextEvent: item.world.nextEvent,
      })),
      chunkCount: chunks.length,
      chunkKeys: chunks.map((item) => item.key),
      chunkEventCounts: chunks.map((item) => ({ key: item.key, count: item.events.length, lastId: item.events.at(-1)?.id ?? null })),
      pointCount: points.length,
      points: points.map((item) => ({ key: item.key, branch: item.branch, kind: item.kind, month: item.month, events: item.events, hash: item.hash })),
    };
  } finally {
    db.close();
  }
});

const captureUi = async (page) => {
  const parts = {
    whenText: (await page.locator('.when').innerText()).trim(),
    month: parseMonth(await when(page)),
    busyCount: await page.locator('.busy').count(),
    controls: {
      monthEnabled: await button(page, '过一个月').isEnabled(),
      yearEnabled: await button(page, '过一年').isEnabled(),
      moreEnabled: await button(page, '更久').isEnabled(),
    },
    reportBanners: (await page.locator('p.banner').filter({ hasText: '过去了' }).allInnerTexts()).map((text) => text.trim()),
    reportTitles: [],
    messages: null,
  };
  if (await page.locator('#decisions').count() > 0) {
    await page.locator('#decisions button').filter({ hasText: '消息' }).first().click();
    await page.locator('#messages').waitFor();
    parts.reportTitles = (await page.locator('main h2').filter({ hasText: /^过去的/ }).allInnerTexts()).map((text) => text.trim());
    parts.messages = (await page.locator('#messages').innerText()).trim();
    await page.locator('#decisions button').filter({ hasText: '待办' }).first().click();
    await page.locator('#decisions').waitFor();
  }
  return parts;
};

const armHold = async (page, method) => {
  await page.evaluate((name) => window.__bridge.arm(name, null), method);
};

const waitHeld = async (page, afterSeq = 0) => {
  await page.waitForFunction((after) => {
    const held = window.__bridge.held;
    return held !== null && held.capturedSeq > after;
  }, afterSeq, { timeout: 60000 });
  return page.evaluate(() => {
    const held = window.__bridge.held;
    const entry = window.__bridge.events.find((item) => item.seq === held.capturedSeq) ?? null;
    let summary = null;
    if (held.data !== null && typeof held.data === 'object' && 'result' in held.data) {
      const result = held.data.result;
      summary = result !== null && typeof result === 'object' ? {
        months: result.months, cancelled: result.cancelled, reasons: result.reasons,
        worldMonth: result.world?.month, worldRevision: result.world?.revision, eventCount: Array.isArray(result.events) ? result.events.length : null,
      } : null;
    }
    return {
      worker: held.worker, id: held.id, capturedSeq: held.capturedSeq, isTrusted: held.isTrusted,
      request: held.request === null ? null : { worker: held.request.worker, id: held.request.id, method: held.request.method, args: held.request.args },
      eventKind: entry?.kind ?? null, summary, delivered: held.delivered,
    };
  });
};


try {
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: 'pipe' });
  await new Promise((resolveReady, reject) => {
    const timer = setTimeout(() => reject(new Error('预览服务 20 秒内没有启动')), 20000);
    server.stdout.on('data', (data) => {
      if (String(data).includes(String(PORT))) {
        clearTimeout(timer);
        resolveReady(true);
      }
    });
    server.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`预览服务退出（${code}），请换一个空闲端口`));
    });
  });
  browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});

  step('B02 修行经验与月结对账');
  {
    const { context, page } = await open({ width: 1360, height: 900 });
    await createWorldUI(page, { name: '修行对账世界', seed: 'pace-train-3' });
    const startMonth = parseMonth(await when(page));
    await nav(page, '存档');
    const before = await exportWorld(page, 'b02-before');
    const playerId = before.json.world.player.id;
    const xp0 = before.json.world.people[playerId].skills.taijutsu;

    await nav(page, '修行');
    const practice = page.locator('#train');
    await practice.waitFor();
    const progressBefore = await readSkillProgress(practice);
    await practice.getByLabel('月数').fill('3');
    const estimateTexts = await practice.locator('.training-options .do button').allInnerTexts();
    const normalText = estimateTexts.find((text) => text.startsWith('修习，每月预计经验 +'));
    const intenseText = estimateTexts.find((text) => text.startsWith('苦修，每月预计经验 +'));
    ok(normalText !== undefined && intenseText !== undefined, `B02 自然安排前先见月数与预计收益：「${normalText}」／「${intenseText}」`);
    ok(await practice.getByLabel('月数').inputValue() === '3', 'B02 月数输入为 3（1 至 24 可填）');
    const estimate = /每月预计经验 \+(\d+)，能量 −(\d+)(?:，钱币 −1)?(?:，约 (\d+) 个月到(.+))?/.exec(normalText ?? '');
    ok(estimate !== null && Number(estimate[1]) > 0 && estimate[2] === '110',
      `B02 修习预计只写预计：每月经验 +${estimate?.[1]}、能量 −${estimate?.[2]}（未当实得）`);

    const regular = practice.getByRole('button', { name: /^修习，/ });
    await regular.click();
    await practice.locator('.training-plan').waitFor();
    const planText = await practice.locator('.training-plan').innerText();
    ok(planText.includes('体术修习') && planText.includes('已安排，共 3 个月，尚未结算。'), `B02 安排后见已安排月数：${planText.split('\n')[0]}`);
    ok(await practice.locator('.training-plan .stitches').getAttribute('aria-label') === '共 3 个月，还剩 3 个月', 'B02 已安排进度针脚共 3 个月、还剩 3 个月');
    ok(await regular.getAttribute('aria-disabled') === 'true' && await practice.getByText('已安排，过一个月看进展。').isVisible(),
      'B02 同一安排禁止重开（按钮禁用并写明已安排）');
    await regular.click({ force: true });
    ok((await practice.locator('.training-plan').innerText()).includes('已安排，共 3 个月，尚未结算。') && await practice.locator('.training-result').count() === 0,
      'B02 点击已安排的同一按钮不重置计划、不预报成果');

    await practice.getByLabel('月数').fill('4');
    await regular.click();
    const confirm = practice.locator('.training-options .confirm');
    await confirm.waitFor();
    const confirmText = (await confirm.innerText()).trim();
    ok(confirmText.includes('停下当前安排，改为体术修习 4 个月？'), `B02 改安排须确认：${confirmText.split('\n')[0]}`);
    await button(confirm, '算了').click();
    await confirm.waitFor({ state: 'detached' });
    await practice.getByLabel('月数').fill('3');
    ok((await practice.locator('.training-plan').innerText()).includes('体术修习') && (await practice.locator('.training-plan').innerText()).includes('共 3 个月，尚未结算')
      && await practice.locator('.training-result').count() === 0, 'B02 取消改安排后保持原修习计划、不产生月结');
    await shot(page, 'pace-b02-plan.png');

    await nav(page, '存档');
    const arranged = await exportWorld(page, 'b02-arranged');
    const arrangedMe = arranged.json.world.people[playerId];
    ok(arrangedMe.skills.taijutsu === xp0 && arranged.json.events.length === before.json.events.length,
      'B02 安排修习后尚未过月，经验与历史不变，预计收益没有记成实得');
    ok(isDeepStrictEqual(arrangedMe.activity, { kind: 'train', skill: 'taijutsu', left: 3, total: 3, intense: false }),
      'B02 安排写入人物活动：体术修习 3 个月，尚未结算');

    await nav(page, '修行');
    await practice.locator('.training-plan').waitFor();
    await advanceMonthsViaMore(page, 3);
    const receipt = practice.locator('.training-result');
    await receipt.waitFor();
    const receiptText = await receipt.innerText();
    const receiptHeader = (await receipt.locator('strong').innerText()).trim();
    ok(await practice.isVisible() && parseMonth(await when(page)) === startMonth + 3,
      `B02 过到完成：推进 3 个月后停在「${await when(page)}」，修行页显示本次月结`);
    const report = /本次推进共练 (\d+) 个月，经验 \+(\d+)，消耗 (\d+) 能量、(\d+) 钱。/.exec(receiptText);
    ok(report !== null && report[1] === '3' && Number(report[2]) > 0 && report[3] === '330' && report[4] === '0',
      `B02 月结总览写本次共练 3 个月、消耗 330 能量与 0 钱，经验 +${report?.[2]}`);
    ok(receiptText.includes('体术修习完成，已练 3/3 个月。'), 'B02 月结正文写出修习完成与 3/3 练习次数');
    const progressAfter = await readSkillProgress(practice);
    await shot(page, 'pace-b02-done.png');

    await nav(page, '存档');
    const after = await exportWorld(page, 'b02-after');
    const me = after.json.world.people[playerId];
    const xp1 = me.skills.taijutsu;
    ok(isDeepStrictEqual(after.json.events.slice(0, before.json.events.length), before.json.events),
      'B02 修习前后历史前缀原样保留，只在尾部追加');
    const records = after.json.events.filter((event) => event.type === 'training_month');
    ok(records.length === 3 && records.every((event) => event.who[0] === playerId && event.data.skill === 'taijutsu' && event.data.intense === false),
      'B02 按人物与技能筛出恰好 3 条体术修习 training_month');
    const data = records.map((event) => event.data);
    ok(isDeepStrictEqual(data.map((item) => item.trained), [1, 2, 3]) && data.every((item) => item.total === 3 && item.stopped === null),
      'B02 training_month 练习次数 1/3、2/3、3/3，无中断停止');
    ok(data.every((item) => item.xpAfter > item.xpBefore && item.energyBefore - item.energyAfter === 110 && item.spent === 0),
      'B02 每月 xpAfter 大于 xpBefore，修习耗能 110 能量、花费 0 钱');
    const sumXp = data.reduce((sum, item) => sum + (item.xpAfter - item.xpBefore), 0);
    const sumEnergy = data.reduce((sum, item) => sum + (item.energyBefore - item.energyAfter), 0);
    const sumCoins = data.reduce((sum, item) => sum + item.spent, 0);
    ok(data[0].xpBefore === xp0 && data[2].xpAfter === xp1 && data[1].xpBefore === data[0].xpAfter && data[2].xpBefore === data[1].xpAfter,
      `B02 月末经验链连续：${xp0} → ${data[0].xpAfter} → ${data[1].xpAfter} → ${data[2].xpAfter}，与直接推进总差一致`);
    ok(sumXp === xp1 - xp0 && sumEnergy === 330 && sumCoins === 0,
      `B02 三个月累计经验 +${sumXp} 等于直接推进差额 ${xp1 - xp0}，能耗 ${sumEnergy}、钱 ${sumCoins}`);
    ok(report !== null && Number(report[2]) === sumXp && Number(report[3]) === sumEnergy && Number(report[4]) === sumCoins,
      'B02 界面月结累计值与 training_month 逐项相加一致（不把预计当实得）');
    ok(receiptHeader === `${monthText(records[2].month)} 结算` && receiptText.includes(`经验 +${data[2].xpAfter - data[2].xpBefore}`),
      `B02 月结标题年月与末月事件一致：「${receiptHeader}」`);
    ok(me.activity === null, 'B02 修习完成后人物活动清空（结束状态）');
    ok(progressBefore.a + progressBefore.gap === progressBefore.b && progressAfter.a + progressAfter.gap === progressAfter.b,
      `B02 界面本境经验、还差月数与下一境门槛自洽（${progressBefore.a}+${progressBefore.gap}=${progressBefore.b} → ${progressAfter.a}+${progressAfter.gap}=${progressAfter.b}）`);
    ok(progressBefore.realm === progressAfter.realm && progressAfter.a - progressBefore.a === xp1 - xp0 && progressAfter.b === progressBefore.b && progressBefore.gap - progressAfter.gap === xp1 - xp0,
      `B02 界面境内经验增量 ${progressAfter.a - progressBefore.a} 与还差月数的减少都等于 skills.taijutsu 的实得 ${xp1 - xp0}（${progressBefore.realm}）`);
    ok(progressAfter.pct === Math.floor((progressAfter.a / progressAfter.b) * 100) && progressAfter.meter === progressAfter.pct,
      `B02 界面百分比与读屏进度条（${progressAfter.pct}%）由本境经验与下一境换算`);
    await context.close();
  }

  step('B24 长推进取消、跨 12 月落库边界与 A3 前缀');
  {
    const context = await browser.newContext({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: 1, locale: 'zh-CN', acceptDownloads: true });
    await instrumentPace(context);
    const page = await context.newPage();
    listen(page, '长推进页');
    await page.goto(BASE_URL);
    await createWorldUI(page, { name: '长推进世界', seed: 'pace-calm-2' });
    const startWhen = await when(page);
    const startMonth = parseMonth(startWhen);

    await nav(page, '设置');
    const interruptBoxes = page.locator('#interrupts').getByRole('checkbox');
    const boxCount = await interruptBoxes.count();
    for (let i = 0; i < boxCount; i += 1) {
      const box = interruptBoxes.nth(i);
      if (await box.isChecked()) await box.uncheck();
    }
    ok(boxCount === PAUSES.length && await page.locator('#interrupts input[type=checkbox]:checked').count() === 0,
      `B24 在设置里关掉全部 ${boxCount} 项可选中途停下，普通世界成为无干扰推进`);

    await button(page, '更久').click();
    const popover = page.locator('.advance .popover');
    await popover.waitFor();
    await popover.getByLabel('月数').fill('600');
    await button(popover, '推进 600 个月').click();
    await page.locator('.busy').waitFor({ state: 'visible', timeout: 15000 });
    await page.waitForFunction(() => {
      const frames = window.__paceFrames ?? [];
      const progress = (window.__paceLog ?? []).filter((entry) => entry.kind === 'progress' && entry.progress.length === 3);
      return frames.length >= 3 && progress.length >= 3 && progress.at(-1).progress[0] >= 18;
    }, undefined, { timeout: 60000 });
    const busyText = (await page.locator('.busy span').innerText()).trim();
    ok(/^推进，\d+ \/ 600 个月$/.test(busyText), `B24 忙态显示推进 done/total 与恒定请求总数：「${busyText}」`);
    const cancelButton = page.locator('.busy button');
    ok(await cancelButton.innerText() === '中止', 'B24 推进忙态提供「中止」按钮');
    const clickFrames = await page.evaluate(() => window.__paceFrames.slice());
    const clickProgressDone = await page.evaluate(() => {
      const entries = (window.__paceLog ?? []).filter((entry) => entry.kind === 'progress' && entry.progress.length === 3);
      return entries.length > 0 ? entries.at(-1).progress[0] : 0;
    });
    // 忙态文字宽度随 done 变化会移动按钮，鼠标点击会等按钮稳定而拖到上百月；用键盘聚焦后回车触发同一按钮。
    await cancelButton.focus();
    await page.keyboard.press('Enter');
    await settled(page);
    await page.waitForFunction((text) => document.querySelector('.when strong')?.textContent !== text && document.querySelector('.busy') === null, startWhen, { timeout: 30000 });

    const frames = await page.evaluate(() => window.__paceFrames.slice());
    const frameDones = frames.map((frame) => frame.done);
    ok(frames.length >= 3 && frames.every((frame) => frame.total === 600) && frameDones.every((done, index) => index === 0 || done > frameDones[index - 1]),
      `B24 界面多次递增的 done/total（${frames.map((frame) => `${frame.done}/${frame.total}`).join(' → ')}）`);
    const log = await page.evaluate(() => window.__paceLog.slice());
    const progress = log.filter((entry) => entry.kind === 'progress' && entry.progress.length === 3)
      .map((entry) => ({ done: entry.progress[0], total: entry.progress[1], month: entry.progress[2], at: entry.at }));
    ok(progress.length >= 3 && progress.every((item) => item.total === 600), `B24 进度消息 done/total 递增且总数恒定 600（${progress.map((item) => item.done).join(' → ')}）`);
    ok(progress.every((item) => item.month === startMonth + item.done), 'B24 每条进度消息的月等于起月加 done');
    ok(progress.every((item, index) => index === 0 || item.done > progress[index - 1].done), 'B24 进度 done 严格递增（超过 60 毫秒才让出，允许跳帧）');
    const advanceEntries = log.filter((entry) => entry.kind === 'result' && entry.summary && typeof entry.summary.months === 'number');
    const latestAdvance = advanceEntries.at(-1);
    ok(advanceEntries.length === 1 && latestAdvance?.summary.cancelled === true, 'B24 取消结果回包 cancelled=true');
    const months = latestAdvance?.summary.months ?? -1;
    ok(Number.isInteger(months) && months > 0 && months < 600, `B24 实际完成 ${months} 个月，满足 0 < 实际完成月 < 请求 600 月`);
    ok(months > 12, `B24 实际完成 ${months} 个月，中途跨过第 12 个月的落库保存点`);
    ok(months >= clickProgressDone && months >= clickFrames.at(-1).done && progress.at(-1).done <= months,
      `B24 保留到最后一个完整月：取消后完成 ${months} 月，不少于点击发起时界面帧 ${clickFrames.at(-1).done} 与进度消息 ${clickProgressDone}（完整月边界由逐月推演 A3 核对，不是点击瞬间的半截帧）`);
    ok(latestAdvance?.summary.worldMonth === startMonth + months, 'B24 取消结果的世界月等于起月加实际完成月');
    ok(parseMonth(await when(page)) === startMonth + months, `B24 取消后界面月份「${await when(page)}」等于起月加实际完成月`);
    ok(await page.locator('.busy').count() === 0 && await button(page, '过一个月').isEnabled(), 'B24 取消后忙态解除，推进按钮恢复可用');

    const reportBanner = page.locator('p.banner').filter({ hasText: '过去了' }).last();
    await reportBanner.waitFor();
    ok((await reportBanner.innerText()).includes(`过去了 ${spanText(months)}。`), `B24 近况说明过去了 ${spanText(months)}`);
    await button(page, '看看发生了什么').click();
    await page.getByText('你中止了推进，已经过去的月份都保留了下来。').waitFor();
    ok(await page.getByText('你中止了推进，已经过去的月份都保留了下来。').isVisible(), 'B24 消息页说明中止推进且已过去的月份都保留');
    ok(await page.locator('h2', { hasText: `过去的 ${spanText(months)}` }).first().isVisible(), 'B24 消息页报告标题与取消实际完成月一致');
    await shot(page, 'pace-b24-cancelled.png');

    await nav(page, '存档');
    const cancelled = await exportWorld(page, 'b24-cancelled');
    ok(cancelled.json.world.month === startMonth + months, 'B24 取消后导出档月份等于实际完成月（无保留未完整月）');
    const cancelIssues = continuityIssues(cancelled.json);
    ok(cancelIssues.length === 0, `B24 取消后导出档事件数 ${cancelled.json.events.length} 等于 nextEvent 且 id 从 0 连续${cancelIssues.length > 0 ? `：${cancelIssues[0]}` : ''}`);

    await page.reload();
    await page.locator('.menu').waitFor();
    const mainCard = page.locator('.block').filter({ has: page.locator('h3', { hasText: '长推进世界' }) });
    await mainCard.waitFor();
    await mainCard.locator('li').filter({ hasText: '主线' }).getByRole('button', { name: '打开' }).click();
    await page.locator('.shell').waitFor({ timeout: 90000 });
    ok(parseMonth(await when(page)) === startMonth + months, `B24 刷新重开停在取消时的完整月「${await when(page)}」`);
    await nav(page, '存档');
    const reopened = await exportWorld(page, 'b24-reopened');
    const reopenDiff = a3Mismatches(cancelled, reopened);
    ok(reopenDiff.length === 0, `B24 刷新重开导出档与取消时 A3 全等${reopenDiff.length > 0 ? `：${reopenDiff.slice(0, 3).join('；')}` : ''}`);

    const replay = await open({ width: 1360, height: 900 });
    await createWorldUI(replay.page, { name: '长推进世界', seed: 'pace-calm-2' });
    for (let index = 0; index < months; index += 1) await advanceMonthPage(replay.page);
    ok(parseMonth(await when(replay.page)) === startMonth + months, `B24 同起点逐月推演 ${months} 个月到「${await when(replay.page)}」`);
    await nav(replay.page, '存档');
    const replayExport = await exportWorld(replay.page, 'b24-replay');
    const replayDiff = a3Mismatches(cancelled, replayExport);
    ok(replayDiff.length === 0, `B24 取消后导出档与同起点逐月推演前缀 A3 全等（事件 ${replayExport.json.events.length} 条、id 连续、world 深等）${replayDiff.length > 0 ? `：${replayDiff.slice(0, 3).join('；')}` : ''}`);

    await advanceMonthsViaMore(page, 12);
    ok(parseMonth(await when(page)) === startMonth + months + 12, `B24 刷新重开后成功再推进 12 个月（跨过本轮 12 月保存点）到「${await when(page)}」`);
    await nav(page, '存档');
    const afterAdvance = await exportWorld(page, 'b24-reopened-after');
    ok(afterAdvance.json.world.month === startMonth + months + 12
      && isDeepStrictEqual(afterAdvance.json.events.slice(0, reopened.json.events.length), reopened.json.events)
      && continuityIssues(afterAdvance.json).length === 0,
      `B24 再推进 12 个月保持原历史前缀与事件连续（事件 ${afterAdvance.json.events.length} 条）`);
    for (let index = 0; index < 12; index += 1) await advanceMonthPage(replay.page);
    ok(parseMonth(await when(replay.page)) === startMonth + months + 12, 'B24 逐月推演也到再推进 12 个月后的同一月');
    await nav(replay.page, '存档');
    const replayAfter = await exportWorld(replay.page, 'b24-replay-after');
    const afterDiff = a3Mismatches(afterAdvance, replayAfter);
    ok(afterDiff.length === 0, `B24 再推进后与逐月推演 A3 全等${afterDiff.length > 0 ? `：${afterDiff.slice(0, 3).join('；')}` : ''}`);
    await replay.context.close();
    await context.close();
  }

  step('M10-03 普通逐月：真实浏览器普通推进对直接引擎');
  {
    const STEPS = 3;
    const context = await browser.newContext({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: 1, locale: 'zh-CN', acceptDownloads: true });
    await instrumentBridge(context);
    const page = await context.newPage();
    listen(page, 'M10-03页');
    await page.goto(BASE_URL);
    const opening = { name: '逐月对照世界', seed: 'pace-direct-1' };
    await createWorldUI(page, opening);
    await nav(page, '存档');
    const preAdvance = await exportWorld(page, 'm1003-before');
    const preState = await readBranchState(page, opening.name);
    ok(preState.branch.seed === opening.seed && preState.branch.scale === 'mid' && preAdvance.json.world.startMonth === 0 && preAdvance.json.world.month === 0 && preAdvance.json.mods.length === 0,
      `M10-03 记录真实开局输入：种子 ${opening.seed}、规模 ${preState.branch.scale}、起始月 ${preAdvance.json.world.startMonth}、模组 ${preAdvance.json.mods.length} 个（界面开局按基础内容含 map=five 传入）`);
    ok(preAdvance.json.events.length === preState.branch.nextEvent && preState.branch.events === preAdvance.json.events.length && preState.branch.player !== null,
      `M10-03 推进前持久分支与导出档历史一致（${preAdvance.json.events.length} 条，主角 ${preState.branch.player?.name}）`);
    const direct = runDirect('replay', { opening: { seed: opening.seed, start: 0, scenario: null, scale: preState.branch.scale, map: 'five' }, months: STEPS });
    const preHash = runDirect('hash', { worlds: [preAdvance.json.world] }).hashes[0];
    const preIssues = [];
    if (!isDeepStrictEqual(direct.pre.world, preAdvance.json.world)) preIssues.push('推进前 world 深等不成立');
    if (!isDeepStrictEqual(direct.pre.events, preAdvance.json.events)) preIssues.push('推进前 events 深等不成立');
    if (preHash !== direct.pre.hash) preIssues.push(`导出世界重算 hash ${preHash} 不等于直接引擎 ${direct.pre.hash}`);
    if (preHash !== preAdvance.json.hash) preIssues.push(`导出世界重算 hash ${preHash} 不等于导出 hash ${preAdvance.json.hash}`);
    if (preAdvance.json.engine !== direct.engine) preIssues.push(`引擎版本不同：${preAdvance.json.engine}/${direct.engine}`);
    for (const issue of continuityIssues(preAdvance.json)) preIssues.push(`导出档：${issue}`);
    ok(preIssues.length === 0, `M10-03 推进前世界与历史同直接引擎对齐：同种子与开局参数 createWorld 后 selectStart（${direct.pre.player?.name}），独立重算 hash 与持久分支一致，事件 ${preAdvance.json.events.length} 条${preIssues.length > 0 ? `：${preIssues.slice(0, 3).join('；')}` : ''}`);
    const branchKey = preState.branchKey;

    await nav(page, '近况');
    const stepStartSeq = await page.evaluate(() => window.__bridge.seq());
    const uiMonths = [];
    const persisted = [];
    for (let index = 0; index < STEPS; index += 1) {
      uiMonths.push(parseMonth(await advanceMonthPage(page)));
      persisted.push(await readBranchState(page, opening.name));
    }
    const trace = await page.evaluate(({ from }) => {
      const b = window.__bridge;
      const requests = b.requests.filter((r) => r.seq > from).map((r) => ({ seq: r.seq, worker: r.worker, id: r.id, method: r.method, args: r.args }));
      const replies = b.replies.filter((r) => r.seq > from).map((r) => {
        const data = r.data;
        if (r.kind === 'result' && data !== null && typeof data === 'object' && 'result' in data) {
          const result = data.result;
          return {
            seq: r.seq, worker: r.worker, id: r.id, kind: r.kind,
            result: result !== null && typeof result === 'object' ? { months: result.months, cancelled: result.cancelled, reasons: result.reasons, world: result.world, events: result.events } : result,
          };
        }
        return { seq: r.seq, worker: r.worker, id: r.id, kind: r.kind };
      });
      return {
        requests,
        replies,
        handlerEntries: b.handlerEntries.filter((e) => e.seq > from).map((e) => ({ seq: e.seq, worker: e.worker, id: e.id, via: e.via, replyKind: e.replyKind })),
      };
    }, { from: stepStartSeq });
    const advances = trace.requests.filter((r) => r.method === 'advance');
    const advanceProblems = [];
    if (advances.length !== STEPS) advanceProblems.push(`advance 请求 ${advances.length} 条，期望 ${STEPS}`);
    for (const [index, advance] of advances.entries()) {
      if (!Number.isInteger(advance.id)) advanceProblems.push(`第 ${index + 1} 条请求号无效`);
      if (advance.args?.[0]?.months !== 1) advanceProblems.push(`第 ${index + 1} 条请求月数 ${advance.args?.[0]?.months} 不是 1`);
      const reply = trace.replies.find((r) => r.kind === 'result' && r.worker === advance.worker && r.id === advance.id);
      if (reply === undefined) advanceProblems.push(`第 ${index + 1} 条请求没有同线程同请求号的结果回包`);
      const delivered = trace.handlerEntries.some((e) => e.worker === advance.worker && e.id === advance.id && e.via === 'normal' && e.replyKind === 'result');
      if (!delivered) advanceProblems.push(`第 ${index + 1} 条结果未经原 onmessage 处理`);
    }
    ok(advanceProblems.length === 0, `M10-03 浏览器普通逐月发出 ${advances.length} 次真实 advance（线程 ${[...new Set(advances.map((r) => r.worker))].join('、')}、请求号 ${advances.map((r) => r.id).join('、')}、参数月数 1、分支键 ${branchKey}；线程实例、请求号、参数与前后 revision 关联写入日志）${advanceProblems.length > 0 ? `：${advanceProblems.slice(0, 3).join('；')}` : ''}`);

    const stepIssues = [];
    const correlations = [];
    for (let index = 0; index < STEPS; index += 1) {
      const advance = advances[index];
      const reply = advance === undefined ? undefined : trace.replies.find((r) => r.kind === 'result' && r.worker === advance.worker && r.id === advance.id);
      const expected = direct.steps[index];
      const prefix = [...direct.pre.events];
      for (let earlier = 0; earlier <= index; earlier += 1) prefix.push(...direct.steps[earlier].added);
      const expectedStep = { ...expected, branchKey, history: prefix };
      const actualStep = { uiMonth: uiMonths[index], result: reply?.result ?? null, persisted: persisted[index]?.branch ?? {}, history: persisted[index]?.events ?? [] };
      for (const issue of directStepIssues(expectedStep, actualStep)) stepIssues.push(`第 ${index + 1} 步：${issue}`);
      correlations.push({
        step: index + 1, worker: advance?.worker ?? null, requestId: advance?.id ?? null, method: advance?.method ?? null, args: advance?.args ?? null,
        branchKey, beforeRevision: index === 0 ? direct.pre.revision : direct.steps[index - 1]?.revision ?? null, afterRevision: expected?.revision ?? null,
        uiMonth: uiMonths[index], expectedHash: expected?.hash ?? null, persistedHash: persisted[index]?.branch.hash ?? null,
      });
    }
    console.log(`  M10-03 关联：${JSON.stringify(correlations)}`);
    ok(stepIssues.length === 0, `M10-03 ${STEPS} 步普通逐月每步实走 1、未取消，界面月、result.world 含 revision、当步新增事件与持久历史前缀均对齐独立基准${stepIssues.length > 0 ? `：${stepIssues.slice(0, 4).join('；')}` : ''}`);

    const firstExpected = direct.steps[0];
    const firstReply = advances[0] === undefined ? undefined : trace.replies.find((r) => r.kind === 'result' && r.worker === advances[0].worker && r.id === advances[0].id);
    const firstPrefix = [...direct.pre.events, ...direct.steps.slice(0, 1).flatMap((step) => step.added)];
    const firstExpectedStep = { ...firstExpected, branchKey, history: firstPrefix };
    const firstActual = { uiMonth: uiMonths[0], result: firstReply?.result ?? null, persisted: persisted[0]?.branch ?? {}, history: persisted[0]?.events ?? [] };
    const controls = [];
    {
      const copy = structuredClone(firstExpectedStep);
      copy.added = copy.added.slice(1);
      controls.push({ name: '删事件', issues: directStepIssues(copy, firstActual) });
    }
    {
      const copy = structuredClone(firstExpectedStep);
      copy.added = [copy.added[1], copy.added[0], ...copy.added.slice(2)];
      controls.push({ name: '换序事件', issues: directStepIssues(copy, firstActual) });
    }
    {
      const copy = structuredClone(firstExpectedStep);
      copy.revision = Math.max(0, copy.revision - 1);
      controls.push({ name: '旧 revision', issues: directStepIssues(copy, firstActual) });
    }
    ok(firstExpected.added.length >= 2, `M10-03 负控前置：第 1 步独立基准增量 ${firstExpected.added.length} 条，可删可换序`);
    ok(controls.every((control) => control.issues.length > 0), `M10-03 负控：只改对照副本的删事件／换序事件／旧 revision 均被同一比较器拒绝（${controls.map((control) => `${control.name}→${control.issues[0] ?? '未拒绝'}`).join('；')}）`);

    const actualWorlds = advances.map((advance) => trace.replies.find((r) => r.kind === 'result' && r.worker === advance.worker && r.id === advance.id)?.result?.world);
    const recomputed = runDirect('hash', { worlds: actualWorlds }).hashes;
    const hashIssues = [];
    for (let index = 0; index < STEPS; index += 1) {
      if (recomputed[index] !== direct.steps[index].hash) hashIssues.push(`第 ${index + 1} 步重算 ${recomputed[index]} 不等于基准 ${direct.steps[index].hash}`);
      if (persisted[index]?.branch.hash !== recomputed[index]) hashIssues.push(`第 ${index + 1} 步持久分支 hash ${persisted[index]?.branch.hash} 不等于重算 ${recomputed[index]}`);
    }
    ok(hashIssues.length === 0, `M10-03 ${STEPS} 步均独立重算 hashOf(result.world) 并等于持久分支 hash（${recomputed.map((hash) => hash.slice(0, 10)).join('、')}）${hashIssues.length > 0 ? `：${hashIssues.slice(0, 3).join('；')}` : ''}`);

    await nav(page, '存档');
    const finalExport = await exportWorld(page, 'm1003-after');
    const expectedFinalExport = {
      json: { format: 'shinobi-world', formatVersion: 1, engine: direct.engine, hash: direct.final.hash, world: direct.final.world, events: direct.final.events, branchName: '主线' },
    };
    const finalIssues = a3Mismatches(expectedFinalExport, finalExport);
    if (finalExport.json.world.month !== direct.final.month) finalIssues.push(`导出月 ${finalExport.json.world.month} 不等于基准 ${direct.final.month}`);
    if (finalExport.json.events.length !== direct.final.eventCount) finalIssues.push(`导出事件数 ${finalExport.json.events.length} 不等于基准 ${direct.final.eventCount}`);
    ok(finalIssues.length === 0, `M10-03 末月导出档与直接引擎 A3 全等：引擎 ${direct.engine}、hash、world 深等、events 深等、原历史前缀加 ${STEPS} 步增量共 ${direct.final.eventCount} 条${finalIssues.length > 0 ? `：${finalIssues.slice(0, 3).join('；')}` : ''}`);
    await context.close();
  }

  step('M10-13 同 profile 双页：占用拒开、陈旧删除确认、释放后重开 A3');
  {
    const { context, page: holder } = await open({ width: 1360, height: 900 });
    await createWorldUI(holder, { name: '双页世界', seed: 'pace-dual-1' });
    const startMonth = parseMonth(await when(holder));
    await advanceMonthPage(holder);
    const firstMonth = parseMonth(await when(holder));
    ok(firstMonth === startMonth + 1, `M10-13 持有者推进保存到「${await when(holder)}」`);

    const oldPage = await newTab(context, '旧页');
    const cardOld = oldPage.locator('.block').filter({ has: oldPage.locator('h3', { hasText: '双页世界' }) });
    await cardOld.waitFor();
    await cardOld.locator('li').filter({ hasText: '主线' }).getByRole('button', { name: '打开' }).click();
    const occupied = oldPage.locator('.notices .notice.bad').last();
    await occupied.waitFor({ state: 'visible', timeout: 15000 });
    const occupiedText = (await occupied.innerText()).trim();
    ok(occupiedText.includes('另一个标签页') && occupiedText.includes('打开'), `M10-13 持有者占用时旧页打开被拒并给中文原因：${occupiedText.split('\n')[0]}`);
    ok(await oldPage.locator('.shell').count() === 0 && await oldPage.locator('.menu').isVisible(), 'M10-13 旧页打开被拒后仍停在主菜单，不进入世界');
    await button(occupied, '知道了').click().catch(() => undefined);

    await button(cardOld, '删除').click();
    const oldConfirm = cardOld.locator('.confirm');
    await oldConfirm.waitFor();
    const oldConfirmText = await oldConfirm.innerText();
    ok(oldConfirmText.includes('永久删除') && oldConfirmText.includes('双页世界') && oldConfirmText.includes('全部 1 条分支（主线）'),
      'M10-13 旧页打开删除确认，列明世界与分支');
    ok(await oldConfirm.getAttribute('aria-label') === '确认', 'M10-13 旧页删除确认区读屏名为「确认」');

    await advanceMonthPage(holder);
    const savedMonth = parseMonth(await when(holder));
    ok(savedMonth === firstMonth + 1, `M10-13 持有者在旧页确认期间又推进保存到「${await when(holder)}」`);
    await nav(holder, '存档');
    const expected = await exportWorld(holder, 'm1013-expected');
    ok(expected.json.world.month === savedMonth, 'M10-13 持有者推进后的导出档月份与界面一致');
    await button(holder, '回到主菜单').click();
    await holder.locator('.menu').waitFor();
    await holder.waitForTimeout(1000);

    await button(cardOld, '确定').click();
    const changed = oldPage.locator('.notices .notice.bad').filter({ hasText: '已有变动' }).last();
    await changed.waitFor({ state: 'visible', timeout: 15000 });
    const changedText = (await changed.innerText()).trim();
    ok(changedText.includes('已有变动') && changedText.includes('未删除'), `M10-13 旧页陈旧删除确认被拒并给中文原因：${changedText.split('\n')[0]}`);
    await button(changed, '知道了').click().catch(() => undefined);
    await cardOld.locator('ul.rows li').filter({ hasText: monthText(savedMonth) }).waitFor({ timeout: 15000 });
    ok(await cardOld.locator('ul.rows li').count() === 1 && (await cardOld.innerText()).includes('主线'),
      'M10-13 陈旧确认被拒后世界与分支仍在，列表刷新为持有者保存后的最新年月');

    await oldPage.reload();
    await oldPage.locator('.menu').waitFor();
    const cardReloaded = oldPage.locator('.block').filter({ has: oldPage.locator('h3', { hasText: '双页世界' }) });
    await cardReloaded.waitFor();
    await cardReloaded.locator('li').filter({ hasText: '主线' }).getByRole('button', { name: '打开' }).click();
    await oldPage.locator('.shell').waitFor({ timeout: 90000 });
    ok(parseMonth(await when(oldPage)) === savedMonth, `M10-13 释放后旧页刷新重开读到最新月份「${await when(oldPage)}」`);
    await nav(oldPage, '存档');
    const reopened = await exportWorld(oldPage, 'm1013-old-reopened');
    const reopenedDiff = a3Mismatches(expected, reopened);
    ok(reopenedDiff.length === 0, `M10-13 旧页刷新重开导出档与持有者最新档 A3 全等（hash/world/events 深等、事件 ${reopened.json.events.length} 条且 id 连续）${reopenedDiff.length > 0 ? `：${reopenedDiff.slice(0, 3).join('；')}` : ''}`);
    ok(reopened.json.world.month === savedMonth, 'M10-13 旧页重开后停在持有者推进保存的月份');

    const expectation = await open({ width: 1360, height: 900 });
    await createWorldUI(expectation.page, { name: '双页世界', seed: 'pace-dual-1' });
    await advanceMonthPage(expectation.page);
    await advanceMonthPage(expectation.page);
    ok(parseMonth(await when(expectation.page)) === savedMonth, `M10-13 预期逐月推演两月到「${await when(expectation.page)}」`);
    await nav(expectation.page, '存档');
    const expectedReplay = await exportWorld(expectation.page, 'm1013-replay-expect');
    const expectDiff = a3Mismatches(expectedReplay, expected);
    const activityDiff = a3Mismatches(expectedReplay, reopened);
    ok(expectDiff.length === 0 && activityDiff.length === 0,
      'M10-13 活动前后新档与同起点逐月推演的预期全等（A3 全等）');
    await expectation.context.close();

    console.log('  说明：无 Web Locks 路径的 BRANCH_CHANGED 行为改由 tests/store/session.test.ts 的真实断言实跑验证（本脚本不再用源码 grep 计分）；新增的延迟交付真实断言补回本行计数。');
    await context.close();
  }

  step('M10-13 旧请求：扣住真实 A 终包、真线程故障、切 B 稳定后把原事件交回原处理函数');
  {
    const context = await browser.newContext({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: 1, locale: 'zh-CN', acceptDownloads: true });
    await instrumentBridge(context);
    const page = await context.newPage();
    listen(page, '延迟交付页');
    await page.goto(BASE_URL);
    const aInfo = { name: '延迟甲世界', seed: 'pace-delay-c' };
    await createWorldUI(page, aInfo);
    const timeOrigin = await page.evaluate(() => performance.timeOrigin);
    await nav(page, '存档');
    const aBeforeExport = await exportWorld(page, 'm1013-delay-a-before');
    const aBefore = await readBranchState(page, aInfo.name);
    const branchAKey = aBefore.branchKey;
    ok(aBefore.branch.month === aBeforeExport.json.world.month && aBefore.branch.revision === aBeforeExport.json.world.revision && aBefore.branch.player !== null,
      `M10-13 延迟场景 A 起点：分支键 ${branchAKey}、人物 ${aBefore.branch.player?.name}、月份 ${aBefore.branch.month}、revision ${aBefore.branch.revision}`);

    await page.evaluate(() => window.__bridge.mark('a-arm'));
    await armHold(page, 'advance');
    await button(page, '过一个月').click();
    const aHeld = await waitHeld(page);
    await page.evaluate(() => window.__bridge.mark('a-held'));
    await page.locator('.busy').waitFor({ state: 'visible', timeout: 10000 });
    const aBusyText = (await page.locator('.busy').innerText()).trim();
    const aUiDuringHold = parseMonth(await when(page));
    const aDuringHold = await readBranchState(page, aInfo.name);
    ok(aHeld.worker === 1 && aHeld.request?.worker === aHeld.worker && aHeld.request?.method === 'advance' && aHeld.request?.args?.[0]?.months === 1 && aHeld.isTrusted === true && aHeld.eventKind === 'held' && aHeld.delivered === false,
      `M10-13 在真实线程 ${aHeld.worker} 的原 onmessage 入口扣住 A 推进终包：请求号 ${aHeld.id}、方法 ${aHeld.request?.method}、参数月数 ${aHeld.request?.args?.[0]?.months}、分支键 ${branchAKey}、revision ${aBefore.branch.revision}→${aHeld.summary?.worldRevision}、回包摘要 ${JSON.stringify(aHeld.summary)}、真实事件 isTrusted=${aHeld.isTrusted}，未先送达`);
    ok(aBusyText.includes('推进') && aUiDuringHold === aBeforeExport.json.world.month && aDuringHold.branch.month === aBeforeExport.json.world.month + 1 && aDuringHold.branch.revision === aBeforeExport.json.world.revision + 1,
      `M10-13 终包被扣时页面忙态「${aBusyText.split('\n')[0]}」且仍停在旧月 ${aUiDuringHold}，而 A 已在库中落盘到月 ${aDuringHold.branch.month}/revision ${aDuringHold.branch.revision}（真实回包，未构造）`);

    const workersBeforeCrash = page.workers();
    ok(workersBeforeCrash.length === 1, `M10-13 故障前页面只有 1 个真实 worker 线程（实例 ${aHeld.worker}）`);
    await workersBeforeCrash[0].evaluate(() => { setTimeout(() => { throw new Error('合仓 EVID-C M10-13 延迟交付真实故障'); }, 0); });
    await page.waitForFunction(() => window.__bridge.events.some((item) => item.kind === 'worker-error' && item.worker === 1), undefined, { timeout: 15000 });
    const lostNotice = page.locator('.notices .notice.bad').filter({ hasText: '后台线程中断了，请重试。' }).last();
    await lostNotice.waitFor({ state: 'visible', timeout: 15000 });
    const lostNoticeText = (await lostNotice.innerText()).trim();
    await button(lostNotice, '知道了').click().catch(() => undefined);
    await settled(page);
    await page.waitForFunction((text) => document.querySelector('.when strong')?.textContent !== text, monthText(aBeforeExport.json.world.month), { timeout: 30000 });
    await settled(page);
    const aReopened = await readBranchState(page, aInfo.name);
    ok(lostNoticeText.includes('后台线程中断了，请重试。') && parseMonth(await when(page)) === aBeforeExport.json.world.month + 1 && aReopened.branch.month === aBeforeExport.json.world.month + 1,
      'M10-13 真线程故障后待决推进走 WORKER_LOST 并给固定提示，忙态解除并重开 A，原页面不刷新即读到落盘月');

    await page.evaluate(() => window.__bridge.mark('a-reopened'));
    await nav(page, '存档');
    await button(page, '回到主菜单').click();
    await page.locator('.menu').waitFor();
    const bInfo = { name: '延迟乙世界', seed: 'pace-delay-d' };
    await createWorldUI(page, bInfo);
    const bAdvanceMark = await page.evaluate(() => window.__bridge.seq());
    await advanceMonthPage(page);
    await advanceMonthPage(page);
    const bMonth = parseMonth(await when(page));
    await page.locator('p.banner').filter({ hasText: '过去了' }).last().waitFor();
    const bState = await readBranchState(page, bInfo.name);
    const branchBKey = bState.branchKey;
    const aPlayer = aBefore.branch.player;
    const bPlayer = bState.branch.player;
    ok(branchBKey !== branchAKey && bState.branch.month === bMonth && bState.branch.month !== aReopened.branch.month && bPlayer !== null && aPlayer !== null && bPlayer.id !== aPlayer.id && bPlayer.name !== aPlayer.name,
      `M10-13 切到不同的 B：分支键 ${branchBKey}（A 为 ${branchAKey}）、人物 ${bPlayer?.name}/${bPlayer?.id}（A 为 ${aPlayer?.name}/${aPlayer?.id}）、月份 ${bMonth}（A 为 ${aReopened.branch.month}）且有报告`);

    const bAdvances = await page.evaluate(({ from }) => {
      const b = window.__bridge;
      const requests = b.requests.filter((r) => r.seq > from).map((r) => ({ seq: r.seq, worker: r.worker, id: r.id, method: r.method, args: r.args }));
      const advances = requests.filter((r) => r.method === 'advance');
      const replies = advances.map((request) => {
        const reply = b.replies.find((r) => r.seq > request.seq && r.worker === request.worker && r.id === request.id && r.kind === 'result') ?? null;
        const result = reply === null ? null : reply.data?.result ?? null;
        return reply === null ? null : {
          worker: reply.worker, id: reply.id, seq: reply.seq,
          result: result === null ? null : { months: result.months, cancelled: result.cancelled, worldMonth: result.world?.month, worldRevision: result.world?.revision, events: result.events },
        };
      });
      const entries = b.handlerEntries.filter((e) => e.seq > from).map((e) => ({ seq: e.seq, worker: e.worker, id: e.id, via: e.via }));
      return { advances, replies, entries };
    }, { from: bAdvanceMark });
    const bReportReply = bAdvances.replies.at(-1);
    const bLiveWorker = bAdvances.advances.at(-1)?.worker ?? null;
    const bReportHash = bReportReply?.result?.events === undefined ? null : eventsFingerprint(bReportReply.result.events);
    ok(bAdvances.advances.length === 2 && bAdvances.replies.every((reply) => reply !== null && reply.result?.months === 1 && reply.result?.cancelled === false) && bAdvances.entries.filter((entry) => entry.via === 'normal').length >= 2 && bLiveWorker !== null,
      `M10-13 B 的两步推进由真实线程 ${bLiveWorker} 按请求号 ${bAdvances.advances.map((r) => r.id).join('、')} 正常回包并进入原处理函数（每次 1 月、未取消）`);
    ok(bReportReply?.result?.worldMonth === bMonth && Array.isArray(bReportReply?.result?.events) && bReportReply.result.events.length > 0,
      `M10-13 B 稳定后带报告：月 ${bReportReply?.result?.worldMonth}、事件 ${bReportReply?.result?.events?.length} 条（指纹 ${bReportHash?.slice(0, 12)}）`);

    await page.evaluate(() => window.__bridge.mark('b-stable'));
    const timeOriginAfter = await page.evaluate(() => performance.timeOrigin);
    ok(timeOriginAfter === timeOrigin, 'M10-13 从 A 故障、重开到建成 B 全程原页面未刷新（performance.timeOrigin 未变）');
    const baselineUi = await captureUi(page);
    const baselineDb = await readDbDigest(page);
    await nav(page, '存档');
    const bExportBefore = await exportWorld(page, 'm1013-delay-b-before');
    await nav(page, '近况');

    const releaseOld = await page.evaluate(() => {
      window.__bridge.mark('release-old');
      const requestsBefore = window.__bridge.requests.length;
      const repliesBefore = window.__bridge.replies.length;
      const first = window.__bridge.deliver();
      const second = window.__bridge.deliver();
      return { first, second, requestsBefore, requestsAfter: window.__bridge.requests.length, repliesBefore, repliesAfter: window.__bridge.replies.length };
    });
    await page.waitForTimeout(300);
    const afterUi = await captureUi(page);
    const afterDb = await readDbDigest(page);
    await nav(page, '存档');
    const bExportAfter = await exportWorld(page, 'm1013-delay-b-after');

    const traceAfterOld = await page.evaluate(() => {
      const b = window.__bridge;
      return {
        workers: b.workers.map((w) => ({ instance: w.instance, terminated: w.terminated })),
        deliveries: b.deliveries.slice(),
        handlerEntries: b.handlerEntries.map((e) => ({ seq: e.seq, worker: e.worker, id: e.id, via: e.via, replyKind: e.replyKind })),
        events: b.events.filter((e) => ['mark', 'worker-error', 'terminate', 'held', 'handler-enter', 'handler-exit', 'arm', 'armed-request'].includes(e.kind))
          .map((e) => ({ seq: e.seq, kind: e.kind, worker: e.worker ?? null, id: e.id ?? null, label: e.label ?? null, via: e.via ?? null })),
      };
    });
    const oldIdEntries = traceAfterOld.handlerEntries.filter((entry) => entry.worker === aHeld.worker && entry.id === aHeld.id);
    const oldHeldDelivered = oldIdEntries.filter((entry) => entry.via === 'held-delivery' && entry.replyKind === 'result');
    const oldNormalResults = oldIdEntries.filter((entry) => entry.via === 'normal' && entry.replyKind === 'result');
    ok(releaseOld.first?.ok === true && releaseOld.first?.worker === aHeld.worker && releaseOld.first?.worker === 1 && releaseOld.first?.capturedSeq === aHeld.capturedSeq && releaseOld.first?.isTrusted === true && releaseOld.first?.enterSeq === oldHeldDelivered[0]?.seq && releaseOld.second?.ok === false && releaseOld.second?.reason === 'already-delivered' && oldHeldDelivered.length === 1 && oldNormalResults.length === 0 && releaseOld.requestsBefore === releaseOld.requestsAfter,
      `M10-13 把扣住的 A 原事件原样仅一次交回保存的原处理函数（线程 ${aHeld.worker}、请求号 ${aHeld.id}、isTrusted=${aHeld.isTrusted}、处理函数实际进入 1 次 seq ${releaseOld.first?.enterSeq}；终包此前未经正常入口送达 ${oldNormalResults.length} 次；第二次被拒且未再进入，无新请求发出）`);
    const worker1 = traceAfterOld.workers.find((worker) => worker.instance === aHeld.worker);
    const bWorkerRecord = traceAfterOld.workers.find((worker) => worker.instance === bLiveWorker);
    ok(worker1?.terminated === true && bWorkerRecord !== undefined && bLiveWorker !== aHeld.worker && bWorkerRecord.terminated === false,
      `M10-13 交回目标是已终止的真实线程 ${aHeld.worker} 的原处理函数，没有发给新线程 ${bLiveWorker}，也没有向新线程或已终止对象投递`);

    const seqOf = (kind, label = null) => traceAfterOld.events.find((entry) => entry.kind === kind && (label === null || entry.label === label))?.seq ?? -1;
    const seqAarm = seqOf('mark', 'a-arm');
    const seqAheld = seqOf('mark', 'a-held');
    const seqHeld = traceAfterOld.events.find((entry) => entry.kind === 'held' && entry.worker === aHeld.worker && entry.id === aHeld.id)?.seq ?? -1;
    const seqErr = traceAfterOld.events.find((entry) => entry.kind === 'worker-error' && entry.worker === aHeld.worker)?.seq ?? -1;
    const seqTerm = traceAfterOld.events.find((entry) => entry.kind === 'terminate' && entry.worker === aHeld.worker)?.seq ?? -1;
    const seqReopened = seqOf('mark', 'a-reopened');
    const seqBStable = seqOf('mark', 'b-stable');
    const seqRelease = seqOf('mark', 'release-old');
    const seqOldEnter = releaseOld.first?.enterSeq ?? -1;
    ok(seqAarm > 0 && seqAarm < seqHeld && seqHeld < seqAheld && seqAheld < seqErr && seqErr < seqTerm && seqTerm < seqReopened && seqReopened < seqBStable && seqBStable < seqRelease && seqRelease < seqOldEnter,
      `M10-13 截获与释放顺序：布置 arm#${seqAarm} < 扣住 held#${seqHeld} < 记录 held#${seqAheld} < 线程 error#${seqErr} < terminate#${seqTerm} < 重开 A#${seqReopened} < B 稳定#${seqBStable} < 交回 A#${seqRelease}→处理函数进入#${seqOldEnter}`);

    const bStateAfter = await readBranchState(page, bInfo.name);
    const dbBBefore = baselineDb.branches.find((branch) => branch.key === branchBKey);
    const dbBAfter = afterDb.branches.find((branch) => branch.key === branchBKey);
    const dbABefore = baselineDb.branches.find((branch) => branch.key === branchAKey);
    const dbAAfter = afterDb.branches.find((branch) => branch.key === branchAKey);
    ok(isDeepStrictEqual(baselineUi, afterUi) && afterUi.busyCount === 0 && afterUi.controls.monthEnabled && afterUi.controls.yearEnabled && afterUi.controls.moreEnabled && afterUi.reportBanners.length > 0 && afterUi.reportBanners[0] === baselineUi.reportBanners[0] && isDeepStrictEqual(afterUi.reportTitles, baselineUi.reportTitles) && afterUi.messages === baselineUi.messages,
      `M10-13 旧包交回前后 B 界面不变：月 ${afterUi.month}、人物与分支行「${afterUi.whenText.split('\n').slice(0, 2).join(' ')}」、报告标题「${afterUi.reportTitles[0] ?? ''}」与事件内容（消息区 ${afterUi.messages?.length ?? 0} 字）一致，忙态 ${afterUi.busyCount}、推进控件可用`);
    ok(baselineDb.digest === afterDb.digest && isDeepStrictEqual(baselineDb.timelines, afterDb.timelines) && isDeepStrictEqual(baselineDb.branches, afterDb.branches) && isDeepStrictEqual(baselineDb.chunkKeys, afterDb.chunkKeys) && isDeepStrictEqual(baselineDb.chunkEventCounts, afterDb.chunkEventCounts) && isDeepStrictEqual(baselineDb.points, afterDb.points),
      `M10-13 旧包交回前后 IndexedDB 分支/历史块/点全等（摘要 ${afterDb.digest.slice(0, 12)}，${afterDb.branches.length} 分支、${afterDb.chunkCount} 历史块、${afterDb.pointCount} 点）`);
    ok(dbBBefore !== undefined && dbBAfter !== undefined && dbABefore !== undefined && dbAAfter !== undefined && dbBAfter.hash === dbBBefore.hash && dbBAfter.revision === dbBBefore.revision && dbBAfter.month === dbBBefore.month && dbBAfter.updated === dbBBefore.updated && dbAAfter.hash === dbABefore.hash && dbAAfter.updated === dbABefore.updated && bStateAfter.branchKey === branchBKey && bStateAfter.branch.hash === bState.branch.hash && releaseOld.repliesBefore === releaseOld.repliesAfter,
      `M10-13 旧包未覆盖库中 B 分支（键 ${branchBKey}、hash ${dbBAfter?.hash?.slice(0, 10)}、月 ${dbBAfter?.month}、revision ${dbBAfter?.revision}）与 A 分支，交回瞬间桥接回包数 ${releaseOld.repliesBefore}→${releaseOld.repliesAfter} 无新增`);
    const exportOldIssues = a3Mismatches(bExportBefore, bExportAfter);
    ok(exportOldIssues.length === 0 && bExportAfter.json.world.month === bMonth && bExportAfter.json.world.revision === bExportBefore.json.world.revision && bExportAfter.json.hash === bExportBefore.json.hash && bExportAfter.json.world.player.id === bExportBefore.json.world.player.id,
      `M10-13 旧包交回前后 B 再导出 A3 全等（hash ${bExportAfter.json.hash.slice(0, 10)}、月 ${bExportAfter.json.world.month}、revision ${bExportAfter.json.world.revision}、人物 ${bPlayer?.name}、事件 ${bExportAfter.json.events.length} 条且 id 连续）${exportOldIssues.length > 0 ? `：${exportOldIssues.slice(0, 3).join('；')}` : ''}`);

    await nav(page, '近况');
    const liveBefore = await readBranchState(page, bInfo.name);
    const liveMonthBefore = parseMonth(await when(page));
    await page.evaluate(() => window.__bridge.mark('live-arm'));
    await armHold(page, 'advance');
    await button(page, '过一个月').click();
    const liveHeld = await waitHeld(page, releaseOld.first?.enterSeq ?? 0);
    await page.locator('.busy').waitFor({ state: 'visible', timeout: 10000 });
    const liveBusyText = (await page.locator('.busy').innerText()).trim();
    const liveUiDuringHold = parseMonth(await when(page));
    const liveDuringHold = await readBranchState(page, bInfo.name);
    await page.evaluate(() => window.__bridge.mark('live-held'));
    const liveRelease = await page.evaluate(() => {
      window.__bridge.mark('live-release');
      const requestsBefore = window.__bridge.requests.length;
      const first = window.__bridge.deliver();
      return { first, requestsBefore, requestsAfter: window.__bridge.requests.length };
    });
    await page.waitForFunction((text) => document.querySelector('.when strong')?.textContent !== text && document.querySelector('.busy') === null, monthText(liveMonthBefore), { timeout: 30000 });
    await settled(page);
    const liveMonthAfter = parseMonth(await when(page));
    const liveAfter = await readBranchState(page, bInfo.name);
    const liveTrace = await page.evaluate(({ worker, id, oldWorker, oldId }) => {
      const b = window.__bridge;
      const pick = (entry) => ({ seq: entry.seq, via: entry.via, replyKind: entry.replyKind });
      return {
        deliveries: b.deliveries.slice(),
        entries: b.handlerEntries.filter((entry) => entry.worker === worker && entry.id === id && entry.via === 'held-delivery' && entry.replyKind === 'result').map(pick),
        normalResults: b.handlerEntries.filter((entry) => entry.worker === worker && entry.id === id && entry.via === 'normal' && entry.replyKind === 'result').length,
        oldEntries: b.handlerEntries.filter((entry) => entry.worker === oldWorker && entry.id === oldId && entry.via === 'held-delivery' && entry.replyKind === 'result').map(pick),
        oldNormalResults: b.handlerEntries.filter((entry) => entry.worker === oldWorker && entry.id === oldId && entry.via === 'normal' && entry.replyKind === 'result').length,
      };
    }, { worker: liveHeld.worker, id: liveHeld.id, oldWorker: aHeld.worker, oldId: aHeld.id });
    ok(liveHeld.worker === bLiveWorker && liveHeld.worker !== aHeld.worker && liveHeld.request?.method === 'advance' && liveHeld.request?.args?.[0]?.months === 1 && liveHeld.isTrusted === true && liveHeld.eventKind === 'held' && liveBusyText.includes('推进') && liveUiDuringHold === liveMonthBefore && liveDuringHold.branch.month === liveMonthBefore + 1 && liveDuringHold.branch.revision === liveBefore.branch.revision + 1,
      `M10-13 同一闸门扣住活线程 ${liveHeld.worker} 的 B 真包（请求号 ${liveHeld.id}、isTrusted=${liveHeld.isTrusted}）：扣住时忙态「${liveBusyText.split('\n')[0]}」、界面仍 ${liveUiDuringHold}、库中已到 ${liveDuringHold.branch.month}/revision ${liveDuringHold.branch.revision}`);
    ok(liveRelease.first?.ok === true && liveRelease.first?.worker === liveHeld.worker && liveRelease.first?.capturedSeq === liveHeld.capturedSeq && liveRelease.first?.enterSeq === liveTrace.entries[0]?.seq && liveTrace.entries.length === 1 && liveTrace.normalResults === 0 && liveTrace.oldEntries.length === 1 && liveTrace.oldNormalResults === 0 && liveTrace.deliveries.length === 2 && liveRelease.requestsBefore === liveRelease.requestsAfter,
      `M10-13 同一闸门放行活 B 真包后处理函数进入 1 次（seq ${liveRelease.first?.enterSeq}）、终包未走正常入口 ${liveTrace.normalResults} 次、旧 A 处理函数仍只进入 1 次且正常入口 0 次，两次交回记录线程 ${liveTrace.deliveries.map((item) => item.worker).join('→')}、无新请求`);
    ok(liveMonthAfter === liveMonthBefore + 1 && liveAfter.branch.month === liveMonthAfter && liveAfter.branch.revision === liveBefore.branch.revision + 1 && liveAfter.branch.hash !== liveBefore.branch.hash && liveHeld.summary?.months === 1 && liveHeld.summary?.cancelled === false && liveHeld.summary?.worldMonth === liveMonthAfter && liveHeld.summary?.worldRevision === liveAfter.branch.revision,
      `M10-13 活 B 真包正常更新：界面月 ${liveMonthBefore}→${liveMonthAfter}、持久分支月 ${liveAfter.branch.month}、revision ${liveBefore.branch.revision}→${liveAfter.branch.revision}、hash ${liveBefore.branch.hash.slice(0, 10)}→${liveAfter.branch.hash.slice(0, 10)}、回包 1 月未取消`);
    console.log(`  M10-13 延迟交付关联：${JSON.stringify({
      a: { worker: aHeld.worker, requestId: aHeld.id, method: aHeld.request?.method, args: aHeld.request?.args, branchKey: branchAKey, beforeRevision: aBefore.branch.revision, afterRevision: aDuringHold.branch.revision, capturedSeq: aHeld.capturedSeq, releaseEnterSeq: releaseOld.first?.enterSeq, handlerEntries: oldHeldDelivered.length, normalResultEntries: oldNormalResults.length, terminated: worker1?.terminated },
      b: { worker: bLiveWorker, requests: bAdvances.advances.map((request) => ({ id: request.id, method: request.method, args: request.args })), branchKey: branchBKey, beforeRevision: bState.branch.revision, reportMonth: bMonth, reportEvents: bReportHash, oldRelease: { repliesBefore: releaseOld.repliesBefore, repliesAfter: releaseOld.repliesAfter } },
      liveB: { worker: liveHeld.worker, requestId: liveHeld.id, method: liveHeld.request?.method, args: liveHeld.request?.args, branchKey: branchBKey, beforeRevision: liveBefore.branch.revision, afterRevision: liveAfter.branch.revision, capturedSeq: liveHeld.capturedSeq, releaseEnterSeq: liveRelease.first?.enterSeq, handlerEntries: liveTrace.entries.length, normalResultEntries: liveTrace.normalResults },
      order: traceAfterOld.events.filter((entry) => ['mark', 'held', 'worker-error', 'terminate'].includes(entry.kind) || (entry.kind === 'handler-enter' && entry.via === 'held-delivery')).map((entry) => ({ seq: entry.seq, kind: entry.kind, label: entry.label ?? null, worker: entry.worker, id: entry.id, via: entry.via })),
    })}`);
    await nav(page, '存档');
    const liveExport = await exportWorld(page, 'm1013-delay-b-live');
    const liveExportIssues = continuityIssues(liveExport.json);
    ok(liveExportIssues.length === 0 && liveExport.json.world.month === liveMonthAfter && liveExport.json.world.revision === liveAfter.branch.revision && liveExport.json.events.length === liveExport.json.world.nextEvent,
      `M10-13 活 B 真包更新后再导出连续：月 ${liveExport.json.world.month}、revision ${liveExport.json.world.revision}、事件 ${liveExport.json.events.length} 条等于 nextEvent 且 id 从 0 连续${liveExportIssues.length > 0 ? `：${liveExportIssues[0]}` : ''}`);
    await context.close();
  }

  ok(pageErrors.length === 0, `B02 B24 M10-13 全程没有页面错误或控制台错误${pageErrors.length > 0 ? `：${pageErrors.slice(0, 3).join('；')}` : ''}`);
} catch (error) {
  crashed = true;
  console.error(`失败：流程中断：${error instanceof Error ? error.message : String(error)}`);
} finally {
  if (browser !== null) await browser.close().catch(() => undefined);
  if (server !== null) server.kill();
}

const failed = failures.length + (crashed ? 1 : 0);
console.log(`\n截图：${screenshots.map((path) => path.slice(ROOT.length + 1)).join('、') || '无'}`);
console.log(`断言 ${checks} 条，通过 ${checks - failures.length} 条，失败 ${failed} 条。`);
if (failed > 0) process.exit(1);
