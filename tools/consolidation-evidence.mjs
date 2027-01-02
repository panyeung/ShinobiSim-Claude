// 合仓 E1 重写基线真实浏览器验收证据：node tools/consolidation-evidence.mjs [--only B01,B08] [--out 目录]。需先 npm run build。
// B08 开发/负例开关（默认关闭，不参与正式证据，正式跑法与 R5 口径一致）：
//   --b08-delay-points=<ms>  把后台线程读取 points 的只读 getAll 结果延迟 ms 再落，用于确定性复现旧 B08 断言的假阴性；
//   --b08-negative=<case>    在 B08 注入 missing（删掉身份点）／wrong-branch（把身份点改到别的分支）／read-fail（points 读取报错），三臂必须让 B08 变红。
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { chromium } from 'playwright-core';
import { tsImport } from 'tsx/esm/api';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ARGS = process.argv.slice(2);
const argValue = (flag) => {
  const index = ARGS.indexOf(flag);
  return index >= 0 && index + 1 < ARGS.length ? ARGS[index + 1] : null;
};
const ONLY = argValue('--only');
const ORDER = ['B01', 'B08', 'B11', 'B16', 'B18', 'B20', 'B21', 'B25', 'B26'];
const TITLES = {
  B01: '新建生涯与天下，选定开局', B08: '保存、刷新、继续、导出、新 profile 导入', B11: '授权与撤销',
  B16: '历史起点新建、中途取消、再完成', B18: 'Legends 六类只读入口', B20: '缺模组导入、装包重试',
  B21: '单引擎页面与旁观、越权', B25: '两标签页锁、旧写入拦截、worker 崩溃、懒块加载失败', B26: '导出上限、超限失败、拒收与零写入',
};
const MODES = {
  B01: 'natural', B08: 'natural', B11: 'natural + staged（越权拒绝夹具）', B16: 'natural', B18: 'natural',
  B20: 'staged（合成夹具：自带剧本包世界未内嵌导出）', B21: 'natural', B25: 'fault-injection', B26: 'staged（合成超大档与拒收文件）',
};
const selected = ONLY === null ? [...ORDER] : [...new Set(ONLY.split(',').map((item) => item.trim().toUpperCase()).filter(Boolean))];
if (selected.length === 0 || selected.some((id) => !ORDER.includes(id))) {
  console.error(`未知的验收项：${ONLY}。可用：${ORDER.join(',')}`);
  process.exit(2);
}
const argPrefixed = (prefix) => {
  const hit = ARGS.find((item) => item.startsWith(prefix));
  return hit === undefined ? null : hit.slice(prefix.length);
};
// 仅供 B08 的开发/负例开关（默认关闭），不参与正式证据。
const B08_DELAY_POINTS = (() => {
  const raw = argPrefixed('--b08-delay-points=');
  if (raw === null) return 0;
  if (!/^\d+$/.test(raw)) {
    console.error(`--b08-delay-points 需要非负整数毫秒：${raw}`);
    process.exit(2);
  }
  return Number(raw);
})();
const B08_NEGATIVE = (() => {
  const raw = argPrefixed('--b08-negative=');
  if (raw === null) return null;
  if (!['missing', 'wrong-branch', 'read-fail'].includes(raw)) {
    console.error(`--b08-negative 只能是 missing、wrong-branch 或 read-fail：${raw}`);
    process.exit(2);
  }
  return raw;
})();
const today = (() => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
})();
const outArg = argValue('--out');
const OUT = outArg !== null
  ? resolve(ROOT, outArg)
  : ONLY === null ? join(ROOT, 'artifacts', `consolidation-playtest-${today}`) : join(ROOT, '.tmp', `consolidation-evidence-${today}-only`);
mkdirSync(OUT, { recursive: true });
const OUT_REL = relative(ROOT, OUT);
const BROWSER_LABEL = process.env.CHROMIUM_PATH ? 'Chrome for Testing（路径由运行环境提供）' : 'playwright chromium';
const PORT = Number(process.env.EVIDENCE_PORT ?? 4183);
const BASE_URL = `http://localhost:${PORT}/`;
const LOG_LINES = [];
const log = (text = '') => { LOG_LINES.push(text); console.log(text); };
const flushLog = () => writeFileSync(join(OUT, 'run.log'), `${LOG_LINES.join('\n')}\n`);

// 与 src/engine/util.ts 的 canonical / hashOf 同一写法：键按码元序排列的 JSON 取 sha256。
const canonical = (value) => {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number') return String(Object.is(value, -0) ? 0 : value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  const record = value;
  return `{${Object.keys(record).sort().map((key) => `${JSON.stringify(key)}:${canonical(record[key])}`).join(',')}}`;
};
const hashOf = (value) => createHash('sha256').update(canonical(value), 'utf8').digest('hex');
const readConstant = (file, pattern, label) => {
  const found = readFileSync(join(ROOT, file), 'utf8').match(pattern);
  if (found === null) throw new Error(`读不到 ${label}`);
  return found;
};
const ENGINE_VERSION = readConstant('src/engine/types.ts', /export const ENGINE_VERSION = '([^']+)'/, 'ENGINE_VERSION')[1];
const MAX_FILE_SRC = readConstant('src/store/portable.ts', /export const MAX_FILE = ([^;]+);/, 'MAX_FILE')[1];
const MAX_TEXT_SRC = readConstant('src/store/portable.ts', /export const MAX_TEXT = ([^;]+);/, 'MAX_TEXT')[1];
const evalSize = (expr) => {
  const parts = expr.split('*').map((item) => item.trim());
  if (!parts.every((item) => /^\d+$/.test(item))) throw new Error(`上限不是纯数字乘积：${expr}`);
  return parts.reduce((total, item) => total * Number(item), 1);
};
const MAX_FILE = evalSize(MAX_FILE_SRC);
const MAX_TEXT = evalSize(MAX_TEXT_SRC);
const decodeFile = (bytes) => JSON.parse(gunzipSync(bytes).toString('utf8'));
const gzipJson = (text) => gzipSync(Buffer.from(text, 'utf8'));

const WORKER_RE = /\/assets\/worker-[^/]+\.js/;
const EDITOR_RE = /\/assets\/editor-[^/]+\.js/;

const PAGE_NAMES = {
  home: '近况', map: '地图', people: '人物', skills: '修行', projects: '项目', contracts: '合约', combat: '交锋', family: '家族',
  nations: '天下', ranks: '榜单', mystery: '秘境', intel: '情报', chronicle: '编年史', lore: '风物志', saves: '存档', settings: '设置',
};
const NAV_GROUPS = {
  近况: ['home'], 自己: ['skills', 'projects', 'contracts', 'combat', 'family'], 世界: ['map', 'nations', 'mystery', 'intel'],
  人物: ['people', 'ranks'], 记载: ['chronicle', 'lore'], 系统: ['saves', 'settings'],
};
const START_MONTH_TEXT = (month) => `${Math.floor(month / 12) + 1} 年 ${(month % 12) + 1} 月`;
const monthIndexOf = (text) => {
  const found = text.match(/(\d+)\s*年\s*(\d+)\s*月/);
  return found === null ? null : (Number(found[1]) - 1) * 12 + (Number(found[2]) - 1);
};

// M10-02 独立引擎对照：同输入 createWorld 与同选人 execute(selectStart)，按 A3 校验；只跑无模组基础内容。
const { createContent } = await tsImport(join(ROOT, 'src/engine/registry.ts'), import.meta.url);
const { createWorld } = await tsImport(join(ROOT, 'src/engine/worldgen.ts'), import.meta.url);
const { execute } = await tsImport(join(ROOT, 'src/engine/commands.ts'), import.meta.url);
const { verify } = await tsImport(join(ROOT, 'src/store/portable.ts'), import.meta.url);
const DIRECT_CONTENT = createContent();
if (DIRECT_CONTENT.mods.length !== 0) throw new Error('独立引擎对照只跑无模组基础内容');

// 截获真实 worker 请求与回包（create/command），供 M10-02 取这次浏览器回包。
async function captureWorkerMessages(page) {
  await page.addInitScript(() => {
    const NativeWorker = window.Worker;
    window.__evWorker = { requests: [], replies: [] };
    window.Worker = class extends NativeWorker {
      constructor(...args) {
        super(...args);
        const post = this.postMessage.bind(this);
        this.postMessage = (message, ...rest) => {
          if (message !== null && typeof message === 'object' && typeof message.method === 'string') {
            window.__evWorker.requests.push({ id: message.id, method: message.method, args: message.args });
          }
          return post(message, ...rest);
        };
        this.addEventListener('message', (event) => {
          const data = event.data;
          if (data !== null && typeof data === 'object' && typeof data.id === 'number' && !('progress' in data)) {
            window.__evWorker.replies.push(data);
          }
        });
      }
    };
  });
}

const readWorkerExchange = (page) => page.evaluate(() => {
  const { requests, replies } = window.__evWorker;
  const byId = new Map(replies.map((reply) => [reply.id, reply]));
  const create = requests.filter((request) => request.method === 'create').at(-1) ?? null;
  const select = requests.filter((request) => request.method === 'command' && request.args?.[0]?.type === 'selectStart').at(-1) ?? null;
  const pick = (request) => (request === null ? null : { request, reply: byId.get(request.id) ?? null });
  return { create: pick(create), select: pick(select) };
});

const inViewport = (box, view) => box !== null && box !== undefined && view !== null
  && box.x >= 0 && box.y >= 0 && box.x + 1 <= view.width && box.y + 1 <= view.height;

async function startServer() {
  if (process.env.EVIDENCE_URL !== undefined) return null;
  if (!existsSync(join(ROOT, 'dist', 'index.html'))) throw new Error('没有 dist：请先 npm run build');
  const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: 'pipe' });
  const ready = await new Promise((resolveReady, reject) => {
    const timer = setTimeout(() => reject(new Error('预览服务 20 秒内没有启动')), 20000);
    server.stdout.on('data', (data) => {
      if (String(data).includes(String(PORT))) { clearTimeout(timer); resolveReady(true); }
    });
    server.on('exit', (code) => { clearTimeout(timer); reject(new Error(`预览服务退出：${code}`)); });
  });
  await ready;
  return server;
}

const server = await startServer();
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const itemResults = new Map();

const button = (page, name, exact = true) => page.getByRole('button', { name, exact });
const nowText = (page) => page.locator('.when strong').innerText();

async function nav(page, pageId) {
  const group = Object.keys(NAV_GROUPS).find((key) => NAV_GROUPS[key].includes(pageId));
  if (group === undefined) throw new Error(`没有导航分组：${pageId}`);
  await page.locator('.rail').getByRole('button', { name: group, exact: true }).click();
  if (NAV_GROUPS[group].length > 1) {
    await page.locator('main .page-tabs').getByRole('button', { name: new RegExp(`^${PAGE_NAMES[pageId]}`) }).click();
  }
  await page.waitForFunction((name) => document.querySelector('main.page > h1')?.textContent === name, PAGE_NAMES[pageId], { timeout: 20000 });
}

async function waitToast(page, pattern, timeout = 20000) {
  const item = page.locator('.notices .notice').filter({ hasText: pattern }).last();
  await item.waitFor({ state: 'visible', timeout });
  return (await item.locator('span').first().innerText()).trim();
}

async function dismissNotices(page) {
  const buttons = await page.locator('.notices .notice button').all();
  for (const entry of buttons) await entry.click().catch(() => undefined);
}

async function waitMonthChange(page, before, timeout = 40000) {
  await page.waitForFunction((previous) => {
    const text = document.querySelector('.when strong')?.textContent?.trim();
    return text !== undefined && text !== previous && document.querySelector('.busy') === null;
  }, before, { timeout });
  return nowText(page);
}

async function waitMonth(page, expected, timeout = 40000) {
  await page.waitForFunction((target) => document.querySelector('.when strong')?.textContent?.trim() === target && document.querySelector('.busy') === null, expected, { timeout });
}

function field(page, label) {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return page.locator('label.field').filter({ has: page.locator('span', { hasText: new RegExp(`^${escaped}$`) }) });
}

async function pickSelect(page, label, prefix) {
  const select = field(page, label).locator('select').first();
  await select.waitFor({ state: 'visible' });
  const value = await select.evaluate((element, wanted) => {
    const options = [...element.options];
    const hit = options.find((option) => option.textContent.trim().startsWith(wanted));
    return hit === undefined ? null : hit.value;
  }, prefix);
  if (value === null) throw new Error(`下拉「${label}」找不到以「${prefix}」开头的选项`);
  await select.selectOption(value);
  return select.evaluate((element) => element.options[element.selectedIndex]?.textContent?.trim() ?? '');
}

async function pickLabel(page, label, prefix) {
  const select = field(page, label).locator('select').first();
  await select.waitFor({ state: 'visible' });
  const labels = await select.locator('option').allTextContents();
  const hit = labels.map((text) => text.trim()).find((text) => text.startsWith(prefix));
  if (hit === undefined) throw new Error(`下拉「${label}」找不到以「${prefix}」开头的选项：${labels.join('|')}`);
  await select.selectOption({ label: hit });
  return hit;
}

async function fillNumber(page, label, value) {
  const input = field(page, label).locator('input').first();
  await input.waitFor({ state: 'visible' });
  await input.click();
  await input.fill(String(value));
  await input.blur();
  const shown = Number(await input.inputValue());
  if (!Number.isFinite(shown)) throw new Error(`数字框「${label}」没有填成数字：${await input.inputValue()}`);
  return shown;
}

async function goMenu(page) {
  await nav(page, 'saves');
  await button(page, '回到主菜单').click();
  await page.locator('.menu').waitFor();
}

async function openStartWay(page, name) {
  const header = page.locator('.way h2 button').filter({ hasText: name });
  if (!(await header.evaluate((element) => element.getAttribute('aria-expanded') === 'true'))) await header.click();
}

async function exportWorld(page) {
  await nav(page, 'saves');
  await page.locator('#share').waitFor();
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 120000 }),
    page.locator('#share').getByRole('button', { name: '导出世界文件', exact: true }).click(),
  ]);
  const path = await download.path();
  return { bytes: readFileSync(path), filename: download.suggestedFilename() };
}

async function importWorldInput(page, file) {
  await page.locator('input[type=file][accept*=".shinobi"]').setInputFiles({ name: file.name, mimeType: 'application/gzip', buffer: file.buffer });
}

async function newWorldForm(page, options) {
  await button(page, '开始新的世界').click();
  await page.getByLabel('世界的名字（可不填）').fill(options.name);
  await page.getByRole('textbox', { name: '种子' }).fill(options.seed);
  if (options.startLabel !== undefined) await field(page, '从何时开始').locator('select').selectOption({ label: options.startLabel });
  if (options.scalePrefix !== undefined) await pickSelect(page, '世界规模', options.scalePrefix);
  if (options.birthPrefix !== undefined) await pickSelect(page, '出生国', options.birthPrefix);
  for (const pack of options.packs ?? []) await page.getByRole('checkbox', { name: new RegExp(pack) }).check();
  if (options.scenarioLabel !== undefined) await pickLabel(page, '剧本', options.scenarioLabel);
}

async function waitShell(page, timeout = 60000) {
  await page.locator('.shell').waitFor({ state: 'visible', timeout });
}

async function waitStart(page, timeout = 90000) {
  await page.locator('.start').waitFor({ state: 'visible', timeout });
}

function parseDownloadJson(bytes) {
  const body = decodeFile(bytes);
  return body;
}

async function readIdb(page) {
  return page.evaluate(async () => {
    const open = () => new Promise((resolveOpen, rejectOpen) => {
      const request = indexedDB.open('shinobi-chronicles-rebuild');
      request.onsuccess = () => resolveOpen(request.result);
      request.onerror = () => rejectOpen(request.error);
    });
    const db = await open();
    try {
      const stores = ['timelines', 'branches', 'points', 'mods', 'chunks'];
      const tx = db.transaction(stores, 'readonly');
      const all = (name) => new Promise((resolveAll, rejectAll) => {
        const request = tx.objectStore(name).getAll();
        request.onsuccess = () => resolveAll(request.result);
        request.onerror = () => rejectAll(request.error);
      });
      const count = (name) => new Promise((resolveCount, rejectCount) => {
        const request = tx.objectStore(name).count();
        request.onsuccess = () => resolveCount(request.result);
        request.onerror = () => rejectCount(request.error);
      });
      const [timelines, branches, points, mods, chunks] = await Promise.all([all('timelines'), all('branches'), all('points'), all('mods'), count('chunks')]);
      return {
        timelines: timelines.map((entry) => ({ key: entry.key, name: entry.name })),
        branches: branches.map((entry) => ({
          key: entry.key, timeline: entry.timeline, name: entry.name, hash: entry.hash, events: entry.events, updated: entry.updated,
          month: entry.world?.month, revision: entry.world?.revision, startMonth: entry.world?.startMonth, nextEvent: entry.world?.nextEvent,
          playerChosen: entry.world?.player?.chosen, playerId: entry.world?.player?.id, mods: entry.mods,
          delegations: entry.world?.delegations ?? [],
        })),
        points: points.map((entry) => ({ key: entry.key, branch: entry.branch, kind: entry.kind, name: entry.name, month: entry.month, events: entry.events, hash: entry.hash })),
        mods: mods.map((entry) => ({ key: entry.key, title: entry.mod?.manifest?.title })),
        chunkCount: chunks,
      };
    } finally {
      db.close();
    }
  });
}

