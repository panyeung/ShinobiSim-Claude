// 合仓 GAP-A「生涯与交锋」真实浏览器补测：node tools/consolidation-smoke-career.mjs。需先 npm run build。
// 覆盖 B03/B04/B05/B06/B07/B09/B10（M10-12 并入 B09）。默认端口 4184，可用 EVIDENCE_PORT 覆盖。
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { chromium } from 'playwright-core';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const argValue = (flag) => {
  const index = args.indexOf(flag);
  return index >= 0 && index + 1 < args.length ? args[index + 1] : null;
};
const ORDER = ['B03', 'B04', 'B05', 'B06', 'B07', 'B09', 'B10'];
const TITLES = {
  B03: '地图选省、动身，过月到达后地点改变',
  B04: '接约前的期限与酬劳、接约与终态、账目核对',
  B05: '发布合约、撤销与账目守恒、调拨资源',
  B06: '交锋禁因与伤势一致',
  B07: '小队交锋：名单不重叠与超限拒绝',
  B09: '主角身故后暂停原因、继任者与继续推进',
  B10: '传授条款与门槛、俘虏释放与主角逃脱',
};
const only = argValue('--only');
const selected = only === null ? [...ORDER] : [...new Set(only.split(',').map((item) => item.trim().toUpperCase()).filter(Boolean))];
if (only !== null && (selected.length === 0 || selected.some((id) => !ORDER.includes(id)))) {
  console.error(`未知的验收项：${only}。可用：${ORDER.join(',')}`);
  process.exit(2);
}
const PORT = Number(process.env.EVIDENCE_PORT ?? 4184);
const BASE_URL = `http://localhost:${PORT}/`;
const SHOT_DIR = resolve(ROOT, '.tmp', 'career-smoke');
const SHOT_REL = '.tmp/career-smoke';

// 与 src/engine/util.ts 的 canonical / hashOf 同一写法：键按码元序排列的 JSON 取 sha256。
const canonical = (value) => {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number') return String(Object.is(value, -0) ? 0 : value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  const record = value;
  return `{${Object.keys(record).sort().map((key) => `${JSON.stringify(key)}:${canonical(record[key])}`).join(',')}}`;
};
const hashOf = (value) => createHash('sha256').update(canonical(value), 'utf8').digest('hex');
const sum = (list) => list.reduce((total, item) => total + item, 0);
const funds = (world) => [...world.nations.map((item) => item.purse), ...world.clans.flatMap((clan) => (clan.purse === undefined ? [] : [clan.purse]))];
const totalCoins = (world) => sum(world.settlements.map((item) => item.stock.coins)) + sum(world.contracts.map((item) => item.escrow))
  + sum(world.people.map((item) => item.coins)) + sum((world.spoils ?? []).map((item) => item.coins))
  + sum((world.underground?.gangs ?? []).map((item) => item.coins)) + sum((world.underground?.orders ?? []).map((item) => item.price))
  + sum((world.commissions ?? []).map((item) => item.fee)) + sum(funds(world).map((item) => item.coins));
const netCoins = (world) => totalCoins(world) - world.money.in + world.money.out;
const decodeExport = (bytes) => JSON.parse(gunzipSync(bytes).toString('utf8'));
const gzipJson = (object) => gzipSync(Buffer.from(JSON.stringify(object), 'utf8'));
const fixtureBytes = (base, name, mutate) => {
  const body = JSON.parse(JSON.stringify(base));
  mutate(body.world, body);
  return gzipJson({
    format: 'shinobi-world', formatVersion: 1, engine: body.engine, name, branchName: '主线',
    hash: hashOf(body.world), world: body.world, events: body.events, mods: body.mods ?? [],
  });
};

const PAGE_NAMES = {
  home: '近况', map: '地图', people: '人物', skills: '修行', projects: '项目', contracts: '合约', combat: '交锋', family: '家族',
  nations: '天下', ranks: '榜单', mystery: '秘境', intel: '情报', chronicle: '编年史', lore: '风物志', saves: '存档', settings: '设置',
};
const NAV_GROUPS = {
  近况: ['home'], 自己: ['skills', 'projects', 'contracts', 'combat', 'family'], 世界: ['map', 'nations', 'mystery', 'intel'],
  人物: ['people', 'ranks'], 记载: ['chronicle', 'lore'], 系统: ['saves', 'settings'],
};
const monthText = (month) => `${Math.floor(month / 12) + 1} 年 ${(month % 12) + 1} 月`;
const monthIndexOf = (text) => {
  const found = text.match(/(\d+)\s*年\s*(\d+)\s*月/);
  return found === null ? null : (Number(found[1]) - 1) * 12 + (Number(found[2]) - 1);
};

async function startServer() {
  if (!existsSync(join(ROOT, 'dist', 'index.html'))) throw new Error('没有 dist：请先 npm run build');
  const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: 'pipe' });
  await new Promise((ready, reject) => {
    const timer = setTimeout(() => reject(new Error('预览服务 20 秒内没有启动')), 20000);
    server.stdout.on('data', (data) => {
      if (String(data).includes(String(PORT))) { clearTimeout(timer); ready(true); }
    });
    server.on('exit', (code) => { clearTimeout(timer); reject(new Error(`预览服务退出：${code}`)); });
  });
  return server;
}

const server = await startServer();
let browser;
try {
  browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
} catch (error) {
  console.error('浏览器启动失败：可设 CHROMIUM_PATH 指向本机 Chrome for Testing');
  server.kill();
  throw error;
}

const results = [];
const ok = (condition, text) => {
  const pass = Boolean(condition);
  results.push({ pass, text });
  console.log(`  ${pass ? '通过' : '失败'}：${text}`);
  return pass;
};
const record = (text) => console.log(`  记录：${text}`);
const button = (page, name, exact = true) => page.getByRole('button', { name, exact });
const nowText = (page) => page.locator('.when strong').innerText();
const field = (root, label) => {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const page = typeof root.page === 'function' ? root.page() : root;
  return root.locator('label.field').filter({ has: page.locator('span', { hasText: new RegExp(`^${escaped}$`) }) });
};

async function openPage() {
  const context = await browser.newContext({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: 1, locale: 'zh-CN', acceptDownloads: true });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(String(error)));
  await page.goto(BASE_URL);
  return { context, page, pageErrors };
}

async function nav(page, pageId) {
  const group = Object.keys(NAV_GROUPS).find((key) => NAV_GROUPS[key].includes(pageId));
  await page.locator('.rail').getByRole('button', { name: group, exact: true }).click();
  if (NAV_GROUPS[group].length > 1) {
    await page.locator('main .page-tabs').getByRole('button', { name: new RegExp(`^${PAGE_NAMES[pageId]}`) }).click();
  }
  await page.waitForFunction((name) => document.querySelector('main.page > h1')?.textContent === name, PAGE_NAMES[pageId], { timeout: 20000 });
}

async function homeTab(page, label) {
  await page.locator('#decisions').getByRole('button', { name: new RegExp(`^${label}`) }).click();
}

async function pickSelect(page, label, prefix) {
  const select = field(page, label).locator('select').first();
  await select.waitFor({ state: 'visible' });
  const value = await select.evaluate((element, wanted) => {
    const hit = [...element.options].find((option) => option.textContent.trim().startsWith(wanted));
    return hit === undefined ? null : hit.value;
  }, prefix);
  if (value === null) throw new Error(`下拉「${label}」找不到以「${prefix}」开头的选项`);
  await select.selectOption(value);
  return select.evaluate((element) => element.options[element.selectedIndex]?.textContent?.trim() ?? '');
}

async function pickLabel(page, label, prefix) {
  const select = field(page, label).locator('select').first();
  await select.waitFor({ state: 'visible' });
  const hit = (await select.locator('option').allTextContents()).map((text) => text.trim()).find((text) => text.startsWith(prefix));
  if (hit === undefined) throw new Error(`下拉「${label}」找不到以「${prefix}」开头的选项`);
  await select.selectOption({ label: hit });
  return hit;
}

