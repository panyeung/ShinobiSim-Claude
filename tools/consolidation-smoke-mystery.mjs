// 合仓 GAP-EVID-MYSTERY 真实浏览器补证：B15 六种秘境操作（confront_creature / offer_pact /
// break_pact / transfer_artifact / enter_realm / leave_realm）各自至少一次成功与一次有原因禁用。
// 裁定来源：architect t_0abd71bc 评论 #1373 的 B15「等价」判据。纯证据，不改产品。
// 用法：先 npm run build，再 node tools/consolidation-smoke-mystery.mjs。默认端口 4190，可用 EVIDENCE_PORT 覆盖。
// 只写 .tmp/；不直接写库。
//
// staged 夹具统一来源：在界面新建标准世界（种子 gap-evid-mystery、中型规模、第一代）并点预选人物开始后，
// 从「存档」页导出一份底档；每个夹具都从这份导出档 clone，按下述改动调整若干世界字段，再用 src/engine/util.ts
// 同写的 canonical/hashOf 重算顶层 hash，经主菜单「导入世界文件」进入真实界面与 IndexedDB。
// 世界不变量（verify/import 会检查）：钱的总量守恒、人口守恒、artifact 持有者与 ruins.held 对得上、
// 灵界访客最多一人且人在灵界时 visitor 指向他、契约的 partner/settlement/kind 合法。
// 改动不碰任何产品代码、不写 IndexedDB；每个夹具函数逐条列明改了什么：
//   1. 驱赶夹具：主角改为一名无官职、无契约、无觉醒、无文物、非人柱力的成年人；把异兽 x1 放到主角所在省，
//      重置其记忆/目标；把 creature 随机流计数器调到下一个抽样必定命中 confrontChance（确定性成功，不是失手重试）。
//   2. 立约夹具：主角同为无官职无委托者（无权动用公中存量）；把遗迹 u1 设为已破封可立约（broken/open），
//      主角移到 u1 所在省；offerings 写入「已连着供奉 2 个月（last=上个月）」；从当地镇库挪 5 钱给主角（总钱数不变）。
//   3. 毁约正例夹具：给主角补一条与 x1 的兽契（settlement=当地主城，until=当月+24，breaches=0，own=true）。
//      毁约负例夹具：同上再让主角身在 e1 灵界（e1 open=true visitor=主角 inside=2 trap=0；u1 已破封 open）。
//   4. 赠送正例夹具：把文物 a1 从遗迹 u1 改到主角手里（清 u1.held，补一条 recovered 来源），选一名同省、
//      无文物、名字唯一的成年人作为受赠者并移到主角所在省。负例夹具：同上，再把 a2/a3/a4 改到受赠者手里（满 3 件）。
//   5. 进/出灵界正例夹具：主角移到 u1 所在省；u1 已破封 open、realm e1 open=true；当地主城库存材料补足到至少 10；
//      按 A1 由当地主事委托主角 spend 权限（until=当月+60，id=d-b15-s4）使界面显示公中出材料；进入后用同一页面的离开灵界完成正例。
//   6. 进灵界负例夹具：主角在 u1 所在省，u1 保持封存、e1.open=false。
//      离开灵界负例夹具：主角在 e1 内（e1 open=true visitor=主角 inside=2 trap=1 passes=0 fails=1；u1 已破封 open）。
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { gunzipSync, gzipSync } from 'node:zlib';
import { chromium } from 'playwright-core';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.EVIDENCE_PORT ?? 4190);
const BASE_URL = `http://localhost:${PORT}/`;
const TMP = join(ROOT, '.tmp');
const SHOT_DIR = join(TMP, 'mystery-smoke');

if (!existsSync(join(ROOT, 'dist', 'index.html'))) throw new Error('没有 dist：请先 npm run build');
mkdirSync(SHOT_DIR, { recursive: true });

// ---- 引擎常量与拒绝原因：从源码读取，不在脚本里另钉一份文案 ----
const readSource = (relative) => readFileSync(join(ROOT, relative), 'utf8');
const contentSource = readSource('src/engine/content.ts');
const reasonsSource = readSource('src/engine/reasons.ts');
const parseDefs = (pattern, build) => [...contentSource.matchAll(pattern)].map(build);
const RUINS = parseDefs(/id: '(u\d+)', name: '([^']+)', desc: '[^']+', provinces: \[[^\]]*\], ward: \d+, realm: '(e\d+)'/g,
  (m) => ({ id: m[1], name: m[2], realm: m[3] }));
const REALMS = parseDefs(/id: '(e\d+)', name: '([^']+)', desc: '[^']+', ruin: '(u\d+)'/g,
  (m) => ({ id: m[1], name: m[2], ruin: m[3] }));
const CREATURES = parseDefs(/id: '(x\d+)', name: '([^']+)', desc: '[^']+', provinces: \[[^\]]*\], might: (\d+)/g,
  (m) => ({ id: m[1], name: m[2], might: Number(m[3]) }));
const ARTIFACTS = parseDefs(/id: '(a\d+)', name: '([^']+)', desc: '[^']+', capability: '[a-z]+', band: (\d+)/g,
  (m) => ({ id: m[1], name: m[2], band: Number(m[3]) }));
const PACTS = parseDefs(/id: '([a-z_]+)', name: '([^']+)', desc: '[^']+', patron: '[a-z]+', resource: '[a-z]+', tithe: (\d+), term: (\d+)/g,
  (m) => ({ id: m[1], name: m[2], tithe: Number(m[3]), term: Number(m[4]) }));
const requireDef = (list, id, what) => {
  const found = list.find((item) => item.id === id);
  if (found === undefined) throw new Error(`读不到基础内容的${what}：${id}`);
  return found;
};
const RUIN_U1 = requireDef(RUINS, 'u1', '遗迹');
const REALM_E1 = requireDef(REALMS, 'e1', '灵界');
const BEAST_X1 = requireDef(CREATURES, 'x1', '异兽');
const ARTIFACT_A1 = requireDef(ARTIFACTS, 'a1', '文物');
const ARTIFACT_A2 = requireDef(ARTIFACTS, 'a2', '文物');
const ARTIFACT_A3 = requireDef(ARTIFACTS, 'a3', '文物');
const ARTIFACT_A4 = requireDef(ARTIFACTS, 'a4', '文物');
const PACT_BEAST = requireDef(PACTS, 'beast_bond', '契约');
const PACT_SPIRIT = requireDef(PACTS, 'spirit_covenant', '契约');
const reasonOf = (code) => {
  const found = reasonsSource.match(new RegExp(`^\\s*${code}: '([^']+)'`, 'm'));
  if (found === null) throw new Error(`读不到拒绝原因：${code}`);
  return found[1];
};
const R = {
  alreadyActed: reasonOf('ALREADY_ACTED'),
  realmClosed: reasonOf('REALM_CLOSED'),
  realmTrapped: reasonOf('REALM_TRAPPED'),
  pactUnprepared: reasonOf('PACT_UNPREPARED'),
  pactLimit: reasonOf('PACT_LIMIT'),
  inRealm: reasonOf('IN_REALM'),
  artifactHolderCap: reasonOf('ARTIFACT_HOLDER_CAP'),
  captive: reasonOf('CAPTIVE'),
};

// ---- 真实引擎探针：用项目自己的 check() 复核界面禁用原因，不另写一套判据 ----
const TSX = join(ROOT, 'node_modules', '.bin', 'tsx');
const runEngine = (source, payload) => {
  const run = spawnSync(TSX, ['-e', source], { cwd: ROOT, input: JSON.stringify(payload), encoding: 'utf8', maxBuffer: 128 * 1024 * 1024 });
  if (run.status !== 0) throw new Error(`引擎探针失败：${(run.stderr || run.stdout || '').trim().slice(0, 600)}`);
  return JSON.parse(run.stdout);
};
const CHECK_SOURCE = `
import { readFileSync } from 'node:fs';
import { buildContent } from './src/mods/build';
import { check } from './src/engine/commands';
const input = JSON.parse(readFileSync(0, 'utf8'));
const { content } = buildContent(input.mods ?? []);
const out = {};
for (const item of input.cases) out[item.name] = check(item.world, content, item.command);
console.log(JSON.stringify(out));
`;
const realChecks = (cases, mods = []) => runEngine(CHECK_SOURCE, { cases, mods });

// ---- 与 src/engine/util.ts 同写法：键按码元序排列的 JSON 取 sha256 ----
const canonical = (value) => {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number') return String(Object.is(value, -0) ? 0 : value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
};
const hashOf = (value) => createHash('sha256').update(canonical(value), 'utf8').digest('hex');
const decodeSave = (bytes) => JSON.parse(gunzipSync(bytes).toString('utf8'));
const encodeSave = (save) => gzipSync(Buffer.from(JSON.stringify(save), 'utf8'));
const makeFixture = (base, name, mutate) => {
  const save = structuredClone(base);
  save.name = name;
  const info = mutate(save.world, save);
  save.hash = hashOf(save.world);
  return { save, info };
};

