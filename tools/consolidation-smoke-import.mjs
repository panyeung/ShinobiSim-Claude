// 合仓 GAPFIX-M08 导入校验真浏览器冒烟：node tools/consolidation-smoke-import.mjs
// 需先 npm run build。默认端口 4188，可用 EVIDENCE_PORT 覆盖；产物只写 .tmp/，不提交。
// 覆盖 M10-08：损坏事件序列/引用与坏文件在主菜单导入被拒绝且零写入，合法完整档仍可导入。
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { gunzipSync, gzipSync } from 'node:zlib';
import { chromium } from 'playwright-core';
import { tsImport } from 'tsx/esm/api';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.EVIDENCE_PORT ?? 4188);
const BASE_URL = `http://localhost:${PORT}/`;
const TMP = join(ROOT, '.tmp');

// 用真实存储校验与模组闭包解析同版世界，不写死输出。
const { ENGINE_VERSION } = await tsImport(join(ROOT, 'src/engine/types.ts'), import.meta.url);
const { decodeWorld, verify } = await tsImport(join(ROOT, 'src/store/portable.ts'), import.meta.url);
const { parseMod, orderMods, modKey, refOf } = await tsImport(join(ROOT, 'src/mods/load.ts'), import.meta.url);
const OUT = join(TMP, `consolidation-smoke-import-${process.pid}`);
if (!existsSync(join(ROOT, 'dist', 'index.html'))) {
  console.error('没有 dist：请先执行 npm run build。');
  process.exit(2);
}
mkdirSync(OUT, { recursive: true });

const GROUPS = {
  自己: ['修行', '项目', '合约', '交锋', '家族'],
  世界: ['地图', '天下', '秘境', '情报'],
  人物: ['人物', '榜单'],
  记载: ['编年史', '风物志'],
  系统: ['存档', '设置'],
};
const failures = [];
const pageErrors = [];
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

const exportWorld = async (page, tag) => {
  await page.locator('#share').waitFor();
  const target = join(OUT, `gap-import-${process.pid}-${tag}.shinobi`);
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 120000 }),
    button(page, '导出世界文件').click(),
  ]);
  await download.saveAs(target);
  const json = JSON.parse(gunzipSync(readFileSync(target)).toString('utf8'));
  return { file: target, json, worldHash: json.hash, fingerprint: eventsFingerprint(json.events) };
};

const menuWorldCount = (page) => page.locator('.menu .block').count();

const backToMenu = async (page) => {
  await button(page, '回到主菜单').click();
  await page.locator('.menu').waitFor();
  await page.locator('.menu .block').first().waitFor({ timeout: 20000 });
};

const canonical = (value) => {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number') return String(Object.is(value, -0) ? 0 : value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  const record = value;
  return `{${Object.keys(record).sort().map((key) => `${JSON.stringify(key)}:${canonical(record[key])}`).join(',')}}`;
};
const hashOf = (value) => createHash('sha256').update(canonical(value), 'utf8').digest('hex');
const sha256Hex = (bytes) => createHash('sha256').update(bytes).digest('hex');

const a3Issues = async (body, mods) => {
  const issues = [];
  if (body.format !== 'shinobi-world' || body.formatVersion !== 1) issues.push(`格式 ${body.format}/${body.formatVersion}`);
  if (body.engine !== ENGINE_VERSION) issues.push(`引擎 ${body.engine}`);
  if (body.hash !== hashOf(body.world)) issues.push('hash 与独立重算 hashOf(world) 不符');
  if (!Array.isArray(body.events)) issues.push('events 不是数组');
  else {
    if (body.events.length !== body.world.nextEvent) issues.push(`events.length=${body.events.length} 与 nextEvent=${body.world.nextEvent} 不等`);
    const bad = body.events.findIndex((event, index) => event.id !== index);
    if (bad >= 0) issues.push(`events[${bad}].id 不为下标`);
  }
  if (mods !== undefined) {
    try { verify(body.world, body.events, mods); } catch (error) { issues.push(`verify 失败：${error.message}`); }
  }
  return issues;
};

const compareA3 = (left, right) => {
  const issues = [];
  if (left.hash !== right.hash) issues.push('hash 不同');
  if (!isDeepStrictEqual(left.world, right.world)) issues.push('world 深等不成立');
  if (!isDeepStrictEqual(left.events, right.events)) issues.push('events 按序深等不成立');
  if (left.name !== right.name) issues.push('name 不同');
  if (left.branchName !== right.branchName) issues.push('branchName 不同');
  return issues;
};