async function waitShell(page, timeout = 90000) {
  await page.locator('.shell').waitFor({ state: 'visible', timeout });
}

async function createWorld(page, options) {
  if (await button(page, '开始新的世界').count() === 0) {
    await button(page, '回到主菜单').click();
    await page.locator('.menu').waitFor();
  }
  await button(page, '开始新的世界').click();
  await page.getByLabel('世界的名字（可不填）').fill(options.name);
  await page.getByRole('textbox', { name: '种子' }).fill(options.seed);
  if (options.startLabel !== undefined) await field(page, '从何时开始').locator('select').selectOption({ label: options.startLabel });
  if (options.scalePrefix !== undefined) await pickSelect(page, '世界规模', options.scalePrefix);
  await button(page, '创建世界').click();
  await page.locator('.start').waitFor({ state: 'visible', timeout: 90000 });
}

async function startPreset(page) {
  await page.getByRole('button', { name: /^直接用/ }).click();
  await waitShell(page);
}

async function openStartWay(page, name) {
  const header = page.locator('.way h2 button').filter({ hasText: name });
  await header.click();
  await page.locator('.way').filter({ hasText: name }).waitFor();
}

async function exportWorld(page) {
  await nav(page, 'saves');
  await page.locator('#share').waitFor();
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 120000 }),
    page.locator('#share').getByRole('button', { name: '导出世界文件', exact: true }).click(),
  ]);
  return decodeExport(readFileSync(await download.path()));
}

async function importFixture(page, name, buffer) {
  await button(page, '开始新的世界').waitFor();
  await page.locator('input[type=file][accept*=".shinobi"]').setInputFiles({ name, mimeType: 'application/gzip', buffer });
  const outcome = await Promise.race([
    page.locator('.shell').waitFor({ state: 'visible', timeout: 60000 }).then(() => 'ok'),
    page.locator('.notices .notice.bad').first().waitFor({ state: 'visible', timeout: 60000 }).then(() => 'bad'),
  ]).catch(() => 'timeout');
  if (outcome !== 'ok') {
    const notices = (await page.locator('.notices .notice').allInnerTexts().catch(() => [])).join(' | ');
    throw new Error(`导入夹具未进入世界（${outcome}）：${(notices || '无提示').replace(/\s+/g, ' ').slice(0, 300)}`);
  }
}

async function setView(page, view) {
  await nav(page, 'intel');
  const label = view === 'all' ? '全知' : '角色所知';
  await page.locator('[role="group"][aria-label="视角"]').getByRole('button', { name: label, exact: true }).click();
  await page.waitForFunction((all) => {
    const header = document.querySelector('.when span')?.textContent ?? '';
    return all ? header.includes('全知视角') : !header.includes('全知视角');
  }, view === 'all');
}

async function waitToast(page, pattern, timeout = 15000) {
  const item = page.locator('.notices .notice').filter({ hasText: pattern }).last();
  await item.waitFor({ state: 'visible', timeout });
  return (await item.locator('span').first().innerText()).trim();
}

async function dismissNotices(page) {
  for (const entry of await page.locator('.notices .notice button').all()) await entry.click().catch(() => undefined);
}

async function selectByLabel(root, label, text) {
  const select = field(root, label).locator('select').first();
  await select.waitFor({ state: 'visible' });
  const labels = (await select.locator('option').allTextContents()).map((item) => item.trim());
  const hit = labels.find((item) => item === text || item.startsWith(text));
  if (hit === undefined) throw new Error(`下拉「${label}」找不到「${text}」：${labels.join('|')}`);
  await select.selectOption({ label: hit });
  return hit;
}

async function fillFieldNumber(root, label, value) {
  const input = field(root, label).locator('input').first();
  await input.click();
  await input.fill(String(value));
  await input.blur();
  return Number(await input.inputValue());
}

const doState = async (page, scope, name) => {
  const holder = scope.locator('.do').filter({ has: page.getByRole('button', { name, exact: true }) }).first();
  return {
    disabled: await holder.locator('button').getAttribute('aria-disabled') === 'true',
    reason: (await holder.locator('small').count()) > 0 ? (await holder.locator('small').first().innerText()).trim() : '',
  };
};

async function waitMonthChange(page, before, timeout = 40000) {
  await page.waitForFunction((previous) => {
    const text = document.querySelector('.when strong')?.textContent?.trim();
    return text !== undefined && text !== previous && document.querySelector('.busy') === null;
  }, before, { timeout });
  return nowText(page);
}

async function advanceOne(page) {
  const before = await nowText(page);
  await button(page, '过一个月').click();
  return waitMonthChange(page, before);
}

async function shot(page, name) {
  mkdirSync(SHOT_DIR, { recursive: true });
  try {
    await page.screenshot({ path: join(SHOT_DIR, `${name}.png`) });
    console.log(`  截图：${SHOT_REL}/${name}.png`);
  } catch { /* 页面已关闭时忽略 */ }
}

// ===== 各项驱动 =====
const ITEMS = {};

// B03 到达后地点改变：键盘选省 → 动身 → 过月到达；页面可见字段与导出档一致。
ITEMS.B03 = async (context) => {
  const { page, pageErrors } = context;
  await createWorld(page, { name: 'B03世界', seed: 'gap-b03' });
  await startPreset(page);
  const before = await exportWorld(page);
  const meId = before.world.player.id;
  const locBefore = before.world.people[meId].loc;
  await nav(page, 'map');
  await page.locator('.map .province').first().waitFor();
  await page.evaluate(() => { document.activeElement?.blur(); });
  await page.keyboard.press('Tab');
  for (let i = 0; i < 20 && !(await page.evaluate(() => document.activeElement.matches('.map .province'))); i += 1) await page.keyboard.press('Tab');
  ok(await page.evaluate(() => document.activeElement.matches('.map .province')), 'B03 用 Tab 能走到地图上的省份（键盘可达）');
  const target = page.locator('.map .province:not(.here)').first();
  const targetName = (await target.getAttribute('aria-label')).trim();
  await target.focus();
  await page.keyboard.press('Enter');
  const travelButton = button(page, /^动身前往，\d+ 个月$/);
  await travelButton.waitFor();
  const travelLabel = (await travelButton.innerText()).trim();
  const months = Number(travelLabel.match(/(\d+)/)[1]);
  ok(months >= 1 && (await page.locator('main section h2').last().innerText()).trim() === targetName, `B03 键盘选中省份后出现动身控件（${targetName}，${months} 个月）`);
  await travelButton.focus();
  await page.keyboard.press('Enter');
  await page.getByText(/行至.+一带，前往/).waitFor();
  const journeyText = (await page.locator('.caption').innerText()).trim();
  ok(journeyText.includes(`前往${targetName}`), `B03 动身后地图标出行程（${journeyText.slice(0, 40)}）`);
  const travelling = await exportWorld(page);
  const activity = travelling.world.people[meId].activity;
  const destination = activity?.kind === 'travel' ? activity.path.at(-1) : null;
  ok(destination !== null && destination !== locBefore, 'B03 动身触发后导出档中处于旅行状态且目的地不同于出发地');
  await nav(page, 'home');
  for (let i = 0; i < months; i += 1) await advanceOne(page);
  const arrived = await exportWorld(page);
  const person = arrived.world.people[meId];
  ok(person.loc === destination && person.loc !== locBefore && person.activity === null, `B03 过 ${months} 个月到达后导出档所在地点等于目的地（${locBefore} → ${person.loc}）`);
  await nav(page, 'home');
  const homePlace = (await page.locator('main .facts div').filter({ has: page.locator('dt', { hasText: /^所在$/ }) }).locator('dd').innerText()).trim();
  ok(homePlace === targetName, `B03 近况「所在」显示目的地（${homePlace}）`);
  await nav(page, 'map');
  await page.getByText(`你在${targetName}。`).waitFor();
  ok(await page.locator('.map .province.here').getAttribute('aria-label') === `${targetName}，你在这里`, 'B03 到达后地图把目的地标为「你在这里」');
  ok(pageErrors.length === 0, 'B03 页面无脚本报错');
};