// ---- 与引擎同写的百分比、成算与随机抽样（只用于复算界面显示值与确定夹具抽样） ----
const percentText = (bp) => `${(bp / 100).toFixed(bp % 100 === 0 ? 0 : 1)}%`;
const masteryBP = (xp) => Math.floor((10000 * xp) / (xp + 1000));
// 与 src/engine/systems/supernatural.ts 的 confrontChance 同一写法（夹具保证 power=0：无觉醒、无契约、无文物、无人柱力）。
const confrontChanceOf = (might, person) => {
  const attrs = Math.floor((person.attr.str + person.attr.agi + person.attr.foc) / 6);
  const best = Math.max(person.skills.ninjutsu, person.skills.taijutsu, person.skills.genjutsu);
  return Math.max(1000, Math.min(9000, 5000 + Math.floor((attrs + masteryBP(best) - 2500 - might) / 2)));
};
// 与 src/engine/rng.ts 的 draw 同一写法，用来把夹具的随机流计数器调到确定命中的位置。
const mixBits = (value) => {
  let h = value | 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
};
const hashText = (text, seed) => {
  let h = seed ^ text.length;
  for (let i = 0; i < text.length; i += 1) {
    h = Math.imul(h ^ text.charCodeAt(i), 0x5bd1e995);
    h ^= h >>> 15;
  }
  return mixBits(h);
};
const drawAt = (seed, count, stream, bound) => {
  const name = `${seed}\u0000${stream}`;
  const a = hashText(name, 0x9e3779b9);
  const b = hashText(name, 0x7f4a7c15);
  const word = mixBits(mixBits(a + Math.imul(count + 1, 0x9e3779b9)) ^ (b + count));
  return Math.floor((word / 0x1_0000_0000) * bound);
};

// ---- 断言与进程管理 ----
let assertions = 0;
const failures = [];
const ok = (condition, text) => {
  assertions += 1;
  if (condition) {
    console.log(`  通过：${text}`);
    return true;
  }
  failures.push(text);
  console.log(`  失败：${text}`);
  return false;
};

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: 'pipe' });
await new Promise((ready, reject) => {
  const timer = setTimeout(() => reject(new Error('预览服务 20 秒内没有启动')), 20000);
  server.stdout.on('data', (data) => {
    if (String(data).includes(String(PORT))) {
      clearTimeout(timer);
      ready(true);
    }
  });
  server.on('exit', (code) => {
    clearTimeout(timer);
    reject(new Error(`预览服务退出：${code}`));
  });
});
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});

// ---- 浏览器辅助（与 consolidation-smoke-world.mjs 同一风格） ----
// 旁听真实 Worker 协议（同 pace 在导航前注入）：记录线程实例、请求号、方法、参数与完整回包；
// 只读观察，不改请求，也不写 IndexedDB。
const instrumentWorker = () => {
  window.__evidWorkers = [];
  const NativeWorker = window.Worker;
  let seq = 0;
  window.Worker = class EvidenceWorker extends NativeWorker {
    constructor(...args) {
      super(...args);
      seq += 1;
      const log = { worker: seq, requests: [], replies: [] };
      window.__evidWorkers.push(log);
      const post = this.postMessage.bind(this);
      this.postMessage = (message, ...rest) => {
        if (message !== null && typeof message === 'object' && typeof message.id === 'number') {
          log.requests.push({ worker: seq, id: message.id, method: message.method, args: message.args, at: Math.round(performance.now()) });
        }
        return post(message, ...rest);
      };
      this.addEventListener('message', (event) => {
        const data = event.data;
        if (data !== null && typeof data === 'object' && typeof data.id === 'number') log.replies.push(data);
      });
    }
  };
};
const openPage = async () => {
  const context = await browser.newContext({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: 1, locale: 'zh-CN', acceptDownloads: true });
  await context.addInitScript(instrumentWorker);
  const page = await context.newPage();
  const errors = [];
  page.setDefaultTimeout(20000);
  page.on('pageerror', (error) => errors.push(String(error?.message ?? error)));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto(BASE_URL);
  return { context, page, errors };
};
// 已完成的协议记录：每个请求带线程实例、请求号、方法、参数与最终回包摘要。
const protocolLog = (page) => page.evaluate(() => {
  const out = [];
  for (const worker of window.__evidWorkers ?? []) {
    const final = new Map();
    for (const reply of worker.replies) if (!('progress' in reply)) final.set(reply.id, reply);
    for (const request of worker.requests) {
      const reply = final.get(request.id);
      let kind = 'pending';
      let branchKey = null;
      let revision = null;
      let month = null;
      if (reply !== undefined) {
        if ('error' in reply) kind = `error:${reply.error?.code ?? ''}`;
        else {
          kind = 'result';
          const result = reply.result;
          if (result !== null && typeof result === 'object') {
            if (result.branch && typeof result.branch.key === 'string') branchKey = result.branch.key;
            if (result.world && typeof result.world === 'object') {
              if (typeof result.world.revision === 'number') revision = result.world.revision;
              if (typeof result.world.month === 'number') month = result.world.month;
            }
          }
        }
      }
      out.push({ worker: request.worker, id: request.id, method: request.method, args: request.args, at: request.at, kind, branchKey, revision, month });
    }
  }
  return out;
});
// 只读查 IndexedDB：核对协议回包、当前分支键与库内 revision/哈希一致，不写库造结果。
const dbBranchMeta = (page) => page.evaluate(async () => {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('shinobi-chronicles-rebuild');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    const branches = await new Promise((resolve, reject) => {
      const tx = db.transaction('branches', 'readonly');
      const request = tx.objectStore('branches').getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const branch = branches.sort((a, b) => b.updated - a.updated)[0];
    return branch === undefined ? null : {
      key: branch.key, name: branch.name, hash: branch.hash, events: branch.events,
      revision: branch.world.revision, month: branch.world.month, pacts: branch.world.pacts, summary: branch.summary,
    };
  } finally {
    db.close();
  }
});
const samePacts = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const button = (scope, name, exact = true) => scope.getByRole('button', { name, exact });
const escapeRe = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const field = (scope, label) => scope.getByText(label, { exact: true }).first().locator('xpath=ancestor::label[contains(@class,"field")]');
const ariaDisabled = async (locator) => (await locator.getAttribute('aria-disabled')) === 'true';
const doOf = (scope, text) => scope.locator('span.do').filter({ hasText: text }).first();
const doReason = async (doLocator) => {
  const small = doLocator.locator('small');
  return (await small.count()) === 0 ? '' : (await small.first().innerText()).trim();
};
const doState = async (holder) => {
  const btn = holder.locator('button').first();
  return { disabled: await ariaDisabled(btn), label: (await btn.innerText()).trim(), reason: await doReason(holder) };
};
const dismissNotices = async (page) => {
  const entries = await page.locator('.notices .notice button').all();
  for (const entry of entries) await entry.click({ timeout: 1000 }).catch(() => undefined);
};
const waitNotice = async (page, pattern, timeout = 20000) => {
  const item = page.locator('.notices .notice span').filter({ hasText: pattern }).last();
  await item.waitFor({ state: 'visible', timeout });
  return (await item.innerText()).trim();
};
const factsOf = async (scope) => scope.locator('dl.facts').first().evaluate((dl) => {
  const out = {};
  for (const row of dl.querySelectorAll(':scope > div')) {
    out[row.querySelector('dt')?.textContent?.trim() ?? ''] = row.querySelector('dd')?.textContent?.trim() ?? '';
  }
  return out;
});
const shot = async (page, name) => {
  try {
    await page.screenshot({ path: join(SHOT_DIR, `${name}.png`) });
    console.log(`  截图：.tmp/mystery-smoke/${name}.png`);
  } catch {
    // 页面已关闭时忽略截图失败。
  }
};

const NAV_GROUPS = {
  home: '近况', skills: '自己', projects: '自己', contracts: '自己', combat: '自己', family: '自己',
  map: '世界', nations: '世界', mystery: '世界', intel: '世界',
  people: '人物', ranks: '人物', chronicle: '记载', lore: '记载', saves: '系统', settings: '系统',
};
const PAGE_NAMES = {
  home: '近况', map: '地图', people: '人物', skills: '修行', projects: '项目', contracts: '合约', combat: '交锋', family: '家族',
  nations: '天下', ranks: '榜单', mystery: '秘境', intel: '情报', chronicle: '编年史', lore: '风物志', saves: '存档', settings: '设置',
};
async function nav(page, id) {
  const group = NAV_GROUPS[id];
  const rail = page.locator('.rail');
  await rail.waitFor();
  await rail.getByRole('button', { name: group, exact: true }).click();
  const multi = ['自己', '世界', '人物', '记载', '系统'].includes(group);
  if (multi) await page.locator('main .page-tabs').getByRole('button', { name: new RegExp(`^${PAGE_NAMES[id]}`) }).click();
  await page.waitForFunction((name) => document.querySelector('main.page > h1')?.textContent === name, PAGE_NAMES[id]);
}
async function mysteryTab(page, label) {
  await page.locator('main .mystery-tabs').getByRole('button', { name: new RegExp(`^${escapeRe(label)}`) }).click();
}
async function exportSave(page) {
  await nav(page, 'saves');
  await page.locator('#share').waitFor();
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 120000 }),
    page.locator('#share').getByRole('button', { name: '导出世界文件', exact: true }).click(),
  ]);
  const path = await download.path();
  if (path === null) throw new Error('导出没有拿到世界文件');
  return decodeSave(readFileSync(path));
}
async function importSave(page, save) {
  if ((await page.locator('.shell').count()) > 0) {
    await nav(page, 'saves');
    await button(page, '回到主菜单').click();
  } else if ((await page.locator('.start').count()) > 0) {
    await button(page, '回到主菜单').click();
  }
  await page.locator('.menu').waitFor();
  await page.locator('.menu input[type=file][accept*=".shinobi"]').setInputFiles({
    name: 'world-b15.shinobi', mimeType: 'application/gzip', buffer: encodeSave(save),
  });
  await page.getByText('世界已导入').waitFor();
  await page.locator('.shell').waitFor();
  await dismissNotices(page);
}
async function createWorldForm(page, { name, seed, startLabel = '第一代' }) {
  await page.getByText('还没有世界').waitFor();
  await button(page, '开始新的世界').click();
  await page.getByLabel('世界的名字（可不填）').fill(name);
  await page.getByRole('textbox', { name: '种子' }).fill(seed);
  await field(page, '从何时开始').locator('select').selectOption({ label: startLabel });
  await button(page, '创建世界').click();
  await page.locator('.start').waitFor();
}
async function choosePresetStart(page) {
  await page.getByRole('button', { name: /^直接用/ }).click();
  await page.locator('.shell').waitFor();
}
async function setAllView(page) {
  await nav(page, 'intel');
  await page.locator('[role="group"][aria-label="视角"]').getByRole('button', { name: '全知', exact: true }).click();
  await page.waitForFunction(() => (document.querySelector('.when span')?.textContent ?? '').includes('全知视角'));
  await dismissNotices(page);
}
const sameSave = (a, b) => a.hash === b.hash && hashOf(a.world) === hashOf(b.world) && a.events.length === b.events.length;