async function bumpBranchUpdated(page, key, delta) {
  return page.evaluate(async ({ branchKey, amount }) => {
    const db = await new Promise((resolveOpen, rejectOpen) => {
      const request = indexedDB.open('shinobi-chronicles-rebuild');
      request.onsuccess = () => resolveOpen(request.result);
      request.onerror = () => rejectOpen(request.error);
    });
    try {
      return await new Promise((resolveDone, rejectDone) => {
        const tx = db.transaction('branches', 'readwrite');
        const store = tx.objectStore('branches');
        const get = store.get(branchKey);
        let next = null;
        get.onsuccess = () => {
          const record = get.result;
          if (record === undefined) { rejectDone(new Error('找不到分支记录')); return; }
          next = record.updated + amount;
          store.put({ ...record, updated: next });
        };
        get.onerror = () => rejectDone(get.error);
        tx.oncomplete = () => resolveDone(next);
        tx.onabort = () => rejectDone(tx.error);
      });
    } finally {
      db.close();
    }
  }, { branchKey: key, amount: delta });
}

async function setView(page, view) {
  await nav(page, 'intel');
  const label = view === 'all' ? '全知' : '角色所知';
  await page.locator('[role="group"][aria-label="视角"]').getByRole('button', { name: label, exact: true }).click();
  await page.waitForFunction((all) => {
    const header = document.querySelector('.when span')?.textContent ?? '';
    return all ? header.includes('全知视角') : !header.includes('全知视角');
  }, view === 'all');
  await dismissNotices(page);
}

async function explainText(page, title) {
  const toggle = page.locator(`button.explain[aria-label="${title}说明"]`);
  await toggle.click();
  const panel = page.locator('.explanation').last();
  await panel.waitFor({ state: 'visible' });
  const text = (await panel.innerText()).trim();
  await toggle.click();
  return text;
}

async function advanceOne(page) {
  const before = await nowText(page);
  await button(page, '过一个月').click();
  const after = await waitMonthChange(page, before);
  return after;
}

async function advanceViaPopover(page, months) {
  const before = await nowText(page);
  await button(page, '更久').click();
  await fillNumber(page, '月数', months);
  await button(page, `推进 ${months} 个月`).click();
  const after = await waitMonthChange(page, before, 120000);
  return after;
}

async function advanceToMonth(page, target) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const text = await nowText(page);
    const index = monthIndexOf(text);
    if (index === target) return text;
    if (index === null || index > target) throw new Error(`月份越过目标：当前 ${text}，目标 ${target}`);
    await advanceOne(page);
  }
  throw new Error(`推进到第 ${target} 月没有完成`);
}

function initItem(id) {
  return {
    id, title: TITLES[id], mode: MODES[id], verdict: 'FAIL', assertions: [], failed: null, screenshots: [],
    metrics: {}, notes: [], unverified: [], pageErrors: [], consoleErrors: [], frames: [],
  };
}

async function runItem(id, driver) {
  const item = initItem(id);
  const pages = [];
  const ctx = {
    browser, item, outDir: OUT,
    watch: (page) => {
      page.setDefaultTimeout(20000);
      page.on('pageerror', (error) => { item.pageErrors.push(String(error)); });
      page.on('console', (message) => { if (message.type() === 'error') item.consoleErrors.push(message.text()); });
      return page;
    },
    unverified: (text) => { item.unverified.push(text); },
    ok: (condition, text) => {
      const passed = Boolean(condition);
      item.assertions.push({ text, ok: passed });
      if (!passed) throw new Error(text);
      log(`  通过：${text}`);
    },
    note: (text) => { item.notes.push(text); log(`  记录：${text}`); },
    metric: (key, value) => {
      item.metrics[key] = value;
      log(`  实测：${key} = ${typeof value === 'string' ? value : JSON.stringify(value)}`);
    },
    page: async (options = {}) => {
      const context = await browser.newContext({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: 1, locale: 'zh-CN', acceptDownloads: true, ...options });
      const page = await context.newPage();
      page.setDefaultTimeout(20000);
      page.on('pageerror', (error) => { item.pageErrors.push(String(error)); });
      page.on('console', (message) => { if (message.type() === 'error') item.consoleErrors.push(message.text()); });
      pages.push(page);
      return page;
    },
    shot: async (page, name) => {
      const file = `${id}-${String(item.screenshots.length + 1).padStart(2, '0')}-${name}.png`;
      const path = join(OUT, file);
      await page.screenshot({ path });
      item.screenshots.push(file);
      log(`  截图：${file}`);
      return file;
    },
  };
  log(`\n=== ${id} ${item.title}（方式：${item.mode}）===`);
  try {
    await driver(ctx);
    item.verdict = 'PASS';
    log(`  ${id} 判定：PASS（${item.assertions.length} 条断言）`);
  } catch (error) {
    item.failed = error instanceof Error ? error.message : String(error);
    item.verdict = 'FAIL';
    log(`  ${id} 判定：FAIL：${item.failed}`);
    const last = pages.at(-1);
    if (last !== undefined && !last.isClosed()) {
      try {
        const file = `${id}-99-fail.png`;
        await last.screenshot({ path: join(OUT, file) });
        item.screenshots.push(file);
        log(`  失败截图：${file}`);
      } catch { /* 页面已经关闭时忽略 */ }
    }
  }
  itemResults.set(id, item);
  for (const page of pages) await page.context().close().catch(() => undefined);
  return item;
}

// ==== 各项驱动 ====
const ITEMS = {};

ITEMS.B01 = async (ctx) => {
  const page = await ctx.page();
  await page.goto(BASE_URL);
  await page.getByText('还没有世界').waitFor();
  await newWorldForm(page, { name: 'B01世界', seed: 'b01-seed', startLabel: '五年之后', scalePrefix: '小：', birthPrefix: '风见之国', packs: ['四方岁时'] });
  const opening = (await page.locator('.opening-summary [role=status]').innerText()).trim();
  ctx.metric('createPageSummary', opening);
  ctx.ok(opening.includes('6 年 1 月') && opening.includes('小规模世界') && opening.includes('创建后选择主角'), '创建页回显起始月、规模与「创建后选择主角」');
  const newText = await page.locator('main').innerText();
  ctx.ok(!newText.includes(ENGINE_VERSION) && !newText.includes('引擎'), '创建页没有引擎代号或引擎选择器');
  const labels = await page.locator('main label > span:first-child').allInnerTexts();
  ctx.ok(!labels.some((text) => /引擎|职业/.test(text)), '创建页没有引擎选择器与初始职业下拉');
  await ctx.shot(page, 'new-form');
  await button(page, '创建世界').click();
  await waitStart(page);
  ctx.ok(await page.locator('.advance').count() === 0 && await page.locator('.rail').count() === 0, '选人屏 (choosingStart) 不给推进与换页（D146）');
  ctx.ok(await page.locator('.way').count() === 5, '选人屏列出五种开局方式');
  const startText = await page.locator('main').innerText();
  ctx.ok(!startText.includes(ENGINE_VERSION), '选人屏没有引擎代号');
  const startLabels = await page.locator('main label > span:first-child').allInnerTexts();
  ctx.ok(!startLabels.some((text) => /引擎|职业/.test(text)), '选人屏没有引擎选择器与初始职业下拉');
  await ctx.shot(page, 'start-screen');
  await openStartWay(page, '平衡自定');
  const clanSelect = field(page, '家族').locator('select');
  const clanLabel = await clanSelect.locator('option').nth(0).innerText();
  const bloodSelect = field(page, '血脉').locator('select');
  const bloodLabels = await bloodSelect.locator('option').allInnerTexts();
  const bloodLabel = bloodLabels.find((text) => text.trim() !== '无');
  await field(page, '姓名').locator('input').fill('B01测试者');
  await pickLabel(page, '家族', clanLabel.trim());
  await pickLabel(page, '血脉', bloodLabel);
  await fillNumber(page, '年龄（月）', 300);
  const talentHeader = page.locator('main details.fold > summary').filter({ hasText: '天赋（不改就都是 B）' });
  if (!(await talentHeader.evaluate((element) => element.parentElement.open))) await talentHeader.click();
  await pickLabel(page, '忍术天赋', 'A');
  await pickLabel(page, '体术天赋', 'A');
  const skillHeader = page.locator('main details.fold > summary').filter({ hasText: '技能经验（不填就是零）' });
  if (!(await skillHeader.evaluate((element) => element.parentElement.open))) await skillHeader.click();
  await fillNumber(page, '忍术经验', 100);
  await fillNumber(page, '体术经验', 100);
  const pointsText = await page.locator('p.points').innerText();
  ctx.metric('creationPoints', pointsText.trim());
  ctx.ok(!pointsText.includes('超过'), '自定点数在限额内');
  await button(page, '创造此人').click();
  await waitShell(page);
  ctx.ok(await page.locator('.rail').isVisible(), '选定开局方式后进入游戏主界面');
  await button(page, '详细资料').click();
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  const dialogText = await dialog.innerText();
  ctx.ok(dialogText.includes('B01测试者'), '人物页显示所选姓名');
  ctx.ok(dialogText.includes(clanLabel.trim()), '人物页显示所选家族');
  ctx.ok(dialogText.includes(bloodLabel.trim()), '人物页显示所选血脉');
  ctx.ok(dialogText.includes('25 岁'), '人物页显示所选年龄（300 月 = 25 岁）');
  ctx.ok(/忍术[\s\S]*?A/.test(dialogText) && /体术[\s\S]*?A/.test(dialogText), '人物页显示所选天赋（忍术 A、体术 A）');
  ctx.ok(dialogText.includes('能力') && dialogText.includes('技能') && dialogText.includes('境界'), '人物页显示技能与境界');
  await ctx.shot(page, 'person-sheet');
  await dialog.getByRole('button', { name: '关闭', exact: true }).click();
  const { bytes } = await exportWorld(page);
  const body = parseDownloadJson(bytes);
  const world = body.world;
  const player = world.people[world.player.id];
  ctx.metric('exportBytes', bytes.length);
  ctx.metric('worldEngine', world.engine);
  ctx.metric('playerName', player.name);
  ctx.metric('startMonth', world.startMonth);
  ctx.metric('scale', world.scale);
  ctx.metric('playerNation', player.nation);
  ctx.metric('worldMods', world.mods);
  ctx.ok(world.engine === ENGINE_VERSION, `world.engine === ENGINE_VERSION（${ENGINE_VERSION}）`);
  ctx.ok(world.player.chosen === true && player.name === 'B01测试者', 'world.player.chosen === true 且为所选人物');
  ctx.ok(world.startMonth === 60 && world.month === 60, '所选起始月落到 world.startMonth 与 world.month（60）');
  ctx.ok(world.scale === 'small', '所选规模落到 world.scale（small）');
  ctx.ok(player.clan !== null && player.bloodline !== null, '所选家族与血脉落到人物');
  ctx.ok(world.month - player.born === 300, '所选年龄落到人物（300 月）');
  ctx.ok(player.talent.ninjutsu === 4 && player.talent.taijutsu === 4, '所选天赋落到人物（A = 4）');
  ctx.ok(player.skills.ninjutsu >= 100 && player.skills.taijutsu >= 100, '所选技能经验落到人物');
  const birthNation = world.nations.find((item) => item.members.includes('s1'));
  ctx.ok(birthNation !== undefined && player.nation === birthNation.id, '所选出生国落到主角国籍');
  ctx.ok(world.mods.some((item) => item.id === 'mod-far-seasons'), '所选模组落到 world.mods');
  await ctx.shot(page, 'after-create');

  // 补充：剧本参数（自带剧本包）落到世界。
  await goMenu(page);
  await newWorldForm(page, { name: 'B01剧本', seed: 'b01-scenario', packs: ['赤沙的最后一口井'] });
  const scriptStartInput = field(page, '从何时开始').locator('input');
  const scriptStart = await scriptStartInput.inputValue();
  ctx.metric('scenarioStartLabel', scriptStart);
  ctx.ok(await scriptStartInput.getAttribute('readonly') !== null, '选剧本后「从何时开始」改为只读');
  const scenarioSelect = field(page, '剧本').locator('select');
  const scenarioSelected = await scenarioSelect.evaluate((element) => element.options[element.selectedIndex]?.textContent ?? '');
  ctx.metric('scenarioSelected', scenarioSelected);
  ctx.ok(scenarioSelected.includes('赤沙的最后一口井'), '剧本下拉选中自带剧本');
  const scenarioSummary = await page.locator('.opening-summary [role=status]').innerText();
  ctx.ok(scenarioSummary.includes('按剧本进入故事') && scenarioSummary.includes('6 年 1 月') && scenarioSummary.includes('赤沙的最后一口井'), '剧本开局摘要显示剧本、指定月份与按剧本进入故事');
  await ctx.shot(page, 'scenario-form');
  await button(page, '创建世界').click();
  await waitShell(page);
  const scenarioFile = parseDownloadJson((await exportWorld(page)).bytes);
  ctx.metric('scenarioWorld', { id: scenarioFile.world.scenario?.id ?? null, startMonth: scenarioFile.world.startMonth, mods: scenarioFile.world.mods.map((m) => m.id) });
  ctx.ok(scenarioFile.world.scenario !== null && scenarioFile.world.scenario.id.startsWith('mod-last-well'), '剧本落到 world.scenario');
  ctx.ok(scenarioFile.world.startMonth === 60, '剧本指定起始月落到 world.startMonth（60）');
  ctx.ok(scenarioFile.world.mods.some((item) => item.id === 'mod-last-well'), '剧本包落到 world.mods');

  // M10-02：普通开局与 60 月开局各取真实创建回包，按同输入、同选人修订对独立引擎与 A3。
  for (const [label, startLabel, expectedStart] of [['普通开局', '第一代', 0], ['60 月开局', '五年之后', 60]]) {
    const pageM = await ctx.page();
    await captureWorkerMessages(pageM);
    await pageM.goto(BASE_URL);
    await pageM.getByText('还没有世界').waitFor();
    await newWorldForm(pageM, { name: 'M10-02世界', seed: 'm10-02-seed', startLabel, scalePrefix: '小：', birthPrefix: '风见之国' });
    await button(pageM, '创建世界').click();
    await waitStart(pageM);
    const directButton = pageM.getByRole('button', { name: /^直接用/ });
    const presetText = (await directButton.innerText()).trim();
    await directButton.click();
    await waitShell(pageM);
    const exchange = await readWorkerExchange(pageM);
    ctx.ok(exchange.create !== null && exchange.create.reply !== null && !('error' in exchange.create.reply),
      `M10-02 ${label} 取到这次浏览器真实创建回包（${presetText}）`);
    const input = exchange.create.request.args[0];
    const createdReply = exchange.create.reply.result;
    const direct = createWorld(DIRECT_CONTENT, {
      seed: input.seed, start: input.start, scenario: input.scenario,
      ...(input.scale === undefined ? {} : { scale: input.scale }),
      ...(input.map === undefined ? {} : { map: input.map }),
      ...(input.birth === undefined ? {} : { birth: input.birth }),
    });
    if (direct === null) throw new Error('直接引擎 createWorld 返回空');
    ctx.ok(input.start === expectedStart && createdReply.world.startMonth === expectedStart && createdReply.world.month === expectedStart,
      `M10-02 ${label} 同输入创建回包：起始月 ${expectedStart} 落到回包 world.startMonth 与 world.month`);
    ctx.ok(canonical(createdReply.world) === canonical(direct.world) && canonical(createdReply.events) === canonical(direct.events),
      `M10-02 ${label} 创建回包世界与历史深等独立引擎 createWorld（同输入 seed=${input.seed} start=${input.start} scale=${input.scale ?? '默认'} birth=${input.birth ?? '随机'}，事件 ${createdReply.events.length} 条）`);
    ctx.ok(hashOf(createdReply.world) === hashOf(direct.world) && createdReply.world.revision === direct.world.revision
      && createdReply.world.engine === ENGINE_VERSION && createdReply.world.player.id === direct.world.player.id,
      `M10-02 ${label} 创建回包同修订：revision=${createdReply.world.revision}、引擎 ${createdReply.world.engine}、主角 id=${createdReply.world.player.id} 与独立引擎一致`);
    ctx.ok(createdReply.branch.events === createdReply.events.length && createdReply.events.length === createdReply.world.nextEvent
      && createdReply.events.every((event, index) => event.id === index)
      && createdReply.branch.summary.month === expectedStart && createdReply.branch.summary.player === createdReply.world.people[direct.world.player.id].name,
      `M10-02 ${label} 创建回包记录一致：branch.events=${createdReply.branch.events}、events.length===nextEvent（${createdReply.world.nextEvent}）、id 连续且主角为 ${createdReply.branch.summary.player}`);
    ctx.ok(exchange.select !== null && exchange.select.reply !== null && !('error' in exchange.select.reply),
      `M10-02 ${label} 取到这次浏览器真实选人回包（selectStart）`);
    const selectCommand = exchange.select.request.args[0];
    ctx.ok(selectCommand.person === direct.world.player.id,
      `M10-02 ${label} 同选人：浏览器 selectStart person=${selectCommand.person} 等于独立引擎预选主角`);
    const directSelected = execute(structuredClone(direct.world), DIRECT_CONTENT, { type: 'selectStart', person: selectCommand.person });
    if (!directSelected.ok) throw new Error(`独立引擎 selectStart 被拒：${directSelected.code}`);
    const selectedReply = exchange.select.reply.result;
    ctx.ok(canonical(selectedReply.world) === canonical(directSelected.world) && canonical(selectedReply.events) === canonical(directSelected.events)
      && selectedReply.world.revision === directSelected.world.revision,
      `M10-02 ${label} 选人同修订回包深等独立引擎 selectStart（revision ${selectedReply.world.revision}，选人事件 ${selectedReply.events.length} 条）`);
    const fullHistory = [...createdReply.events, ...selectedReply.events];
    ctx.ok(fullHistory.length === selectedReply.world.nextEvent && selectedReply.world.player.chosen === true
      && fullHistory.length === direct.events.length + directSelected.events.length,
      `M10-02 ${label} 选人后历史前缀一致（创建 ${createdReply.events.length} + 选人 ${selectedReply.events.length} = ${fullHistory.length} 条 === nextEvent，chosen=true）`);
    let verifyError = null;
    try { verify(selectedReply.world, fullHistory, []); } catch (error) { verifyError = error instanceof Error ? error.message : String(error); }
    ctx.ok(verifyError === null, `M10-02 ${label} 独立 verify() 通过（同版世界与完整历史）${verifyError === null ? '' : `：${verifyError}`}`);
    const exported = parseDownloadJson((await exportWorld(pageM)).bytes);
    ctx.ok(exported.format === 'shinobi-world' && exported.formatVersion === 1 && exported.engine === ENGINE_VERSION
      && exported.hash === hashOf(exported.world) && exported.hash === hashOf(directSelected.world)
      && canonical(exported.world) === canonical(directSelected.world) && canonical(exported.events) === canonical(fullHistory)
      && exported.events.length === exported.world.nextEvent && exported.events.every((event, index) => event.id === index),
      `M10-02 ${label} 选人后导出对独立引擎及 A3 全等（shinobi-world/1、engine ${exported.engine}、hash ${exported.hash.slice(0, 10)}、world/events 深等、事件 ${exported.events.length} 条且 id 连续）`);
    ctx.metric(`m10_02_${expectedStart}`, { start: input.start, events: exported.events.length, revision: selectedReply.world.revision, hash: exported.hash, preset: presetText, player: exported.world.people[exported.world.player.id].name });
    await pageM.context().close();
  }
};