// B04 合约信息与终态：接约前可见期限与酬劳，接约推进到终态，页面与导出档核对。
ITEMS.B04 = async (context) => {
  const { page, pageErrors } = context;
  await createWorld(page, { name: 'B04世界', seed: 'gap-b04' });
  await startPreset(page);
  const meId = (await exportWorld(page)).world.player.id;
  const readOpenRows = async () => {
    await nav(page, 'contracts');
    if (await page.locator('#contracts ul.rows li').count() === 0) return [];
    return page.locator('#contracts ul.rows li').evaluateAll((rows) => rows.map((row) => ({
      text: row.innerText,
      strong: row.querySelector('strong')?.textContent?.trim() ?? '',
      disabled: row.querySelector('.do button')?.getAttribute('aria-disabled') === 'true',
    })));
  };
  let picked = null;
  for (let month = 0; month < 36 && picked === null; month += 1) {
    const rows = await readOpenRows();
    const acceptable = rows.map((row, index) => ({ ...row, index })).filter((row) => !row.disabled);
    picked = acceptable.find((row) => row.text.includes('巡逻一个月')) ?? acceptable[0] ?? null;
    if (picked === null) await advanceOne(page);
  }
  ok(picked !== null, 'B04 自然推进后合约页出现可接的本地合约');
  if (picked === null) return;
  const rewardMatch = picked.text.match(/酬金 (\d+)(?:（[^）]*）)?，(.+?)到期/);
  ok(rewardMatch !== null, 'B04 接约前列表行显示酬劳与期限');
  if (rewardMatch === null) return;
  const reward = Number(rewardMatch[1]);
  const deadlineText = rewardMatch[2];
  const deadlineIndex = monthIndexOf(deadlineText);
  const before = await exportWorld(page);
  const matched = before.world.contracts.find((contract) => contract.taker === null && contract.reward === reward
    && contract.deadline === deadlineIndex
    && before.world.settlements.find((item) => item.id === contract.issuer)?.name === picked.strong);
  ok(matched !== undefined, `B04 列表显示的酬劳与到期月（${reward} 钱，${deadlineText}）与导出档合约一致`);
  ok(matched !== undefined && typeof matched.escrow === 'number' && matched.escrow >= matched.reward
    && (matched.goal.kind === 'deliver' || matched.escrow === matched.reward), 'B04 导出档托管金额与酬劳一致（escrow 不少于 reward）');
  if (matched === undefined) return;
  await nav(page, 'contracts');
  const targetRow = page.locator('#contracts ul.rows li').filter({ has: page.locator('strong', { hasText: picked.strong }) }).filter({ hasText: `酬金 ${reward}` }).first();
  await targetRow.getByRole('button', { name: '接下', exact: true }).click();
  await page.locator('#contracts .banner').filter({ hasText: '你正在履行' }).waitFor();
  const banner = (await page.locator('#contracts .banner').filter({ hasText: '你正在履行' }).innerText()).trim();
  ok(banner.includes(deadlineText), `B04 接约后页面显示正在履行与到期月（${deadlineText}）`);
  const accepted = await exportWorld(page);
  const acceptedContract = accepted.world.contracts.find((contract) => contract.id === matched.id);
  ok(acceptedContract !== undefined && acceptedContract.taker === meId && acceptedContract.escrow === matched.escrow,
    'B04 接约后导出档 taker 为受控角色且托管额不变');
  ok(netCoins(accepted.world) === netCoins(before.world), 'B04 接约前后货币净额守恒（netCoins 不变）');
  await nav(page, 'home');
  let terminal = false;
  let monthsTaken = 0;
  for (let step = 0; step < 80 && !terminal; step += 1) {
    const block = page.locator('.now').filter({ has: page.locator('button', { hasText: '放弃' }) });
    if (await block.count() === 0) { terminal = true; break; }
    const pursue = block.locator('.do button:not([aria-disabled="true"])').filter({ hasNotText: /放弃|动手捉拿/ });
    if (await block.filter({ hasText: '合约' }).count() > 0 && await pursue.count() > 0) {
      await pursue.first().click();
      await page.waitForTimeout(250);
    }
    await advanceOne(page);
    monthsTaken += 1;
  }
  ok(terminal, `B04 接约后推进 ${monthsTaken} 个月到达终态（合约从进行中列表消失）`);
  const end = await exportWorld(page);
  const events = end.events.filter((event) => (event.type === 'contract_completed' || event.type === 'contract_ended') && event.data.contract === matched.id);
  const completed = events.find((event) => event.type === 'contract_completed');
  const ended = events.find((event) => event.type === 'contract_ended');
  ok(completed !== undefined || ended !== undefined, 'B04 终态后导出档记下合约完成或失败事件');
  ok(completed !== undefined || (ended !== undefined && typeof ended.data.reason === 'string' && ended.data.reason.length > 0), 'B04 合约终态事件带明确结果（完成或失败原因）');
  ok(!end.world.contracts.some((contract) => contract.id === matched.id), 'B04 终态后合约已从导出档世界列表移除');
  ok(netCoins(end.world) === netCoins(before.world), 'B04 接约到终态前后货币净额守恒（netCoins 不变）');
  await nav(page, 'home');
  await homeTab(page, '消息');
  const details = await page.locator('#messages details').all();
  for (const item of details) {
    if ((await item.getAttribute('open')) === null) await item.locator('summary').first().click().catch(() => undefined);
  }
  const inbox = await page.locator('#messages').innerText();
  const expectedKeyword = completed !== undefined ? /完成|办妥|交了|做完/ : /逾期|放弃|作罢|落空|撤回|结束|误期/;
  ok(inbox.includes(picked.strong) && inbox.includes('合约') && expectedKeyword.test(inbox),
    `B04 消息中心按实际结果（${completed !== undefined ? '完成' : `失败：${ended?.data.reason}`}）显示合约终态`);
  await shot(page, 'B04-terminal');
  await nav(page, 'contracts');
  ok(await page.locator('#contracts .banner').filter({ hasText: '你正在履行' }).count() === 0, 'B04 终态后合约页不再显示正在履行的合约');
  ok(pageErrors.length === 0, 'B04 页面无脚本报错');
};