// ---- 夹具整备（不变量按 src/engine/invariants.ts 保持） ----
const mainTown = (world, province) => world.settlements.filter((item) => item.province === province)
  .sort((a, b) => b.population - a.population || (a.id < b.id ? -1 : 1))[0];
const selectPlayer = (world, { uniqueName = false } = {}) => {
  const eligible = (person) => person.died === null && person.captive === null && person.activity === null
    && !person.loc.startsWith('e') && world.month - person.born >= 216
    && !world.offices.some((office) => office.holder === person.id)
    && !world.delegations.some((item) => item.to === person.id || item.from === person.id)
    && !(world.beasts ?? []).some((beast) => beast.host === person.id)
    && !world.awakenings.some((item) => item.person === person.id)
    && !world.pacts.some((item) => item.partner === person.id)
    && !world.artifacts.some((item) => item.holder.kind === 'person' && item.holder.id === person.id)
    && !world.player.former.includes(person.id)
    && (!uniqueName || world.people.filter((other) => other.name === person.name).length === 1);
  const person = world.people.find(eligible);
  if (person === undefined) throw new Error('夹具找不到可用的成年主角');
  world.player.id = person.id;
  world.player.chosen = true;
  world.player.former = world.player.former.filter((id) => id !== person.id);
  world.player.heir = null;
  world.player.will = null;
  world.player.charge = null;
  world.player.match = null;
  return person;
};
const pickRecipient = (world, me) => {
  const eligible = (person) => person.id !== me.id && person.died === null && person.captive === null
    && person.activity === null && !person.loc.startsWith('e') && world.month - person.born >= 216
    && world.people.filter((other) => other.name === person.name).length === 1
    && !world.artifacts.some((item) => item.holder.kind === 'person' && item.holder.id === person.id);
  const person = world.people.find(eligible);
  if (person === undefined) throw new Error('夹具找不到可用的受赠者');
  person.loc = me.loc;
  person.activity = null;
  return person;
};
const moveCoinsTo = (world, personId, target) => {
  const person = world.people[personId];
  if (person.coins >= target) return;
  const need = target - person.coins;
  const town = world.settlements.find((item) => item.stock.coins >= need);
  if (town === undefined) throw new Error('夹具找不到可挪钱给主角的镇子');
  town.stock.coins -= need;
  person.coins += need;
};
const moveArtifactToPerson = (world, artifactId, personId) => {
  const artifact = world.artifacts.find((item) => item.id === artifactId);
  if (artifact === undefined || artifact.status !== 'intact') throw new Error(`夹具缺少可用文物：${artifactId}`);
  const old = artifact.holder;
  if (old.kind === 'ruin') {
    const ruin = world.ruins.find((item) => item.id === old.id);
    if (ruin !== undefined && ruin.held === artifactId) ruin.held = null;
  }
  artifact.holder = { kind: 'person', id: personId };
  artifact.provenance.push({ month: world.month, kind: 'recovered', from: old, to: artifact.holder });
};
const addSpendDelegation = (world, person, settlementId) => {
  const office = world.offices.find((item) => item.settlement === settlementId);
  if (office === undefined || office.holder === null || office.holder === person.id) {
    throw new Error(`夹具找不到可委托 spend 权限的主事：${settlementId}`);
  }
  world.delegations = world.delegations.filter((item) => !(item.to === person.id && item.settlement === settlementId));
  world.delegations.push({ id: `d-b15-${settlementId}`, settlement: settlementId, from: office.holder, to: person.id, permissions: ['spend'], until: world.month + 60 });
};
const ensureBeastAlive = (world, id) => {
  const creature = world.creatures.find((item) => item.id === id);
  if (creature === undefined) throw new Error(`夹具缺少异兽：${id}`);
  creature.alive = true;
  return creature;
};

function stageConfront(world) {
  const me = selectPlayer(world);
  const creature = ensureBeastAlive(world, 'x1');
  me.loc = creature.province;
  me.vitality = 1000;
  me.energy = 1000;
  Object.assign(creature, { alive: true, goal: 'wander', target: null, memory: [], goalUntil: world.month + 3, huntCooldown: world.month + 3 });
  const chance = confrontChanceOf(BEAST_X1.might, me);
  let count = 0;
  while (drawAt(world.seed, count, 'creature', 10000) >= chance && count < 100000) count += 1;
  if (drawAt(world.seed, count, 'creature', 10000) >= chance) throw new Error('夹具找不到可命中驱赶成算的随机流计数');
  world.rng.creature = count;
  return { meId: me.id };
}
function stageOfferPact(world) {
  const me = selectPlayer(world);
  const ruin = world.ruins.find((item) => item.id === 'u1');
  if (ruin === undefined) throw new Error('夹具缺少遗迹 u1');
  Object.assign(ruin, { broken: true, status: 'open', explorations: 1, lastExplored: world.month - 1 });
  me.loc = ruin.province;
  me.vitality = 1000;
  me.energy = 1000;
  world.offerings = (world.offerings ?? []).filter((item) => item.person !== me.id);
  world.offerings.push({ patron: 'u1', person: me.id, streak: 2, last: world.month - 1 });
  if (world.offerings.length > 64) world.offerings = world.offerings.slice(-64);
  moveCoinsTo(world, me.id, 5);
  return { meId: me.id };
}
function stageBreakPact(world) {
  const me = selectPlayer(world);
  const creature = ensureBeastAlive(world, 'x1');
  const town = mainTown(world, me.loc) ?? world.settlements[0];
  if (town === undefined) throw new Error('夹具找不到定居点');
  world.pacts = (world.pacts ?? []).filter((item) => item.partner !== me.id);
  world.pacts.push({ id: 't-b15-pact', kind: 'beast_bond', patron: creature.id, partner: me.id, settlement: town.id, started: world.month, until: world.month + 24, breaches: 0, own: true });
  return { meId: me.id };
}
function stageBreakPactInRealm(world) {
  const info = stageBreakPact(world);
  const me = world.people[info.meId];
  const ruin = world.ruins.find((item) => item.id === 'u1');
  const realm = world.realms.find((item) => item.id === 'e1');
  if (ruin === undefined || realm === undefined) throw new Error('夹具缺少遗迹 u1 或灵界 e1');
  Object.assign(ruin, { broken: true, status: 'open', explorations: 1, lastExplored: world.month - 1 });
  Object.assign(realm, { open: true, visitor: me.id, inside: 2, trap: 0, passes: 0, fails: 0 });
  me.loc = realm.id;
  return info;
}
// 被俘负例：同一有效契约、人在境外（普通省，不在灵界），并有一名合法存活的俘主（同 setup 见 career 逃脱夹具）。
function stageBreakPactCaptive(world) {
  const info = stageBreakPact(world);
  const me = world.people[info.meId];
  const captor = world.people.find((person) => person.id !== me.id && person.died === null && person.captive === null
    && world.month - person.born >= 216 && person.loc === me.loc && !person.loc.startsWith('e'));
  if (captor === undefined) throw new Error('夹具找不到同省合法存活的俘主');
  me.activity = null;
  me.captive = { by: captor.id, since: world.month };
  return { ...info, captorId: captor.id };
}
function stageTransferArtifact(world) {
  const me = selectPlayer(world);
  const recipient = pickRecipient(world, me);
  moveArtifactToPerson(world, 'a1', me.id);
  return { meId: me.id, recipientId: recipient.id, artifactId: 'a1' };
}
function stageTransferArtifactFull(world) {
  const me = selectPlayer(world);
  const recipient = pickRecipient(world, me);
  moveArtifactToPerson(world, 'a1', me.id);
  for (const id of ['a2', 'a3', 'a4']) moveArtifactToPerson(world, id, recipient.id);
  return { meId: me.id, recipientId: recipient.id, artifactId: 'a1' };
}
function stageEnterRealm(world) {
  const me = selectPlayer(world);
  const ruin = world.ruins.find((item) => item.id === 'u1');
  const realm = world.realms.find((item) => item.id === 'e1');
  if (ruin === undefined || realm === undefined) throw new Error('夹具缺少遗迹 u1 或灵界 e1');
  me.loc = ruin.province;
  me.vitality = 1000;
  me.energy = 1000;
  Object.assign(ruin, { broken: true, status: 'open', explorations: 1, lastExplored: world.month - 1 });
  Object.assign(realm, { open: true, visitor: null, inside: 0, trap: 0, passes: 0, fails: 0 });
  const town = mainTown(world, me.loc);
  if (town === undefined) throw new Error('夹具找不到入口所在地的主城');
  if (town.stock.materials < 10) town.stock.materials = 10;
  addSpendDelegation(world, me, town.id);
  return { meId: me.id, townId: town.id, ruinProvince: ruin.province };
}
function stageRealmClosed(world) {
  const me = selectPlayer(world);
  const ruin = world.ruins.find((item) => item.id === 'u1');
  const realm = world.realms.find((item) => item.id === 'e1');
  if (ruin === undefined || realm === undefined) throw new Error('夹具缺少遗迹 u1 或灵界 e1');
  me.loc = ruin.province;
  me.vitality = 1000;
  me.energy = 1000;
  Object.assign(ruin, { broken: false, status: 'sealed', explorations: 0, lastExplored: null });
  Object.assign(realm, { open: false, visitor: null, inside: 0, trap: 0, passes: 0, fails: 0 });
  return { meId: me.id, ruinProvince: ruin.province };
}
function stageLeaveTrapped(world) {
  const me = selectPlayer(world);
  const ruin = world.ruins.find((item) => item.id === 'u1');
  const realm = world.realms.find((item) => item.id === 'e1');
  if (ruin === undefined || realm === undefined) throw new Error('夹具缺少遗迹 u1 或灵界 e1');
  me.vitality = 1000;
  me.energy = 1000;
  Object.assign(ruin, { broken: true, status: 'open', explorations: 1, lastExplored: world.month - 1 });
  Object.assign(realm, { open: true, visitor: me.id, inside: 2, trap: 1, passes: 0, fails: 1 });
  me.loc = realm.id;
  return { meId: me.id };
}