// ==== B08 快照身份等待、观测与负例开关 ====
const B08_SNAPSHOT_NAME = 'B08快照';
const B08_ROW_TIMEOUT = 15000;

// IndexedDB 在后台线程里执行，page.addInitScript 不注入 worker（见 tools/consolidation-smoke-branches.mjs）。
// 因此把 getAll 的包装注入到实际运行存取的 worker；只拦 points 的只读事务，避免打断写事务。
const delayPointsReadInWorker = (worker, delay) => worker.evaluate((ms) => {
  const original = IDBObjectStore.prototype.getAll;
  IDBObjectStore.prototype.getAll = function patched(...args) {
    const request = original.apply(this, args);
    if (this.name !== 'points' || this.transaction.mode !== 'readonly') return request;
    let value;
    let failure = null;
    const wrapper = {
      onsuccess: null,
      onerror: null,
      get result() { return value; },
      get error() { return failure; },
    };
    request.onsuccess = () => {
      value = request.result;
      setTimeout(() => { if (wrapper.onsuccess !== null) wrapper.onsuccess.call(wrapper, { target: wrapper }); }, ms);
    };
    request.onerror = () => {
      failure = request.error;
      setTimeout(() => { if (wrapper.onerror !== null) wrapper.onerror.call(wrapper, { target: wrapper }); }, ms);
    };
    return wrapper;
  };
}, delay);

const failPointsReadInWorker = (worker) => worker.evaluate(() => {
  const original = IDBObjectStore.prototype.getAll;
  IDBObjectStore.prototype.getAll = function patched(...args) {
    if (this.name === 'points') throw new Error('B08 负例：读取 points 失败');
    return original.apply(this, args);
  };
});

const pageWorker = (page) => {
  const [worker] = page.workers();
  if (worker === undefined) throw new Error('找不到运行存取的后台线程');
  return worker;
};

// 负例 missing／wrong-branch：reload 前直接改页面里的真实 points 记录。
const mutateB08Point = (page, key, action, otherBranch) => page.evaluate(async ({ pointKey, mode, branchKey }) => {
  const db = await new Promise((resolveOpen, rejectOpen) => {
    const request = indexedDB.open('shinobi-chronicles-rebuild');
    request.onsuccess = () => resolveOpen(request.result);
    request.onerror = () => rejectOpen(request.error);
  });
  try {
    await new Promise((resolveDone, rejectDone) => {
      const tx = db.transaction('points', 'readwrite');
      const store = tx.objectStore('points');
      if (mode === 'delete') store.delete(pointKey);
      else {
        const get = store.get(pointKey);
        get.onsuccess = () => { store.put({ ...get.result, branch: branchKey }); };
        get.onerror = () => rejectDone(get.error);
      }
      tx.oncomplete = () => resolveDone(undefined);
      tx.onabort = () => rejectDone(tx.error);
    });
  } finally {
    db.close();
  }
}, { pointKey: key, mode: action, branchKey: otherBranch });

// 记录臂：在导航前装页内观察，抓 #snapshots 首次插入、首个 li、首个身份匹配行，并在容器插入当刻用旧判据采样一次。
const startB08Observer = (page, identity) => page.evaluate(({ name, month }) => {
  const state = { t0: performance.now(), containerMs: null, firstLiMs: null, firstRowMs: null, oldAssertionAtContainer: null, errorMs: null };
  const monthIndex = (text) => {
    const found = (text ?? '').match(/(\d+)\s*年\s*(\d+)\s*月/);
    return found === null ? null : (Number(found[1]) - 1) * 12 + (Number(found[2]) - 1);
  };
  const matches = (row) => {
    const strong = row.querySelector('strong');
    const small = row.querySelector('small');
    if (strong === null || small === null) return false;
    return (strong.textContent ?? '').trim() === name && monthIndex(small.textContent) === month;
  };
  const check = () => {
    const now = performance.now();
    const container = document.getElementById('snapshots');
    if (container !== null && state.containerMs === null) {
      state.containerMs = Math.round(now - state.t0);
      state.oldAssertionAtContainer = (container.innerText ?? '').includes('快照已保存') || container.querySelectorAll('li').length >= 1;
    }
    if (container !== null) {
      const rows = [...container.querySelectorAll('li')];
      if (state.firstLiMs === null && rows.length >= 1) state.firstLiMs = Math.round(now - state.t0);
      if (state.firstRowMs === null && rows.some(matches)) state.firstRowMs = Math.round(now - state.t0);
    }
    if (state.errorMs === null && document.getElementById('saves-error') !== null) state.errorMs = Math.round(now - state.t0);
  };
  const observer = new MutationObserver(check);
  observer.observe(document.body, { childList: true, subtree: true });
  const timer = setInterval(check, 10);
  window.__b08Observer = { stop: () => { observer.disconnect(); clearInterval(timer); return state; } };
  check();
}, { name: identity.name, month: identity.month });

const stopB08Observer = (page) => page.evaluate(() => window.__b08Observer?.stop() ?? null);

// 限时等待身份匹配行（固定 15000 ms）：<strong> 等于 identity.name、<small> 的 monthIndexOf 等于 identity.month、等待期间无 #saves-error。
const waitB08IdentityRow = async (page, identity, timeout = B08_ROW_TIMEOUT) => {
  await page.waitForFunction(({ name, month }) => {
    if (document.querySelector('#saves-error') !== null) return false;
    const monthIndex = (text) => {
      const found = (text ?? '').match(/(\d+)\s*年\s*(\d+)\s*月/);
      return found === null ? null : (Number(found[1]) - 1) * 12 + (Number(found[2]) - 1);
    };
    return [...document.querySelectorAll('#snapshots li')].some((row) => {
      const strong = row.querySelector('strong');
      const small = row.querySelector('small');
      if (strong === null || small === null) return false;
      return (strong.textContent ?? '').trim() === name && monthIndex(small.textContent) === month;
    });
  }, { name: identity.name, month: identity.month }, { timeout, polling: 'raf' });
};

const matchingB08RowTexts = (page, identity) => page.locator('#snapshots li').evaluateAll((rows, { name, month }) => {
  const monthIndex = (text) => {
    const found = (text ?? '').match(/(\d+)\s*年\s*(\d+)\s*月/);
    return found === null ? null : (Number(found[1]) - 1) * 12 + (Number(found[2]) - 1);
  };
  return rows.filter((row) => {
    const strong = row.querySelector('strong');
    const small = row.querySelector('small');
    if (strong === null || small === null) return false;
    return (strong.textContent ?? '').trim() === name && monthIndex(small.textContent) === month;
  }).map((row) => (row.innerText ?? '').replace(/\s+/g, ' ').trim());
}, { name: identity.name, month: identity.month });

ITEMS.B08 = async (ctx) => {
  ctx.metric('engineVersion', ENGINE_VERSION);
  const pageA = await ctx.page();
  await pageA.goto(BASE_URL);
  await pageA.getByText('还没有世界').waitFor();
  if (B08_DELAY_POINTS > 0) await delayPointsReadInWorker(pageWorker(pageA), B08_DELAY_POINTS);
  await newWorldForm(pageA, { name: 'B08世界', seed: 'b08-seed', startLabel: '第一代', scalePrefix: '小：' });
  await button(pageA, '创建世界').click();
  await waitStart(pageA);
  await pageA.getByRole('button', { name: /^直接用/ }).click();
  await waitShell(pageA);
  const month0 = await nowText(pageA);
  await advanceOne(pageA);
  const month1 = await nowText(pageA);
  ctx.ok(month1 !== month0, `界面过月成功（${month0} → ${month1}）`);
  await nav(pageA, 'saves');
  await field(pageA, '给新的快照或分支起名（可不填）').locator('input').fill(B08_SNAPSHOT_NAME);
  await button(pageA, '保存快照').click();
  await waitToast(pageA, '快照已保存。');
  // 保存时从真实持久层捕获身份，不读 DOM。
  const idbAfterSave = await readIdb(pageA);
  const snapshotPoints = idbAfterSave.points.filter((entry) => entry.name === B08_SNAPSHOT_NAME);
  ctx.metric('b08SnapshotPointsByName', snapshotPoints.length);
  ctx.ok(snapshotPoints.length === 1, `保存快照后 IndexedDB points 里恰有一条名为「${B08_SNAPSHOT_NAME}」的点（实际 ${snapshotPoints.length} 条）`);
  ctx.ok(idbAfterSave.branches.length === 1, `B08 当前只有一条分支记录可作为当前分支身份（实际 ${idbAfterSave.branches.length} 条）`);
  const identity = (({ key, branch, kind, name, month, events, hash }) => ({ key, branch, kind, name, month, events, hash }))(snapshotPoints[0]);
  const branchAfterSave = idbAfterSave.branches[0];
  const currentBranchKey = branchAfterSave.key;
  ctx.metric('b08IdentityKey', identity.key);
  ctx.metric('b08IdentityBranch', identity.branch);
  ctx.metric('b08IdentityKind', identity.kind);
  ctx.metric('b08IdentityName', identity.name);
  ctx.metric('b08IdentityMonth', identity.month);
  ctx.metric('b08IdentityEvents', identity.events);
  ctx.metric('b08IdentityHash', identity.hash);
  ctx.ok(identity.kind === 'snapshot' && identity.name === B08_SNAPSHOT_NAME
    && identity.branch === currentBranchKey && identity.key.startsWith(`${currentBranchKey}/`),
    `保存时捕获的快照身份属于当前分支（branch=${identity.branch}，kind=${identity.kind}，key=${identity.key}）`);
  const monthIndex1 = monthIndexOf(month1);
  ctx.ok(monthIndex1 !== null && identity.month === monthIndex1,
    `快照身份的 month 与界面 monthIndexOf 一致（month=${identity.month}，界面「${month1}」monthIndexOf=${monthIndex1}）`);
  ctx.ok(identity.events === branchAfterSave.events && identity.hash === branchAfterSave.hash,
    `快照身份的 events/hash 等于当前分支头（events=${identity.events}，hash=${identity.hash.slice(0, 10)}）`);
  await ctx.shot(pageA, 'saves-before-reload');
  if (B08_NEGATIVE === 'missing' || B08_NEGATIVE === 'wrong-branch') {
    const otherBranch = `${identity.branch}-other`;
    await mutateB08Point(pageA, identity.key, B08_NEGATIVE === 'missing' ? 'delete' : 'reassign', otherBranch);
    if (B08_NEGATIVE === 'wrong-branch') ctx.metric('b08NegativeOtherBranch', otherBranch);
    ctx.note(`B08 负例（${B08_NEGATIVE}）：reload 前在页面里改 points 的身份点（key=${identity.key}${B08_NEGATIVE === 'wrong-branch' ? `，branch 改为 ${otherBranch}` : '，已删除'}）。`);
  }
  const reloadedWorkerPromise = B08_DELAY_POINTS > 0 || B08_NEGATIVE === 'read-fail' ? pageA.waitForEvent('worker', { timeout: 20000 }) : null;
  await pageA.reload();
  await pageA.locator('.menu').waitFor();
  if (reloadedWorkerPromise !== null) {
    const reloadedWorker = await reloadedWorkerPromise;
    if (B08_DELAY_POINTS > 0) await delayPointsReadInWorker(reloadedWorker, B08_DELAY_POINTS);
    if (B08_NEGATIVE === 'read-fail') {
      await failPointsReadInWorker(reloadedWorker);
      ctx.note('B08 负例（read-fail）：reload 后后台线程读取 points 的 getAll 会报错，应出现 #saves-error。');
    }
  }
  const resume = pageA.getByRole('button', { name: /继续「B08世界」|打开/ }).first();
  await resume.waitFor();
  await resume.click();
  await waitShell(pageA);
  const monthAfter = await nowText(pageA);
  ctx.ok(monthAfter === month1, `刷新整页后从菜单继续，月份保持（${monthAfter}）`);
  ctx.ok((await pageA.locator('.when span').innerText()).includes('雷藤碧'), '继续后主角仍在位（雷藤碧）');
  // 观察在 nav 之前装好，才能准确记录 #snapshots 容器首次插入的时刻与那一刻的旧判据结果。
  await startB08Observer(pageA, identity);
  const rowWaitStart = performance.now();
  await nav(pageA, 'saves');
  let waited;
  try {
    waited = await waitB08IdentityRow(pageA, identity, B08_ROW_TIMEOUT).then(() => ({ matched: true }), (error) => {
      if (error instanceof Error && /Timeout/i.test(error.message)) return { matched: false };
      throw error;
    });
  } finally {
    const obs = await stopB08Observer(pageA).catch(() => null);
    const rowWaitMs = Math.round(performance.now() - rowWaitStart);
    ctx.metric('b08ContainerMs', obs?.containerMs ?? null);
    ctx.metric('b08FirstLiMs', obs?.firstLiMs ?? null);
    ctx.metric('b08FirstRowMs', obs?.firstRowMs ?? null);
    ctx.metric('b08ErrorSeenMs', obs?.errorMs ?? null);
    ctx.metric('b08RowWaitMs', rowWaitMs);
    ctx.metric('b08OldAssertionAtContainer', obs?.oldAssertionAtContainer ?? null);
    ctx.metric('b08OldAssertionFalseNegative', obs?.oldAssertionAtContainer === false);
    log(`  B08 观察：t_container=${obs?.containerMs ?? null}ms t_firstLi=${obs?.firstLiMs ?? null}ms t_firstRow=${obs?.firstRowMs ?? null}ms oldAssertionAtContainer=${obs?.oldAssertionAtContainer ?? null}`);
    if (B08_DELAY_POINTS > 0) ctx.note(`B08 控制臂：--b08-delay-points=${B08_DELAY_POINTS}，后台线程 points 的只读 getAll 结果延迟 ${B08_DELAY_POINTS} ms 再落。`);
  }
  const errorBox = pageA.locator('#saves-error');
  const errorShown = (await errorBox.count()) > 0;
  const errorText = errorShown ? (await errorBox.innerText()).replace(/\s+/g, ' ').trim().slice(0, 240) : '';
  ctx.metric('b08SavesErrorShown', errorShown);
  if (errorShown) ctx.metric('b08SavesErrorText', errorText);
  const matchedRowTexts = await matchingB08RowTexts(pageA, identity);
  ctx.metric('b08MatchedRows', matchedRowTexts.length);
  if (matchedRowTexts.length > 0) ctx.metric('b08MatchedRow', matchedRowTexts[0]);
  const rowMatched = waited.matched && !errorShown && matchedRowTexts.length >= 1;
  ctx.ok(rowMatched,
    rowMatched
      ? `刷新后 #snapshots 出现身份匹配行（快照「${identity.name}」，${START_MONTH_TEXT(identity.month)}）`
      : `刷新后缺身份匹配行：快照「${identity.name}」（${START_MONTH_TEXT(identity.month)}）在 ${B08_ROW_TIMEOUT} ms 内未出现在 #snapshots（matched=${waited.matched}，匹配行 ${matchedRowTexts.length}，等待期间 #saves-error ${errorShown ? `出现：${errorText}` : '未出现'}）`);
  ctx.ok(!errorShown, `刷新后存档页没有 #saves-error${errorShown ? `（出现：${errorText}）` : ''}`);
  await ctx.shot(pageA, 'saves-after-reload-snapshot-row');
  const idbReload = await readIdb(pageA);
  const reloadedPoint = idbReload.points.find((entry) => entry.key === identity.key);
  ctx.ok(reloadedPoint !== undefined, `刷新后回读 IndexedDB，points 里仍有保存时 key 的真实快照点（key=${identity.key}）`);
  ctx.ok(reloadedPoint !== undefined && reloadedPoint.branch === currentBranchKey
    && reloadedPoint.kind === identity.kind && reloadedPoint.name === identity.name
    && reloadedPoint.month === identity.month && reloadedPoint.events === identity.events
    && reloadedPoint.hash === identity.hash,
    `刷新后回读 IndexedDB，快照点的 branch/kind/name/month/events/hash 与保存时身份逐项一致（branch=${reloadedPoint?.branch}，month=${reloadedPoint?.month}，events=${reloadedPoint?.events}，hash=${reloadedPoint?.hash?.slice(0, 10)}）`);
  const exportA = await exportWorld(pageA);
  const fileA = parseDownloadJson(exportA.bytes);
  ctx.metric('exportABytes', exportA.bytes.length);
  ctx.metric('exportAEvents', fileA.events.length);
  ctx.metric('exportAHash', fileA.hash);
  ctx.metric('exportAEngine', fileA.engine);
  ctx.metric('exportAFilename', exportA.filename);
  ctx.ok(fileA.format === 'shinobi-world' && fileA.formatVersion === 1, '导出文件为 shinobi-world v1 gzip JSON');
  ctx.ok(fileA.hash === hashOf(fileA.world), '导出文件 hash === hashOf(world)');
  ctx.ok(fileA.engine === ENGINE_VERSION && fileA.world.engine === ENGINE_VERSION, '导出文件 engine 与 world.engine 都是唯一引擎版本');
  ctx.ok(fileA.events.length === fileA.world.nextEvent, 'events.length 与 world.nextEvent 相符');
  const idbA = await readIdb(pageA);
  const branchA = idbA.branches.find((entry) => entry.hash === fileA.hash) ?? idbA.branches[0];
  const timelineA = branchA === undefined ? undefined : idbA.timelines.find((entry) => entry.key === branchA.timeline);
  ctx.ok(fileA.format === 'shinobi-world' && fileA.formatVersion === 1 && fileA.engine === ENGINE_VERSION
    && fileA.hash === hashOf(fileA.world) && fileA.events.length === fileA.world.nextEvent
    && fileA.events.every((event, index) => event.id === index),
    'B08 源导出包对 A3：原生 shinobi-world/1、当前引擎、独立重算 hashOf、events.length===nextEvent 且 id 按下标');
  ctx.ok(fileA.name === 'B08世界' && branchA !== undefined && timelineA !== undefined
    && fileA.name === timelineA.name && fileA.branchName === branchA.name && fileA.mods.length === 0
    && branchA.mods.length === 0,
    `B08 元数据：导出 name 等于 branch.timeline 查到的世界名、branchName 等于 branch.name（${fileA.name}／${fileA.branchName}）`);

  const pageB = await ctx.page();
  await pageB.goto(BASE_URL);
  await pageB.getByText('还没有世界').waitFor();
  await ctx.shot(pageB, 'fresh-profile-menu');
  await importWorldInput(pageB, { name: 'b08-import.shinobi', buffer: exportA.bytes });
  await waitShell(pageB, 120000);
  const importedMonth = await nowText(pageB);
  ctx.ok(importedMonth === month1, `新 profile 导入后可打开，月份一致（${importedMonth}）`);
  const exportB = await exportWorld(pageB);
  const fileB = parseDownloadJson(exportB.bytes);
  ctx.metric('exportBBytes', exportB.bytes.length);
  ctx.metric('exportBEvents', fileB.events.length);
  ctx.metric('exportBHash', fileB.hash);
  ctx.metric('exportBEngine', fileB.engine);
  ctx.ok(fileB.hash === fileA.hash, '两份导出文件 hash 相等');
  ctx.ok(fileB.engine === fileA.engine && fileB.engine === ENGINE_VERSION, '两份导出文件 engine 相等且为 ENGINE_VERSION');
  ctx.ok(fileB.events.length === fileA.events.length, `两份导出文件 events.length 相等（${fileB.events.length}）`);
  ctx.ok(canonical(fileB.events) === canonical(fileA.events), '两份导出文件 events 数组 JSON 深相等');
  ctx.ok(JSON.stringify(fileB.events) === JSON.stringify(fileA.events), '两份导出文件 events 序列化逐字节相同');
  ctx.ok(canonical(fileB.world) === canonical(fileA.world), '两份导出文件 world 深相等');
  const idbB = await readIdb(pageB);
  const branchBImport = idbB.branches[0];
  const timelineB = branchBImport === undefined ? undefined : idbB.timelines.find((entry) => entry.key === branchBImport.timeline);
  ctx.ok(fileB.format === 'shinobi-world' && fileB.formatVersion === 1 && fileB.engine === ENGINE_VERSION
    && fileB.hash === hashOf(fileB.world) && fileB.events.length === fileB.world.nextEvent
    && fileB.events.every((event, index) => event.id === index),
    'B08 新 profile 再导出对 A3：原生 shinobi-world/1、当前引擎、独立重算 hashOf、events.length===nextEvent 且 id 按下标');
  ctx.ok(idbB.timelines.length === 1 && idbB.branches.length === 1 && branchBImport !== undefined && timelineB !== undefined
    && fileB.name === timelineB.name && fileB.branchName === branchBImport.name && fileB.mods.length === 0,
    `B08 新 profile 导入后时间线名与分支名一致，name 从 branch.timeline 查到（${fileB.name}／${fileB.branchName}）`);
  await ctx.shot(pageB, 'imported-profile');
  const beforeAdvance = await nowText(pageB);
  await advanceOne(pageB);
  const afterAdvance = await nowText(pageB);
  ctx.ok(monthIndexOf(afterAdvance) === monthIndexOf(beforeAdvance) + 1, `新 profile 导入后可推进（${beforeAdvance} → ${afterAdvance}）`);
};