// B05 发布合约与账目、撤销入口、调拨预检与守恒、无权限原因。
ITEMS.B05 = async (context) => {
  const { page, pageErrors } = context;
  await createWorld(page, { name: 'B05世界', seed: 'b11-seed', startLabel: '五年之后', scalePrefix: '小：' });
  await openStartWay(page, '选一个人');
  await pickSelect(page, '出生国', '不限');
  await page.waitForFunction(() => [...document.querySelectorAll('label.field select')].some((select) => [...select.options].some((option) => option.textContent.startsWith('江口勇，'))), undefined, { timeout: 5000 }).catch(() => undefined);
  const holderPicked = await pickLabel(page, '人物', '江口勇，');
  ok(holderPicked.length > 0, 'B05 选人屏选中现任官职持有者（江口勇）');
  await button(page, '成为此人').click();
  await waitShell(page);
  await nav(page, 'contracts');
  const governance = page.locator('#governance');
  await governance.waitFor();
  const settlementName = (await field(governance, '定居点').locator('select').evaluate((element) => element.options[element.selectedIndex]?.textContent ?? '')).trim();
  const stockHint = (await field(governance, '定居点').locator('small').first().innerText()).trim();
  ok(settlementName.length > 0 && /钱币 \d+/.test(stockHint), `B05 治理区显示定居点与存量（${settlementName}，${stockHint}）`);
  const before = await exportWorld(page);
  const meId = before.world.player.id;
  const myTown = before.world.settlements.find((item) => item.name === settlementName);
  const myOffice = before.world.offices.find((office) => office.holder === meId);
  ok(myOffice !== undefined && myTown !== undefined, 'B05 受控角色是某一地现任主事（治理权限来源）');
  await setView(page, 'all');
  await nav(page, 'contracts');
  await governance.waitFor();
  const rowsBefore = await page.locator('#contracts ul.rows li').count();
  const publishRow = governance.locator('.row').filter({ has: page.getByRole('button', { name: '发布', exact: true }) }).first();
  const publishState = await doState(page, publishRow, '发布');
  ok(!publishState.disabled, 'B05 主事的发布合约按钮可用');
  const chosenReward = Number(await field(publishRow, '酬金').locator('input').inputValue());
  const chosenMonths = Number(await field(publishRow, '期限（月）').locator('input').inputValue());
  ok(chosenReward >= 1 && chosenMonths >= 1, `B05 发布合约表单显示酬金与期限（酬金 ${chosenReward}，期限 ${chosenMonths} 月）`);
  await dismissNotices(page);
  await publishRow.getByRole('button', { name: '发布', exact: true }).click();
  await waitToast(page, /合约/);
  await page.waitForFunction((previous) => document.querySelectorAll('#contracts ul.rows li').length > previous, rowsBefore);
  const rowsAfter = await page.locator('#contracts ul.rows li').count();
  ok(rowsAfter === rowsBefore + 1, `B05 发布后合约列表新增一行（${rowsBefore} → ${rowsAfter}）`);
  const afterPublish = await exportWorld(page);
  const beforeIds = new Set(before.world.contracts.map((contract) => contract.id));
  const created = afterPublish.world.contracts.find((contract) => !beforeIds.has(contract.id));
  ok(created !== undefined && created.issuer === myTown?.id && created.taker === null, 'B05 发布后导出档新增由本地发行的未接合约');
  ok(created !== undefined && created.reward === chosenReward && created.deadline === afterPublish.world.month + chosenMonths
    && created.escrow === chosenReward, 'B05 导出档新合约的酬劳、期限与托管与表单一致');
  const townAfterPublish = afterPublish.world.settlements.find((item) => item.id === myTown?.id);
  const townBeforePublish = before.world.settlements.find((item) => item.id === myTown?.id);
  ok(created !== undefined && townAfterPublish !== undefined && townBeforePublish !== undefined
    && townAfterPublish.stock.coins === townBeforePublish.stock.coins - created.escrow, 'B05 发布后发行方镇库扣去托管，托管额记在合约上');
  ok(netCoins(afterPublish.world) === netCoins(before.world), 'B05 发布前后货币净额守恒（托管不改变总额）');
  await nav(page, 'contracts');
  const createdRow = page.locator('#contracts ul.rows li').filter({ hasText: settlementName }).filter({ hasText: `酬金 ${chosenReward}` }).last();
  ok(await createdRow.count() > 0, 'B05 已发布的合约在合约列表可见');
  const revokeControls = await createdRow.locator('button', { hasText: /撤销|撤回/ }).count();
  const pageRevoke = await page.getByRole('button', { name: /(撤销|撤回).*合约/ }).count();
  ok(revokeControls > 0 || pageRevoke > 0, 'B05 已发布的合约提供撤销（撤回）入口');
  if (revokeControls > 0 || pageRevoke > 0) {
    const createdRowSignature = (await createdRow.innerText()).trim();
    const revoke = revokeControls > 0 ? createdRow.locator('button', { hasText: /撤销|撤回/ }).first() : page.getByRole('button', { name: /(撤销|撤回).*合约/ }).first();
    await revoke.click();
    const confirmButton = page.getByRole('button', { name: '确定', exact: true });
    if (await confirmButton.count() > 0) await confirmButton.first().click();
    await page.waitForFunction((signature) => [...document.querySelectorAll('#contracts ul.rows li')].every((row) => row.innerText.trim() !== signature), createdRowSignature, { timeout: 15000 }).catch(() => undefined);
    const afterRevoke = await exportWorld(page);
    const rowGone = await page.evaluate((signature) => [...document.querySelectorAll('#contracts ul.rows li')].every((row) => row.innerText.trim() !== signature), createdRowSignature);
    ok(rowGone && !afterRevoke.world.contracts.some((contract) => contract.id === created?.id), 'B05 撤销后合约从导出档与列表消失');
    ok(netCoins(afterRevoke.world) === netCoins(before.world), 'B05 撤销前后货币净额守恒（退还托管）');
  } else {
    ok(false, 'B05 撤销后合约从列表消失（因无撤销入口未执行）');
    ok(false, 'B05 发布与撤销前后货币净额守恒（因无撤销入口未执行）');
  }
  await shot(page, 'B05-published');

  // staged 夹具：收回主角官职，只留另一地「动用存量」委托，验证发布无权原因并做调拨。
  const donor = before.world.offices.find((office) => office.holder !== null && office.holder !== meId);
  ok(donor !== undefined, 'B05 夹具可找到另一名现任主事作为委托来源');
  if (donor === undefined) return;
  const stagedBytes = fixtureBytes(afterPublish, 'B05无权夹具', (world) => {
    const mine = world.offices.find((office) => office.holder === world.player.id);
    if (mine !== undefined) mine.holder = null;
    world.delegations = (world.delegations ?? []).filter((item) => item.to !== world.player.id);
    world.delegations.push({ id: 'd-b05-staged', settlement: donor.settlement, from: donor.holder, to: world.player.id, permissions: ['spend'], until: world.month + 60 });
  });
  const staged = await openPage();
  try {
    await staged.page.goto(BASE_URL);
    await importFixture(staged.page, 'b05-staged.shinobi', stagedBytes);
    await nav(staged.page, 'contracts');
    const gov = staged.page.locator('#governance');
    await gov.waitFor();
    const stagedPublish = gov.locator('.row').filter({ has: staged.page.getByRole('button', { name: '发布', exact: true }) }).first();
    const publishDenied = await doState(staged.page, stagedPublish, '发布');
    ok(publishDenied.disabled && publishDenied.reason === '你没有这项权限', `B05 无发布权限时「发布」被禁并给出中文原因（${publishDenied.reason}）`);
    const transferRow = gov.locator('.row').filter({ has: staged.page.getByRole('button', { name: '调拨', exact: true }) }).first();
    const donorTown = before.world.settlements.find((item) => item.id === donor.settlement);
    const resourceLabel = donorTown.stock.food < 500 ? '粮食' : donorTown.stock.materials < 500 ? '材料' : '钱币';
    const resourceKey = resourceLabel === '粮食' ? 'food' : resourceLabel === '材料' ? 'materials' : 'coins';
    const stock = donorTown.stock[resourceKey];
    await selectByLabel(transferRow, '物资', resourceLabel);
    const tooMany = Math.min(500, stock + 1);
    await fillFieldNumber(transferRow, '数量', tooMany);
    const precheck = await doState(staged.page, transferRow, '调拨');
    ok(precheck.disabled && precheck.reason === '定居点存量不足', `B05 调拨超出现有存量时预检被禁并给出中文原因（${precheck.reason}）`);
    await fillFieldNumber(transferRow, '数量', 1);
    const ready = await doState(staged.page, transferRow, '调拨');
    ok(!ready.disabled, 'B05 调拨数量回到可用范围后按钮可用');
    const transferBefore = await exportWorld(staged.page);
    await nav(staged.page, 'contracts');
    const transferRowAgain = staged.page.locator('#governance .row').filter({ has: staged.page.getByRole('button', { name: '调拨', exact: true }) }).first();
    await selectByLabel(transferRowAgain, '物资', resourceLabel);
    await fillFieldNumber(transferRowAgain, '数量', 1);
    const targetName = (await field(transferRowAgain, '调往').locator('select').evaluate((element) => element.options[element.selectedIndex]?.textContent ?? '')).trim();
    await dismissNotices(staged.page);
    await transferRowAgain.getByRole('button', { name: '调拨', exact: true }).click();
    await waitToast(staged.page, /调往|运了|送往|粮食|材料|钱币/);
    const transferAfter = await exportWorld(staged.page);
    const fromBefore = transferBefore.world.settlements.find((item) => item.id === donor.settlement).stock[resourceKey];
    const fromAfter = transferAfter.world.settlements.find((item) => item.id === donor.settlement).stock[resourceKey];
    const to = transferAfter.world.settlements.find((item) => item.name === targetName);
    const toBefore = transferBefore.world.settlements.find((item) => item.name === targetName).stock[resourceKey];
    ok(fromAfter === fromBefore - 1 && to !== undefined && to.stock[resourceKey] === toBefore + 1, `B05 调拨后转出地少 1、转入地多 1（${targetName}）`);
    ok(sum(transferAfter.world.settlements.map((item) => item.stock[resourceKey])) === sum(transferBefore.world.settlements.map((item) => item.stock[resourceKey])), 'B05 调拨前后该资源各地总量守恒');
    ok(netCoins(transferAfter.world) === netCoins(transferBefore.world), 'B05 调拨前后货币净额守恒');
    ok(staged.pageErrors.length === 0, 'B05 夹具页面无脚本报错');
  } finally {
    await staged.context.close().catch(() => undefined);
  }
  ok(pageErrors.length === 0, 'B05 页面无脚本报错');
};