const instrumentWorker = () => {
  window.__evidWorkerLog = { threads: 0, entries: [] };
  const NativeWorker = window.Worker;
  const watched = new Set(['importWorld', 'exportWorld']);
  window.Worker = class ObservedWorker extends NativeWorker {
    constructor(...args) {
      super(...args);
      window.__evidWorkerLog.threads += 1;
      const thread = window.__evidWorkerLog.threads;
      const post = this.postMessage.bind(this);
      this.postMessage = (message, transfer) => {
        if (message !== null && typeof message === 'object' && typeof message.id === 'number' && watched.has(message.method)) {
          const args = Array.isArray(message.args) ? message.args : [];
          const entry = {
            thread, requestId: message.id, method: message.method,
            args: args.map((arg) => (arg instanceof Uint8Array ? { kind: 'bytes', length: arg.byteLength } : arg)),
            sentAt: Math.round(performance.now()),
          };
          if (args[0] instanceof Uint8Array) entry.requestBytes = args[0].slice();
          window.__evidWorkerLog.entries.push(entry);
        }
        return post(message, transfer);
      };
      this.addEventListener('message', (event) => {
        const data = event.data;
        if (data === null || typeof data !== 'object' || typeof data.id !== 'number') return;
        if ('progress' in data) return;
        const entry = window.__evidWorkerLog.entries.find((item) => item.thread === thread && item.requestId === data.id && item.reply === undefined && item.replyError === undefined);
        if (entry === undefined) return;
        entry.repliedAt = Math.round(performance.now());
        if ('error' in data) entry.replyError = data.error;
        else entry.reply = data.result;
      });
    }
  };
};

const openObserved = async (viewport) => {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, locale: 'zh-CN', acceptDownloads: true });
  await context.addInitScript(instrumentWorker);
  const page = await context.newPage();
  listen(page, '页面');
  await page.goto(BASE_URL);
  return { context, page };
};

const readWorkerLog = (page) => page.evaluate(async () => {
  const log = window.__evidWorkerLog;
  if (log === undefined) return null;
  const hex = async (bytes) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((value) => value.toString(16).padStart(2, '0')).join('');
  const entries = [];
  for (const item of log.entries) {
    const out = { thread: item.thread, requestId: item.requestId, method: item.method, args: item.args, sentAt: item.sentAt, repliedAt: item.repliedAt };
    if (item.requestBytes !== undefined) out.requestBytes = { length: item.requestBytes.length, sha256: await hex(item.requestBytes) };
    if (item.replyError !== undefined) out.replyError = item.replyError;
    if (item.reply !== undefined) {
      if (item.reply instanceof Uint8Array) out.replyBytes = { length: item.reply.length, sha256: await hex(item.reply) };
      else if (item.method === 'importWorld') {
        const opened = item.reply;
        out.opened = { branch: opened.branch, world: opened.world, events: opened.events, mods: opened.mods, recovered: opened.recovered };
      }
    }
    entries.push(out);
  }
  return { threads: log.threads, entries };
});

const readIdbSummary = (page) => page.evaluate(async () => {
  const db = await new Promise((resolveOpen, rejectOpen) => {
    const request = indexedDB.open('shinobi-chronicles-rebuild');
    request.onsuccess = () => resolveOpen(request.result);
    request.onerror = () => rejectOpen(request.error);
  });
  try {
    const tx = db.transaction(['timelines', 'branches', 'points', 'mods'], 'readonly');
    const all = (name) => new Promise((resolveAll, rejectAll) => {
      const request = tx.objectStore(name).getAll();
      request.onsuccess = () => resolveAll(request.result);
      request.onerror = () => rejectAll(request.error);
    });
    const [timelines, branches, points, mods] = await Promise.all([all('timelines'), all('branches'), all('points'), all('mods')]);
    return {
      timelines: timelines.map((entry) => ({ key: entry.key, name: entry.name, created: entry.created })),
      branches: branches.map((entry) => ({
        key: entry.key, timeline: entry.timeline, name: entry.name, created: entry.created, updated: entry.updated, from: entry.from,
        summary: entry.summary, hash: entry.hash, events: entry.events, mods: entry.mods,
        world: entry.world, revision: entry.world?.revision, month: entry.world?.month,
      })),
      points: points.map((entry) => ({ key: entry.key, branch: entry.branch, kind: entry.kind, name: entry.name, month: entry.month, events: entry.events, hash: entry.hash })),
      mods: mods.map((entry) => ({ key: entry.key, installed: entry.installed, title: entry.mod?.manifest?.title, contentHash: entry.mod?.contentHash })),
    };
  } finally {
    db.close();
  }
});

const readIdbDump = (page) => page.evaluate(async () => {
  const db = await new Promise((resolveOpen, rejectOpen) => {
    const request = indexedDB.open('shinobi-chronicles-rebuild');
    request.onsuccess = () => resolveOpen(request.result);
    request.onerror = () => rejectOpen(request.error);
  });
  try {
    const names = ['timelines', 'branches', 'points', 'mods', 'chunks'];
    const tx = db.transaction(names, 'readonly');
    const dump = {};
    for (const name of names) {
      dump[name] = await new Promise((resolveDump, rejectDump) => {
        const out = {};
        const request = tx.objectStore(name).openCursor();
        request.onsuccess = () => {
          const cursor = request.result;
          if (cursor === null) { resolveDump(out); return; }
          const key = Array.isArray(cursor.key) ? cursor.key.join('|') : String(cursor.key);
          out[key] = JSON.stringify(cursor.value);
          cursor.continue();
        };
        request.onerror = () => rejectDump(request.error);
      });
    }
    return dump;
  } finally {
    db.close();
  }
});