async function withPage(label, fn) {
  const { context, page, errors } = await openPage();
  try {
    await fn(page, errors);
  } catch (error) {
    failures.push(`${label} 执行中断：${error instanceof Error ? error.message : String(error)}`);
    console.log(`  异常：${failures.at(-1)}`);
    await page.screenshot({ path: join(SHOT_DIR, `${label}-fail.png`) }).catch(() => undefined);
  } finally {
    await context.close().catch(() => undefined);
  }
}

// ===== 1. confront_creature：遗迹与异兽「驱赶」 =====
async function scenarioConfront(base) {
  console.log('\n=== B15-1 confront_creature（遗迹与异兽「驱赶」） ===');
  await withPage('B15-1', async (page, errors) => {
    const fixture = makeFixture(base, 'B15 夹具：驱赶异兽', stageConfront);
    await importSave(page, fixture.save);
    const before = await exportSave(page);
    ok(before.hash === fixture.save.hash && hashOf(before.world) === before.hash,
      'B15-1 夹具经界面导入并导出：hash 与重算值一致（staged 来自导出档派生）');
    const me = before.world.people[before.world.player.id];
    const creature = before.world.creatures.find((item) => item.id === 'x1');
    ok(creature !== undefined && creature.alive && creature.province === me.loc, 'B15-1 夹具：异兽 x1 活着且在主角所在省');
    ok(!before.world.awakenings.some((item) => item.person === me.id)
      && !before.world.pacts.some((item) => item.partner === me.id)
      && !before.world.artifacts.some((item) => item.holder.kind === 'person' && item.holder.id === me.id)
      && !(before.world.beasts ?? []).some((item) => item.host === me.id),
    'B15-1 夹具：主角无异力加成来源（无觉醒、无契约、无文物、无人柱力）');
    const chance = confrontChanceOf(BEAST_X1.might, me);
    console.log(`  记录：驱赶成算按 confrontChance 复算=${chance}（${percentText(chance)}），rng.creature=${before.world.rng.creature ?? 0}`);

    await nav(page, 'mystery');
    await mysteryTab(page, '遗迹与异兽');
    const row = page.locator('#creatures ul.rows > li').filter({ has: page.locator('strong', { hasText: BEAST_X1.name }) }).first();
    await row.waitFor();
    const chaseDo = doOf(row, '驱赶');
    const initial = await doState(chaseDo);
    ok(initial.label === `驱赶（成算 ${percentText(chance)}）`, `B15-1 驱赶钮显示与 confrontChance 同源的成算（${initial.label}）`);
    ok(!initial.disabled && initial.reason === '', 'B15-1 条件满足时驱赶可用');
    await chaseDo.getByRole('button').click();
    const notice = await waitNotice(page, new RegExp(escapeRe(BEAST_X1.name)));
    ok(notice.includes(me.name) && notice.includes(BEAST_X1.name), `B15-1 驱赶成功有可读结果（${notice}）`);
    const afterSuccessDo = await doState(doOf(row, '驱赶'));
    ok(afterSuccessDo.disabled && afterSuccessDo.reason === R.alreadyActed,
      `B15-1 成功后同月再驱赶被禁并给中文原因（${afterSuccessDo.reason}）`);
    await shot(page, 'B15-confront-success-already-acted');

    const after = await exportSave(page);
    const encounter = [...after.events].reverse().find((event) => event.type === 'creature_encounter'
      && event.data?.creature === 'x1' && event.data?.outcome === 'driven_off');
    ok(encounter !== undefined && encounter.who.includes(me.id) && encounter.month === before.world.month,
      'B15-1 落库事件记下 creature_encounter:driven_off（含主角与当月）');
    const afterCreature = after.world.creatures.find((item) => item.id === 'x1');
    ok(afterCreature !== undefined && afterCreature.alive
      && afterCreature.memory.some((item) => item.kind === 'driven_off' && item.person === me.id && item.month === before.world.month)
      && afterCreature.goal === 'wander' && afterCreature.target === null,
    'B15-1 落库异兽记下被驱赶且转为游荡、目标清空');
    ok(after.world.acted[`confront:${me.id}`] === after.world.month, 'B15-1 落库记下当月已行动的驱赶门闩');
    const meAfter = after.world.people[me.id];
    ok(meAfter.vitality === me.vitality && meAfter.vitality >= 300, 'B15-1 成功驱赶不伤主角');

    // 负例复测：禁用控件点击后不发命令、导出档零变化。
    await nav(page, 'mystery');
    await mysteryTab(page, '遗迹与异兽');
    const rowAgain = page.locator('#creatures ul.rows > li').filter({ has: page.locator('strong', { hasText: BEAST_X1.name }) }).first();
    const disabledDo = doOf(rowAgain, '驱赶');
    const disabled = await doState(disabledDo);
    ok(disabled.disabled && disabled.reason === R.alreadyActed, `B15-1 禁用原因来自真实 check（${disabled.reason}）`);
    await disabledDo.getByRole('button').click().catch(() => undefined);
    await page.waitForTimeout(150);
    const unchanged = await exportSave(page);
    ok(sameSave(after, unchanged), 'B15-1 被禁点击不发命令：导出档 hash、世界与事件数零变化');
    ok(unchanged.events.length === after.events.length, 'B15-1 被禁点击没有新增事件');
    ok(errors.length === 0, 'B15-1 页面无脚本报错');
  });
}