const AREA_TEXT = { head: '头部', torso: '躯干', arm: '手臂', leg: '腿部' };
const INJURY_TEXT = ['', '轻伤', '重伤', '危重伤'];
const CONDITION_TEXT = { fever: '热病', frailty: '体衰', trauma: '心创', channel: '经络损伤', poison: '中毒', bane: '奇毒', backlash: '反噬绝症', incurable: '不治之症', rejection: '排异' };
const healthText = (person) => [
  ...(person.injuries ?? []).map((injury) => `${AREA_TEXT[injury.area]}${INJURY_TEXT[injury.level]}`),
  ...(person.scars ?? []).map((area) => `${AREA_TEXT[area]}旧伤`),
  ...(person.conditions ?? []).map((condition) => `${CONDITION_TEXT[condition.kind]}（${['', '轻', '中', '重'][condition.severity]}）`),
].join('、') || '无伤病';
const sparResultPattern = (result) => result === 'win' ? /胜出|占了上风|胜的是/
  : result === 'lose' ? /落败|输了|没能取胜/
    : result === 'escaped' ? /脱身而去|中途退走/ : /未分胜负|谁也没有占到便宜/;
const factIn = async (scope, page, label) => (await scope.locator('.facts div').filter({ has: page.locator('dt', { hasText: new RegExp(`^${label}$`) }) }).locator('dd').first().innerText()).trim();

// B06 交锋禁因与伤势一致：第 0 月实测留档；重写版实际禁因给中文原因；切磋后战报与导出档一致。
ITEMS.B06 = async (context) => {
  const { page, pageErrors } = context;
  await createWorld(page, { name: 'B06世界', seed: 'gap-b06' });
  await startPreset(page);
  const base = await exportWorld(page);
  const meId = base.world.player.id;
  const opponentBox = (root) => root.getByRole('checkbox', { name: '对手', exact: true });
  await nav(page, 'combat');
  const firstRow = page.locator('.fighters tbody tr').filter({ has: opponentBox(page) }).first();
  if (await firstRow.count() > 0) {
    await opponentBox(firstRow).check();
    const atZero = await doState(page, page.locator('main'), '照章法切磋');
    record(`第 ${base.world.month} 月(1 年 1 月)交锋实测：选对手后「照章法切磋」${atZero.disabled ? `被禁（${atZero.reason}）` : '可用'}`);
  } else {
    record('第 0 月交锋页没有可选的对手');
  }
  await nav(page, 'home');
  await advanceOne(page);
  const beforeSpar = await exportWorld(page);
  await nav(page, 'combat');
  const row = page.locator('.fighters tbody tr').filter({ has: opponentBox(page) }).first();
  ok(await row.count() > 0, 'B06 推进一个月后交锋页有可选对手');
  if (await row.count() === 0) return;
  const foeName = (await row.locator('.person').innerText()).trim();
  await opponentBox(row).check();
  await dismissNotices(page);
  await page.getByRole('button', { name: '照章法切磋', exact: true }).click();
  await waitToast(page, /切磋|比试|过招|交手|胜出|落败|未分胜负|脱身/);
  const afterSpar = await exportWorld(page);
  const fight = [...afterSpar.events].reverse().find((event) => event.type === 'combat' && event.data.mode === 'sparring' && event.who.includes(meId));
  ok(fight !== undefined, 'B06 切磋后导出档记下一场切磋（mode=sparring）');
  if (fight === undefined) return;
  const [ours, theirs] = fight.data.sides;
  const foeId = theirs[0];
  ok(ours[0] === meId && ours.length === 1 && theirs.length === 1 && afterSpar.world.people[foeId].name === foeName,
    `B06 切磋事件双方与页面所选一致（${foeName}）`);
  const injured = fight.data.injured ?? [];
  const meAfter = afterSpar.world.people[meId];
  const foeAfter = afterSpar.world.people[foeId];
  const meBefore = beforeSpar.world.people[meId];
  const foeBefore = beforeSpar.world.people[foeId];
  const injuryChanged = (before, after) => canonical(before.injuries) !== canonical(after.injuries);
  ok(injured.includes(meId) === injuryChanged(meBefore, meAfter) && injured.includes(foeId) === injuryChanged(foeBefore, foeAfter),
    'B06 导出档中切磋事件受伤名单与双方伤势变化一致');
  ok(!injured.includes(meId) || meAfter.injuries.every((injury) => injury.level <= 1),
    'B06 切磋造成的伤势不超过轻伤（重写版切磋封顶规则）');
  // 战报结果
  const result = fight.data.result;
  await nav(page, 'combat');
  await page.locator('.group-tabs').getByRole('button', { name: /^战报/ }).click();
  const log = page.locator('.log').first();
  await log.waitFor();
  const summary = (await log.locator('summary').innerText()).trim();
  ok(sparResultPattern(result).test(summary) && summary.includes(foeName), `B06 战报结果与导出档一致（${result}：${summary}）`);
  // 双方伤势页面与导出档一致
  await nav(page, 'home');
  const myHealth = await factIn(page.locator('main'), page, '伤病');
  ok(myHealth === healthText(meAfter), `B06 近况「伤病」与导出档一致（${myHealth}）`);
  await nav(page, 'combat');
  await page.locator('.group-tabs').getByRole('button', { name: /^交锋/ }).click();
  await page.locator('.fighters').waitFor();
  const foeRow = page.locator('.fighters tbody tr').filter({ has: page.getByRole('button', { name: foeName, exact: true }) }).first();
  await foeRow.locator('.person').click();
  const sheet = page.locator('dialog[open]');
  await sheet.waitFor();
  const sheetHealth = await factIn(sheet, page, '伤病');
  ok(sheetHealth === healthText(foeAfter), `B06 对手人物页「伤病」与导出档一致（${sheetHealth}）`);
  await page.keyboard.press('Escape');
  await sheet.waitFor({ state: 'detached' });
  ok(pageErrors.length === 0, 'B06 页面无脚本报错');

  // staged 夹具：主角能量不足 + 一名年纪太小的本地人，验证重写版实际禁因与中文原因。
  const tooYoung = base.world.people.find((person) => person.id !== meId && person.died === null && person.parents.length === 0
    && !base.world.people.some((other) => other.parents.includes(person.id))
    && person.activity === null && person.captive === null && !base.world.offices.some((office) => office.holder === person.id)
    && !base.world.clans.some((clan) => clan.leader === person.id)
    && (base.world.bonds ?? []).every((bond) => bond.pupil !== person.id && bond.mentor !== person.id));
  ok(tooYoung !== undefined, 'B06 夹具可找到无父母羁绊的本地人做年纪太小的禁因样本');
  if (tooYoung === undefined) return;
  const stagedBytes = fixtureBytes(base, 'B06禁因夹具', (world) => {
    world.people[meId].energy = 50;
    const child = world.people[tooYoung.id];
    child.loc = world.people[meId].loc;
    child.born = world.month - 100;
  });
  const staged = await openPage();
  try {
    await importFixture(staged.page, 'b06-staged.shinobi', stagedBytes);
    await nav(staged.page, 'combat');
    const childRow = staged.page.locator('.fighters tbody tr').filter({ has: staged.page.getByRole('button', { name: tooYoung.name, exact: true }) }).first();
    const childText = (await childRow.innerText()).replace(/\s+/g, ' ').trim();
    ok(await childRow.count() > 0 && (await opponentBox(childRow).count()) === 0 && childText.includes('有人年纪太小，不能参加战斗'),
      `B06 年纪太小的人在交锋表内禁用并给出中文原因（${childText.slice(0, 40)}）`);
    const healthyRow = staged.page.locator('.fighters tbody tr').filter({ has: opponentBox(staged.page) }).first();
    ok(await healthyRow.count() > 0, 'B06 夹具中仍有可选对手');
    if (await healthyRow.count() > 0) {
      await opponentBox(healthyRow).check();
      const manualState = await doState(staged.page, staged.page.locator('main'), '亲自切磋');
      const autoState = await doState(staged.page, staged.page.locator('main'), '照章法切磋');
      ok(manualState.disabled && manualState.reason === '能量不足' && autoState.disabled && autoState.reason === '能量不足',
        `B06 主角能量不足时切磋按钮禁用并给出中文原因（${autoState.reason}）`);
    }
    ok(staged.pageErrors.length === 0, 'B06 夹具页面无脚本报错');
  } finally {
    await staged.context.close().catch(() => undefined);
  }
};