ITEMS.B11 = async (ctx) => {
  ctx.metric('engineVersion', ENGINE_VERSION);
  // A. natural：选一位现任官职持有者，走合约页「治理」区。
  const page = await ctx.page();
  await page.goto(BASE_URL);
  await page.getByText('还没有世界').waitFor();
  await newWorldForm(page, { name: 'B11世界', seed: 'b11-seed', startLabel: '五年之后', scalePrefix: '小：' });
  await button(page, '创建世界').click();
  await waitStart(page);
  await openStartWay(page, '选一个人');
  await pickSelect(page, '出生国', '不限');
  await page.waitForFunction(() => [...document.querySelectorAll('label.field select')].some((select) => [...select.options].some((option) => option.textContent.startsWith('江口勇，'))), undefined, { timeout: 5000 }).catch(() => undefined);
  const personOptions = await field(page, '人物').locator('select option').allInnerTexts();
  const holderName = '江口勇';
  const picked = personOptions.map((text) => text.trim()).find((text) => text.startsWith(`${holderName}，`));
  ctx.ok(picked !== undefined, `选人屏可选到现任官职持有者（${holderName}）：${picked ?? personOptions.slice(0, 3).join(' | ')}`);
  await pickLabel(page, '人物', `${holderName}，`);
  await button(page, '成为此人').click();
  await waitShell(page);
  ctx.ok((await page.locator('.when span').innerText()).includes(holderName), '以官职持有者身份进入游戏');
  await nav(page, 'contracts');
  const governance = page.locator('#governance');
  await governance.waitFor();
  ctx.ok((await governance.locator('h2').innerText()).includes('治理'), '合约页有「治理」区');
  const ownSelect = field(page, '定居点').locator('select');
  const settlementName = await ownSelect.evaluate((element) => element.options[element.selectedIndex]?.textContent ?? '');
  ctx.metric('governanceSettlement', settlementName.trim());
  await ctx.shot(page, 'governance-natural');
  const deputyOptions = (await field(page, '交给').locator('select option').allInnerTexts()).map((text) => text.trim()).filter((text) => text !== '' && text !== '请选择');
  ctx.ok(deputyOptions.length > 0, `治理区有可托付的成年人（${deputyOptions.length} 人）`);
  const deputyName = deputyOptions[0];
  await pickSelect(page, '交给', deputyName);
  const perms = page.locator('#governance .check');
  const permLabels = await perms.locator('span').allInnerTexts();
  ctx.metric('permissionOptions', permLabels.map((text) => text.trim()));
  await perms.filter({ hasText: '动用存量' }).locator('input').check();
  await fillNumber(page, '期限（月）', 1);
  const delegateButton = governance.getByRole('button', { name: /^委托 \d+ 个月$/ });
  const delegateLabel = (await delegateButton.innerText()).trim();
  const months = Number(delegateLabel.match(/(\d+)/)[1]);
  ctx.metric('delegateMonths', months);
  const dueText = START_MONTH_TEXT(60 + months);
  await delegateButton.click();
  const row = governance.locator('ul.rows li').filter({ hasText: '代理' });
  await row.waitFor();
  const rowText = (await row.innerText()).trim();
  ctx.metric('delegationRow', rowText);
  ctx.ok(rowText.includes(`${deputyName} 代理${settlementName.trim()}：发布合约，撤回未接的合约、动用存量，到${dueText}`), `列表出现「${deputyName} 代理${settlementName.trim()}：发布合约，撤回未接的合约、动用存量，到${dueText}」`);
  let branch = (await readIdb(page)).branches[0];
  ctx.metric('delegationSaved', branch.delegations);
  ctx.ok(branch.delegations.length === 1 && branch.delegations[0].permissions.join(',') === 'contract,spend' && branch.delegations[0].until === 60 + months, '委任记录权限排序去重且 until = 当月 + 月数');
  await ctx.shot(page, 'delegation-active');
  const revoke = row.getByRole('button', { name: '收回', exact: true });
  await revoke.click();
  await page.waitForFunction(() => [...document.querySelectorAll('#governance ul.rows li')].every((item) => !item.textContent.includes('代理')), undefined, { timeout: 15000 });
  ctx.ok(true, '「收回」后委托立即从列表消失');
  branch = (await readIdb(page)).branches[0];
  ctx.ok(branch.delegations.length === 0, '收回后 world.delegations 为空');
  // 再委托，验证到期次月消失。
  await governance.getByRole('button', { name: `委托 ${months} 个月` }).click();
  await row.waitFor();
  const untilMonth = 60 + months;
  await advanceToMonth(page, untilMonth);
  await nav(page, 'contracts');
  await page.locator('#governance').waitFor();
  ctx.ok(await page.locator('#governance ul.rows li').filter({ hasText: '代理' }).count() === 1, `到到期月（${START_MONTH_TEXT(untilMonth)}）委托仍有效`);
  ctx.ok((await page.locator('#governance ul.rows li').filter({ hasText: '代理' }).innerText()).includes(`到${dueText}`), '到期月列表仍显示原到期月');
  await ctx.shot(page, 'delegation-expiring');
  await advanceOne(page);
  await page.waitForFunction(() => [...document.querySelectorAll('#governance ul.rows li')].every((item) => !item.textContent.includes('代理')), undefined, { timeout: 40000 });
  ctx.ok(true, `到期次月（${START_MONTH_TEXT(untilMonth + 1)}）委托消失`);
  branch = (await readIdb(page)).branches[0];
  ctx.ok(branch.delegations.length === 0 && branch.month === untilMonth + 1, '到期次月 world.delegations 为空');

  // B. staged：导入一份夹具，主角只有「发布合约」委托而无官职，治理区显示越权原因（NO_AUTHORITY）。
  const { bytes: naturalBytes } = await exportWorld(page);
  const fixture = parseDownloadJson(naturalBytes);
  const world = fixture.world;
  const me = world.player.id;
  const office = world.offices.find((item) => item.holder !== null && item.holder !== me);
  ctx.ok(office !== undefined, '夹具可找到其他现任官职持有者');
  world.delegations = [{ id: 'd-b11-staged', settlement: office.settlement, from: office.holder, to: me, permissions: ['contract'], until: world.month + 60 }];
  const fixtureBody = {
    format: 'shinobi-world', formatVersion: 1, engine: fixture.engine, name: 'B11越权夹具', branchName: '主线',
    hash: hashOf(world), world, events: fixture.events, mods: [],
  };
  const stagedBytes = gzipJson(JSON.stringify(fixtureBody));
  const pageB = await ctx.page();
  await pageB.goto(BASE_URL);
  await pageB.getByText('还没有世界').waitFor();
  await importWorldInput(pageB, { name: 'b11-staged.shinobi', buffer: stagedBytes });
  await waitShell(pageB, 120000);
  await nav(pageB, 'contracts');
  const govB = pageB.locator('#governance');
  await govB.waitFor();
  ctx.metric('stagedGovernanceSettlement', (await field(pageB, '定居点').locator('select').evaluate((element) => element.options[element.selectedIndex]?.textContent ?? '')).trim());
  const reasons = await govB.locator('.do').evaluateAll((nodes) => nodes.map((node) => ({
    button: node.querySelector('button')?.textContent?.trim() ?? '',
    disabled: node.querySelector('button')?.getAttribute('aria-disabled') === 'true',
    reason: node.querySelector('small')?.textContent?.trim() ?? '',
  })));
  ctx.metric('stagedDoStates', reasons);
  const delegateState = reasons.find((entry) => entry.button.startsWith('委托 '));
  ctx.ok(delegateState !== undefined && delegateState.disabled && delegateState.reason.includes('你没有这项权限'), '无官职者点「委托」被拒并给中文原因「你没有这项权限」（NO_AUTHORITY）');
  const transferState = reasons.find((entry) => entry.button === '调拨');
  ctx.ok(transferState !== undefined && transferState.disabled && transferState.reason.includes('你没有这项权限'), '只有发布合约权限时「调拨」被拒并给中文原因「你没有这项权限」（NO_AUTHORITY）');
  const publishState = reasons.find((entry) => entry.button === '发布');
  ctx.ok(publishState !== undefined && publishState.reason !== '你没有这项权限', '有发布合约权限时「发布」不报无权');
  const branchB = (await readIdb(pageB)).branches[0];
  ctx.ok(branchB.hash === hashOf(world), '入权夹具导入后世界哈希与夹具一致（世界未被替换）');
  ctx.note('natural 部分：在选人屏选现任官职持有者（江口勇，se3 主事）走委托→列表→收回→到期次月；staged 部分：导入只带「发布合约」委托的夹具，主角无官职，验证无权拒绝（NO_AUTHORITY）。');
  await ctx.shot(pageB, 'no-authority-reasons');
};

ITEMS.B16 = async (ctx) => {
  const page = await ctx.page();
  await page.goto(BASE_URL);
  await page.getByText('还没有世界').waitFor();
  await newWorldForm(page, { name: 'B16世界', seed: 'b16-seed', startLabel: '五年之后', scalePrefix: '小：' });
  const [worker] = page.workers();
  ctx.ok(worker !== undefined, '菜单已建立后台线程');
  // 按住后台线程下一次 0 毫秒让出，不靠机器速度就能读到进度并点中止。
  await worker.evaluate(() => {
    const schedule = self.setTimeout;
    self.__evidenceHold = { schedule, armed: false, resume: null };
    self.setTimeout = (run, ms, ...args) => {
      const hold = self.__evidenceHold;
      if (hold === undefined || !hold.armed || ms !== 0 || hold.resume !== null) return schedule(run, ms, ...args);
      hold.resume = () => schedule(run, ms, ...args);
      return 0;
    };
  });
  await worker.evaluate(() => { self.__evidenceHold.armed = true; });
  await button(page, '创建世界').click();
  await page.locator('.busy').waitFor({ state: 'visible', timeout: 30000 });
  const busyText = (await page.locator('.busy').innerText()).trim().replace(/\s+/g, ' ');
  ctx.metric('progressBusyText', busyText);
  ctx.ok(/世界正在成形，\d+ \/ 60 个月/.test(busyText), `进度显示 已完成 / 总月数（${busyText}）`);
  const progress = await page.locator('.busy progress').evaluate((element) => ({ value: Number(element.value), max: Number(element.max) }));
  ctx.metric('progressValue', progress);
  ctx.ok(progress.max === 60 && progress.value > 0 && progress.value <= 60, '进度条上限 60，已完成数在 1..60 之间');
  await ctx.shot(page, 'creating-progress');
  await button(page, '中止').click();
  await worker.evaluate(async () => {
    const hold = self.__evidenceHold;
    for (let i = 0; i < 400 && hold.resume === null; i += 1) await new Promise((resolveWait) => hold.schedule(resolveWait, 5));
    self.setTimeout = hold.schedule;
    delete self.__evidenceHold;
    if (hold.resume === null) throw new Error('推演没有停在让出处');
    hold.resume();
  });
  const cancelToast = await waitToast(page, '已取消创建。');
  ctx.ok(cancelToast === '已取消创建。', '点中止后提示「已取消创建。」');
  await page.waitForFunction(() => document.querySelector('.busy') === null);
  await button(page, '返回').click();
  await page.locator('.menu').waitFor();
  await page.getByText('还没有世界').waitFor();
  const afterCancel = await readIdb(page);
  ctx.metric('afterCancel', { timelines: afterCancel.timelines.length, branches: afterCancel.branches.length, chunks: afterCancel.chunkCount });
  ctx.ok(afterCancel.timelines.length === 0 && afterCancel.branches.length === 0 && afterCancel.chunkCount === 0, '取消后菜单无新世界（timelines/branches/chunks 零残留）');
  await ctx.shot(page, 'cancelled-menu-empty');

  // 再建 60 月并完成。
  await newWorldForm(page, { name: 'B16世界', seed: 'b16-seed', startLabel: '五年之后', scalePrefix: '小：' });
  await button(page, '创建世界').click();
  await waitStart(page, 180000);
  const direct = page.getByRole('button', { name: /^直接用/ });
  const directLabel = (await direct.innerText()).trim();
  const protagonistName = directLabel.replace(/^直接用/, '').replace(/开始$/, '');
  ctx.metric('protagonist', protagonistName);
  await direct.click();
  await waitShell(page);
  await waitMonth(page, '6 年 1 月');
  ctx.ok((await nowText(page)) === '6 年 1 月', '完成 60 月前史后进入游戏，月 = 60（6 年 1 月）');
  ctx.ok((await page.locator('.when span').innerText()).includes(protagonistName), '主角在位（顶栏显示选定主角）');
  await ctx.shot(page, 'game-month-60');
  const file = parseDownloadJson((await exportWorld(page)).bytes);
  const world = file.world;
  const events = file.events;
  ctx.metric('worldStartMonth', world.startMonth);
  ctx.metric('worldMonth', world.month);
  ctx.metric('eventsCount', events.length);
  ctx.metric('firstEventMonth', events[0].month);
  ctx.metric('lastEventMonth', events.at(-1).month);
  ctx.metric('eventIdsContinuous', events.every((event, index) => event.id === index));
  ctx.metric('exportBytes', (await exportWorld(page)).bytes.length);
  ctx.ok(world.startMonth === 60 && world.month === 60, 'world.startMonth === 60 且 world.month === 60');
  ctx.ok(world.player.chosen === true && world.player.id !== null, '主角已选定在位（player.chosen === true）');
  ctx.ok(events[0].month === 0, '前史事件首月为 0');
  ctx.ok(events.at(-1).month === 60, '前史事件末月为 60');
  ctx.ok(events.every((event, index) => event.id === index), '事件 id 连续（0..n-1）');
  ctx.ok(file.engine === ENGINE_VERSION && world.engine === ENGINE_VERSION, 'engines 为唯一 ENGINE_VERSION');

  // 编年史：角色所知只显相关，切全知可翻 0..60 全部事件。
  await nav(page, 'chronicle');
  const countOf = async () => {
    const text = (await page.locator('#chronicle header .muted').first().innerText()).trim();
    const found = text.match(/(\d+)\s*条/);
    if (found === null) throw new Error(`编年史条数读不出：${text}`);
    return Number(found[1]);
  };
  const expectedKnown = events.filter((event) => event.weight >= 3 || event.who.includes(world.player.id)).length;
  const knownCount = await countOf();
  ctx.metric('knownCount', knownCount);
  ctx.metric('expectedKnown', expectedKnown);
  ctx.ok(knownCount === expectedKnown && knownCount > 0 && knownCount < events.length, `角色所知只显示相关事件（${knownCount} 条，全量 ${events.length}）`);
  const chronicleExplain = await explainText(page, '编年史');
  ctx.ok(chronicleExplain.includes('切到全知视角可以翻看全部'), '编年史说明写明可切全知视角看全部');
  await ctx.shot(page, 'chronicle-known');
  await setView(page, 'all');
  await nav(page, 'chronicle');
  const majorBox = page.getByRole('checkbox', { name: '略去日常琐事' });
  if (await majorBox.isChecked()) await majorBox.click();
  await page.waitForFunction((total) => {
    const text = document.querySelector('#chronicle header .muted')?.textContent ?? '';
    return text.includes(`${total} 条`);
  }, events.length);
  ctx.ok((await countOf()) === events.length, `全知视角可见全部事件（${events.length} 条）`);
  await page.getByRole('checkbox', { name: '从最早记录读起' }).click();
  const renderedEvents = () => page.evaluate(() => {
    const times = [...document.querySelectorAll('.year .events > li > time, .year details.log > summary > time')].map((node) => node.textContent.trim());
    return { count: times.length, first: times[0] ?? '', last: times.at(-1) ?? '' };
  });
  let pagesCount = 1;
  let info = await renderedEvents();
  ctx.ok(info.count === Math.min(150, events.length) && info.first === '1 年 1 月', `编年史从最早读起首屏 150 条，首事件 1 年 1 月（month 0）`);
  ctx.metric('chronicleFirstPage', info);
  while (await page.getByRole('button', { name: '接着往后读', exact: true }).count() > 0) {
    await page.getByRole('button', { name: '接着往后读', exact: true }).click();
    pagesCount += 1;
    const expected = Math.min(150 * pagesCount, events.length);
    await page.waitForFunction((target) => document.querySelectorAll('.year .events > li > time, .year details.log > summary > time').length === target, expected, { timeout: 20000 });
    info = await renderedEvents();
    if (info.count !== expected) throw new Error(`翻页第 ${pagesCount} 屏应为 ${expected} 条，实际 ${info.count}`);
  }
  ctx.metric('chroniclePages', pagesCount);
  ctx.metric('chronicleLastPage', info);
  ctx.ok(info.count === events.length, `全知视角翻完 0..60 全部事件，不重不漏（${info.count} / ${events.length}，每页 150）`);
  ctx.ok(info.last === START_MONTH_TEXT(events.at(-1).month), `末屏最后一条为 ${START_MONTH_TEXT(events.at(-1).month)}（month 60）`);
  await ctx.shot(page, 'chronicle-all-paged');
};