// ===== 2. offer_pact：异力与契约「立约」 =====
async function scenarioOfferPact(base) {
  console.log('\n=== B15-2 offer_pact（异力与契约「立约」） ===');
  await withPage('B15-2', async (page, errors) => {
    const fixture = makeFixture(base, 'B15 夹具：无权者私下立约', stageOfferPact);
    await importSave(page, fixture.save);
    const before = await exportSave(page);
    ok(before.hash === fixture.save.hash && hashOf(before.world) === before.hash,
      'B15-2 夹具经界面导入并导出：hash 与重算值一致（staged 来自导出档派生）');
    const me = before.world.people[before.world.player.id];
    const town = mainTown(before.world, me.loc);
    ok(town !== undefined && !before.world.offices.some((item) => item.holder === me.id)
      && !before.world.delegations.some((item) => item.to === me.id),
    'B15-2 夹具：主角无权动用公中存量（无官职、无委托，按 A1 只能自己供奉）');
    ok(before.world.offerings?.some((item) => item.patron === 'u1' && item.person === me.id && item.streak === 2),
      'B15-2 夹具：对遗迹 u1 已连着供奉 2 个月');

    await nav(page, 'mystery');
    await mysteryTab(page, '异力与契约');
    const pacts = page.locator('#pacts');
    await pacts.waitFor();
    const pactsText = await pacts.innerText();
    ok(pactsText.includes('你无权动用公中存量，只能自己供奉'), 'B15-2 界面写明供奉来源：无权动用公中，只能自己出钱供奉');
    const offeringRow = pacts.locator('ul.rows > li').filter({ hasText: '已连着供奉' }).filter({ has: page.locator('strong', { hasText: RUIN_U1.name }) }).first();
    await offeringRow.waitFor();
    ok((await offeringRow.innerText()).includes('已连着供奉 2 个月，要 3 个月'), 'B15-2 供奉行按世界状态显示已供 2 个月、要 3 个月');
    const pactRow = pacts.locator('ul.rows > li').filter({ hasText: `${RUIN_U1.name}的${PACT_SPIRIT.name}` }).first();
    await pactRow.waitFor();
    const pactRowText = await pactRow.innerText();
    const termMatch = pactRowText.match(/为期\s*(\d+)\s*个月/);
    ok(termMatch !== null, `B15-2 立约行写明每月供奉与期限（${pactRowText.replace(/\s+/g, ' ').slice(0, 80)}）`);
    const shownTerm = termMatch === null ? -1 : Number(termMatch[1]);

    // 负例一：未备供奉时立约禁用并给 check 中文原因；点击不改档。
    const unpreparedDo = doOf(pactRow, '立约');
    const unprepared = await doState(unpreparedDo);
    ok(unprepared.disabled && unprepared.reason === R.pactUnprepared,
      `B15-2 未备供奉时立约禁用并给中文原因（${unprepared.reason}）`);
    await shot(page, 'B15-offer-pact-disabled-unprepared');
    await unpreparedDo.getByRole('button').click().catch(() => undefined);
    await page.waitForTimeout(150);
    const afterUnpreparedClick = await exportSave(page);
    ok(sameSave(before, afterUnpreparedClick), 'B15-2 未备供奉禁用点击不发命令：导出档零变化');

    // 正例：供奉一回补满 3 个月，立约成功，核供奉来源、期限、pact_made 与新约。
    await nav(page, 'mystery');
    await mysteryTab(page, '异力与契约');
    const offerDo = doOf(offeringRow, '供奉');
    const offerState = await doState(offerDo);
    ok(!offerState.disabled, 'B15-2 供奉控件可用');
    await offerDo.getByRole('button').click();
    const offeringNotice = await waitNotice(page, new RegExp(escapeRe(RUIN_U1.name)));
    ok(offeringNotice.includes(RUIN_U1.name) && offeringNotice.includes(me.name), `B15-2 供奉成功有可读结果（${offeringNotice}）`);
    ok((await offeringRow.innerText()).includes('已连着供奉 3 个月，要 3 个月'), 'B15-2 供奉后已连着供奉变为 3 个月');
    const pactRowAfter = pacts.locator('ul.rows > li').filter({ hasText: `${RUIN_U1.name}的${PACT_SPIRIT.name}` }).first();
    const readyDo = doOf(pactRowAfter, '立约');
    const ready = await doState(readyDo);
    ok(!ready.disabled, 'B15-2 备足供奉后立约可用');
    await dismissNotices(page);
    await readyDo.getByRole('button').click();
    const pactNotice = await waitNotice(page, new RegExp(`${escapeRe(RUIN_U1.name)}|${escapeRe(PACT_SPIRIT.name)}`));
    ok(pactNotice.includes(RUIN_U1.name) && pactNotice.includes(PACT_SPIRIT.name), `B15-2 立约成功有可读结果（${pactNotice}）`);
    await shot(page, 'B15-offer-pact-success');

    const afterPact = await exportSave(page);
    const pactsAfter = afterPact.world.pacts;
    const made = pactsAfter.find((item) => item.partner === me.id);
    ok(pactsAfter.length === 1 && made !== undefined, 'B15-2 导出档新增一份契约');
    if (made !== undefined) {
      ok(made.kind === 'spirit_covenant' && made.patron === 'u1' && made.partner === me.id, 'B15-2 新约的 kind、patron、partner 与立约对象一致');
      ok(made.settlement === town.id && made.own === true, `B15-2 供奉来源依 A1：无权者自己出钱，契约 settlement=${town.id} 且 own=true`);
      ok(made.started === before.world.month && shownTerm > 0 && made.until === before.world.month + shownTerm,
        `B15-2 契约期限与界面一致（started=${made.started}，until=${made.until}，界面 ${shownTerm} 个月）`);
      ok(made.breaches === 0, 'B15-2 新约 breaches 从 0 起算');
    }
    const offeringEvent = [...afterPact.events].reverse().find((event) => event.type === 'offering_made'
      && event.data?.patron === 'u1' && event.data?.months === 3);
    ok(offeringEvent !== undefined && offeringEvent.who.includes(me.id), 'B15-2 落库事件记下 offering_made（patron=u1，months=3）');
    const pactEvent = [...afterPact.events].reverse().find((event) => event.type === 'pact_made'
      && event.data?.kind === 'spirit_covenant' && event.data?.patron === 'u1');
    ok(pactEvent !== undefined && pactEvent.who.includes(me.id) && pactEvent.month === before.world.month,
      'B15-2 落库事件记下 pact_made（kind、patron、当月、主角）');
    const meBefore = before.world.people[me.id];
    const meAfter = afterPact.world.people[me.id];
    const townBefore = before.world.settlements.find((item) => item.id === town.id);
    const townAfter = afterPact.world.settlements.find((item) => item.id === town.id);
    ok(meAfter.coins === meBefore.coins - 1 && townAfter.stock.coins === townBefore.stock.coins + 1,
      'B15-2 私下供奉的钱从主角身上出 1 文并交到供奉之地（钱总量守恒）');
    ok(townAfter.stock.food === townBefore.stock.food && townAfter.stock.materials === townBefore.stock.materials,
      'B15-2 立约当月不预扣公中粮食材料');

    // 界面状态：契约栏可读；负例二：已有契约时余下立约禁用并给 check 中文原因；点击不改档。
    await nav(page, 'mystery');
    await mysteryTab(page, '异力与契约');
    const powerFacts = await factsOf(page.locator('#power'));
    ok((powerFacts['契约'] ?? '').includes(`与${RUIN_U1.name}的${PACT_SPIRIT.name}`) && (powerFacts['契约'] ?? '').includes('到'),
      `B15-2 异力栏显示新约（${powerFacts['契约']}）`);
    ok(await page.locator('#pacts').getByRole('button', { name: '立约', exact: true }).count() > 0, 'B15-2 已有契约后立约行仍可见');
    const disabledPacts = page.locator('#pacts span.do').filter({ hasText: '立约' });
    const pactCount = await disabledPacts.count();
    let allDisabled = pactCount > 0;
    let sawReason = '';
    for (let index = 0; index < pactCount; index += 1) {
      const state = await doState(disabledPacts.nth(index));
      if (!state.disabled || state.reason !== R.pactLimit) allDisabled = false;
      sawReason = state.reason;
    }
    ok(allDisabled, `B15-2 已有契约时其余立约禁用并给中文原因（${sawReason}）`);
    await shot(page, 'B15-offer-pact-disabled-existing-pact');
    await disabledPacts.first().getByRole('button').click().catch(() => undefined);
    await page.waitForTimeout(150);
    const afterBlockedClick = await exportSave(page);
    ok(sameSave(afterPact, afterBlockedClick), 'B15-2 已有契约禁用点击不发命令：导出档与立约后一致');
    ok(errors.length === 0, 'B15-2 页面无脚本报错');
  });
}