// B07 小队交锋：合法上限内选队友与对手且不重叠；超限的页面行为与中文原因；实际开打后导出档双方一致。
ITEMS.B07 = async (context) => {
  const { page } = context;
  await createWorld(page, { name: 'B07世界', seed: 'gap-b07' });
  await startPreset(page);
  const base = await exportWorld(page);
  const meId = base.world.player.id;
  const meLoc = base.world.people[meId].loc;
  const picks = base.world.people.filter((person) => person.id !== meId && person.died === null && person.captive === null
    && person.activity === null && (base.world.month - person.born) >= 216 && person.vitality >= 500
    && (base.world.relations[`${person.id}>${meId}`]?.trust ?? 0) >= 0);
  ok(picks.length >= 6, `B07 夹具可选出至少六名同地成年人（${picks.length}）`);
  if (picks.length < 6) return;
  const chosen = picks.slice(0, 6);
  const bytes = fixtureBytes(base, 'B07队伍夹具', (world) => {
    world.people[meId].renown = 1000;
    for (const person of chosen) world.people[person.id].loc = meLoc;
  });
  const staged = await openPage();
  try {
    await importFixture(staged.page, 'b07-staged.shinobi', bytes);
    const page = staged.page;
    await nav(page, 'combat');
    const rowOf = (name) => page.locator('.fighters tbody tr').filter({ has: page.getByRole('button', { name, exact: true }) }).first();
    const boxOf = (name, label) => rowOf(name).getByRole('checkbox', { name: label, exact: true });
    const summary = async () => {
      const text = (await page.getByText(/最多三名对手、两名同伴/).innerText()).trim();
      const found = text.match(/已选对手 (\d+)，同伴 (\d+)/);
      return { text, enemies: found === null ? null : Number(found[1]), allies: found === null ? null : Number(found[2]) };
    };
    const names = chosen.map((person) => person.name);
    const enemies = names.slice(0, 3);
    const allies = names.slice(3, 5);
    const extra = names[5];
    for (const name of enemies) await boxOf(name, '对手').check();
    for (const name of allies) await boxOf(name, '同伴').check();
    const selected = await summary();
    ok(selected.enemies === 3 && selected.allies === 2, `B07 交限内选择三名对手与两名同伴后计数一致（${selected.text}）`);
    const overlap = await page.locator('.fighters tbody tr').evaluateAll((rows) => rows.map((row) => {
      const checks = [...row.querySelectorAll('label.check')].filter((label) => label.querySelector('input')?.checked === true)
        .map((label) => label.querySelector('span')?.textContent?.trim() ?? '');
      return { name: row.querySelector('.person')?.textContent?.trim() ?? '', checks };
    }));
    ok(overlap.every((row) => row.checks.length <= 1) && overlap.filter((row) => row.checks.includes('对手')).length === 3
      && overlap.filter((row) => row.checks.includes('同伴')).length === 2, 'B07 合法上限内双方名单不重叠（同一人不会既是对手又是同伴）');
    // 互斥：把一名对手改选为同伴，对手勾选自动取消
    await boxOf(enemies[0], '同伴').check();
    ok(!(await boxOf(enemies[0], '对手').isChecked()) && await boxOf(enemies[0], '同伴').isChecked(),
      'B07 同一人改选为同伴后自动取消对手（双方名单互斥）');
    const thirdAlly = await summary();
    const allyOver = await doState(page, page.locator('main'), '照章法切磋');
    ok(thirdAlly.allies === 3 && allyOver.disabled && /[\u4e00-\u9fa5]/.test(allyOver.reason),
      `B07 第 3 名同伴超过两名上限后不能开始交锋并给出中文原因（${allyOver.reason}）`);
    ok(thirdAlly.allies === 2, 'B07 第 3 名同伴无法加入已选名单');
    // 还原后尝试第 4 名对手
    await boxOf(enemies[0], '同伴').uncheck();
    await boxOf(enemies[0], '对手').check();
    await boxOf(extra, '对手').check();
    const fourthEnemy = await summary();
    const enemyOver = await doState(page, page.locator('main'), '照章法切磋');
    ok(fourthEnemy.enemies === 4 && enemyOver.disabled && /[\u4e00-\u9fa5]/.test(enemyOver.reason),
      `B07 第 4 名对手超过三名上限后不能开始交锋并给出中文原因（${enemyOver.reason}）`);
    ok(fourthEnemy.enemies === 3, 'B07 第 4 名对手无法加入已选名单');
    // 还原为合法的三对二，实际开打并核对导出档
    await boxOf(extra, '对手').uncheck();
    const legal = await summary();
    ok(legal.enemies === 3 && legal.allies === 2, `B07 撤下超限选择后回到合法三对二（${legal.text}）`);
    await dismissNotices(page);
    await page.getByRole('button', { name: '照章法切磋', exact: true }).click();
    await page.locator('.notices .notice').last().waitFor({ state: 'visible' });
    const afterFight = await exportWorld(page);
    const fight = [...afterFight.events].reverse().find((event) => event.type === 'combat' && event.data.mode === 'sparring' && event.who.includes(meId));
    ok(fight !== undefined, 'B07 小队切磋后导出档记下一场交锋');
    if (fight === undefined) return;
    const [ours, theirs] = fight.data.sides;
    ok(ours.length === 3 && theirs.length === 3 && ours[0] === meId && new Set([...ours, ...theirs]).size === 6,
      `B07 导出档中己方 ${ours.length} 人、对方 ${theirs.length} 人且双方名单不重叠`);
    const sideNames = (ids) => ids.map((id) => afterFight.world.people[id].name).sort().join('、');
    ok(sideNames(theirs) === [...enemies].sort().join('、') && sideNames(ours.slice(1)) === [...allies].sort().join('、'),
      `B07 导出档中双方名单与页面所选一致（对方：${sideNames(theirs)}；同伴：${sideNames(ours.slice(1))}）`);
    await nav(page, 'combat');
    await page.locator('.group-tabs').getByRole('button', { name: /^战报/ }).click();
    const log = page.locator('.log').first();
    await log.waitFor();
    const summaryText = (await log.locator('summary').innerText()).trim();
    ok(sparResultPattern(fight.data.result).test(summaryText) && [...enemies].some((name) => summaryText.includes(name)),
      `B07 战报显示小队交锋结果（${summaryText}）`);
    ok(staged.pageErrors.length === 0, 'B07 页面无脚本报错');
  } finally {
    await staged.context.close().catch(() => undefined);
  }
};