ITEMS.B18 = async (ctx) => {
  const page = await ctx.page();
  await page.goto(BASE_URL);
  await page.getByText('还没有世界').waitFor();
  await newWorldForm(page, { name: 'B18世界', seed: 'b18-seed', startLabel: '五年之后', scalePrefix: '小：' });
  await button(page, '创建世界').click();
  await waitStart(page, 180000);
  const direct = page.getByRole('button', { name: /^直接用/ });
  const protagonistName = (await direct.innerText()).trim().replace(/^直接用/, '').replace(/开始$/, '');
  await direct.click();
  await waitShell(page);
  await waitMonth(page, '6 年 1 月');
  const { bytes } = await exportWorld(page);
  const file = parseDownloadJson(bytes);
  const world = file.world;
  const events = file.events;
  const playerId = world.player.id;
  const person = world.people[playerId];
  ctx.metric('world', { people: world.people.length, living: world.people.filter((item) => item.died === null).length, events: events.length, player: person.name, playerLoc: person.loc });
  const bodyTexts = [];
  const scanText = async (label) => {
    const text = await page.locator('body').innerText();
    bodyTexts.push({ label, text });
    return text;
  };
  const tabButton = (groupLabel, name) => page.locator(`[role="group"][aria-label="${groupLabel}"]`).getByRole('button', { name: new RegExp(`^${name}`) });

  // ---- 角色所知下的「看不到时有说明」 ----
  await nav(page, 'people');
  const peopleExplain = await explainText(page, '人物');
  ctx.ok(peopleExplain.includes('切到全知视角可以翻看所有在世者和逝者'), '人物页说明写明角色所知与全知视角差别');
  ctx.ok(await page.locator('[role="group"][aria-label="人物分组"] button').count() === 3, '角色所知下人物分组只有三个');
  await scanText('people-known');
  await nav(page, 'family');
  await tabButton('家族分组', '各家').click();
  await page.locator('#clans').waitFor();
  const clansKnownText = await page.locator('#clans').innerText();
  ctx.ok(clansKnownText.includes('外人不知内情'), '角色所知下别家家族显示「外人不知内情」');
  ctx.ok(clansKnownText.includes('族长'), '本家家族显示族长');
  await scanText('family-known');
  await nav(page, 'mystery');
  await tabButton('秘境分组', '文物').click();
  await page.locator('#artifacts').waitFor();
  const heldByMe = world.artifacts.filter((item) => item.forged === undefined && item.holder.kind === 'person' && item.holder.id === playerId).length;
  const artifactsKnownRows = await page.locator('#artifacts details').count();
  ctx.metric('artifactsKnownRows', { heldByMe, rendered: artifactsKnownRows });
  ctx.ok(artifactsKnownRows === heldByMe, `角色所知下文物只列本人持有（${artifactsKnownRows} / ${heldByMe}）`);
  if (heldByMe === 0) ctx.ok((await page.locator('#artifacts').innerText()).includes('没有文物。'), '没有文物时显示「没有文物。」');
  const artifactExplainKnown = await explainText(page, '文物');
  ctx.ok(artifactExplainKnown.includes('手中'), '文物说明写明只清楚手中之物');
  await scanText('mystery-known');
  await nav(page, 'lore');
  const lockedCount = await page.locator('details.lore .locked').count();
  ctx.metric('loreLockedCount', lockedCount);
  if (lockedCount > 0) {
    const firstLocked = ((await page.locator('details.lore .locked').first().textContent()) ?? '').trim();
    ctx.metric('firstLockedHint', firstLocked);
    ctx.ok(firstLocked.includes('会知道得更多。'), '风物志看不到的段落给出解锁条件（含「会知道得更多。」）');
  } else {
    ctx.note('角色所知下风物志当前分组没有锁定段落，跳过锁定提示断言');
  }

  // ---- 全知视角 ----
  await setView(page, 'all');
  ctx.ok((await page.locator('.when span').innerText()).includes('全知视角'), '已切到全知视角');

  // 1. 人物
  await nav(page, 'people');
  ctx.ok(await page.locator('[role="group"][aria-label="人物分组"] button').count() === 5, '全知视角下人物分组含所有在世者与逝者（5 组）');
  await tabButton('人物分组', '所有在世者').click();
  await page.locator('main table.table tbody tr').first().waitFor();
  const expectedLiving = world.people.filter((item) => item.died === null && item.id !== playerId).map((item) => item.name);
  ctx.metric('expectedLiving', expectedLiving.length);
  ctx.ok(expectedLiving.length > 100, `所有在世者超过一页（${expectedLiving.length} 人）`);
  const rowNames = async () => (await page.locator('main table tbody tr td:first-child button.person').allInnerTexts()).map((text) => text.trim());
  const statusText = async () => (await page.locator('[aria-label="人物翻页"] [role="status"]').innerText()).trim();
  const firstPageNames = await rowNames();
  const firstStatus = await statusText();
  ctx.metric('peopleFirstStatus', firstStatus);
  ctx.ok(firstStatus === `第 1 至 100 人，共 ${expectedLiving.length} 人`, `人物 100/页分页状态正确（${firstStatus}）`);
  let collected = [...firstPageNames];
  let peoplePages = 1;
  while (await page.getByRole('button', { name: '下一页', exact: true }).isEnabled()) {
    await page.getByRole('button', { name: '下一页', exact: true }).click();
    peoplePages += 1;
    const start = (peoplePages - 1) * 100 + 1;
    await page.waitForFunction((expected) => document.querySelector('[aria-label="人物翻页"] [role="status"]')?.textContent?.startsWith(`第 ${expected} 至`) ?? false, start);
    collected = collected.concat(await rowNames());
  }
  ctx.metric('peoplePages', peoplePages);
  ctx.ok(JSON.stringify(collected) === JSON.stringify(expectedLiving), `人物翻页不重不漏（${collected.length} 人与世界顺序一致）`);
  const query = expectedLiving[0];
  const expectedMatches = expectedLiving.filter((name) => name.includes(query));
  await field(page, '按姓名查找').locator('input').fill(query);
  await page.waitForFunction((count) => document.querySelectorAll('main table tbody tr').length === count, expectedMatches.length);
  ctx.ok(JSON.stringify(await rowNames()) === JSON.stringify(expectedMatches), `按姓名筛选（「${query}」）命中 ${expectedMatches.length} 人`);
  await field(page, '按姓名查找').locator('input').fill('');
  await page.waitForFunction(() => document.querySelectorAll('main table tbody tr').length === 100);
  await page.locator('main table tbody tr td:first-child button.person').first().click();
  const personDialog = page.getByRole('dialog');
  await personDialog.waitFor();
  const personDialogText = await personDialog.innerText();
  ctx.ok(personDialogText.startsWith(expectedLiving[0]) && personDialogText.includes('年龄') && personDialogText.includes('家族'), `人物可进详情（${expectedLiving[0]}）`);
  await personDialog.getByRole('button', { name: '关闭', exact: true }).click();
  ctx.ok((await explainText(page, '人物')).includes('全知'), '人物说明仍可读');
  await ctx.shot(page, 'people-all');
  await scanText('people-all');

  // 2. 家族
  await nav(page, 'family');
  await tabButton('家族分组', '家人').click();
  const treeDetail = page.locator('.tree-detail');
  await treeDetail.waitFor();
  ctx.ok((await treeDetail.innerText()).includes(protagonistName), '家族页家族树显示当前人物');
  await page.getByRole('button', { name: '名单', exact: true }).click();
  await page.locator('[role="group"][aria-label="族谱名单"]').waitFor();
  ctx.ok(await page.locator('[role="group"][aria-label="族谱名单"] button').count() > 0, '家族树名单可列出人物');
  await page.getByRole('button', { name: '收起名单', exact: true }).click();
  await tabButton('家族分组', '各家').click();
  await page.locator('#clans').waitFor();
  const clansAllText = await page.locator('#clans').innerText();
  const clanRows = await page.locator('#clans ul.rows > li').count();
  ctx.ok(clanRows === world.clans.length, `各大家族列出全部 ${clanRows} 个家族`);
  ctx.ok(!clansAllText.includes('外人不知内情'), '全知视角下各大家族可见内情');
  const leaders = world.clans.filter((item) => item.leader !== null).map((item) => world.people[item.leader].name);
  ctx.ok(leaders.every((name) => clansAllText.includes(`族长 ${name}`) || clansAllText.includes(name)), '各大家族显示族长');
  ctx.ok((clansAllText.match(/在世/g) ?? []).length >= leaders.length, '各大家族显示在世人数');
  await page.locator('#clans ul.rows > li').first().locator('button.person').first().click();
  const clanLeaderDialog = page.getByRole('dialog');
  await clanLeaderDialog.waitFor();
  ctx.ok((await clanLeaderDialog.locator('h2').first().innerText()).includes(world.people[world.clans.find((item) => item.leader !== null).leader].name), '各大家族可进族长详情');
  await clanLeaderDialog.getByRole('button', { name: '关闭', exact: true }).click();
  await ctx.shot(page, 'family-all');
  await scanText('family-all');

  // 3. 地点：地图 + 风物志
  await nav(page, 'map');
  await page.locator('.map').waitFor();
  const settlementInProvince = world.settlements.filter((item) => item.province === person.loc);
  const ruinsInProvince = world.ruins.filter((item) => item.province === person.loc);
  const mapText = await page.locator('main').innerText();
  ctx.ok(settlementInProvince.every((item) => mapText.includes(item.name)), `地图省页列出自省定居点（${settlementInProvince.length} 处）`);
  ctx.ok(settlementInProvince.every((item) => mapText.includes(item.name) && mapText.includes('人口')), '全知视角下定居点显示人口与近况');
  ctx.ok(await page.locator('main p', { hasText: '此地有遗迹' }).count() === ruinsInProvince.length, `地图列出本省遗迹 ${ruinsInProvince.length} 处`);
  ctx.metric('mapProvince', { settlements: settlementInProvince.length, ruins: ruinsInProvince.length });
  const beforeProvince = await page.locator('main .section h2').first().innerText();
  await page.locator('.map .province:not(.here)').first().click();
  await page.waitForFunction((previous) => document.querySelector('main .section h2')?.textContent?.trim() !== previous.trim(), beforeProvince);
  ctx.ok(true, '地图可点选别的省份并切换明细');
  await ctx.shot(page, 'map-all');
  await scanText('map-all');
  const loreLink = page.locator('main button[aria-label^="翻看风物志里的"]').first();
  await loreLink.click();
  await page.waitForFunction(() => document.querySelector('main.page > h1')?.textContent === '风物志');
  ctx.ok(await page.locator('details.lore[open] .prose').count() > 0, '从地图可翻到风物志对应篇并展开正文');
  await nav(page, 'lore');
  const loreHeader = (await page.locator('#lore header').innerText()).trim();
  ctx.metric('loreHeader', loreHeader);
  ctx.ok(/\d+\s*篇/.test(loreHeader), '风物志显示篇数');
  ctx.ok(await page.locator('details.lore').count() > 0, '风物志可列举目录');
  ctx.ok(await page.locator('details.lore .locked').count() === 0, '全知视角下风物志所有段落可见');
  const loreExplain = await explainText(page, '风物志');
  ctx.ok(loreExplain.includes('全知视角下，每一段都看得见。'), '风物志说明写明全知视角可见全部');
  const loreTabs = page.locator('[aria-label="类别"] button');
  const loreTabCount = await loreTabs.count();
  if (loreTabCount > 1) {
    const lastName = (await loreTabs.last().innerText()).trim();
    await loreTabs.last().click();
    await page.waitForFunction((previous) => (document.querySelector('#lore')?.textContent ?? '').includes(previous), '');
    ctx.ok(await page.locator('details.lore').count() > 0, `风物志切到「${lastName}」类别后仍有篇目`);
  }
  await page.locator('details.lore > summary').first().click();
  await page.locator('details.lore').first().waitFor();
  ctx.ok((await page.locator('details.lore .prose').first().innerText()).trim().length > 0, '风物志篇目可展开正文');
  await ctx.shot(page, 'lore-all');
  await scanText('lore-all');

  // 4. 技法
  await nav(page, 'skills');
  await tabButton('修行分组', '招式').click();
  await page.locator('#techniques').waitFor();
  const knownRows = await page.locator('#techniques table tbody tr').count();
  ctx.metric('techniquesKnown', { expected: person.techniques.length, rendered: knownRows });
  ctx.ok(knownRows === person.techniques.length && knownRows > 0, `技法「已领会」列出全部 ${knownRows} 招`);
  const aheadSummary = page.locator('#techniques details.fold > summary').filter({ hasText: '尚未领会' });
  await aheadSummary.waitFor();
  const aheadTitle = (await aheadSummary.innerText()).trim();
  ctx.ok(/尚未领会（\d+ 招）/.test(aheadTitle), `技法列出「${aheadTitle}」`);
  if (!(await aheadSummary.evaluate((element) => element.parentElement.open))) await aheadSummary.click();
  const aheadItems = await page.locator('#techniques details.fold[open] ul.plain > li').allInnerTexts();
  ctx.metric('techniquesAhead', { count: aheadItems.length, sample: aheadItems.slice(0, 2) });
  ctx.ok(aheadItems.length > 0, '尚未领会有条目');
  ctx.ok(aheadItems.every((text) => /经验达到 \d+/.test(text)), '尚未领会每招写明经验门槛');
  ctx.ok(aheadItems.some((text) => /秘传|本国秘术|控制达到|达到 \d+/.test(text)), '尚未领会写明属性或控制或传承门槛');
  await tabButton('修行分组', '修炼').click();
  await page.locator('#train').waitFor();
  const skillRows = await page.locator('#train').locator('xpath=following::section[1]').locator('table tbody tr').count();
  ctx.ok(await page.locator('#train ~ section table tbody tr').count() === Object.keys(person.skills).length && Object.keys(person.skills).length === 7, '修行页技能表列出全部 7 项技能');
  ctx.metric('skillTableRows', skillRows);
  await tabButton('修行分组', '招式').click();
  await ctx.shot(page, 'skills-all');
  await scanText('skills-all');

  // 5. 器物
  await nav(page, 'mystery');
  await tabButton('秘境分组', '文物').click();
  await page.locator('#artifacts').waitFor();
  const allArtifacts = world.artifacts.filter((item) => item.forged === undefined);
  const artifactRows = await page.locator('#artifacts details').count();
  ctx.metric('artifactsAll', { expected: allArtifacts.length, rendered: artifactRows });
  ctx.ok(artifactRows === allArtifacts.length && artifactRows > 0, `全知视角下文物列出全部 ${artifactRows} 件`);
  const firstArtifact = page.locator('#artifacts details').first();
  await firstArtifact.locator('summary').click();
  await page.waitForFunction(() => document.querySelector('#artifacts details')?.hasAttribute('open') ?? false);
  const artifactProvenance = await firstArtifact.locator('ol.plain li').count();
  ctx.ok(artifactProvenance === allArtifacts[0].provenance.length && artifactProvenance > 0, '文物详情列出来历');
  ctx.ok((await explainText(page, '文物')).includes('手中'), '文物说明可读');
  await ctx.shot(page, 'mystery-artifacts-all');
  await scanText('mystery-all');

  // 6. 事件：编年史
  await nav(page, 'chronicle');
  const majorBox = page.getByRole('checkbox', { name: '略去日常琐事' });
  if (await majorBox.isChecked()) await majorBox.click();
  await page.waitForFunction((total) => (document.querySelector('#chronicle header .muted')?.textContent ?? '').includes(`${total} 条`), events.length);
  const chronicleCount = async () => {
    const text = (await page.locator('#chronicle header .muted').first().innerText()).trim();
    return Number(text.match(/(\d+)\s*条/)[1]);
  };
  ctx.ok((await chronicleCount()) === events.length, `编年史全知视角共 ${events.length} 条`);
  ctx.ok((await explainText(page, '编年史')).includes('一切'), '编年史全知说明写明记着世界上发生过的一切');
  const topicSelect = field(page, '主题').locator('select');
  const topics = await topicSelect.locator('option').allInnerTexts();
  if (topics.length > 1) {
    await topicSelect.selectOption({ label: topics[1].trim() });
    await page.waitForFunction((total) => {
      const text = document.querySelector('#chronicle header .muted')?.textContent ?? '';
      const found = text.match(/(\d+)\s*条/);
      return found !== null && Number(found[1]) <= total;
    }, events.length);
    await topicSelect.selectOption({ label: '全部' });
    await page.waitForFunction((total) => (document.querySelector('#chronicle header .muted')?.textContent ?? '').includes(`${total} 条`), events.length);
    ctx.ok(true, `编年史主题筛选可选（${topics.slice(1, 4).map((text) => text.trim()).join('、')} 等）并恢复`);
  }
  const mineBox = page.getByRole('checkbox', { name: '只看与我有关的' });
  const expectedMine = events.filter((event) => event.who.includes(playerId)).length;
  await mineBox.click();
  await page.waitForFunction((expected) => (document.querySelector('#chronicle header .muted')?.textContent ?? '').includes(`${expected} 条`), expectedMine);
  ctx.ok((await chronicleCount()) === expectedMine, `只看与我有关命中 ${expectedMine} 条`);
  await mineBox.click();
  await page.waitForFunction((total) => (document.querySelector('#chronicle header .muted')?.textContent ?? '').includes(`${total} 条`), events.length);
  await field(page, '查找文字').locator('input').fill(protagonistName);
  await page.waitForFunction((total) => {
    const text = document.querySelector('#chronicle header .muted')?.textContent ?? '';
    const found = text.match(/(\d+)\s*条/);
    return found !== null && Number(found[1]) > 0 && Number(found[1]) <= total;
  }, events.length);
  ctx.metric('searchMineNameCount', await chronicleCount());
  ctx.ok(true, `查找文字「${protagonistName}」有命中`);
  await field(page, '查找文字').locator('input').fill('');
  await page.waitForFunction((total) => (document.querySelector('#chronicle header .muted')?.textContent ?? '').includes(`${total} 条`), events.length);
  const renderedEvents = () => page.evaluate(() => {
    const times = [...document.querySelectorAll('.year .events > li > time, .year details.log > summary > time')].map((node) => node.textContent.trim());
    return { count: times.length, first: times[0] ?? '', last: times.at(-1) ?? '' };
  });
  const firstChronicle = await renderedEvents();
  ctx.ok(firstChronicle.count === 150 && firstChronicle.first === START_MONTH_TEXT(events.at(-1).month), `编年史默认 150/页，首条为最新事件 ${START_MONTH_TEXT(events.at(-1).month)}`);
  await page.getByRole('button', { name: '再往前翻', exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll('.year .events > li > time, .year details.log > summary > time').length === 300);
  await page.getByRole('button', { name: '再往前翻', exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll('.year .events > li > time, .year details.log > summary > time').length === 450);
  ctx.ok(true, '编年史翻页按 150 条累加（150 → 300 → 450）');
  const yearSelect = field(page, '年份').locator('select');
  const years = await yearSelect.locator('option').allInnerTexts();
  ctx.ok(years.length === Math.floor(events.at(-1).month / 12) + 2, `年份筛选列出 0..${Math.floor(events.at(-1).month / 12)} 共 ${years.length - 1} 年`);
  await yearSelect.selectOption({ label: '第 1 年' });
  const expectedYear1 = events.filter((event) => Math.floor(event.month / 12) === 0).length;
  await page.waitForFunction((expected) => (document.querySelector('#chronicle header .muted')?.textContent ?? '').includes(`${expected} 条`), expectedYear1);
  ctx.ok((await chronicleCount()) === expectedYear1, `按年份筛选第 1 年命中 ${expectedYear1} 条`);
  await page.getByRole('button', { name: '恢复默认筛选', exact: true }).click();
  const expectedMajor = events.filter((event) => event.weight >= 2).length;
  await page.waitForFunction((expected) => (document.querySelector('#chronicle header .muted')?.textContent ?? '').includes(`${expected} 条`), expectedMajor);
  ctx.ok((await chronicleCount()) === expectedMajor, `恢复默认后略去日常琐事命中 ${expectedMajor} 条`);
  await ctx.shot(page, 'chronicle-all');
  await scanText('chronicle-all');

  // 页面文本无内部编号
  const idPatterns = [/(?<![A-Za-z0-9])p\d+(?![A-Za-z0-9])/, /(?<![A-Za-z0-9])o\d+(?![A-Za-z0-9])/, /(?<![A-Za-z0-9])a\d+(?![A-Za-z0-9])/, /shinobi-m\d/, /character_[0-9a-f]{6}/];
  const leaks = [];
  for (const { label, text } of bodyTexts) {
    for (const pattern of idPatterns) {
      const hit = text.match(pattern);
      if (hit !== null) leaks.push({ label, pattern: String(pattern), hit: hit[0] });
    }
  }
  ctx.metric('pagesScanned', bodyTexts.map((entry) => entry.label));
  ctx.ok(leaks.length === 0, `六类页面文本无内部编号（p1/o0/a0/shinobi-m\\d/character_xxxxxx）：${JSON.stringify(leaks)}`);
  ctx.note('事件 id 未在页面文本出现：通过逐页文本扫描内部编号模式检查；纯数字事件编号无法从文本穷举区分，未逐个比对');
};

ITEMS.B20 = async (ctx) => {
  const pageA = await ctx.page();
  await pageA.goto(BASE_URL);
  await pageA.getByText('还没有世界').waitFor();
  await newWorldForm(pageA, { name: 'B20世界', seed: 'b20-seed', startLabel: '第一代', scalePrefix: '小：', packs: ['四方岁时'] });
  await button(pageA, '创建世界').click();
  await waitStart(pageA, 120000);
  await pageA.getByRole('button', { name: /^直接用/ }).click();
  await waitShell(pageA);
  await nav(pageA, 'saves');
  const embedBox = pageA.getByRole('checkbox', { name: /附带所用模组/ });
  await embedBox.waitFor();
  ctx.ok(await embedBox.isChecked(), '有模组的世界导出默认附带模组');
  await embedBox.uncheck();
  const bare = await exportWorld(pageA);
  const bareBody = parseDownloadJson(bare.bytes);
  ctx.metric('bareFile', { bytes: bare.bytes.length, mods: bareBody.mods, worldMods: bareBody.world.mods });
  ctx.ok(bareBody.mods.length === 1 && bareBody.mods[0].package === null && bareBody.world.mods.length === 1, '导出文件含模组引用但未内嵌模组包');
  ctx.ok(bareBody.format === 'shinobi-world' && bareBody.formatVersion === 1 && bareBody.engine === ENGINE_VERSION
    && bareBody.hash === hashOf(bareBody.world) && bareBody.events.length === bareBody.world.nextEvent
    && bareBody.events.every((event, index) => event.id === index) && bareBody.mods.every((entry) => entry.package === null),
    'B20 裸包对 A3：原生 shinobi-world/1、当前引擎、独立重算 hashOf、events.length===nextEvent 且 id 按下标，package 逐项 null');
  // 从模组页导出同一个模组包，供新 profile 安装。
  await goMenu(pageA);
  await button(pageA, '模组').click();
  await pageA.locator('main .section').first().waitFor();
  const modBlock = pageA.locator('details.block').filter({ hasText: '四方岁时' });
  await modBlock.locator('summary').click();
  const [modDownload] = await Promise.all([
    pageA.waitForEvent('download'),
    modBlock.getByRole('button', { name: '导出', exact: true }).click(),
  ]);
  const modBytes = readFileSync(await modDownload.path());
  const modName = modDownload.suggestedFilename();
  ctx.metric('modPackage', { name: modName, bytes: modBytes.length });

  const pageB = await ctx.page();
  await pageB.goto(BASE_URL);
  await pageB.getByText('还没有世界').waitFor();
  await importWorldInput(pageB, { name: 'b20-bare.shinobi', buffer: bare.bytes });
  const missingToast = await waitToast(pageB, '缺少模组');
  ctx.metric('missingToast', missingToast);
  ctx.ok(missingToast.includes('缺少模组') && missingToast.includes('mod-far-seasons 1.0.0'), `未内嵌模组被拒并写明缺哪个模组（${missingToast}）`);
  await pageB.getByText('还没有世界').waitFor();
  const afterReject = await readIdb(pageB);
  ctx.metric('afterReject', { timelines: afterReject.timelines.length, branches: afterReject.branches.length, mods: afterReject.mods.length });
  ctx.ok(afterReject.timelines.length === 0 && afterReject.branches.length === 0 && afterReject.mods.length === 0, '拒绝导入后 list() 与模组列表不变（零写入）');
  await dismissNotices(pageB);
  await button(pageB, '模组').click();
  await pageB.getByText('还没有安装模组。').waitFor();
  await pageB.locator('input[type=file][accept*=".shinobimod"]').setInputFiles({ name: modName, mimeType: 'application/json', buffer: modBytes });
  await waitToast(pageB, '已安装「四方岁时」。');
  ctx.ok((await pageB.locator('details.block').filter({ hasText: '四方岁时' }).count()) === 1, '模组页装回同一个包');
  await button(pageB, '返回').click();
  await pageB.locator('.menu').waitFor();
  await pageB.getByText('还没有世界').waitFor();
  await dismissNotices(pageB);
  await importWorldInput(pageB, { name: 'b20-bare.shinobi', buffer: bare.bytes });
  await waitShell(pageB, 120000);
  ctx.ok((await pageB.locator('.when span').innerText()).length > 0, '装回模组后同一文件导入成功并进入世界');
  await ctx.shot(pageB, 'imported-after-install');
  await goMenu(pageB);
  await pageB.getByRole('button', { name: '继续「B20世界」' }).waitFor();
  const branchRows = await pageB.locator('.menu .rows li').count();
  ctx.metric('timelineBranches', branchRows);
  ctx.ok(branchRows >= 1 && (await pageB.locator('.menu .block').count()) === 1, '导入后时间线 +1（恰好一个新世界）');
  const reExport = await (async () => {
    await pageB.getByRole('button', { name: '打开', exact: true }).first().click();
    await waitShell(pageB);
    return exportWorld(pageB);
  })();
  const reBody = parseDownloadJson(reExport.bytes);
  ctx.ok(reBody.hash === bareBody.hash && canonical(reBody.events) === canonical(bareBody.events), '导入后的世界 hash 与事件与源文件一致');
  const rePackage = JSON.parse(modBytes.toString('utf8'));
  const reIdb = await readIdb(pageB);
  const reBranch = reIdb.branches.find((entry) => entry.hash === reBody.hash);
  const reTimeline = reBranch === undefined ? undefined : reIdb.timelines.find((entry) => entry.key === reBranch.timeline);
  const expectedRef = { id: rePackage.manifest.id, version: rePackage.manifest.version, hash: rePackage.contentHash };
  const expectedModKey = `${rePackage.manifest.id}@${rePackage.manifest.version}#${rePackage.contentHash.slice(7)}`;
  ctx.ok(reBody.format === 'shinobi-world' && reBody.formatVersion === 1 && reBody.engine === ENGINE_VERSION
    && reBody.hash === hashOf(reBody.world) && reBody.events.length === reBody.world.nextEvent
    && reBody.events.every((event, index) => event.id === index),
    'B20 装回模组并导入后再导出对 A3：原生 shinobi-world/1、当前引擎、独立重算 hashOf、events.length===nextEvent 且 id 按下标');
  ctx.ok(reBranch !== undefined && reTimeline !== undefined && reBody.name === reTimeline.name && reBody.branchName === reBranch.name
    && reBody.mods.length === 1 && reBody.mods[0].package !== null && canonical(reBody.mods[0].package) === canonical(rePackage)
    && reBody.mods[0].ref.id === expectedRef.id && reBody.mods[0].ref.version === expectedRef.version && reBody.mods[0].ref.hash === expectedRef.hash
    && reBody.world.mods.length === 1 && reBody.world.mods[0].id === expectedRef.id && reBody.world.mods[0].version === expectedRef.version
    && reBody.world.mods[0].hash === expectedRef.hash && reBranch.mods.length === 1 && reBranch.mods[0] === expectedModKey,
    `B20 元数据：再导出 name 从 branch.timeline 查到时间线、branchName 对 branch.name，嵌入包逐项深等且 ref 与分支 modKey 一致（${expectedModKey}）`);
  const embedAfter = pageB.getByRole('checkbox', { name: /附带所用模组/ });
  ctx.ok(await embedAfter.isChecked(), 'B20 导入后再导出默认仍勾选附带所用模组');
  await embedAfter.uncheck();
  const reBare = parseDownloadJson((await exportWorld(pageB)).bytes);
  ctx.ok(reBare.mods.length === 1 && reBare.mods.every((entry) => entry.package === null)
    && reBare.hash === reBody.hash && canonical(reBare.events) === canonical(reBody.events)
    && reBare.name === reBody.name && reBare.branchName === reBody.branchName,
    'B20 安装依赖后再取消附带导出，逐项 package 回归 null，世界、事件与元数据不变');
  ctx.note('staged：夹具为自带剧本包世界的未内嵌导出（取消「附带所用模组」后导出，mods[0].package === null），新 profile 先被拒，再从模组页导出同一个包安装后重导。');
};

function buildOversizeFixture(baseBody, engine) {
  const baseWorld = JSON.parse(JSON.stringify(baseBody.world));
  const baseEvents = baseBody.events;
  const baseNext = baseWorld.nextEvent;
  const assemble = (count, per, extra) => {
    const world = { ...baseWorld, nextEvent: baseNext + count };
    const events = [...baseEvents];
    for (let index = 0; index < count; index += 1) {
      events.push({ id: baseNext + index, month: baseWorld.month, type: 'note', who: [], data: { text: 'x'.repeat(per + (index < extra ? 1 : 0)) }, weight: 1 });
    }
    const hash = hashOf(world);
    const body = { format: 'shinobi-world', formatVersion: 1, engine, hash, world, events, mods: [] };
    return { world, events, hash, body };
  };
  let count = 1;
  let built = null;
  for (let attempt = 0; attempt < 60 && built === null; attempt += 1) {
    const probe = assemble(count, 0, 0);
    const remaining = MAX_TEXT - Buffer.byteLength(JSON.stringify(probe.body), 'utf8');
    if (remaining <= 0) { count += 1; continue; }
    const per = Math.floor(remaining / count);
    if (per > 1999) { count = Math.ceil(remaining / 1999) + 1; continue; }
    const extra = remaining - per * count;
    const candidate = assemble(count, per, extra);
    const text = JSON.stringify(candidate.body);
    if (Buffer.byteLength(text, 'utf8') === MAX_TEXT) built = { ...candidate, text };
    else count += 1;
  }
  if (built === null) throw new Error('合成超大档：无法恰好填满解压上限');
  const named = { format: 'shinobi-world', formatVersion: 1, engine, name: '导入的世界', branchName: '主线', hash: built.hash, world: built.world, events: built.events, mods: [] };
  const exportLen = JSON.stringify(named).length;
  const extraBytes = MAX_TEXT - built.text.length;
  return {
    text: built.text, gzip: gzipJson(built.text), world: built.world, events: built.events, hash: built.hash,
    fileChars: built.text.length, extraBytes, exportLen, neededGrowth: MAX_TEXT - exportLen + 1,
  };
}

ITEMS.B21 = async (ctx) => {
  const page = await ctx.page();
  await page.goto(BASE_URL);
  await page.getByText('还没有世界').waitFor();
  await newWorldForm(page, { name: 'B21世界', seed: 'b21-1', startLabel: '五年之后', scalePrefix: '小：' });
  await button(page, '创建世界').click();
  await waitStart(page, 180000);
  await page.getByRole('button', { name: /^直接用/ }).click();
  await waitShell(page);
  const before = (await readIdb(page)).branches[0];
  const forbidden = /专属页|换引擎|另开世界|切换引擎|另一个引擎|引擎选择/;
  const visited = [];
  for (const id of Object.keys(PAGE_NAMES)) {
    await nav(page, id);
    const text = await page.locator('main').innerText();
    visited.push(id);
    ctx.ok(!text.includes('这一页显示不出来'), `${PAGE_NAMES[id]}页没有渲染失败`);
    ctx.ok(!forbidden.test(text), `${PAGE_NAMES[id]}页无「专属页/换引擎/另开世界」提示或控件`);
    const engineLabels = await page.locator('main select').evaluateAll((nodes) => nodes.map((node) => node.closest('label')?.textContent ?? '').filter((label) => /引擎/.test(label)));
    ctx.ok(engineLabels.length === 0, `${PAGE_NAMES[id]}页无引擎选择器`);
  }
  ctx.metric('pagesVisited', visited);
  ctx.ok(visited.length === 16, '逐一打开全部 16 页');
  await nav(page, 'map');
  const detail = page.locator('details.office').filter({ has: page.locator('summary', { hasText: '争取主事' }) });
  await detail.first().locator('summary').click();
  const states = await detail.first().locator('.do').evaluateAll((nodes) => nodes.map((entry) => ({
    button: entry.querySelector('button')?.textContent?.trim() ?? '',
    disabled: entry.querySelector('button')?.getAttribute('aria-disabled') === 'true',
    reason: entry.querySelector('small')?.textContent?.trim() ?? '',
  })));
  const seek = states.find((entry) => entry.button.startsWith('自荐主事'));
  const bid = seek === undefined ? null : { ...seek };
  ctx.metric('officeBid', bid);
  if (bid === null) ctx.metric('mapDebug', states);
  ctx.ok(bid !== null && bid.disabled && /[\u4e00-\u9fff]/.test(bid.reason), `无资格「自荐主事」按钮禁用并给中文原因（${bid === null ? '未找到' : bid.reason}）`);
  await ctx.shot(page, 'office-bid-disabled');
  const after = (await readIdb(page)).branches[0];
  ctx.ok(after.hash === before.hash && after.updated === before.updated && after.month === before.month, '浏览全部页面与查看禁用按钮不写世界（hash/updated/month 不变）');

  // 无主角（旁观）世界
  await goMenu(page);
  await newWorldForm(page, { name: 'B21旁观', seed: 'b21-observer', startLabel: '第一代', scalePrefix: '小：' });
  await button(page, '创建世界').click();
  await waitStart(page, 120000);
  await button(page, '不扮演任何人，只做旁观者').click();
  await waitShell(page);
  ctx.ok((await page.locator('.when span').innerText()).startsWith('旁观'), '旁观世界顶栏显示旁观');
  const observerBranch = (await readIdb(page)).branches.find((entry) => entry.playerId === null);
  ctx.ok(observerBranch !== undefined, '旁观世界 player.id === null');
  const observerHash = observerBranch.hash;
  for (const id of Object.keys(PAGE_NAMES)) {
    await nav(page, id);
    const text = await page.locator('main').innerText();
    ctx.ok(!text.includes('这一页显示不出来'), `旁观世界${PAGE_NAMES[id]}页不崩`);
    ctx.ok(!forbidden.test(text), `旁观世界${PAGE_NAMES[id]}页无专属页/换引擎/另开世界提示`);
  }
  await nav(page, 'skills');
  const observerText = await page.locator('main').innerText();
  ctx.ok(observerText.includes('你现在是旁观者，没有可以操控的角色。'), '无主角时显示旁观说明');
  await ctx.shot(page, 'observer-skills');
  await nav(page, 'family');
  ctx.ok((await page.locator('main').innerText()).includes('你现在是旁观者，没有可以操控的角色。'), '无主角家族页显示旁观说明');
  await goMenu(page);
  await page.waitForFunction(() => document.querySelectorAll('.menu .block').length === 2);
  ctx.ok((await page.locator('.menu .block').count()) === 2, '旁观世界可从存档页返回主菜单，菜单仍列两个世界');
  const observerAfter = (await readIdb(page)).branches.find((entry) => entry.key === observerBranch.key);
  ctx.ok(observerAfter.hash === observerHash, '旁观世界未被替换（哈希不变）');

  // M10-01 安全冷启：已有档时附旧路由片段只进主菜单，不自动开档；显式打开才进游戏。
  const oldFragments = ['#/game/home', '#/game/people', '#/game/map', '#/game/legacy', '#/game/saves', '#/game/person/3'];
  const coldSummary = [];
  for (const fragment of oldFragments) {
    const cold = ctx.watch(await page.context().newPage());
    await cold.goto(`${BASE_URL}${fragment}`);
    await cold.locator('.menu').waitFor({ state: 'visible' });
    await cold.locator('.menu .block').first().waitFor({ state: 'visible' });
    const bodyText = await cold.locator('body').innerText();
    const menuText = await cold.locator('.menu').innerText();
    const blocks = await cold.locator('.menu .block').count();
    const shellCount = await cold.locator('.shell').count();
    const railCount = await cold.locator('.rail').count();
    const advanceCount = await cold.locator('.advance').count();
    const newWorldVisible = await button(cold, '开始新的世界').isVisible();
    const importCount = await cold.locator('input[type=file][accept*=".shinobi"]').count();
    const landedHash = new URL(cold.url()).hash;
    ctx.ok(shellCount === 0 && railCount === 0 && advanceCount === 0,
      `M10-01 冷启附旧片段 ${fragment} 只见主菜单、无游戏操作、不自动开档`);
    ctx.ok(blocks === 2 && menuText.includes('B21世界') && menuText.includes('B21旁观') && newWorldVisible && importCount === 1,
      `M10-01 冷启附旧片段 ${fragment} 能列档、导入、新建（${blocks} 个世界）`);
    ctx.ok(landedHash === fragment && !/没有打开的会话|已返回开始页|ROUTE_NO_SESSION|无效地址/.test(bodyText),
      `M10-01 冷启附旧片段 ${fragment} 不重定向、不造旧路由无效地址提示（落地片段 ${landedHash || '无'}）`);
    coldSummary.push({ fragment, landedHash, blocks, shellCount });
    await cold.close();
  }
  ctx.metric('m10_01ColdStarts', coldSummary);
  const opener = ctx.watch(await page.context().newPage());
  await opener.goto(`${BASE_URL}#/game/saves`);
  await opener.locator('.menu').waitFor({ state: 'visible' });
  await opener.locator('.menu .block').first().waitFor({ state: 'visible' });
  await opener.locator('.menu .block li').getByRole('button', { name: '打开', exact: true }).first().click();
  await waitShell(opener);
  ctx.ok(await opener.locator('.shell').isVisible() && await opener.locator('.rail').isVisible() && await opener.locator('.advance').count() === 1,
    'M10-01 附旧片段冷启后显式打开成功才进游戏（进入主界面与推进控件）');
  await ctx.shot(opener, 'm10-01-explicit-open');
  await opener.close();
  ctx.note('按裁定不要求旧版对向页，未测试或断言该内容');
};

ITEMS.B25 = async (ctx) => {
  // (1) 双标签页：第二标签打开同分支被 ALREADY_OPEN 拒绝，第一标签照常可写。
  const pageA = await ctx.page();
  await pageA.goto(BASE_URL);
  await pageA.getByText('还没有世界').waitFor();
  await newWorldForm(pageA, { name: 'B25锁', seed: 'b25-lock', startLabel: '第一代', scalePrefix: '小：' });
  await button(pageA, '创建世界').click();
  await waitStart(pageA, 120000);
  await pageA.getByRole('button', { name: /^直接用/ }).click();
  await waitShell(pageA);
  const pageB = ctx.watch(await pageA.context().newPage());
  await pageB.goto(BASE_URL);
  await pageB.locator('.menu').waitFor();
  await pageB.getByRole('button', { name: '打开', exact: true }).first().waitFor();
  await pageB.getByRole('button', { name: '打开', exact: true }).first().click();
  const alreadyToast = await waitToast(pageB, '另一个标签页中打开');
  ctx.metric('alreadyOpenToast', alreadyToast);
  ctx.ok(alreadyToast === '这个世界正在另一个标签页中打开', '第二标签页打开同分支被拒并给中文提示');
  ctx.ok(await pageB.locator('.shell').count() === 0, '第二标签页没有进入世界');
  await ctx.shot(pageB, 'second-tab-already-open');
  const beforeWrite = (await readIdb(pageA)).branches[0];
  await advanceOne(pageA);
  const afterWrite = (await readIdb(pageA)).branches[0];
  ctx.ok(afterWrite.events > beforeWrite.events && afterWrite.month === beforeWrite.month + 1, '第一标签页照常可写（推进并保存）');
  await ctx.shot(pageA, 'first-tab-can-write');
  await pageB.close();

  // (2) 另一处更新存档后旧会话写入被 BRANCH_CHANGED 拒绝，提示后重开可继续。
  const pageC = await ctx.page();
  await pageC.goto(BASE_URL);
  await pageC.getByText('还没有世界').waitFor();
  await newWorldForm(pageC, { name: 'B25改档', seed: 'b25-changed', startLabel: '第一代', scalePrefix: '小：' });
  await button(pageC, '创建世界').click();
  await waitStart(pageC, 120000);
  await pageC.getByRole('button', { name: /^直接用/ }).click();
  await waitShell(pageC);
  const monthBefore = await nowText(pageC);
  const pageD = ctx.watch(await pageC.context().newPage());
  await pageD.goto(BASE_URL);
  await pageD.locator('.menu').waitFor();
  const beforeInject = (await readIdb(pageC)).branches[0];
  const bumped = await bumpBranchUpdated(pageD, beforeInject.key, 5000);
  ctx.metric('injectedUpdated', { before: beforeInject.updated, bumped });
  await pageD.close();
  await button(pageC, '过一个月').click();
  const changedToast = await waitToast(pageC, '另一处已更新存档');
  ctx.metric('branchChangedToast', changedToast);
  ctx.ok(changedToast === '另一处已更新存档，本次未写入。请重新打开存档后再试。', '旧会话推进被 BRANCH_CHANGED 拒绝并给中文提示');
  await pageC.waitForFunction(() => document.querySelector('.busy') === null);
  ctx.ok((await nowText(pageC)) === monthBefore, '被拒绝后界面月份不变（迟到响应未落盘）');
  const afterReject = (await readIdb(pageC)).branches[0];
  ctx.ok(afterReject.hash === beforeInject.hash && afterReject.events === beforeInject.events && afterReject.month === beforeInject.month && afterReject.updated === bumped, '被拒绝后存档未变（旧响应没有写入）');
  await ctx.shot(pageC, 'branch-changed-toast');
  await dismissNotices(pageC);
  await goMenu(pageC);
  await pageC.getByRole('button', { name: '打开', exact: true }).first().click();
  await waitShell(pageC);
  ctx.ok((await nowText(pageC)) === monthBefore, '按提示重新打开历史存档，月份一致');
  await advanceOne(pageC);
  ctx.ok((await nowText(pageC)) !== monthBefore, '重开后推进成功');

  // (3) worker 故障：a) 拦截 worker 脚本加载失败；b) 进行中崩溃注入。
  const pageE = await ctx.page();
  const contextE = pageE.context();
  await contextE.route(WORKER_RE, async (route) => {
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 1200));
    await route.abort();
  });
  await pageE.goto(BASE_URL);
  await pageE.locator('.menu').waitFor();
  const menuLoadFail = pageE.locator('.stale-read p.error[role="alert"]');
  await menuLoadFail.waitFor({ state: 'visible', timeout: 20000 });
  const menuLoadFailText = (await menuLoadFail.innerText()).trim();
  ctx.metric('menuLoadFailText', menuLoadFailText);
  ctx.ok(menuLoadFailText.includes('读取世界列表失败：后台线程中断了，请重试。'), 'worker 脚本加载失败时菜单显示读取失败与固定提示「后台线程中断了，请重试。」');
  ctx.ok(await button(pageE, '重试读取').isVisible(), 'worker 脚本加载失败时菜单提供「重试读取」');
  await dismissNotices(pageE);
  await button(pageE, '开始新的世界').click();
  await button(pageE, '创建世界').waitFor();
  await waitToast(pageE, '后台线程中断了，请重试。');
  await pageE.waitForTimeout(100);
  await dismissNotices(pageE);
  const createClick = button(pageE, '创建世界').click();
  await pageE.locator('.busy').waitFor({ state: 'visible', timeout: 10000 });
  const busyLabel = (await pageE.locator('.busy').innerText()).trim();
  ctx.metric('workerLoadFailBusy', busyLabel);
  ctx.ok(busyLabel.includes('世界正在成形'), 'worker 脚本加载失败时操作处于忙碌态');
  await ctx.shot(pageE, 'worker-load-fail-busy');
  await createClick;
  const workerLostToast = await waitToast(pageE, '后台线程中断了，请重试。');
  ctx.ok(workerLostToast === '后台线程中断了，请重试。', 'worker 脚本加载失败时界面出现固定提示「后台线程中断了，请重试。」');
  await pageE.waitForFunction(() => document.querySelector('.busy') === null);
  ctx.ok(await button(pageE, '创建世界').isEnabled(), '失败后 busy 解除、按钮恢复可用');
  await ctx.shot(pageE, 'worker-load-fail-cleared');
  await dismissNotices(pageE);
  await contextE.unroute(WORKER_RE);
  await button(pageE, '创建世界').click();
  await waitStart(pageE, 60000);
  ctx.ok(await pageE.locator('.start').isVisible(), '解除拦截后重试创建成功（新建 worker 并进入选人屏）');
  const retryCreated = await readIdb(pageE);
  ctx.ok(retryCreated.timelines.length === 1 && retryCreated.branches.length === 1, '重试成功后世界已落盘');
  await ctx.shot(pageE, 'worker-retry-success');

  // (3b) 进行中的请求遇到 worker 崩溃：固定提示、busy 解除、重试成功。
  const pageF = await ctx.page();
  await pageF.goto(BASE_URL);
  await pageF.getByText('还没有世界').waitFor();
  await newWorldForm(pageF, { name: 'B25崩溃', seed: 'b25-crash', startLabel: '五年之后', scalePrefix: '小：' });
  const [crashWorker] = pageF.workers();
  ctx.ok(crashWorker !== undefined, '进行中的操作有 worker');
  await crashWorker.evaluate(() => {
    const schedule = self.setTimeout;
    self.__evidenceHold = { schedule, armed: false, resume: null };
    self.setTimeout = (run, ms, ...args) => {
      const hold = self.__evidenceHold;
      if (hold === undefined || !hold.armed || ms !== 0 || hold.resume !== null) return schedule(run, ms, ...args);
      hold.resume = () => schedule(run, ms, ...args);
      return 0;
    };
    self.__evidenceHold.armed = true;
  });
  await button(pageF, '创建世界').click();
  await pageF.locator('.busy').waitFor({ state: 'visible', timeout: 30000 });
  const pendingBusy = (await pageF.locator('.busy').innerText()).trim();
  ctx.metric('crashPendingBusy', pendingBusy);
  ctx.ok(pendingBusy.includes('世界正在成形'), '进行中的操作处于忙碌态');
  await crashWorker.evaluate(() => { setTimeout(() => { throw new Error('合仓 E1 B25 注入崩溃'); }, 0); });
  const crashToast = await waitToast(pageF, '后台线程中断了，请重试。', 30000);
  ctx.ok(crashToast === '后台线程中断了，请重试。', 'worker 进行中崩溃时界面出现固定提示「后台线程中断了，请重试。」');
  await pageF.waitForFunction(() => document.querySelector('.busy') === null, undefined, { timeout: 30000 });
  ctx.ok(true, '崩溃后 busy 解除');
  ctx.ok(await button(pageF, '创建世界').isEnabled() && await pageF.locator('.start').count() === 0, '崩溃后留在创建页且可重试');
  await ctx.shot(pageF, 'worker-crash-toast');
  await dismissNotices(pageF);
  await button(pageF, '创建世界').click();
  await waitStart(pageF, 120000);
  const crashRetryCreated = await readIdb(pageF);
  ctx.metric('crashRetryCreated', { timelines: crashRetryCreated.timelines.length, branches: crashRetryCreated.branches.length });
  ctx.ok(await pageF.locator('.start').isVisible() && crashRetryCreated.branches.length === 1, '崩溃后重试创建成功（新建 worker、重新推演并落盘）');
  await ctx.shot(pageF, 'worker-crash-retried');

  // (4) 编辑器懒块加载失败。
  const pageG = await ctx.page();
  const contextG = pageG.context();
  await pageG.goto(BASE_URL);
  await pageG.locator('.menu').waitFor();
  await button(pageG, '模组').click();
  await pageG.getByText('安装模组文件').waitFor();
  await contextG.route(EDITOR_RE, (route) => route.abort());
  await button(pageG, '新建模组').click();
  const failedText = '编辑器没有载入成功。草稿还在本机，接上网络后再试。';
  await pageG.getByText(failedText).waitFor();
  ctx.ok(await pageG.getByText(failedText).isVisible(), '编辑器懒块加载失败显示「编辑器没有载入成功…」');
  ctx.ok(await button(pageG, '再试一次').isVisible() && await button(pageG, '返回').isVisible(), '失败页提供「再试一次」与「返回」');
  await ctx.shot(pageG, 'editor-load-failed');
  await button(pageG, '再试一次').click();
  await pageG.waitForTimeout(300);
  ctx.ok(await pageG.getByText(failedText).isVisible(), '拦截仍在时「再试一次」仍显示失败');
  await contextG.unroute(EDITOR_RE);
  await button(pageG, '再试一次').click();
  await pageG.getByRole('heading', { name: '未命名模组' }).waitFor({ timeout: 20000 });
  ctx.ok(await pageG.getByRole('heading', { name: '未命名模组' }).isVisible(), '解除拦截后「再试一次」载入编辑器');
  await ctx.shot(pageG, 'editor-loaded');
  await button(pageG, '返回').click();
  await pageG.getByText('安装模组文件').waitFor({ timeout: 20000 });
  ctx.ok(await pageG.getByText('安装模组文件').isVisible(), '编辑器「返回」回到模组页');
  ctx.note('fault-injection：(1) 同 context 第二标签页打开同分支；(2) 第二标签页直写 IDB updated 模拟另一处更新；(3a) context.route 延迟 1200ms 后 abort worker 脚本；(3b) 按住创建 60 月让出处后 worker 内 throw 模拟崩溃；(4) context.route abort editor 懒块。');
};