// ===== 3. break_pact：异力与契约「毁约」 =====
async function scenarioBreakPact(base) {
  console.log('\n=== B15-3 break_pact（异力与契约「毁约」） ===');
  await withPage('B15-3', async (page, errors) => {
    const fixture = makeFixture(base, 'B15 夹具：毁约', stageBreakPact);
    await importSave(page, fixture.save);
    const before = await exportSave(page);
    ok(before.hash === fixture.save.hash && hashOf(before.world) === before.hash,
      'B15-3 夹具经界面导入并导出：hash 与重算值一致（staged 来自导出档派生）');
    const me = before.world.people[before.world.player.id];
    ok(before.world.pacts.length === 1 && before.world.pacts[0].partner === me.id, 'B15-3 夹具：主角已有一份兽契');

    await nav(page, 'mystery');
    await mysteryTab(page, '异力与契约');
    const power = page.locator('#power');
    await power.waitFor();
    const facts = await factsOf(power);
    ok((facts['契约'] ?? '').includes(`与${BEAST_X1.name}的${PACT_BEAST.name}`), `B15-3 异力栏显示现有契约（${facts['契约']}）`);
    const breakDo = doOf(power, '毁约');
    const breakState = await doState(breakDo);
    ok(!breakState.disabled && breakState.label === '毁约', 'B15-3 有约且身在当地时毁约可用');
    const successCheck = realChecks([{ name: 'success', world: before.world, command: { type: 'breakPact' } }]).success;
    ok(successCheck === null, `B15-3 成功夹具真实 check(breakPact) 为 null（${String(successCheck)}）`);
    await breakDo.getByRole('button').click();
    const confirm = page.locator('#power .confirm[role="group"]');
    await confirm.waitFor();
    const confirmText = (await confirm.innerText()).trim();
    ok(confirmText.includes('毁约会被对方记住。'), `B15-3 毁约先给确认提示（${confirmText.replace(/\s+/g, ' ').slice(0, 40)}）`);
    ok(await confirm.getByRole('button', { name: '算了', exact: true }).isVisible(), 'B15-3 毁约确认有取消按钮');
    await confirm.getByRole('button', { name: '确定', exact: true }).click();
    const notice = await waitNotice(page, new RegExp(escapeRe(BEAST_X1.name)));
    ok(notice.includes(me.name) && notice.includes(BEAST_X1.name), `B15-3 毁约成功有可读结果（${notice}）`);
    const afterFacts = await factsOf(power);
    ok(afterFacts['契约'] === '无' && await page.locator('#power span.do').filter({ hasText: '毁约' }).count() === 0,
      'B15-3 毁约后异力栏契约变为「无」，毁约入口消失');
    await shot(page, 'B15-break-pact-success');

    const after = await exportSave(page);
    ok(after.world.pacts.length === 0, 'B15-3 导出档契约已消失');
    const ended = [...after.events].reverse().find((event) => event.type === 'pact_ended');
    ok(ended !== undefined && ended.month === before.world.month && ended.who.includes(me.id)
      && ended.data?.kind === 'beast_bond' && ended.data?.patron === 'x1' && ended.data?.reason === 'broken',
    'B15-3 落库事件记下 pact_ended.reason=broken（kind、patron、当月、主角）');
    const creatureAfter = after.world.creatures.find((item) => item.id === 'x1');
    ok(creatureAfter !== undefined && creatureAfter.memory.some((item) => item.kind === 'broken' && item.person === me.id && item.month === before.world.month),
      'B15-3 落库异兽记下毁约记忆');
    ok(errors.length === 0, 'B15-3 页面无脚本报错');
  });

  // 负例：有约而身在灵界时毁约禁用并给 check 中文原因；点击不改档。
  await withPage('B15-3-neg', async (page, errors) => {
    const fixture = makeFixture(base, 'B15 夹具：灵界内毁约被禁', stageBreakPactInRealm);
    await importSave(page, fixture.save);
    const before = await exportSave(page);
    ok(before.hash === fixture.save.hash && hashOf(before.world) === before.hash,
      'B15-3 灵界负例夹具经界面导入并导出：hash 与重算值一致');
    const me = before.world.people[before.world.player.id];
    ok(before.world.pacts.length === 1 && me.loc === 'e1' && before.world.realms.find((item) => item.id === 'e1')?.visitor === me.id,
      'B15-3 灵界负例夹具：主角有兽契且身在 e1 灵界');
    await nav(page, 'mystery');
    await mysteryTab(page, '异力与契约');
    const power = page.locator('#power');
    await power.waitFor();
    const facts = await factsOf(power);
    ok((facts['契约'] ?? '').includes(`与${BEAST_X1.name}的${PACT_BEAST.name}`), 'B15-3 灵界负例：界面仍显示已有契约');
    const breakDo = doOf(power, '毁约');
    const state = await doState(breakDo);
    ok(state.disabled && state.reason === R.inRealm, `B15-3 身在灵界时毁约禁用并给中文原因（${state.reason}）`);
    const realmCheck = realChecks([{ name: 'realm', world: before.world, command: { type: 'breakPact' } }]).realm;
    ok(realmCheck === 'IN_REALM', `B15-3 灵界负例真实 check(breakPact) 为 IN_REALM（${String(realmCheck)}）`);
    await shot(page, 'B15-break-pact-disabled-in-realm');
    await breakDo.getByRole('button').click().catch(() => undefined);
    await page.waitForTimeout(150);
    const after = await exportSave(page);
    ok(sameSave(before, after), 'B15-3 灵界内被禁点击不发命令：导出档零变化');
    ok(after.world.pacts.length === 1, 'B15-3 灵界内被禁后契约仍在');
    ok(errors.length === 0, 'B15-3 灵界负例页面无脚本报错');
  });

  // 负例（布置）：同一有效契约、人在境外且有合法存活俘主 → 真实 check(breakPact)=CAPTIVE；按钮禁用、无确认、未发命令、零变化。
  await withPage('B15-3-captive', async (page, errors) => {
    const fixture = makeFixture(base, 'B15 夹具：被俘毁约被禁', stageBreakPactCaptive);
    await importSave(page, fixture.save);
    const before = await exportSave(page);
    ok(before.hash === fixture.save.hash && hashOf(before.world) === before.hash,
      'B15-3 被俘负例（布置）夹具经界面导入并导出：hash 与重算值一致');
    const me = before.world.people[before.world.player.id];
    const captor = before.world.people[fixture.info.captorId];
    ok(captor !== undefined && captor.died === null && me.captive !== null && me.captive.by === captor.id
      && captor.id !== me.id && !me.loc.startsWith('e') && before.world.pacts.length === 1
      && before.world.pacts[0].partner === me.id,
    `B15-3 被俘负例（布置）夹具：同一有效契约、人在境外、俘主合法存活（${captor?.name}）`);
    const checkBefore = realChecks([{ name: 'captive', world: before.world, command: { type: 'breakPact' } }]).captive;
    ok(checkBefore === 'CAPTIVE', `B15-3 被俘负例真实 check(breakPact) 为 CAPTIVE（${String(checkBefore)}）`);
    await nav(page, 'mystery');
    await mysteryTab(page, '异力与契约');
    const power = page.locator('#power');
    await power.waitFor();
    const facts = await factsOf(power);
    ok((facts['契约'] ?? '').includes(`与${BEAST_X1.name}的${PACT_BEAST.name}`), 'B15-3 被俘负例：页面仍显示同一有效契约');
    const breakDo = doOf(power, '毁约');
    const state = await doState(breakDo);
    ok(state.label === '毁约' && await breakDo.locator('button').first().isVisible(), 'B15-3 被俘负例：毁约按钮可见');
    ok(state.disabled && state.reason === R.captive, `B15-3 被俘期间毁约禁用并给中文原因（${state.reason}）`);
    const logBefore = await protocolLog(page);
    const dbBefore = await dbBranchMeta(page);
    const branchKey = [...logBefore].reverse().find((item) => item.branchKey !== null)?.branchKey ?? null;
    ok(dbBefore !== null && branchKey === dbBefore.key && dbBefore.revision === before.world.revision && dbBefore.hash === before.hash,
      `B15-3 被俘负例：当前分支键 ${branchKey} 与协议回包、只读库内 revision ${dbBefore?.revision} 及 hash 一致`);
    const clickMark = logBefore.length;
    await shot(page, 'B15-break-pact-disabled-captive');
    await breakDo.getByRole('button').click().catch(() => undefined);
    await page.waitForTimeout(150);
    ok(await power.locator('.confirm[role="group"]').count() === 0, 'B15-3 被俘被禁点击毁约不弹确认组');
    const logAfter = await protocolLog(page);
    const newRequests = logAfter.slice(clickMark);
    ok(newRequests.length === 0, `B15-3 被俘被禁点击未发出任何协议请求（新增 ${newRequests.length} 条）`);
    ok(!logAfter.some((item) => item.method === 'command' && item.args?.[0]?.type === 'breakPact'),
      'B15-3 被俘负例全程没有 breakPact 命令请求');
    const stillFacts = await factsOf(power);
    ok((stillFacts['契约'] ?? '').includes(`与${BEAST_X1.name}的${PACT_BEAST.name}`), 'B15-3 被俘被禁后页面契约仍显示不变');
    const after = await exportSave(page);
    const dbAfter = await dbBranchMeta(page);
    ok(sameSave(before, after), 'B15-3 被俘被禁点击不发命令：导出档 hash、世界与事件数零变化');
    ok(after.world.pacts.length === 1 && isDeepStrictEqual(after.world.pacts, before.world.pacts)
      && samePacts(dbAfter?.pacts, before.world.pacts),
    'B15-3 被俘被禁后契约逐字段不变（导出档与只读库一致）');
    ok(after.world.revision === before.world.revision && dbAfter?.revision === before.world.revision
      && dbAfter?.events === before.events.length && dbAfter?.hash === before.hash,
    `B15-3 被俘被禁后修订 ${after.world.revision}、世界哈希、历史长度 ${after.events.length} 与只读库均不变`);
    ok(isDeepStrictEqual(after.world, before.world) && isDeepStrictEqual(after.events, before.events),
      'B15-3 被俘被禁后世界与历史逐条深等不变');
    ok(errors.length === 0, 'B15-3 被俘负例页面无脚本报错');
  });
}

// 人物页搜索并打开某人的人物框（全知视角下用唯一姓名定位）。
async function openPersonDialog(page, personName) {
  await nav(page, 'people');
  const search = field(page, '按姓名查找').locator('input').first();
  await search.waitFor({ state: 'visible' });
  await search.fill(personName);
  await page.waitForFunction((name) => {
    const rows = [...document.querySelectorAll('main table.table tbody tr')];
    return rows.some((row) => row.textContent?.includes(name));
  }, personName);
  const row = page.locator('main table.table tbody tr').filter({ hasText: personName }).first();
  await row.getByRole('button', { name: personName, exact: true }).click();
  const dialog = page.getByRole('dialog', { name: personName, exact: true });
  await dialog.waitFor();
  return dialog;
}