// B09 / M10-12 主角身故：推进在身故月停下、显示引擎暂停原因与继任者、之后继续推进 1 月。
ITEMS.B09 = async (context) => {
  const { page } = context;
  await createWorld(page, { name: 'B09世界', seed: 'gap-b09' });
  await startPreset(page);
  const base = await exportWorld(page);
  const meId = base.world.player.id;
  const oldName = base.world.people[meId].name;
  const heir = base.world.people.find((person) => person.id !== meId && person.died === null && person.captive === null
    && person.activity === null && (base.world.month - person.born) >= 216 && (base.world.month - person.born) <= 360
    && person.parents.length === 0 && !base.world.people.some((other) => other.parents.includes(person.id)));
  ok(heir !== undefined, 'B09 夹具可找到无父母子女羁绊的成年人做指定继承人');
  if (heir === undefined) return;
  const parentMax = base.world.people[meId].parents.length === 0 ? null
    : Math.max(...base.world.people[meId].parents.map((id) => base.world.people[id].born));
  const bytes = fixtureBytes(base, 'B09寿终夹具', (world) => {
    world.settings.lifespanBP = 5000;
    world.player.sandboxed = true;
    world.player.heir = heir.id;
    world.player.will = null;
    world.player.charge = null;
    world.bonds = [...(world.bonds ?? []), { pupil: heir.id, mentor: meId, skill: 'taijutsu', heir: true }];
    const dying = world.people[meId];
    dying.span.born = 1;
    const targetBorn = world.month - 240;
    if (dying.born > targetBorn && (parentMax === null || parentMax < targetBorn)) dying.born = targetBorn;
  });
  const staged = await openPage();
  try {
    await importFixture(staged.page, 'b09-staged.shinobi', bytes);
    const page = staged.page;
    await nav(page, 'home');
    ok((await nowText(page)) === monthText(base.world.month), `B09 夹具导入后停在第 ${base.world.month} 月`);
    let dead = false;
    let afterName = oldName;
    let clicks = 0;
    for (let i = 0; i < 80 && !dead; i += 1) {
      const before = await nowText(page);
      await button(page, '过一年').click();
      await waitMonthChange(page, before, 90000);
      clicks += 1;
      const header = (await page.locator('.when span').innerText()).trim();
      afterName = header.split('，')[0];
      dead = afterName !== oldName;
      if (!dead) await page.locator('.busy').waitFor({ state: 'detached' }).catch(() => undefined);
    }
    ok(dead, `B09 推进 ${clicks} 次「过一年」后主角身故并停在该月`);
    if (!dead) return;
    ok(afterName === heir.name, `B09 身故后由指定继承人接手（${oldName} → ${afterName}）`);
    const paused = await exportWorld(page);
    const deadPerson = paused.world.people[meId];
    ok(deadPerson.died !== null && paused.world.player.id === heir.id, 'B09 导出档中原主角已故、受控角色已换成继承人');
    const control = [...paused.events].reverse().find((event) => event.type === 'control_changed');
    ok(control !== undefined && control.who[0] === meId && control.who[1] === heir.id && control.data.reason === 'death' && control.data.observer === false,
      'B09 导出档记下因身故交接的 control_changed 事件（非旁观）');
    await nav(page, 'home');
    await homeTab(page, '消息');
    const pause = page.locator('[data-pauses]');
    await pause.waitFor();
    const pauseKeys = (await pause.getAttribute('data-pauses')) ?? '';
    const pauseText = (await pause.innerText()).replace(/\s+/g, ' ').trim();
    ok(control !== undefined && pauseKeys.split(/\s+/).includes(`event-${control.id}`),
      'B09 停下缘由与引擎事件对应（data-pauses 指向 control_changed 事件）');
    ok(pauseText.includes('受控角色去世') && pauseText.includes('当时停下的缘由'),
      `B09 暂停显示引擎给出的真实原因而非空泛「暂停」（${pauseText}）`);
    const headerText = (await page.locator('.when span').innerText()).trim();
    ok(headerText.startsWith(`${heir.name}，`), `B09 顶栏显示继任者（${headerText}）`);
    await nav(page, 'home');
    await homeTab(page, '待办');
    ok(await page.locator('#my-condition h2').innerText() === heir.name, 'B09 近况主角栏换成继任者');
    await shot(page, 'B09-heir');
    const beforeNext = await nowText(page);
    await button(page, '过一个月').click();
    const afterNext = await waitMonthChange(page, beforeNext);
    const continued = await exportWorld(page);
    ok(monthIndexOf(afterNext) === monthIndexOf(beforeNext) + 1 && continued.world.player.id === heir.id && continued.world.people[heir.id].died === null,
      `B09 继承人接手后能继续推进 1 个月（${beforeNext} → ${afterNext}）`);
    ok(staged.pageErrors.length === 0, 'B09 页面无脚本报错');
  } finally {
    await staged.context.close().catch(() => undefined);
  }
};

const SKILL_NAME = { ninjutsu: '忍术', taijutsu: '体术', genjutsu: '幻术', medicine: '医术', craft: '工艺', administration: '行政', scholarship: '学问' };