const decodeCheck = async (bytes, installed = new Map()) => {
  try {
    return { portable: await decodeWorld(new Uint8Array(bytes), installed), error: null };
  } catch (error) {
    return { portable: null, error: error instanceof Error ? error.message : String(error) };
  }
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

  const { context, page } = await open({ width: 1360, height: 900 });
  step('M10-08 建立合成小世界并导出合法档');
  await page.getByText('还没有世界').waitFor();
  await button(page, '开始新的世界').click();
  await page.getByLabel('世界的名字（可不填）').fill('导入校验世界');
  await page.getByRole('textbox', { name: '种子' }).fill('gap-import-m08');
  await button(page, '创建世界').click();
  await page.locator('.start').waitFor();
  await page.getByRole('button', { name: /^直接用/ }).click();
  await page.locator('.shell').waitFor();
  const beforeMonth = await when(page);
  await button(page, '过一个月').click();
  await page.waitForFunction((text) => {
    const now = document.querySelector('.when strong')?.textContent ?? '';
    return now !== text && document.querySelector('.busy') === null;
  }, beforeMonth, { timeout: 40000 });
  await settled(page);
  const baselineWhen = await when(page);

  await nav(page, '存档');
  const baseline = await exportWorld(page, 'baseline');
  const body = baseline.json;
  const sequential = body.events.length === body.world.nextEvent && body.events.every((event, index) => event.id === index);
  ok(sequential && body.events.length >= 3, `合成合法档事件完整连续（${body.events.length} 条，nextEvent=${body.world.nextEvent}）`);
  const baselineFile = join(OUT, `gap-import-${process.pid}-legal.shinobi`);
  writeFileSync(baselineFile, readFileSync(baseline.file));

  step('M10-08 构造坏档（node zlib 仿制）');
  const encode = (value) => new Uint8Array(gzipSync(Buffer.from(JSON.stringify(value), 'utf8')));
  const cloneBody = () => structuredClone(body);
  const writeCase = (name, data) => {
    const target = join(OUT, `${name}.shinobi`);
    writeFileSync(target, data);
    return target;
  };
  const truncatedBody = cloneBody();
  truncatedBody.events.pop();
  const droppedBody = cloneBody();
  droppedBody.events.splice(Math.floor(droppedBody.events.length / 2), 1);
  const duplicatedBody = cloneBody();
  duplicatedBody.events.splice(1, 0, structuredClone(duplicatedBody.events[1]));
  const reorderedBody = cloneBody();
  [reorderedBody.events[0], reorderedBody.events[1]] = [reorderedBody.events[1], reorderedBody.events[0]];
  const hashBody = cloneBody();
  hashBody.hash = hashBody.hash.startsWith('0') ? `1${hashBody.hash.slice(1)}` : `0${hashBody.hash.slice(1)}`;
  const cases = [
    ['截尾缺末条', writeCase('truncated', encode(truncatedBody)), '历史记录不完整'],
    ['删中间条', writeCase('dropped', encode(droppedBody)), '历史记录不完整'],
    ['重复事件', writeCase('duplicated', encode(duplicatedBody)), '历史记录不完整'],
    ['乱序事件', writeCase('reordered', encode(reorderedBody)), '历史记录不完整'],
    ['篡改校验和', writeCase('tampered-hash', encode(hashBody)), '校验和不符'],
    ['非 gzip 垃圾', writeCase('garbage', new TextEncoder().encode('这不是有效的世界文件')), '不是有效的世界文件'],
  ];
  ok(truncatedBody.events.length === body.world.nextEvent - 1, `截尾档保留 ${truncatedBody.world.nextEvent} 计数但只剩 ${truncatedBody.events.length} 条事件`);
  ok(hashBody.hash !== body.hash, '篡改档的 hash 与合法档不同');

  await backToMenu(page);
  const initialCount = await menuWorldCount(page);
  ok(initialCount === 1, `主菜单起初列出 ${initialCount} 个世界`);

  const importBad = async (label, file, expected) => {
    await page.locator('input[type=file][accept*=".shinobi"]').setInputFiles(file);
    await page.waitForFunction(() => document.querySelector('.notices .notice.bad') !== null || document.querySelector('.shell') !== null, undefined, { timeout: 12000 }).catch(() => undefined);
    const notice = page.locator('.notices .notice.bad').first();
    if (await notice.count() === 0) {
      const entered = await page.locator('.shell').count() > 0;
      ok(false, `${label} 应被拒绝并提示「${expected}」，实际${entered ? '被接受并进入世界' : '没有任何错误提示'}`);
      if (entered) {
        await nav(page, '存档');
        await backToMenu(page);
      }
      return false;
    }
    const text = (await notice.innerText()).trim().replace(/\s+/gu, ' ');
    ok(text.includes(expected), `${label} 显示中文原因含「${expected}」：${text.split('\n')[0]}`);
    await button(notice, '知道了').click();
    await notice.waitFor({ state: 'detached' }).catch(() => undefined);
    return true;
  };

  const reopenAndCompare = async (label) => {
    const card = page.locator('.menu .block').filter({ hasText: '导入校验世界' }).first();
    await card.locator('li').first().getByRole('button', { name: '打开' }).click();
    await page.locator('.shell').waitFor({ timeout: 90000 });
    await nav(page, '存档');
    const after = await exportWorld(page, `after-${label}`);
    ok(after.worldHash === baseline.worldHash && after.json.world.engine === baseline.json.world.engine
      && isDeepStrictEqual(after.json.world, baseline.json.world)
      && isDeepStrictEqual(after.json.events, baseline.json.events)
      && after.json.events.length === baseline.json.events.length
      && after.json.world.nextEvent === baseline.json.events.length,
      `${label} 拒绝后既有世界可重开，导出档与导入前逐项相等（hash、engine、world、events、事件数 ${after.json.events.length}）`);
    await backToMenu(page);
  };

  step('M10-08 逐个导入坏档并核对零写入');
  for (let index = 0; index < cases.length; index += 1) {
    const [label, file, expected] = cases[index];
    const beforeCount = await menuWorldCount(page);
    const rejected = await importBad(label, file, expected);
    const afterCount = await menuWorldCount(page);
    ok(rejected && afterCount === beforeCount, `${label} 被拒绝后主菜单世界数量不变（${afterCount}）`);
    if (rejected) await reopenAndCompare(`${index + 1}`);
  }

  step('M10-08 合法完整档仍可导入并打开');
  const beforeLegalCount = await menuWorldCount(page);
  await page.locator('input[type=file][accept*=".shinobi"]').setInputFiles(baselineFile);
  await page.locator('.shell').waitFor({ timeout: 90000 });
  const importedWhen = await when(page);
  ok(importedWhen === baselineWhen, `合法档导入成功并打开，月份与导出时一致（${importedWhen}）`);
  await nav(page, '存档');
  const imported = await exportWorld(page, 'imported');
  ok(imported.worldHash === baseline.worldHash && isDeepStrictEqual(imported.json.world, baseline.json.world)
    && isDeepStrictEqual(imported.json.events, baseline.json.events)
    && imported.json.events.length === baseline.json.events.length,
    '合法档导入后再次导出，世界与事件逐项相等（未因收紧被误拒或改写）');
  await backToMenu(page);
  const finalCount = await menuWorldCount(page);
  ok(finalCount === beforeLegalCount + 1, `合法档导入后新增一条时间线（${beforeLegalCount} → ${finalCount}）`);

  step('M10-07 元数据：真实导出、importWorld 回包、同选项再导出与存储隔离');
  {
    const dismissAll = async (target) => {
      for (let i = 0; i < 4; i += 1) {
        const notice = target.locator('.notices .notice').last();
        if ((await notice.count()) === 0) return;
        await notice.getByRole('button', { name: '知道了' }).click({ timeout: 1000 }).catch(() => undefined);
        await target.waitForTimeout(80);
      }
    };
    // 源世界（自然布置：选两个自带模组包，取消默认被剧本带上的剧本，改自定义世界名与分支名）。
    const source = await open({ width: 1360, height: 900 });
    const sPage = source.page;
    await sPage.getByText('还没有世界').waitFor();
    await button(sPage, '开始新的世界').click();
    await sPage.getByLabel('世界的名字（可不填）').fill('元数据世界甲');
    await sPage.getByRole('textbox', { name: '种子' }).fill('evid-meta-mods');
    await sPage.getByRole('checkbox', { name: /赤沙的最后一口井/ }).check();
    await sPage.getByRole('checkbox', { name: /四方岁时/ }).check();
    const fieldOf = (target, label) => target.locator('label.field').filter({ has: target.locator('span', { hasText: new RegExp(`^${label}$`) }) });
    await fieldOf(sPage, '剧本').locator('select').selectOption({ label: '不使用剧本' });
    await fieldOf(sPage, '从何时开始').locator('select').waitFor();
    await button(sPage, '创建世界').click();
    await sPage.locator('.start').waitFor({ timeout: 120000 });
    await sPage.getByRole('button', { name: /^直接用/ }).click();
    await sPage.locator('.shell').waitFor({ timeout: 120000 });
    await nav(sPage, '存档');
    await button(sPage, '修改分支名').click();
    await sPage.getByLabel('新的分支名').fill('元数据支线');
    await button(sPage, '保存名称').click();
    await sPage.locator('#branches li').filter({ hasText: '元数据支线（正在进行）' }).waitFor();
    const embedSource = sPage.getByRole('checkbox', { name: /附带所用模组/ });
    ok(await embedSource.isChecked(), 'M10-07 有模组世界导出默认勾选附带所用模组');
    const sourceExport = await exportWorld(sPage, 'meta-source-embed');
    const sourceBody = sourceExport.json;
    const sourceBytes = readFileSync(sourceExport.file);
    const sourceIdb = await readIdbSummary(sPage);
    const sourceBranch = sourceIdb.branches.find((branch) => branch.name === '元数据支线');
    const sourceTimeline = sourceBranch === undefined ? undefined : sourceIdb.timelines.find((timeline) => timeline.key === sourceBranch.timeline);
    ok(sourceBranch !== undefined && sourceTimeline !== undefined
      && sourceBody.name === '元数据世界甲' && sourceBody.branchName === '元数据支线'
      && sourceBody.name === sourceTimeline.name && sourceBody.branchName === sourceBranch.name,
    `M10-07 源导出 name 从 branch.timeline 查到时间线、branchName 对 branch.name（${sourceBody.name}／${sourceBody.branchName}）`);
    const sourceParsed = sourceBody.mods.map((entry) => parseMod(JSON.stringify(entry.package)));
    const expectedOrder = orderMods(sourceParsed);
    const expectedIds = expectedOrder.map((mod) => mod.manifest.id);
    const expectedKeys = expectedOrder.map((mod) => modKey(mod));
    const expectedRefs = expectedOrder.map((mod) => refOf(mod));
    ok(sourceParsed.length === 2 && new Set(expectedIds).size === 2
      && isDeepStrictEqual(sourceBody.world.mods, expectedRefs)
      && isDeepStrictEqual(sourceBody.mods.map((entry) => entry.ref), expectedRefs)
      && sourceBody.mods.every((entry, index) => entry.package !== null && isDeepStrictEqual(parseMod(JSON.stringify(entry.package)), expectedOrder[index]))
      && isDeepStrictEqual(sourceBranch.mods, expectedKeys),
    `M10-07 源包含两个可辨顺序模组，world.mods、各 ref 的 id/version/hash、分支 modKey 与真实 orderMods 解析顺序一致（${expectedIds.join(' → ')}）`);
    const sourceA3 = await a3Issues(sourceBody, expectedOrder);
    const sourceDecoded = await decodeCheck(sourceBytes);
    ok(sourceA3.length === 0 && sourceDecoded.error === null && sourceDecoded.portable !== null
      && sourceDecoded.portable.name === sourceBody.name && sourceDecoded.portable.branchName === sourceBody.branchName
      && isDeepStrictEqual(sourceDecoded.portable.world, sourceBody.world) && isDeepStrictEqual(sourceDecoded.portable.events, sourceBody.events)
      && isDeepStrictEqual(sourceDecoded.portable.mods, expectedOrder),
    `M10-07 源包对 A3：原生 shinobi-world/1、当前引擎、独立重算 hashOf(world)、world 与 events 深等、events.length===nextEvent 且 id 按下标、真实模组闭包 verify 通过${sourceA3.length > 0 ? `：${sourceA3.join('；')}` : ''}${sourceDecoded.error !== null ? `；decodeWorld：${sourceDecoded.error}` : ''}`);

    // 空库打开：观测真实 importWorld 请求与完整 Opened 回包。
    const empty = await openObserved({ width: 1360, height: 900 });
    const ePage = empty.page;
    await ePage.getByText('还没有世界').waitFor();
    const emptyBefore = await readIdbSummary(ePage);
    ok(emptyBefore.timelines.length === 0 && emptyBefore.branches.length === 0 && emptyBefore.mods.length === 0,
      'M10-07 空库起点没有时间线、分支或模组记录');
    await ePage.locator('input[type=file][accept*=".shinobi"]').setInputFiles(sourceExport.file);
    await ePage.locator('.shell').waitFor({ timeout: 120000 });
    const emptyAfter = await readIdbSummary(ePage);
    const importedBranch = emptyAfter.branches[0];
    const importedTimeline = emptyAfter.timelines[0];
    ok(emptyAfter.timelines.length === 1 && emptyAfter.branches.length === 1 && emptyAfter.mods.length === 2
      && importedTimeline.name === '元数据世界甲' && importedBranch.name === '元数据支线'
      && importedBranch.key === `${importedTimeline.key}/main`,
    `M10-07 空库真实导入后可打开：新增 1 条独立时间线与主分支，世界名与分支名保留（${importedBranch.key}）`);
    const logAfterImport = await readWorkerLog(ePage);
    const importEntries = logAfterImport === null ? [] : logAfterImport.entries.filter((entry) => entry.method === 'importWorld' && entry.opened !== undefined);
    const importEntry = importEntries[0];
    ok(importEntry !== undefined && importEntry.thread >= 1 && Number.isInteger(importEntry.requestId)
      && importEntry.requestBytes?.sha256 === sha256Hex(sourceBytes) && importEntry.requestBytes.length === sourceBytes.length
      && isDeepStrictEqual(importEntry.args, [{ kind: 'bytes', length: sourceBytes.length }]),
    'M10-07 旁听到真实 importWorld 请求：线程实例、请求号、方法与完整文件参数与源包逐字节一致');
    if (importEntry !== undefined) {
      const opened = importEntry.opened;
      ok(isDeepStrictEqual(opened.world, sourceBody.world) && isDeepStrictEqual(opened.events, sourceBody.events)
        && isDeepStrictEqual(opened.mods, expectedOrder) && opened.recovered === false
        && opened.branch.name === '元数据支线' && opened.branch.key === importedBranch.key
        && opened.branch.timeline === importedTimeline.key
        && isDeepStrictEqual(opened.branch.mods, expectedKeys),
      `M10-07 实际 importWorld 的 Opened 回包世界、历史、模组、分支名与模组键与源包一致（分支键 ${importedBranch.key}）`);
      ok(importedBranch.revision === opened.world.revision && importedBranch.hash === sourceBody.hash
        && importedBranch.month === opened.world.month && emptyBefore.branches.length === 0,
      `M10-07 importWorld 请求/回包按线程 ${importEntry.thread}、请求号 ${importEntry.requestId}、方法 importWorld、参数 ${importEntry.requestBytes.length} 字节、分支键 ${importedBranch.key}、revision null → ${importedBranch.revision} 关联`);
    }

    // 同选项（附带模组）再导出，对 A3；真实 exportWorld 回包字节与下载文件一致。
    await nav(ePage, '存档');
    const embedEmpty = ePage.getByRole('checkbox', { name: /附带所用模组/ });
    ok(await embedEmpty.isChecked(), 'M10-07 导入后导出默认仍勾选附带所用模组');
    const reExport = await exportWorld(ePage, 'meta-empty-reembed');
    const reBytes = readFileSync(reExport.file);
    const reBody = reExport.json;
    const logAfterRe = await readWorkerLog(ePage);
    const exportEntry = logAfterRe === null ? undefined : logAfterRe.entries.filter((entry) => entry.method === 'exportWorld').at(-1);
    ok(exportEntry !== undefined && exportEntry.thread === importEntry?.thread && exportEntry.requestId > importEntry?.requestId
      && isDeepStrictEqual(exportEntry.args, [true])
      && exportEntry.replyBytes?.sha256 === sha256Hex(reBytes) && exportEntry.replyBytes.length === reBytes.length,
    `M10-07 同选项再导出的真实 exportWorld 请求/回包：线程 ${exportEntry?.thread}、请求号 ${exportEntry?.requestId}、参数 ${JSON.stringify(exportEntry?.args)}、回包 ${exportEntry?.replyBytes?.length} 字节与下载文件一致`);
    ok(reBody.name === '元数据世界甲' && reBody.branchName === '元数据支线'
      && reBody.name === emptyAfter.timelines.find((timeline) => timeline.key === importedBranch.timeline)?.name
      && reBody.branchName === importedBranch.name,
    'M10-07 同选项再导出 name 从 branch.timeline 查到时间线、branchName 与 branch.name 一致');
    ok(isDeepStrictEqual(reBody.world.mods, expectedRefs) && isDeepStrictEqual(reBody.mods.map((entry) => entry.ref), expectedRefs)
      && reBody.mods.every((entry, index) => entry.package !== null && isDeepStrictEqual(entry.package, sourceBody.mods[index].package))
      && isDeepStrictEqual(importedBranch.mods, expectedKeys),
    'M10-07 嵌入包逐项深等：再导出各 package 与源包逐项相等，ref 的 id/version/hash、world.mods 与分支 modKey 顺序一致');
    const reA3 = await a3Issues(reBody, expectedOrder);
    const reDecoded = await decodeCheck(reBytes);
    const a3Diff = compareA3(sourceBody, reBody);
    ok(reA3.length === 0 && reDecoded.error === null && reDecoded.portable !== null
      && a3Diff.length === 0 && isDeepStrictEqual(importEntry?.opened?.world, reBody.world) && isDeepStrictEqual(importEntry?.opened?.events, reBody.events)
      && importedBranch.revision === reBody.world.revision,
    `M10-07 源包、importWorld 的 Opened 与同选项再导出对 A3 全等（独立 hashOf、world/events 逐项深等、events.length===nextEvent 且 id 按下标、真实模组闭包 verify）${[...sourceA3, ...reA3, ...a3Diff].length > 0 ? `：${[...sourceA3, ...reA3, ...a3Diff].join('；')}` : ''}${reDecoded.error !== null ? `；decodeWorld：${reDecoded.error}` : ''}`);

    // 裸包：取消嵌入导出，逐项 package 为 null。
    await embedEmpty.uncheck();
    const bareExport = await exportWorld(ePage, 'meta-empty-bare');
    const bareBytes = readFileSync(bareExport.file);
    const bareBody = bareExport.json;
    const installedMap = new Map(expectedOrder.map((mod) => [modKey(mod), mod]));
    ok(bareBody.mods.length === 2 && bareBody.mods.every((entry) => entry.package === null)
      && isDeepStrictEqual(bareBody.world.mods, expectedRefs) && bareBody.name === '元数据世界甲' && bareBody.branchName === '元数据支线',
    'M10-07 取消附带模组导出含两个模组引用且逐项 package 为 null');
    const bareA3 = await a3Issues(bareBody, expectedOrder);
    const bareDecoded = await decodeCheck(bareBytes, installedMap);
    ok(bareA3.length === 0 && bareDecoded.error === null && bareDecoded.portable !== null
      && isDeepStrictEqual(bareDecoded.portable.world, sourceBody.world) && isDeepStrictEqual(bareDecoded.portable.events, sourceBody.events)
      && isDeepStrictEqual(bareDecoded.portable.mods, expectedOrder),
    'M10-07 裸包用已安装的真实模组闭包 decodeWorld/verify 通过，世界与历史与源包逐项深等');

    // 新空库：裸包先被拒；安装依赖后导入，再导出须仍取消嵌入（逐项 null）。
    const fresh = await openObserved({ width: 1360, height: 900 });
    const fPage = fresh.page;
    await fPage.getByText('还没有世界').waitFor();
    await fPage.locator('input[type=file][accept*=".shinobi"]').setInputFiles(bareExport.file);
    const missingNotice = fPage.locator('.notices .notice.bad').last();
    await missingNotice.waitFor({ state: 'visible', timeout: 15000 });
    const missingText = (await missingNotice.innerText()).trim();
    ok(missingText.includes('缺少模组') && expectedIds.every((id) => missingText.includes(id)),
      `M10-07 裸包在未安装依赖的新库被拒并写明缺两个模组（${missingText.split('\n')[0]}）`);
    await dismissAll(fPage);
    await button(fPage, '模组').click();
    await fPage.locator('main .section').first().waitFor();
    for (const mod of expectedOrder) {
      const file = join(OUT, `evid-meta-${mod.manifest.id}.shinobimod`);
      writeFileSync(file, JSON.stringify(mod));
      await fPage.locator('input[type=file][accept*=".shinobimod"]').setInputFiles({ name: `${mod.manifest.id}.shinobimod`, mimeType: 'application/json', buffer: readFileSync(file) });
      await fPage.getByText(`已安装「${mod.manifest.title}」。`).waitFor({ timeout: 15000 }).catch(() => undefined);
      await fPage.locator('details.block').filter({ hasText: mod.manifest.title }).waitFor({ timeout: 15000 });
    }
    ok(await fPage.locator('details.block').count() === 2, 'M10-07 新库从导出包安装两个依赖模组');
    await button(fPage, '返回').click();
    await fPage.locator('.menu').waitFor();
    await fPage.getByText('还没有世界').waitFor();
    await dismissAll(fPage);
    await fPage.locator('input[type=file][accept*=".shinobi"]').setInputFiles(bareExport.file);
    await fPage.locator('.shell').waitFor({ timeout: 120000 });
    await nav(fPage, '存档');
    const embedFresh = fPage.getByRole('checkbox', { name: /附带所用模组/ });
    ok(await embedFresh.isChecked(), 'M10-07 裸包导入后导出默认仍勾选附带所用模组');
    await embedFresh.uncheck();
    const bareRe = await exportWorld(fPage, 'meta-fresh-rebare');
    const bareReBytes = readFileSync(bareRe.file);
    const bareReBody = bareRe.json;
    const bareReA3 = await a3Issues(bareReBody, expectedOrder);
    const bareReDecoded = await decodeCheck(bareReBytes, installedMap);
    ok(bareReBody.mods.length === 2 && bareReBody.mods.every((entry) => entry.package === null)
      && isDeepStrictEqual(bareReBody.world.mods, expectedRefs) && bareReBody.name === '元数据世界甲' && bareReBody.branchName === '元数据支线'
      && bareReA3.length === 0 && bareReDecoded.error === null && bareReDecoded.portable !== null
      && isDeepStrictEqual(bareReDecoded.portable.world, sourceBody.world) && isDeepStrictEqual(bareReDecoded.portable.events, sourceBody.events),
    `M10-07 裸包安装依赖后再导出须重新取消嵌入：逐项 package 为 null，世界与历史与源包 A3 一致${bareReA3.length > 0 ? `：${bareReA3.join('；')}` : ''}${bareReDecoded.error !== null ? `；decodeWorld：${bareReDecoded.error}` : ''}`);
    ok(await fPage.locator('.shell').isVisible(), 'M10-07 裸包安装依赖后可打开世界');

    // 非空库再次导入：新增独立时间线，旧键及记录不变；不要求新键与时间戳等于源。
    await nav(ePage, '存档');
    await button(ePage, '回到主菜单').click();
    await ePage.locator('.menu').waitFor();
    await ePage.locator('.menu .block').first().waitFor({ timeout: 20000 });
    const beforeDump = await readIdbDump(ePage);
    const beforeSecond = await readIdbSummary(ePage);
    const oldTimeline = beforeSecond.timelines[0];
    const oldBranch = beforeSecond.branches[0];
    const oldRevision = oldBranch.revision;
    await dismissAll(ePage);
    await ePage.locator('input[type=file][accept*=".shinobi"]').setInputFiles(sourceExport.file);
    await ePage.locator('.shell').waitFor({ timeout: 120000 });
    const afterDump = await readIdbDump(ePage);
    const afterSecond = await readIdbSummary(ePage);
    const oldRecordKeys = (name) => Object.keys(beforeDump[name]);
    const unchanged = ['timelines', 'branches', 'points', 'mods', 'chunks'].every((name) => {
      const keys = oldRecordKeys(name);
      return keys.every((key) => afterDump[name][key] === beforeDump[name][key]);
    });
    ok(afterSecond.timelines.length === 2 && afterSecond.branches.length === 2 && unchanged,
      'M10-07 非空库新增 1 条时间线，旧时间线、分支、存档点、模组与历史分块键和记录逐项不变');
    const newBranch = afterSecond.branches.find((branch) => branch.key !== oldBranch.key);
    const newTimeline = newBranch === undefined ? undefined : afterSecond.timelines.find((timeline) => timeline.key === newBranch.timeline);
    ok(newBranch !== undefined && newTimeline !== undefined
      && newBranch.key !== oldBranch.key && newBranch.timeline !== oldTimeline.key
      && newBranch.key !== sourceBranch.key && newBranch.timeline !== sourceBranch.timeline
      && newTimeline.name === '元数据世界甲' && newBranch.name === '元数据支线'
      && newBranch.hash === sourceBody.hash && isDeepStrictEqual(newBranch.world, sourceBody.world)
      && isDeepStrictEqual(newBranch.mods, expectedKeys) && typeof newBranch.created === 'number' && typeof newTimeline.created === 'number',
    `M10-07 非空库新增独立时间线与分支键（旧 ${oldBranch.key} → 新 ${newBranch?.key}），世界与模组键取自源包，不要求键或时间戳等于源`);
    const logAfterSecond = await readWorkerLog(ePage);
    const secondEntries = logAfterSecond === null ? [] : logAfterSecond.entries.filter((entry) => entry.method === 'importWorld' && entry.opened !== undefined);
    const secondEntry = secondEntries.at(-1);
    const oldAfter = afterSecond.branches.find((branch) => branch.key === oldBranch.key);
    ok(secondEntries.length === 2 && secondEntry !== undefined && secondEntry.thread === importEntry?.thread
      && secondEntry.requestId > importEntry?.requestId
      && secondEntry.requestBytes?.sha256 === sha256Hex(sourceBytes)
      && secondEntry.opened.branch.key === newBranch?.key && secondEntry.opened.branch.timeline === newTimeline?.key
      && secondEntry.opened.world.revision === newBranch?.revision
      && isDeepStrictEqual(secondEntry.opened.world, sourceBody.world) && isDeepStrictEqual(secondEntry.opened.events, sourceBody.events)
      && oldAfter?.revision === oldRevision,
    `M10-07 第二次 importWorld 与回包关联：线程 ${secondEntry?.thread}、请求号 ${secondEntry?.requestId}、方法 importWorld、参数 ${secondEntry?.requestBytes?.length} 字节、分支键 ${oldBranch.key} → ${newBranch?.key}、revision ${oldRevision} → ${newBranch?.revision}（旧分支 revision 不变）`);
    await source.context.close();
    await empty.context.close();
    await fresh.context.close();
  }

  ok(pageErrors.length === 0, `M10-08 全程没有页面错误或控制台错误${pageErrors.length > 0 ? `：${pageErrors.slice(0, 3).join('；')}` : ''}`);
  await context.close();
} catch (error) {
  crashed = true;
  console.error(`失败：流程中断：${error instanceof Error ? error.message : String(error)}`);
} finally {
  if (browser !== null) await browser.close().catch(() => undefined);
  if (server !== null) server.kill();
}

const failed = failures.length + (crashed ? 1 : 0);
console.log(`\n断言 ${checks} 条，通过 ${checks - failures.length} 条，失败 ${failed} 条。`);
if (failed > 0) process.exit(1);