// ===== 4. transfer_artifact：同地他人人物框「赠送」 =====
async function scenarioTransferArtifact(base) {
  console.log('\n=== B15-4 transfer_artifact（人物框「赠送」文物） ===');
  await withPage('B15-4', async (page, errors) => {
    const fixture = makeFixture(base, 'B15 夹具：赠送文物', stageTransferArtifact);
    await importSave(page, fixture.save);
    const before = await exportSave(page);
    ok(before.hash === fixture.save.hash && hashOf(before.world) === before.hash,
      'B15-4 夹具经界面导入并导出：hash 与重算值一致（staged 来自导出档派生）');
    const me = before.world.people[before.world.player.id];
    const recipient = before.world.people[fixture.info.recipientId];
    ok(before.world.artifacts.find((item) => item.id === 'a1')?.holder.kind === 'person'
      && before.world.artifacts.find((item) => item.id === 'a1')?.holder.id === me.id,
    'B15-4 夹具：文物 a1 由主角持有');
    ok(recipient !== undefined && recipient.id !== me.id && recipient.loc === me.loc && recipient.died === null
      && recipient.captive === null && recipient.activity === null,
    `B15-4 夹具：同地受赠者在场（${recipient?.name}）`);

    // 文物页只查来源：无赠送入口。
    await setAllView(page);
    await nav(page, 'mystery');
    await mysteryTab(page, '文物');
    const artifactsSection = page.locator('#artifacts');
    await artifactsSection.waitFor();
    const a1Detail = artifactsSection.locator('details').filter({ has: page.locator('summary', { hasText: ARTIFACT_A1.name }) }).first();
    await a1Detail.waitFor();
    ok(await artifactsSection.getByRole('button', { name: /^赠送/ }).count() === 0, 'B15-4 文物页只查来源：没有赠送入口');
    await a1Detail.locator('summary').click();
    ok((await a1Detail.innerText()).includes('自封存处取回'), 'B15-4 文物页读到夹具来源「自封存处取回」');

    // 人物框赠送正例。
    const dialog = await openPersonDialog(page, recipient.name);
    const beforeFacts = await factsOf(dialog);
    ok((beforeFacts['文物'] ?? '') === '无', `B15-4 受赠者人物框起初无文物（${beforeFacts['文物']}）`);
    const giftDo = dialog.locator('span.do').filter({ hasText: `赠送${ARTIFACT_A1.name}` }).first();
    await giftDo.waitFor();
    const giftState = await doState(giftDo);
    ok(!giftState.disabled && giftState.label === `赠送${ARTIFACT_A1.name}`, 'B15-4 同地他人人物框显示赠送控件且可用');
    await giftDo.getByRole('button').click();
    const confirm = dialog.locator('.confirm[role="group"]');
    await confirm.waitFor();
    const confirmText = (await confirm.innerText()).trim();
    ok(confirmText.includes(`把${ARTIFACT_A1.name}送出去？`), `B15-4 赠送先确认所送文物（${confirmText.replace(/\s+/g, ' ').slice(0, 30)}）`);
    await confirm.getByRole('button', { name: '确定', exact: true }).click();
    await dialog.locator('span.do').filter({ hasText: `赠送${ARTIFACT_A1.name}` }).first().waitFor({ state: 'detached' });
    await page.waitForFunction(({ name, artifact }) => {
      const open = [...document.querySelectorAll('dialog')].find((item) => item.getAttribute('aria-label') === name);
      return open !== undefined && [...open.querySelectorAll('dl.facts > div')].some((row) => row.querySelector('dt')?.textContent?.trim() === '文物' && (row.querySelector('dd')?.textContent ?? '').includes(artifact));
    }, { name: recipient.name, artifact: ARTIFACT_A1.name });
    const afterFacts = await factsOf(dialog);
    ok((afterFacts['文物'] ?? '').includes(ARTIFACT_A1.name), `B15-4 赠送后受赠者人物框文物栏显示${ARTIFACT_A1.name}（${afterFacts['文物']}）`);
    await shot(page, 'B15-transfer-artifact-success-dialog');
    await dialog.getByRole('button', { name: '关闭', exact: true }).click();
    await dialog.waitFor({ state: 'detached' }).catch(() => undefined);

    const after = await exportSave(page);
    const matches = after.world.artifacts.filter((item) => item.id === 'a1');
    ok(matches.length === 1, 'B15-4 导出档中 a1 只有一条（持有者唯一）');
    const artifactAfter = matches[0];
    ok(artifactAfter !== undefined && artifactAfter.status === 'intact'
      && artifactAfter.holder.kind === 'person' && artifactAfter.holder.id === recipient.id,
    'B15-4 文物持有者唯一变为受赠者');
    const beforeArtifact = before.world.artifacts.find((item) => item.id === 'a1');
    const lastProv = artifactAfter?.provenance.at(-1);
    ok(artifactAfter !== undefined && artifactAfter.provenance.length === (beforeArtifact?.provenance.length ?? 0) + 1
      && lastProv?.kind === 'gifted' && lastProv?.from.kind === 'person' && lastProv?.from.id === me.id
      && lastProv?.to.kind === 'person' && lastProv?.to.id === recipient.id && lastProv?.month === before.world.month,
    'B15-4 落库补记 gifted 来源（from 主角、to 受赠者、当月）');
    ok(!after.world.artifacts.some((item) => item.holder.kind === 'person' && item.holder.id === me.id),
      'B15-4 赠送后主角不再持有文物');
    ok(after.world.artifacts.filter((item) => item.holder.kind === 'person' && item.holder.id === recipient.id).length === 1,
      'B15-4 受赠者持有这件文物一件');
    const movedEvent = [...after.events].reverse().find((event) => event.type === 'artifact_moved'
      && event.data?.artifact === 'a1' && event.data?.reason === 'gifted');
    ok(movedEvent !== undefined && movedEvent.who.includes(me.id) && movedEvent.who.includes(recipient.id)
      && movedEvent.month === before.world.month,
    'B15-4 落库事件记下 artifact_moved（artifact=a1、reason=gifted、双方与当月）');

    // 文物页回读来源：受赠；仍无赠送入口。
    await nav(page, 'mystery');
    await mysteryTab(page, '文物');
    const provenanceDetail = page.locator('#artifacts details').filter({ has: page.locator('summary', { hasText: ARTIFACT_A1.name }) }).first();
    await provenanceDetail.waitFor();
    if (!(await provenanceDetail.evaluate((element) => element.hasAttribute('open')))) await provenanceDetail.locator('summary').click();
    const detailText = await provenanceDetail.innerText();
    ok(detailText.includes('受赠') && detailText.includes(recipient.name), 'B15-4 文物页来源列表读出「受赠」与受赠者');
    ok(await page.locator('#artifacts').getByRole('button', { name: /^赠送/ }).count() === 0, 'B15-4 赠送后文物页仍无赠送入口');
    await shot(page, 'B15-transfer-artifact-provenance');
    ok(errors.length === 0, 'B15-4 页面无脚本报错');
  });

  // 负例：受赠者持有已满（3 件）时赠送禁用并给 check 中文原因；点击不改档。
  await withPage('B15-4-neg', async (page, errors) => {
    const fixture = makeFixture(base, 'B15 夹具：受赠者已满三件', stageTransferArtifactFull);
    await importSave(page, fixture.save);
    const before = await exportSave(page);
    ok(before.hash === fixture.save.hash && hashOf(before.world) === before.hash,
      'B15-4 已满负例夹具经界面导入并导出：hash 与重算值一致');
    const me = before.world.people[before.world.player.id];
    const recipientId = fixture.info.recipientId;
    const recipient = before.world.people[recipientId];
    const full = before.world.artifacts.filter((item) => item.holder.kind === 'person' && item.holder.id === recipientId);
    ok(full.length === 3, `B15-4 已满负例夹具：受赠者持有 3 件文物（${full.map((item) => item.id).join('、')}）`);
    ok(before.world.artifacts.find((item) => item.id === 'a1')?.holder.id === me.id, 'B15-4 已满负例夹具：主角仍持有 a1');
    await setAllView(page);
    const dialog = await openPersonDialog(page, recipient.name);
    const facts = await factsOf(dialog);
    ok(full.every((item) => (facts['文物'] ?? '').includes(ARTIFACT_A1.name === item.id ? ARTIFACT_A1.name : item.id === 'a2' ? ARTIFACT_A2.name : item.id === 'a3' ? ARTIFACT_A3.name : ARTIFACT_A4.name)),
      `B15-4 已满负例：人物框文物栏列出受赠者 3 件文物（${facts['文物']}）`);
    const giftDo = dialog.locator('span.do').filter({ hasText: `赠送${ARTIFACT_A1.name}` }).first();
    await giftDo.waitFor();
    const state = await doState(giftDo);
    ok(state.disabled && state.reason === R.artifactHolderCap, `B15-4 受赠者持有已满时赠送禁用并给中文原因（${state.reason}）`);
    await shot(page, 'B15-transfer-artifact-disabled-recipient-full');
    await giftDo.getByRole('button').click().catch(() => undefined);
    await page.waitForTimeout(150);
    ok(await dialog.locator('.confirm[role="group"]').count() === 0, 'B15-4 受赠者已满时点击赠送不弹确认组');
    await dialog.getByRole('button', { name: '关闭', exact: true }).click();
    await dialog.waitFor({ state: 'detached' }).catch(() => undefined);
    const after = await exportSave(page);
    ok(sameSave(before, after), 'B15-4 受赠者已满被禁点击不发命令：导出档零变化');
    ok(after.world.artifacts.find((item) => item.id === 'a1')?.holder.id === me.id, 'B15-4 被禁后 a1 仍由主角持有');
    ok(errors.length === 0, 'B15-4 已满负例页面无脚本报错');
  });
}