ITEMS.B26 = async (ctx) => {
  ctx.metric('limits', { MAX_FILE, MAX_TEXT, engine: ENGINE_VERSION });
  const page0 = await ctx.page();
  await page0.goto(BASE_URL);
  await page0.getByText('还没有世界').waitFor();
  await newWorldForm(page0, { name: 'B26夹具', seed: 'b26-fixture', startLabel: '第一代', scalePrefix: '小：' });
  await button(page0, '创建世界').click();
  await waitStart(page0, 120000);
  await page0.getByRole('button', { name: /^直接用/ }).click();
  await waitShell(page0);
  await nav(page0, 'saves');
  await page0.locator('#share').waitFor();
  const limitText = '压缩后的世界文件不超过 16 MiB，解压后不超过 64 MiB。';
  const shareNote = (await page0.locator('#share p.muted').first().innerText()).trim();
  ctx.metric('shareLimitText', shareNote);
  ctx.ok(shareNote === limitText, '（a）存档页「分享」区直接可见上限说明（含指定句子）');
  await page0.locator('#share').scrollIntoViewIfNeeded();
  ctx.ok(inViewport(await page0.locator('#share p.muted').first().boundingBox(), page0.viewportSize()), '（a）截图前分享区上限说明在视口内（B26-01 拍入分享区）');
  await ctx.shot(page0, 'share-limit');
  const baseExport = await exportWorld(page0);
  const baseBody = parseDownloadJson(baseExport.bytes);
  ctx.metric('baseExport', { bytes: baseExport.bytes.length, events: baseBody.events.length });
  ctx.ok(baseExport.bytes.length < MAX_FILE, `正常世界导出 ${baseExport.bytes.length} 字节，远小于 16 MiB`);

  // 合成超大档：解压文本恰达 64 MiB 字节上限，推进后导出文本（按码元计）越过上限。
  const fixture = buildOversizeFixture(baseBody, ENGINE_VERSION);
  ctx.metric('oversizeFixture', { events: fixture.events.length, fileChars: fixture.fileChars, extraBytes: fixture.extraBytes, exportLen: fixture.exportLen, neededGrowth: fixture.neededGrowth, gzipBytes: fixture.gzip.length });
  ctx.ok(fixture.exportLen <= MAX_TEXT, '（夹具说明）导入时导出长度尚在上限内，需推进后越限');
  const pageBig = await ctx.page();
  await pageBig.goto(BASE_URL);
  await pageBig.getByText('还没有世界').waitFor();
  ctx.note('staged：合成超大档 33,432 事件，解压文本恰达 64 MiB 字节上限内（fileChars 67,107,178）；推进 5 个月后导出文本越限；>16 MiB 与 80 MiB 压缩炸弹为合成文件。');
  const importStart = Date.now();
  await importWorldInput(pageBig, { name: 'b26-oversize.shinobi', buffer: fixture.gzip });
  await waitShell(pageBig, 300000);
  ctx.metric('oversizeImportMs', Date.now() - importStart);
  const afterImport = await readIdb(pageBig);
  ctx.metric('oversizeAfterImport', { branches: afterImport.branches.length, hash: afterImport.branches[0].hash, events: afterImport.branches[0].events, chunks: afterImport.chunkCount });
  ctx.ok(afterImport.branches.length === 1 && afterImport.branches[0].events === fixture.events.length && afterImport.branches[0].hash === fixture.hash, '合成大档导入成功（解压文本恰达 64 MiB 上限内，事件数与哈希一致）');
  let branchNow = afterImport.branches[0];
  let growthRounds = 0;
  while (growthRounds < 10) {
    const added = branchNow.events - fixture.events.length;
    if (added * 50 >= fixture.neededGrowth + 5000) break;
    await advanceViaPopover(pageBig, 12);
    growthRounds += 1;
    branchNow = (await readIdb(pageBig)).branches[0];
  }
  ctx.metric('growthRounds', growthRounds);
  ctx.metric('afterGrowth', { month: branchNow.month, events: branchNow.events, added: branchNow.events - fixture.events.length });
  ctx.ok(branchNow.events - fixture.events.length > 0 && (branchNow.events - fixture.events.length) * 50 >= fixture.neededGrowth + 5000, '推进后事件增长足以让导出文本越过 64 MiB 上限');
  const preFailure = { hash: branchNow.hash, events: branchNow.events, updated: branchNow.updated, revision: branchNow.revision, month: branchNow.month };
  await nav(pageBig, 'saves');
  await pageBig.locator('#share').waitFor();
  let downloaded = null;
  const onDownload = (download) => { downloaded = download; };
  pageBig.on('download', onDownload);
  const toastPromise = waitToast(pageBig, /世界过大，无法导出|导出文件超过 16 MiB/, 300000).then((text) => ({ toast: text }));
  const downloadPromise = pageBig.waitForEvent('download', { timeout: 300000 }).then((download) => ({ download }));
  await pageBig.locator('#share').getByRole('button', { name: '导出世界文件', exact: true }).click();
  const outcome = await Promise.race([toastPromise, downloadPromise]);
  pageBig.off('download', onDownload);
  ctx.ok(!('download' in outcome) && downloaded === null, '（b）超限导出不产出文件（没有触发下载）');
  const failureToast = outcome.toast;
  ctx.metric('overLimitToast', failureToast);
  ctx.ok(failureToast === '世界过大，无法导出' || failureToast === '导出文件超过 16 MiB', `（b）超限导出失败给中文原因（${failureToast}）`);
  const afterFailure = (await readIdb(pageBig)).branches[0];
  ctx.ok(afterFailure.hash === preFailure.hash && afterFailure.events === preFailure.events && afterFailure.updated === preFailure.updated && afterFailure.revision === preFailure.revision, '（b）超限导出是纯读：失败后存档 hash/events/updated/revision 不变');
  await pageBig.locator('#share').scrollIntoViewIfNeeded();
  ctx.ok(inViewport(await pageBig.locator('#share p.muted').first().boundingBox(), pageBig.viewportSize())
    && inViewport(await pageBig.locator('.notices .notice').last().boundingBox(), pageBig.viewportSize()),
    '（b）截图时分享区两条上限说明与失败提示同时在视口内（B26-02）');
  await ctx.shot(pageBig, 'export-too-large');
  await dismissNotices(pageBig);
  ctx.ok(await button(pageBig, '过一个月').isEnabled(), '（b）导出失败后界面可继续操作');
  await button(pageBig, '保存快照').click();
  await waitToast(pageBig, '快照已保存。');
  await dismissNotices(pageBig);
  const withSnapshot = await readIdb(pageBig);
  const snapshot = withSnapshot.points.find((point) => point.kind === 'snapshot');
  ctx.ok(snapshot !== undefined && snapshot.hash === preFailure.hash && snapshot.events === preFailure.events, '（c）失败后本地可存快照（快照 hash/events 与失败前一致）');
  await advanceOne(pageBig);
  const afterAdvance = (await readIdb(pageBig)).branches[0];
  ctx.ok(afterAdvance.month === preFailure.month + 1 && afterAdvance.events > preFailure.events, '（c）失败后可继续推进（月 +1、事件增加）');
  await pageBig.reload();
  await pageBig.locator('.menu').waitFor();
  await pageBig.getByRole('button', { name: /继续「|打开/ }).first().click();
  await waitShell(pageBig, 180000);
  await waitMonth(pageBig, START_MONTH_TEXT(afterAdvance.month));
  const afterReload = (await readIdb(pageBig)).branches[0];
  ctx.ok(afterReload.hash === afterAdvance.hash && afterReload.events === afterAdvance.events && afterReload.updated === afterAdvance.updated, '（c）刷新后可继续读（hash/events 与推进结果一致，未受失败影响）');
  await ctx.shot(pageBig, 'after-reload-big-world');

  // (d) 拒收 >16 MiB 与压缩炸弹，零写入。
  const pageD = await ctx.page();
  await pageD.goto(BASE_URL);
  await pageD.getByText('还没有世界').waitFor();
  await importWorldInput(pageD, { name: 'b26-17mib.shinobi', buffer: Buffer.alloc(17 * 1024 * 1024, 65) });
  const hugeToast = await waitToast(pageD, '文件超过 16 MiB');
  ctx.metric('hugeFileToast', hugeToast);
  ctx.ok(hugeToast === '文件超过 16 MiB', '（d）导入 >16 MiB 被拒并给中文原因');
  await dismissNotices(pageD);
  const bomb = gzipSync(Buffer.alloc(80 * 1024 * 1024, 48));
  ctx.metric('bombBytes', bomb.length);
  await importWorldInput(pageD, { name: 'b26-bomb.shinobi', buffer: bomb });
  const bombToast = await waitToast(pageD, '文件内容过大', 60000);
  ctx.metric('bombToast', bombToast);
  ctx.ok(bombToast === '文件内容过大', '（d）压缩炸弹在解压途中被拒并给中文原因');
  const zeroWrite = await readIdb(pageD);
  ctx.metric('rejectedZeroWrite', { timelines: zeroWrite.timelines.length, branches: zeroWrite.branches.length, chunks: zeroWrite.chunkCount, mods: zeroWrite.mods.length });
  ctx.ok(zeroWrite.timelines.length === 0 && zeroWrite.branches.length === 0 && zeroWrite.chunkCount === 0 && zeroWrite.mods.length === 0, '（d）被拒导入零写入（timelines/branches/chunks/mods 均为 0）');
  ctx.ok(await pageD.getByText('还没有世界').count() === 1, '（d）被拒导入后菜单仍无世界');
  await ctx.shot(pageD, 'rejected-import-zero-write');
};