// B10 传授条款与门槛；俘虏释放；主角被俘后的逃脱入口与结果。
ITEMS.B10 = async (context) => {
  const { page, pageErrors } = context;
  await createWorld(page, { name: 'B10世界', seed: 'gap-b10' });
  await startPreset(page);
  const base = await exportWorld(page);
  const meId = base.world.player.id;
  const me = base.world.people[meId];
  const near = base.world.people.filter((person) => person.id !== meId && person.died === null && person.captive === null
    && person.activity === null && person.loc === me.loc);
  const teacher = near.find((person) => !person.careers.some((career) => career.career === 'teacher')
    && Object.keys(SKILL_NAME).some((skill) => person.skills[skill] < 100)
    && Object.keys(SKILL_NAME).some((skill) => person.skills[skill] >= 100 && person.skills[skill] > me.skills[skill]));
  ok(teacher !== undefined, 'B10 本地可找到适合检验传授条款的人（有一门不足一百经验、另一门过百且高于主角）');
  if (teacher === undefined) return;
  const lowSkill = Object.keys(SKILL_NAME).find((skill) => teacher.skills[skill] < 100);
  const highSkill = Object.keys(SKILL_NAME).find((skill) => teacher.skills[skill] >= 100 && teacher.skills[skill] > me.skills[skill]);
  const coachBytes = fixtureBytes(base, 'B10传授夹具', (world) => {
    const delta = 10 - world.people[meId].coins;
    if (delta > 0) {
      const town = world.settlements.find((item) => item.stock.coins >= delta);
      if (town !== undefined) {
        town.stock.coins -= delta;
        world.people[meId].coins = 10;
      }
    }
  });
  const coach = await openPage();
  try {
    await importFixture(coach.page, 'b10-coach.shinobi', coachBytes);
    const ui = coach.page;
    await nav(ui, 'combat');
    const teacherRow = ui.locator('.fighters tbody tr').filter({ has: ui.getByRole('button', { name: teacher.name, exact: true }) }).first();
    await teacherRow.locator('.person').click();
    const sheet = ui.locator('dialog[open]');
    await sheet.waitFor();
    const sheetText = (await sheet.innerText()).replace(/\s+/g, ' ');
    ok(new RegExp(`向${teacher.name}求教要学 12 个月`).test(sheetText), 'B10 传授前显示用时 12 个月');
    await selectByLabel(sheet, '技能', SKILL_NAME[lowSkill]);
    const lowState = await doState(ui, sheet, '请求授课');
    ok(lowState.disabled && lowState.reason === '所需技能经验不足',
      `B10 技能不足一百经验的人不能授课并给出中文原因（${SKILL_NAME[lowSkill]}：${lowState.reason}）`);
    const shows100 = await sheet.getByText('100', { exact: false }).count();
    record(`传授/求教页面是否直接显示数字 100：${shows100 > 0 ? '是' : '否（门槛只以「所需技能经验不足」的禁用原因体现）'}`);
    await selectByLabel(sheet, '技能', SKILL_NAME[highSkill]);
    const highState = await doState(ui, sheet, '请求授课');
    ok(!highState.disabled, `B10 经验过百且高于主角的人可以求教（${SKILL_NAME[highSkill]}，${teacher.skills[highSkill]} > ${me.skills[highSkill]}，拒绝原因：${highState.reason || '无'}）`);
    await ui.keyboard.press('Escape');
    await sheet.waitFor({ state: 'detached' });
    ok(coach.pageErrors.length === 0, 'B10 传授夹具页面无脚本报错');
  } finally {
    await coach.context.close().catch(() => undefined);
  }

  // 俘虏释放：staged 夹具让主角囚禁一名同地的人。
  const captive = near[0];
  const releaseBytes = fixtureBytes(base, 'B10俘虏夹具', (world) => {
    world.people[captive.id].captive = { by: meId, since: world.month };
  });
  const releasePage = await openPage();
  try {
    await importFixture(releasePage.page, 'b10-captive.shinobi', releaseBytes);
    const ui = releasePage.page;
    await nav(ui, 'combat');
    await ui.locator('#captives').waitFor();
    const captiveSection = (await ui.locator('#captives').innerText()).replace(/\s+/g, ' ');
    ok(captiveSection.includes(captive.name) && await ui.locator('#captives').getByRole('button', { name: '释放', exact: true }).count() >= 1,
      'B10 俘虏区列出被囚者并提供「释放」');
    const releaseState = await doState(ui, ui.locator('#captives'), '释放');
    ok(!releaseState.disabled, 'B10 「释放」按钮在合法条件下可用');
    await dismissNotices(ui);
    await ui.locator('#captives').getByRole('button', { name: '释放', exact: true }).first().click();
    const notice = await waitToast(ui, /获释|放走|自由|释放/, 15000);
    ok(notice.length > 0, `B10 释放后页面给出中文结果（${notice}）`);
    const afterRelease = await exportWorld(ui);
    const releasedEvent = [...afterRelease.events].reverse().find((event) => event.type === 'captive_released' && event.who[0] === captive.id);
    ok(afterRelease.world.people[captive.id].captive === null && releasedEvent !== undefined && releasedEvent.data.reason === 'released',
      'B10 释放后导出档中该人已不是俘虏且记下 captive_released');
    await nav(ui, 'combat');
    ok(await ui.locator('#captives').count() === 0, 'B10 释放后交锋页不再有俘虏区');
    ok(releasePage.pageErrors.length === 0, 'B10 俘虏夹具页面无脚本报错');
  } finally {
    await releasePage.context.close().catch(() => undefined);
  }

  // 主角被俘：staged 夹具让主角被同地人看守，验证逃脱入口与结果。
  const captor = near[1] ?? near[0];
  const escapeBytes = fixtureBytes(base, 'B10主角被俘夹具', (world) => {
    world.people[meId].captive = { by: captor.id, since: world.month };
  });
  const escapePage = await openPage();
  try {
    await importFixture(escapePage.page, 'b10-escape.shinobi', escapeBytes);
    const ui = escapePage.page;
    await nav(ui, 'home');
    const nowTextValue = (await ui.locator('.now').first().innerText()).replace(/\s+/g, ' ');
    ok(nowTextValue.includes(`被${captor.name}囚禁`), `B10 主角被俘后近况显示被谁囚禁（${nowTextValue.slice(0, 20)}）`);
    const escapeState = await doState(ui, ui.locator('.now'), '尝试逃脱');
    ok(await ui.getByRole('button', { name: '尝试逃脱', exact: true }).isVisible() && !escapeState.disabled,
      'B10 主角被俘后「尝试逃脱」入口可见且可用');
    await dismissNotices(ui);
    await ui.getByRole('button', { name: '尝试逃脱', exact: true }).click();
    const notice = await waitToast(ui, /逃脱|脱了身|甩开|脱身|没逃掉/, 15000);
    const afterEscape = await exportWorld(ui);
    const escapeEvent = [...afterEscape.events].reverse().find((event) => (event.type === 'escape_succeeded' || event.type === 'escape_failed') && event.who[0] === meId);
    ok(escapeEvent !== undefined && typeof escapeEvent.data.chance === 'number' && notice.length > 0,
      `B10 尝试逃脱执行一次并记下引擎事件（${escapeEvent?.type}）`);
    await nav(ui, 'home');
    const afterText = (await ui.locator('.now').first().innerText()).replace(/\s+/g, ' ');
    if (escapeEvent?.type === 'escape_succeeded') {
      ok(afterEscape.world.people[meId].captive === null && !afterText.includes('囚禁'),
        'B10 逃脱成功时导出档中主角不再是俘虏，页面不再显示被囚');
      ok(await ui.getByRole('button', { name: '尝试逃脱', exact: true }).count() === 0, 'B10 逃脱成功后「尝试逃脱」入口消失');
      ok(/逃脱|脱了身|甩开|脱身/.test(notice), `B10 逃脱成功提示与结果一致（${notice}）`);
    } else {
      ok(afterEscape.world.people[meId].captive !== null && afterText.includes(`被${captor.name}囚禁`),
        'B10 逃脱失败时导出档中主角仍被囚禁，页面仍显示被囚');
      const retry = await doState(ui, ui.locator('.now'), '尝试逃脱');
      ok(retry.disabled && retry.reason === '本月已经做过了', `B10 逃脱失败后同月不能重试并给出中文原因（${retry.reason}）`);
      ok(/逃脱|脱身|没逃掉/.test(notice), `B10 逃脱失败提示与结果一致（${notice}）`);
    }
    ok(escapePage.pageErrors.length === 0, 'B10 逃脱夹具页面无脚本报错');
  } finally {
    await escapePage.context.close().catch(() => undefined);
  }
  ok(pageErrors.length === 0, 'B10 页面无脚本报错');
};

const runItem = async (id, driver) => {
  console.log(`\n=== ${id} ${TITLES[id]} ===`);
  const context = await openPage();
  try {
    await driver(context);
  } catch (error) {
    ok(false, `${id} 中断：${error instanceof Error ? error.message : String(error)}`);
    await shot(context.page, `${id}-fail`);
  } finally {
    await context.context.close().catch(() => undefined);
  }
};

for (const id of selected) await runItem(id, ITEMS[id]);
await browser.close();
server.kill();
const failed = results.filter((item) => !item.pass);
console.log(`\n共 ${results.length} 条断言，失败 ${failed.length} 条`);
for (const item of failed) console.log(`  失败项：${item.text}`);
console.log(`失败数：${failed.length}`);
process.exitCode = failed.length > 0 ? 1 : 0;