// ===== 5/6. enter_realm 与 leave_realm =====
async function scenarioRealmPositive(base) {
  console.log('\n=== B15-5/6 enter_realm（进入）与 leave_realm（离开）正例 ===');
  await withPage('B15-5', async (page, errors) => {
    const fixture = makeFixture(base, 'B15 夹具：进入并离开灵界', stageEnterRealm);
    await importSave(page, fixture.save);
    const before = await exportSave(page);
    ok(before.hash === fixture.save.hash && hashOf(before.world) === before.hash,
      'B15-5 夹具经界面导入并导出：hash 与重算值一致（staged 来自导出档派生）');
    const me = before.world.people[before.world.player.id];
    const townId = fixture.info.townId;
    const townBefore = before.world.settlements.find((item) => item.id === townId);
    ok(before.world.realms.find((item) => item.id === 'e1')?.open === true && townBefore !== undefined
      && before.world.delegations.some((item) => item.to === me.id && item.settlement === townId && item.permissions.includes('spend')),
    'B15-5 夹具：e1 已开启，主角按 A1 受托可动用当地主城材料（公中出材料）');

    await nav(page, 'mystery');
    await mysteryTab(page, '灵界');
    const row = page.locator('#realms ul.rows > li').filter({ has: page.locator('strong', { hasText: REALM_E1.name }) }).first();
    await row.waitFor();
    const rowText = await row.innerText();
    ok(rowText.includes('已开启') && rowText.includes(`入口在${RUIN_U1.name}`), `B15-5 灵界行先见入口与开启状态（${rowText.replace(/\s+/g, ' ').slice(0, 60)}）`);
    const enterDo = doOf(row, '进入');
    const enterState = await doState(enterDo);
    const feeMatch = enterState.label.match(/^进入，公中出材料\s*(\d+)$/);
    ok(feeMatch !== null, `B15-5 进入前显示费用与公中来源（${enterState.label}）`);
    const fee = feeMatch === null ? -1 : Number(feeMatch[1]);
    ok(!enterState.disabled, 'B15-5 条件满足时进入灵界可用');
    await enterDo.getByRole('button').click();
    const confirm = row.locator('.confirm[role="group"]');
    await confirm.waitFor();
    const confirmText = (await confirm.innerText()).trim();
    ok(confirmText.includes('里面可能困住你几个月，也可能伤到经络。'), `B15-5 进入前先见困伤风险（${confirmText.replace(/\s+/g, ' ').slice(0, 40)}）`);
    await shot(page, 'B15-enter-realm-confirm-risk');
    await confirm.getByRole('button', { name: '算了', exact: true }).click();
    ok(await row.locator('.confirm[role="group"]').count() === 0, 'B15-5 进入确认可取消');
    await enterDo.getByRole('button').click();
    const confirmAgain = row.locator('.confirm[role="group"]');
    await confirmAgain.waitFor();
    await confirmAgain.getByRole('button', { name: '确定', exact: true }).click();
    const enterNotice = await waitNotice(page, new RegExp(escapeRe(REALM_E1.name)));
    ok(enterNotice.includes(me.name) && enterNotice.includes(REALM_E1.name), `B15-5 进入灵界成功有可读结果（${enterNotice}）`);
    await shot(page, 'B15-enter-realm-success');

    const entered = await exportSave(page);
    const realmEntered = entered.world.realms.find((item) => item.id === 'e1');
    const meEntered = entered.world.people[me.id];
    ok(realmEntered !== undefined && realmEntered.visitor === me.id && realmEntered.inside === 0
      && realmEntered.trap === 0 && realmEntered.passes === 0 && realmEntered.fails === 0,
    'B15-5 落库灵界访客为主角，计数从零起算');
    ok(meEntered.loc === 'e1', 'B15-5 落库主角位置变为灵界 e1');
    const enteredEvent = entered.events.at(-1);
    ok(enteredEvent !== undefined && enteredEvent.type === 'realm_entered' && enteredEvent.data?.realm === 'e1'
      && enteredEvent.who.includes(me.id) && enteredEvent.month === before.world.month,
    'B15-5 落库事件记下 realm_entered（realm=e1、主角、当月）');
    const townEntered = entered.world.settlements.find((item) => item.id === townId);
    ok(fee > 0 && townBefore.stock.materials - townEntered.stock.materials === fee,
      `B15-5 公中实扣材料与界面所写一致（扣 ${townBefore.stock.materials - townEntered.stock.materials}，界面 ${fee}）`);
    ok(townEntered.stock.coins === townBefore.stock.coins && meEntered.coins === before.world.people[me.id].coins,
      'B15-5 公中出材料时不动镇库钱与主角私钱');

    // 离开灵界正例（异力与契约页的「离开灵界」）。
    await nav(page, 'mystery');
    await mysteryTab(page, '异力与契约');
    const now = page.locator('#power .now');
    await now.waitFor();
    const nowText = await now.innerText();
    ok(nowText.includes(`你在${REALM_E1.name}中`) && nowText.includes('已 0 个月，通过试炼 0 次，失败 0 次。'),
      `B15-6 进入后异力页可读灵界状态（${nowText.replace(/\s+/g, ' ').slice(0, 60)}）`);
    const leaveDo = doOf(now, '离开灵界');
    const leaveState = await doState(leaveDo);
    ok(!leaveState.disabled && leaveState.label === '离开灵界', 'B15-6 未被困时离开灵界可用');
    await dismissNotices(page);
    await leaveDo.getByRole('button').click();
    const leaveNotice = await waitNotice(page, new RegExp(escapeRe(REALM_E1.name)));
    ok(leaveNotice.includes(me.name) && leaveNotice.includes(REALM_E1.name) && /离开|走出|回出/.test(leaveNotice),
      `B15-6 离开灵界成功有可读结果（${leaveNotice}）`);
    await shot(page, 'B15-leave-realm-success');
    ok(await page.locator('#power .now').count() === 0, 'B15-6 离开后异力页不再显示灵界状态块');

    const left = await exportSave(page);
    const realmLeft = left.world.realms.find((item) => item.id === 'e1');
    const meLeft = left.world.people[me.id];
    ok(realmLeft !== undefined && realmLeft.visitor === null && realmLeft.inside === 0
      && realmLeft.trap === 0 && realmLeft.passes === 0 && realmLeft.fails === 0,
    'B15-6 落库灵界清空访客与计数');
    ok(meLeft.loc === fixture.info.ruinProvince, `B15-6 落库主角回到入口所在省（${meLeft.loc}）`);
    const leftEvent = left.events.at(-1);
    ok(leftEvent !== undefined && leftEvent.type === 'realm_left' && leftEvent.data?.realm === 'e1'
      && leftEvent.data?.reason === 'left' && leftEvent.who.includes(me.id) && leftEvent.month === before.world.month,
    'B15-6 落库事件记下 realm_left（realm=e1、reason=left、主角、当月）');
    ok(left.world.settlements.find((item) => item.id === townId)?.stock.materials === townEntered.stock.materials
      && left.world.people[me.id].coins === meEntered.coins,
    'B15-6 离开灵界不重复扣材料或钱');

    // 离开后回到入口省，灵界行重新可进入（界面状态一致）。
    await nav(page, 'mystery');
    await mysteryTab(page, '灵界');
    const rowBack = page.locator('#realms ul.rows > li').filter({ has: page.locator('strong', { hasText: REALM_E1.name }) }).first();
    await rowBack.waitFor();
    const backState = await doState(doOf(rowBack, '进入'));
    ok(!backState.disabled && backState.label.includes('公中出材料'), 'B15-6 离开后回到入口省，进入控件恢复可用');
    ok(errors.length === 0, 'B15-5/6 页面无脚本报错');
  });

  // 进入负例：当地入口尚未开启。
  await withPage('B15-5-neg', async (page, errors) => {
    const fixture = makeFixture(base, 'B15 夹具：入口未开启', stageRealmClosed);
    await importSave(page, fixture.save);
    const before = await exportSave(page);
    ok(before.hash === fixture.save.hash && hashOf(before.world) === before.hash,
      'B15-5 未开启负例夹具经界面导入并导出：hash 与重算值一致');
    const me = before.world.people[before.world.player.id];
    ok(before.world.realms.find((item) => item.id === 'e1')?.open === false
      && before.world.ruins.find((item) => item.id === 'u1')?.broken === false && me.loc === fixture.info.ruinProvince,
    'B15-5 未开启负例夹具：e1 未开启、u1 仍封存，主角在入口所在省');
    await nav(page, 'mystery');
    await mysteryTab(page, '灵界');
    const row = page.locator('#realms ul.rows > li').filter({ has: page.locator('strong', { hasText: REALM_E1.name }) }).first();
    await row.waitFor();
    ok((await row.innerText()).includes('未开启'), 'B15-5 未开启负例：灵界行标明未开启');
    const enterDo = doOf(row, '进入');
    const state = await doState(enterDo);
    ok(state.disabled && state.reason === R.realmClosed, `B15-5 当地未开启时进入禁用并给中文原因（${state.reason}）`);
    await shot(page, 'B15-enter-realm-disabled-closed');
    await enterDo.getByRole('button').click().catch(() => undefined);
    await page.waitForTimeout(150);
    const after = await exportSave(page);
    ok(sameSave(before, after), 'B15-5 未开启被禁点击不发命令：导出档零变化');
    ok(after.world.realms.find((item) => item.id === 'e1')?.visitor === null, 'B15-5 未开启被禁后灵界仍无访客');
    ok(errors.length === 0, 'B15-5 未开启负例页面无脚本报错');
  });

  // 离开负例：被困（trap>0）时离开禁用并给 REALM_TRAPPED 中文原因。
  await withPage('B15-6-neg', async (page, errors) => {
    const fixture = makeFixture(base, 'B15 夹具：灵界内被困', stageLeaveTrapped);
    await importSave(page, fixture.save);
    const before = await exportSave(page);
    ok(before.hash === fixture.save.hash && hashOf(before.world) === before.hash,
      'B15-6 被困负例夹具经界面导入并导出：hash 与重算值一致');
    const me = before.world.people[before.world.player.id];
    const realm = before.world.realms.find((item) => item.id === 'e1');
    ok(realm?.visitor === me.id && realm.trap === 1 && me.loc === 'e1', 'B15-6 被困负例夹具：主角在 e1 内且 trap=1');
    await nav(page, 'mystery');
    await mysteryTab(page, '异力与契约');
    const now = page.locator('#power .now');
    await now.waitFor();
    const nowText = await now.innerText();
    ok(nowText.includes(`你在${REALM_E1.name}中`) && nowText.includes('已 2 个月，通过试炼 0 次，失败 1 次。'),
      `B15-6 被困负例：异力页显示被困状态（${nowText.replace(/\s+/g, ' ').slice(0, 60)}）`);
    const leaveDo = doOf(now, '离开灵界');
    const state = await doState(leaveDo);
    ok(state.disabled && state.reason === R.realmTrapped, `B15-6 被困时离开禁用并给中文原因（${state.reason}）`);
    await shot(page, 'B15-leave-realm-disabled-trapped');
    await leaveDo.getByRole('button').click().catch(() => undefined);
    await page.waitForTimeout(150);
    const after = await exportSave(page);
    ok(sameSave(before, after), 'B15-6 被困被禁点击不发命令：导出档零变化');
    const afterRealm = after.world.realms.find((item) => item.id === 'e1');
    ok(afterRealm?.visitor === me.id && afterRealm?.trap === 1 && after.world.people[me.id].loc === 'e1',
      'B15-6 被困被禁后访客、trap 与位置均不变');
    ok(errors.length === 0, 'B15-6 被困负例页面无脚本报错');
  });
}

async function createBaseSave() {
  const { context, page } = await openPage();
  try {
    await createWorldForm(page, { name: 'B15 补测底档', seed: 'gap-evid-mystery' });
    await choosePresetStart(page);
    await dismissNotices(page);
    return await exportSave(page);
  } finally {
    await context.close().catch(() => undefined);
  }
}

try {
  console.log('合仓 GAP-EVID-MYSTERY 真实浏览器补证：B15 六种秘境操作');
  const base = await createBaseSave();
  await scenarioConfront(base);
  await scenarioOfferPact(base);
  await scenarioBreakPact(base);
  await scenarioTransferArtifact(base);
  await scenarioRealmPositive(base);
  console.log(`\n断言 ${assertions} 条，通过 ${assertions - failures.length} 条，失败 ${failures.length} 条。`);
  if (failures.length > 0) {
    for (const item of failures) console.log(`  - ${item}`);
    process.exitCode = 1;
  } else {
    console.log('B15 补证全部通过。');
  }
} catch (error) {
  console.error(`运行失败：${error instanceof Error ? error.message : String(error)}`);
  console.log(`\n断言 ${assertions} 条，通过 ${assertions - failures.length} 条，失败 ${failures.length + 1} 条。`);
  process.exitCode = 1;
} finally {
  await browser.close().catch(() => undefined);
  server.kill();
}