// ==== 运行与 manifest ====
const GIT_HEAD = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT }).toString().trim();
const GIT_BRANCH = execFileSync('git', ['branch', '--show-current'], { cwd: ROOT }).toString().trim();
const commandLine = ['CHROMIUM_PATH=… node tools/consolidation-evidence.mjs', ...ARGS].join(' ');
log(`合仓 E1 真实浏览器验收证据：项=${selected.join(',')} 输出=${OUT_REL}`);
log(`基线 HEAD=${GIT_HEAD} 分支=${GIT_BRANCH} 引擎=${ENGINE_VERSION} 浏览器=${BROWSER_LABEL}`);

for (const id of selected) {
  if (ITEMS[id] === undefined) throw new Error(`没有驱动：${id}`);
  await runItem(id, ITEMS[id]);
}

await browser.close().catch(() => undefined);
if (server !== null) server.kill();

const DEFAULT_UNVERIFIED = {
  B01: '未在真手机上重走；剧本开局直接进入游戏，未在剧本世界里再走选人屏（裁定：剧本自带主角语义）',
  B08: '未在不同浏览器内核或跨设备上验证；未验证旧版存档导入（不承诺兼容）',
  B11: '越权拒绝用 staged 夹具（导入只带「发布合约」委托的世界）；未从自然路径造出仅持委托的主角；未测到期后辞职/死亡引起的委托删除',
  B16: '取消依赖按住后台线程让出处，不依赖机器速度；未在手机尺寸重走',
  B18: '事件 id 为纯数字，文本扫描无法区分普通数字，未逐个比对；页面文本内部编号按命中模式检查',
  B20: '夹具为自带剧本包世界未内嵌导出；未测第三方外置模组包与嵌入模组自动安装',
  B21: '按裁定不要求旧版对向页，未测试该内容；未测手机 390px 布局',
  B25: '故障注入为页面层模拟（脚本拦截、worker 内抛错、直写 IDB 模拟另一处更新），不是真实断网或第二台设备；未测 Firefox/Safari 的 navigator.locks 差异',
  B26: '超大档与压缩炸弹为合成夹具；未验证导出 >16 MiB 压缩分支（本夹具走文本超 64 MiB 分支）；未测低内存手机',
};
for (const item of itemResults.values()) {
  if (item.unverified.length === 0 && DEFAULT_UNVERIFIED[item.id] !== undefined) item.unverified.push(DEFAULT_UNVERIFIED[item.id]);
  for (const file of item.screenshots) {
    const path = join(OUT, file);
    if (!existsSync(path) || statSync(path).size <= 0) throw new Error(`截图不存在或为空：${file}`);
  }
}
const failed = [...itemResults.values()].filter((item) => item.verdict !== 'PASS');
const manifest = [];
manifest.push('# 合仓 E1 · 重写基线真实浏览器验收证据包', '');
manifest.push(`- 运行日期：${today}`);
manifest.push('- 工作树：仓库根（相对）');
manifest.push(`- 分支：\`${GIT_BRANCH}\``);
manifest.push(`- 本轮 HEAD：\`${GIT_HEAD}\``);
manifest.push(`- 唯一引擎版本（\`ENGINE_VERSION\`）：\`${ENGINE_VERSION}\``);
manifest.push(`- 上限口径（读取自 src/store/portable.ts）：MAX_FILE = ${MAX_FILE} 字节，MAX_TEXT = ${MAX_TEXT} 字节`);
manifest.push(`- 浏览器：\`${BROWSER_LABEL}\``);
manifest.push(`- Node：\`${process.version}\``);
manifest.push(`- 运行命令：\`${commandLine}\``);
manifest.push('- 运行日志：`run.log`');
manifest.push(`- 总判定：**${failed.length === 0 ? '通过' : `失败 ${failed.length} 项`}**（通过 ${selected.length - failed.length}/${selected.length}）`);
manifest.push('', '> 本文件由 `tools/consolidation-evidence.mjs` 生成，请勿手改结果字段。', '');
manifest.push('## 汇总', '', '| 项 | 判定 | 方式 | 截图 | 说明 |', '|---|---|---|---|---|');
for (const item of itemResults.values()) {
  const note = item.failed === null ? `${item.assertions.length} 条断言通过` : `失败：${item.failed.replace(/\|/g, '\\|').slice(0, 120)}`;
  manifest.push(`| ${item.id} | ${item.verdict} | ${item.mode} | ${item.screenshots.length} | ${note} |`);
}
manifest.push('');
for (const item of itemResults.values()) {
  manifest.push(`## ${item.id} ${item.title}`, '');
  manifest.push(`- 判定：**${item.verdict}**${item.failed === null ? '' : `（失败：${item.failed}）`}`);
  manifest.push(`- 方式：${item.mode}`);
  manifest.push('- 断言清单（对应驱动代码）：');
  for (const assertion of item.assertions) manifest.push(`  - [${assertion.ok ? 'x' : ' '}] ${assertion.text}`);
  if (item.assertions.length === 0) manifest.push('  - （运行在首条断言前失败）');
  manifest.push('- 关键实测值：');
  manifest.push('```json');
  manifest.push(JSON.stringify(item.metrics, null, 2).split('\n').join('\n'));
  manifest.push('```');
  manifest.push('- 截图：');
  for (const file of item.screenshots) manifest.push(`  - [${file}](./${file})`);
  manifest.push('- 备注：');
  if (item.notes.length === 0) manifest.push('  - 无');
  for (const note of item.notes) manifest.push(`  - ${note}`);
  manifest.push('- 未验证点：');
  if (item.unverified.length === 0) manifest.push('  - 无');
  for (const entry of item.unverified) manifest.push(`  - ${entry}`);
  if (item.pageErrors.length > 0 || item.consoleErrors.length > 0) {
    manifest.push('- 页面错误/控制台错误：');
    for (const text of [...item.pageErrors, ...item.consoleErrors].slice(0, 30)) manifest.push(`  - \`${text.replace(/`/g, "'")}\``);
  }
  manifest.push('');
}
manifest.push('## 说明', '');
manifest.push('- 所有截图均为本次真实浏览器运行（Chromium/Chrome for Testing + playwright-core + vite preview）产出，每张 PNG 文件 >0 字节。');
manifest.push('- 断言失败时工具以非 0 退出码结束，并在该项 99-fail 截图与本节记录失败信息；不会跳过断言或把失败写成通过。');
manifest.push('- 本证据包不含 Node 探针数或旧仓证据；旧仓资料只作验收含义来源。');
writeFileSync(join(OUT, 'manifest.md'), `${manifest.join('\n')}\n`);
flushLog();
log(`\n合仓 E1 浏览器验收证据：通过 ${selected.length - failed.length}/${selected.length}${failed.length === 0 ? '' : `，失败：${failed.map((item) => item.id).join(',')}`}`);
log(`manifest：${join(OUT_REL, 'manifest.md')}`);
log(`日志：${join(OUT_REL, 'run.log')}`);
const ABS_PATH_RE = /\/Users\/|\/home\/|\/private\/|\/var\/folders\/|^[A-Za-z]:\\/;
const findAbsolutePaths = (name) => {
  const hits = [];
  for (const [index, line] of readFileSync(join(OUT, name), 'utf8').split('\n').entries()) {
    if (ABS_PATH_RE.test(line)) hits.push(`${name}:${index + 1}: ${line}`);
  }
  return hits;
};
const leaks = [...findAbsolutePaths('manifest.md'), ...findAbsolutePaths('run.log')];
if (leaks.length > 0) {
  console.error('证据文本命中本机绝对路径：');
  for (const hit of leaks) console.error(`  ${hit}`);
  process.exit(1);
}
if (failed.length > 0) {
  console.error(`失败项：${failed.map((item) => `${item.id}（${item.failed}）`).join('；')}`);
  process.exit(1);
}
