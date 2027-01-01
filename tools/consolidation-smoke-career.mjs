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
  B05: '发布合约、撤回与账目守恒、调拨资源',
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
const encodeWorld = (base, world, name) => gzipJson({
  format: 'shinobi-world', formatVersion: 1, engine: base.engine, name, branchName: '主线',
  hash: hashOf(world), world, events: base.events, mods: base.mods ?? [],
});
const fixtureBytes = (base, name, mutate) => {
  const world = JSON.parse(JSON.stringify(base.world));
  mutate(world);
  return encodeWorld(base, world, name);
};
const stagedWorld = (base, name, mutate) => {
  const world = JSON.parse(JSON.stringify(base.world));
  mutate(world);
  return { bytes: encodeWorld(base, world, name), world };
};
// 从镇库挪钱给某人，保持货币总量不变（夹具用）。
const moveCoinsTo = (world, personId, target) => {
  const person = world.people[personId];
  if (person.coins >= target) return;
  const need = target - person.coins;
  const town = world.settlements.find((item) => item.stock.coins >= need);
  if (town === undefined) return;
  town.stock.coins -= need;
  person.coins += need;
};
// 与 src/engine/sim.ts 的 rankOf / masteryBP / effective（只取 agi）同一写法。
const COMBAT_SKILLS = ['ninjutsu', 'taijutsu', 'genjutsu'];
const rankOf = (person, career) => person.careers.find((item) => item.career === career)?.rank ?? 0;
const masteryBP = (xp) => Math.floor((10000 * xp) / (xp + 1000));
const craftOf = (person) => masteryBP(Math.max(...COMBAT_SKILLS.map((skill) => person.skills[skill])));
const weightOf = (values) => {
  const sorted = [...values].sort((a, b) => b - a);
  return sorted.reduce((total, value, index) => total + (index === 0 ? value : Math.floor(value / 2)), 0);
};
const AREA_ATTR = { head: 'foc', torso: 'str', arm: 'str', leg: 'agi' };
const INJURY_PENALTY = [0, 500, 1000, 2000];
const SCAR_ATTR = 300;
const effectiveAgi = (person) => Math.max(0, person.attr.agi
  - person.injuries.reduce((total, injury) => total + (AREA_ATTR[injury.area] === 'agi' ? INJURY_PENALTY[injury.level] : 0), 0)
  - (person.scars ?? []).reduce((total, area) => total + (AREA_ATTR[area] === 'agi' ? SCAR_ATTR : 0), 0));
const escapeChanceOf = (captive, captor, watched) => {
  const chance = Math.min(9000, Math.max(500, 5000 + Math.floor((effectiveAgi(captive) - effectiveAgi(captor)) / 2) - 1000));
  return watched ? Math.floor(chance / 2) : chance;
};
const percentText = (bp) => `${(bp / 100).toFixed(bp % 100 === 0 ? 0 : 1)}%`;
// 与 src/engine/rng.ts 的 draw 同一写法，用来在夹具里挑固定成算的随机计数。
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
      disabled: [...row.querySelectorAll('.do')].find((holder) => holder.querySelector('button')?.textContent?.trim() === '接下')?.querySelector('button')?.getAttribute('aria-disabled') === 'true',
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

// 某页合约列表每行左侧正文（不含操作按钮），用于按行内容定位并比较。
const rowInfosOf = (page) => page.locator('#contracts ul.rows li').evaluateAll((rows) => rows.map((row) => (row.children[0]?.innerText ?? '').trim()));
const infoDiff = (beforeList, afterList) => {
  const counts = new Map();
  for (const text of beforeList) counts.set(text, (counts.get(text) ?? 0) + 1);
  const out = [];
  for (const text of afterList) {
    const count = counts.get(text) ?? 0;
    if (count > 0) counts.set(text, count - 1);
    else out.push(text);
  }
  return out;
};
const locateRow = async (page, info) => {
  const rows = page.locator('#contracts ul.rows li');
  const infos = await rowInfosOf(page);
  const index = infos.indexOf(info);
  return index < 0 ? null : rows.nth(index);
};

// B05 发布合约与账目、撤回与托管退还、调拨预检与守恒、无权限原因。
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
  await setView(page, 'own');
  await nav(page, 'contracts');
  const ownHeader = (await page.locator('.when span').innerText()).trim();
  ok(!ownHeader.includes('全知视角'), 'B05 在「角色所知」视角验证发布与撤回（不依赖全览）');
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
  await nav(page, 'contracts');
  await governance.waitFor();
  const publishRow = governance.locator('.row').filter({ has: page.getByRole('button', { name: '发布', exact: true }) }).first();
  const publishState = await doState(page, publishRow, '发布');
  ok(!publishState.disabled, 'B05 主事的发布合约按钮可用');
  // 发布一份买进物资合约（托管含运送价款），作为撤回目标。
  const deliverQty = 13;
  const chosenReward = 5;
  const chosenMonths = 11;
  await selectByLabel(publishRow, '种类', '买进物资');
  await fillFieldNumber(publishRow, '数量', deliverQty);
  await fillFieldNumber(publishRow, '酬金', chosenReward);
  await fillFieldNumber(publishRow, '期限（月）', chosenMonths);
  const baseInfos = await rowInfosOf(page);
  await dismissNotices(page);
  await publishRow.getByRole('button', { name: '发布', exact: true }).click();
  await waitToast(page, /合约/);
  await page.waitForFunction((previous) => document.querySelectorAll('#contracts ul.rows li').length > previous, baseInfos.length);
  const afterTargetInfos = await rowInfosOf(page);
  const targetNew = infoDiff(baseInfos, afterTargetInfos);
  ok(targetNew.length === 1, `B05 发布买进物资合约后合约列表新增一行（${baseInfos.length} → ${afterTargetInfos.length}）`);
  const targetInfo = targetNew[0] ?? '';
  const targetRowNow = await locateRow(page, targetInfo);
  if (targetRowNow !== null) await targetRowNow.scrollIntoViewIfNeeded().catch(() => undefined);
  await shot(page, 'B05-published');
  const afterTarget = await exportWorld(page);
  const beforeIds = new Set(before.world.contracts.map((contract) => contract.id));
  const created = afterTarget.world.contracts.find((contract) => !beforeIds.has(contract.id));
  ok(created !== undefined && created.issuer === myTown?.id && created.taker === null && created.goal.kind === 'deliver',
    'B05 发布后导出档新增由本地发行的未接买进物资合约');
  ok(created !== undefined && created.reward === chosenReward && created.deadline === afterTarget.world.month + chosenMonths
    && created.goal.quantity === deliverQty && created.goal.price >= 1 && created.escrow === created.reward + created.goal.price,
    `B05 导出档新合约的酬劳、期限与托管与表单一致（酬金 ${created?.reward}，期限 ${chosenMonths} 月，托管 ${created?.escrow} 含运送价款 ${created?.goal.price}）`);
  ok(targetInfo.includes(settlementName) && targetInfo.includes('运来') && targetInfo.includes(`${deliverQty} 份`) && targetInfo.includes(`酬金 ${chosenReward}`),
    'B05 新增的行按内容与新增合约编号对应的字段一致');
  const townAfterTarget = afterTarget.world.settlements.find((item) => item.id === myTown?.id);
  const townBeforePublish = before.world.settlements.find((item) => item.id === myTown?.id);
  ok(created !== undefined && townAfterTarget !== undefined && townBeforePublish !== undefined
    && townAfterTarget.stock.coins === townBeforePublish.stock.coins - created.escrow, 'B05 发布后发行方镇库扣去全部托管，托管额记在合约上');
  ok(canonical(afterTarget.world.money) === canonical(before.world.money), 'B05 发布不改变世界货币进出记录');
  ok(netCoins(afterTarget.world) === netCoins(before.world), 'B05 发布前后货币净额守恒（托管不改变总额）');
  // 再发布一份巡逻合约作为同发布地的旁单。
  await nav(page, 'contracts');
  await governance.waitFor();
  const publishRow2 = governance.locator('.row').filter({ has: page.getByRole('button', { name: '发布', exact: true }) }).first();
  await selectByLabel(publishRow2, '种类', '巡逻本地');
  const siblingReward = Number(await field(publishRow2, '酬金').locator('input').inputValue());
  const siblingMonths = Number(await field(publishRow2, '期限（月）').locator('input').inputValue());
  const beforeSiblingInfos = await rowInfosOf(page);
  await dismissNotices(page);
  await publishRow2.getByRole('button', { name: '发布', exact: true }).click();
  await waitToast(page, /合约/);
  await page.waitForFunction((previous) => document.querySelectorAll('#contracts ul.rows li').length > previous, beforeSiblingInfos.length);
  const afterSiblingInfos = await rowInfosOf(page);
  const siblingNew = infoDiff(beforeSiblingInfos, afterSiblingInfos);
  ok(siblingNew.length === 1, 'B05 再发布一份巡逻合约作为同地旁单');
  const siblingInfo = siblingNew[0] ?? '';
  const afterSibling = await exportWorld(page);
  const afterTargetIds = new Set(afterTarget.world.contracts.map((contract) => contract.id));
  const sibling = afterSibling.world.contracts.find((contract) => !afterTargetIds.has(contract.id));
  ok(sibling !== undefined && sibling.issuer === myTown?.id && sibling.taker === null && sibling.goal.kind === 'patrol'
    && sibling.reward === siblingReward && sibling.deadline === afterSibling.world.month + siblingMonths,
    'B05 旁单导出档为同发布地的未接巡逻合约且酬劳与期限正确');
  const townAfterSibling = afterSibling.world.settlements.find((item) => item.id === myTown?.id);
  ok(sibling !== undefined && townAfterTarget !== undefined && townAfterSibling !== undefined
    && townAfterSibling.stock.coins === townAfterTarget.stock.coins - sibling.escrow, 'B05 旁单同样从发布地扣去托管');
  // 按新增行的内容定位目标行；先确认撤回入口与确认文案，再真正撤回。
  await nav(page, 'contracts');
  const targetRowAgain = await locateRow(page, targetInfo);
  ok(targetRowAgain !== null, 'B05 目标合约行在已加载的合约列表可见（按新增行内容定位）');
  if (targetRowAgain === null) return;
  const withdrawButton = targetRowAgain.locator('button', { hasText: '撤回' }).first();
  ok(await withdrawButton.count() > 0, 'B05 目标行提供「撤回」入口');
  await withdrawButton.click();
  const confirmGroup = page.getByRole('group', { name: '确认' });
  await confirmGroup.waitFor();
  const confirmText = (await confirmGroup.innerText()).replace(/\s+/g, ' ').trim();
  ok(confirmText.includes('撤回') && confirmText.includes(settlementName) && confirmText.includes('托管的钱币与货物会原样退回'),
    `B05 撤回前要求确认并说明退还托管（${confirmText}）`);
  await confirmGroup.getByRole('button', { name: '算了', exact: true }).click();
  ok((await locateRow(page, targetInfo)) !== null, 'B05 取消确认后目标合约仍在列表');
  const reopen = (await locateRow(page, targetInfo)).locator('button', { hasText: '撤回' }).first();
  await reopen.click();
  await page.getByRole('group', { name: '确认' }).waitFor();
  await page.getByRole('group', { name: '确认' }).getByRole('button', { name: '确定', exact: true }).click();
  await page.waitForFunction((info) => ![...document.querySelectorAll('#contracts ul.rows li')].some((li) => (li.children[0]?.innerText ?? '').trim() === info), targetInfo, { timeout: 15000 }).catch(() => undefined);
  const listAfterWithdraw = await rowInfosOf(page);
  ok(listAfterWithdraw.length > 0 && !listAfterWithdraw.includes(targetInfo), 'B05 确认撤回后目标行从已加载的合约列表消失（列表非空）');
  ok(listAfterWithdraw.includes(siblingInfo), 'B05 同发布地的旁单仍在列表中');
  await shot(page, 'B05-withdrawn');
  const afterRevoke = await exportWorld(page);
  const endedEvents = afterRevoke.events.filter((event) => event.type === 'contract_ended' && event.data.contract === created?.id);
  ok(endedEvents.length === 1 && endedEvents[0].data.issuer === myTown?.id && endedEvents[0].data.reason === 'withdrawn',
    'B05 导出档只有一条该编号的 contract_ended（同发布地、withdrawn）');
  ok(created !== undefined && !afterRevoke.world.contracts.some((contract) => contract.id === created.id), 'B05 撤回后导出档中该合约已消失');
  ok(sibling !== undefined && afterRevoke.world.contracts.some((contract) => contract.id === sibling.id), 'B05 撤回后旁单仍在导出档中');
  ok(before.world.contracts.every((contract) => afterRevoke.world.contracts.some((next) => next.id === contract.id)), 'B05 发布前已有的合约都仍在导出档（旁单不受影响）');
  const townAfterRevoke = afterRevoke.world.settlements.find((item) => item.id === myTown?.id);
  ok(created !== undefined && townAfterSibling !== undefined && townAfterRevoke !== undefined
    && townAfterRevoke.stock.coins === townAfterSibling.stock.coins + created.escrow,
    `B05 撤回后发布地退回全部托管（含运送价款，共 ${created?.escrow}）`);
  ok(netCoins(afterRevoke.world) === netCoins(before.world), 'B05 发布与撤回前后货币净额守恒（netCoins 不变）');
  ok(canonical(afterRevoke.world.money) === canonical(before.world.money), 'B05 发布与撤回前后世界货币进出记录不变');
  // 用产品自带的导入校验（problems）复核撤回后的世界。
  const reimport = await openPage();
  try {
    await importFixture(reimport.page, 'b05-reimport.shinobi', fixtureBytes(afterRevoke, 'B05撤回后复验', () => undefined));
    ok(true, 'B05 撤回后导出的世界可重新导入（产品不变量 problems 为空）');
    ok(reimport.pageErrors.length === 0, 'B05 复验页面无脚本报错');
  } finally {
    await reimport.context.close().catch(() => undefined);
  }
  // staged 夹具：发布地保留主事身份，追加一份护送货合约，验证撤回时货物原种原量归还。
  const townStockD = afterRevoke.world.settlements.find((item) => item.id === myTown?.id).stock;
  const escortResource = townStockD.materials >= 5 ? 'materials' : 'food';
  const escortQuantity = 4;
  const escortReward = 2;
  const escortId = 'o-b05-escort';
  const otherTown = afterRevoke.world.settlements.find((item) => item.id !== myTown?.id);
  const escortBytes = fixtureBytes(afterRevoke, 'B05护送撤回夹具', (world) => {
    const town = world.settlements.find((item) => item.id === myTown?.id);
    town.stock.coins -= escortReward;
    town.stock[escortResource] -= escortQuantity;
    world.contracts.push({ id: escortId, issuer: myTown.id, goal: { kind: 'escort', resource: escortResource, quantity: escortQuantity, to: otherTown.id }, reward: escortReward, escrow: escortReward, created: world.month, deadline: world.month + 12, taker: null });
  });
  const escortPage = await openPage();
  try {
    await importFixture(escortPage.page, 'b05-escort.shinobi', escortBytes);
    const ui = escortPage.page;
    await nav(ui, 'contracts');
    const escortRow = ui.locator('#contracts ul.rows li').filter({ hasText: settlementName }).filter({ hasText: /护送/ }).first();
    ok(await escortRow.count() > 0, 'B05 护送货合约行在列表中可见');
    await escortRow.scrollIntoViewIfNeeded().catch(() => undefined);
    await shot(ui, 'B05-escort-before');
    if (await escortRow.count() > 0) {
      await escortRow.locator('button', { hasText: '撤回' }).first().click();
      const group = ui.getByRole('group', { name: '确认' });
      await group.waitFor();
      await group.getByRole('button', { name: '确定', exact: true }).click();
      await ui.waitForFunction((name) => ![...document.querySelectorAll('#contracts ul.rows li')].some((row) => row.innerText.includes(name) && row.innerText.includes('护送')), settlementName, { timeout: 15000 }).catch(() => undefined);
      const afterEscort = await exportWorld(ui);
      const escortEnded = afterEscort.events.filter((event) => event.type === 'contract_ended' && event.data.contract === escortId);
      ok(escortEnded.length === 1 && escortEnded[0].data.issuer === myTown?.id && escortEnded[0].data.reason === 'withdrawn',
        'B05 撤回护送货合约导出档只有一条对应 contract_ended（withdrawn）');
      const escortTown = afterEscort.world.settlements.find((item) => item.id === myTown?.id);
      const baseTown = afterRevoke.world.settlements.find((item) => item.id === myTown?.id);
      ok(escortTown !== undefined && escortTown.stock[escortResource] === baseTown.stock[escortResource],
        `B05 撤回护送货合约后货物原种原量归还（${escortResource} ${escortQuantity} 份）`);
      ok(escortTown !== undefined && escortTown.stock.coins === baseTown.stock.coins, 'B05 撤回护送货合约后托管钱币全额退回');
      ok(netCoins(afterEscort.world) === netCoins(afterRevoke.world), 'B05 撤回护送货合约前后货币净额守恒');
      ok(canonical(afterEscort.world.money) === canonical(afterRevoke.world.money), 'B05 撤回护送货合约不改变货币进出记录');
      ok(escortPage.pageErrors.length === 0, 'B05 护送货夹具页面无脚本报错');
    }
  } finally {
    await escortPage.context.close().catch(() => undefined);
  }
  // staged 夹具：收回主角官职，只留另一地「动用存量」委托；验证无权限原因、可见而无权撤回、并做调拨。
  const donor = afterRevoke.world.offices.find((office) => office.holder !== null && office.holder !== meId);
  ok(donor !== undefined, 'B05 夹具可找到另一名现任主事作为委托来源');
  if (donor === undefined) return;
  const otherProvince = afterRevoke.world.provinces.find((province) => province !== myTown?.province) ?? myTown?.province;
  const noAuthId = 'o-b05-noauth';
  const stagedBytes = fixtureBytes(afterRevoke, 'B05无权夹具', (world) => {
    const mine = world.offices.find((office) => office.holder === world.player.id);
    if (mine !== undefined) mine.holder = null;
    world.delegations = (world.delegations ?? []).filter((item) => item.to !== world.player.id);
    world.delegations.push({ id: 'd-b05-staged', settlement: donor.settlement, from: donor.holder, to: world.player.id, permissions: ['spend'], until: world.month + 60 });
    const me = world.people[world.player.id];
    me.loc = myTown.province;
    me.activity = null;
    me.captive = null;
    const town = world.settlements.find((item) => item.id === myTown.id);
    town.stock.coins -= 2;
    world.contracts.push({ id: noAuthId, issuer: myTown.id, goal: { kind: 'courier', province: otherProvince }, reward: 2, escrow: 2, created: world.month, deadline: world.month + 12, taker: null });
  });
  const staged = await openPage();
  try {
    await importFixture(staged.page, 'b05-staged.shinobi', stagedBytes);
    const ui = staged.page;
    await nav(ui, 'contracts');
    const gov = ui.locator('#governance');
    await gov.waitFor();
    const stagedPublish = gov.locator('.row').filter({ has: ui.getByRole('button', { name: '发布', exact: true }) }).first();
    const publishDenied = await doState(ui, stagedPublish, '发布');
    ok(publishDenied.disabled && publishDenied.reason === '你没有这项权限', `B05 无发布权限时「发布」被禁并给出中文原因（${publishDenied.reason}）`);
    const noAuthRow = ui.locator('#contracts ul.rows li').filter({ hasText: settlementName }).filter({ hasText: '送信到' }).first();
    ok(await noAuthRow.count() > 0, 'B05 本地可见的他人合约行显示在角色所知列表');
    if (await noAuthRow.count() > 0) {
      const withdrawDenied = await doState(ui, noAuthRow, '撤回');
      ok(withdrawDenied.disabled && withdrawDenied.reason === '你没有这项权限', `B05 可见而无权撤回他人合约时给出中文原因（${withdrawDenied.reason}）`);
      await noAuthRow.scrollIntoViewIfNeeded().catch(() => undefined);
      await shot(ui, 'B05-noauth-row');
      const rowsBeforeClick = await rowInfosOf(ui);
      await noAuthRow.getByRole('button', { name: '撤回', exact: true }).click({ force: true }).catch(() => undefined);
      await ui.waitForTimeout(150);
      ok(canonical(await rowInfosOf(ui)) === canonical(rowsBeforeClick), 'B05 无权限时点击被禁的「撤回」不改变合约列表');
    }
    const transferRow = gov.locator('.row').filter({ has: ui.getByRole('button', { name: '调拨', exact: true }) }).first();
    const donorTown = afterRevoke.world.settlements.find((item) => item.id === donor.settlement);
    const resourceLabel = donorTown.stock.food < 500 ? '粮食' : donorTown.stock.materials < 500 ? '材料' : '钱币';
    const resourceKey = resourceLabel === '粮食' ? 'food' : resourceLabel === '材料' ? 'materials' : 'coins';
    const stock = donorTown.stock[resourceKey];
    await selectByLabel(transferRow, '物资', resourceLabel);
    const tooMany = Math.min(500, stock + 1);
    await fillFieldNumber(transferRow, '数量', tooMany);
    const precheck = await doState(ui, transferRow, '调拨');
    ok(precheck.disabled && precheck.reason === '定居点存量不足', `B05 调拨超出现有存量时预检被禁并给出中文原因（${precheck.reason}）`);
    await fillFieldNumber(transferRow, '数量', 1);
    const ready = await doState(ui, transferRow, '调拨');
    ok(!ready.disabled, 'B05 调拨数量回到可用范围后按钮可用');
    const transferBefore = await exportWorld(ui);
    await nav(ui, 'contracts');
    const transferRowAgain = ui.locator('#governance .row').filter({ has: ui.getByRole('button', { name: '调拨', exact: true }) }).first();
    await selectByLabel(transferRowAgain, '物资', resourceLabel);
    await fillFieldNumber(transferRowAgain, '数量', 1);
    const targetName = (await field(transferRowAgain, '调往').locator('select').evaluate((element) => element.options[element.selectedIndex]?.textContent ?? '')).trim();
    await dismissNotices(ui);
    await transferRowAgain.getByRole('button', { name: '调拨', exact: true }).click();
    await waitToast(ui, /调往|运了|送往|粮食|材料|钱币/);
    const transferAfter = await exportWorld(ui);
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
const uniqueNamedPeople = (world, excludeIds, minAge = 216) => {
  const nameCount = new Map();
  for (const person of world.people) nameCount.set(person.name, (nameCount.get(person.name) ?? 0) + 1);
  return world.people.filter((person) => !excludeIds.includes(person.id) && person.died === null && person.captive === null && person.activity === null
    && (world.month - person.born) >= minAge && nameCount.get(person.name) === 1);
};

// B06 交锋禁因与伤势一致：第 0 月合资格对手可用且给实际禁因；切磋后战报与导出档一致；敌对估值与确认不标胜率。
ITEMS.B06 = async (context) => {
  const { page, pageErrors } = context;
  await createWorld(page, { name: 'B06世界', seed: 'gap-b06' });
  await startPreset(page);
  const base = await exportWorld(page);
  const meId = base.world.player.id;
  const opponentBox = (root) => root.getByRole('checkbox', { name: '对手', exact: true });
  const estimateWords = /(己方分量|按你的估计|独自上是|胜率|胜算|成算|胜的把握|赢面)/;
  await nav(page, 'combat');
  const firstRow = page.locator('.fighters tbody tr').filter({ has: opponentBox(page) }).first();
  const zeroHas = await firstRow.count() > 0;
  ok(zeroHas, 'B06 第 0 月交锋页有合资格的可选对手');
  if (zeroHas) {
    await opponentBox(firstRow).check();
    const atZero = await doState(page, page.locator('main'), '照章法切磋');
    ok(!atZero.disabled, `B06 第 ${base.world.month} 月（1 年 1 月）合资格对手的「照章法切磋」真的可用`);
    const zeroText = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
    ok(!estimateWords.test(zeroText), 'B06 切磋方式页面不显示估算或胜率');
    await opponentBox(firstRow).uncheck();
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
  const sparText = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
  ok(!estimateWords.test(sparText), 'B06 切磋页选中对手后仍不显示估算或胜率');
  await dismissNotices(page);
  await page.getByRole('button', { name: '照章法切磋', exact: true }).click();
  await waitToast(page, /切磋|比试|过招|交手|胜出|落败|未分胜负|脱身/);
  const afterSpar = await exportWorld(page);
  const fight = [...afterSpar.events].reverse().find((event) => event.type === 'combat' && event.data.mode === 'sparring' && event.who.includes(meId));
  ok(fight !== undefined, 'B06 切磋后导出档记下一场切磋（mode=sparring）');
  if (fight === undefined) return;
  const [, theirsSpar] = fight.data.sides;
  const foeId = theirsSpar[0];
  ok(fight.data.sides[0][0] === meId && fight.data.sides[0].length === 1 && theirsSpar.length === 1 && afterSpar.world.people[foeId].name === foeName,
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
  const result = fight.data.result;
  await nav(page, 'combat');
  await page.locator('.group-tabs').getByRole('button', { name: /^战报/ }).click();
  const log = page.locator('.log').first();
  await log.waitFor();
  const summary = (await log.locator('summary').innerText()).trim();
  ok(sparResultPattern(result).test(summary) && summary.includes(foeName), `B06 战报结果与导出档一致（${result}：${summary}）`);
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

  // staged 夹具：敌对方式换同伴后己方分量与「独自上」按 prospect 重算，且两种模式与确认都不标胜率。
  const candidates = uniqueNamedPeople(base.world, [meId]);
  const pickFoe = candidates[0];
  const pickAlly = candidates[1];
  ok(pickFoe !== undefined && pickAlly !== undefined, 'B06 夹具可选出对立双方两个唯一姓名成年人');
  if (pickFoe === undefined || pickAlly === undefined) return;
  const hostile = stagedWorld(base, 'B06敌对估值夹具', (world) => {
    const me = world.people[meId];
    moveCoinsTo(world, meId, 30);
    me.activity = null;
    me.captive = null;
    me.renown = 1000;
    const clanId = me.clan ?? world.people[pickFoe.id].clan ?? world.clans[0]?.id ?? null;
    if (clanId === null) throw new Error('夹具找不到可共用的家族，无法固定 estimate');
    me.clan = clanId;
    for (const skill of COMBAT_SKILLS) me.skills[skill] = 1000;
    const foe = world.people[pickFoe.id];
    foe.loc = me.loc;
    foe.activity = null;
    foe.captive = null;
    foe.injuries = [];
    foe.vitality = 1000;
    foe.energy = 1000;
    foe.clan = clanId;
    for (const skill of COMBAT_SKILLS) foe.skills[skill] = 500;
    const ally = world.people[pickAlly.id];
    ally.loc = me.loc;
    ally.activity = null;
    ally.captive = null;
    ally.injuries = [];
    ally.vitality = 1000;
    ally.energy = 1000;
    for (const skill of COMBAT_SKILLS) ally.skills[skill] = 3000;
  });
  const hostileMe = hostile.world.people[meId];
  const hostileFoe = hostile.world.people[pickFoe.id];
  const hostileAlly = hostile.world.people[pickAlly.id];
  const expectedAlone = Math.round((100 * weightOf([craftOf(hostileMe)])) / Math.max(1, weightOf([craftOf(hostileMe)]) + weightOf([craftOf(hostileFoe)])));
  const expectedWithAlly = Math.round((100 * weightOf([craftOf(hostileMe), craftOf(hostileAlly)]))
    / Math.max(1, weightOf([craftOf(hostileMe), craftOf(hostileAlly)]) + weightOf([craftOf(hostileFoe)])));
  const hostilePage = await openPage();
  try {
    await importFixture(hostilePage.page, 'b06-hostile.shinobi', hostile.bytes);
    const ui = hostilePage.page;
    await nav(ui, 'combat');
    await ui.getByRole('group', { name: '方式' }).getByRole('button', { name: '敌对', exact: true }).click();
    const rowOfName = (name) => ui.locator('.fighters tbody tr').filter({ has: ui.getByRole('button', { name, exact: true }) }).first();
    const foeRowH = rowOfName(hostileFoe.name);
    await foeRowH.getByRole('checkbox', { name: '对手', exact: true }).check();
    const estimateLine = async () => (await ui.locator('main p').filter({ hasText: /按你的估计，己方分量占/ }).innerText()).replace(/\s+/g, ' ').trim();
    const lineAlone = await estimateLine();
    const aloneMatch = lineAlone.match(/按你的估计，己方分量占 (\d+)%/);
    ok(aloneMatch !== null && Number(aloneMatch[1]) === expectedAlone && !lineAlone.includes('独自上是') && lineAlone.includes('对面打不过还可能叫人'),
      `B06 敌对方式只选对手时己方分量按 prospect 估算（页面 ${aloneMatch?.[1]}%，推算 ${expectedAlone}%，含援手提示）`);
    const allyRowH = rowOfName(hostileAlly.name);
    const allyCheck = allyRowH.locator('label.check').filter({ hasText: /^(同伴|雇（\d+ 钱）)$/ }).locator('input');
    await allyCheck.check();
    const lineWithAlly = await estimateLine();
    const bothMatch = lineWithAlly.match(/按你的估计，己方分量占 (\d+)%，独自上是 (\d+)%/);
    ok(bothMatch !== null && Number(bothMatch[1]) === expectedWithAlly && Number(bothMatch[2]) === expectedAlone,
      `B06 敌对方式加同伴后己方分量与「独自上」按 prospect 重算（页面 ${bothMatch?.[1]}% / 独自上 ${bothMatch?.[2]}%，推算 ${expectedWithAlly}% / ${expectedAlone}%）`);
    ok(bothMatch !== null && Number(bothMatch[1]) > Number(bothMatch[2]) && lineWithAlly.includes('对面打不过还可能叫人'),
      'B06 敌对方式加同伴后显示分量变化并保留援手提示');
    await shot(ui, 'B06-hostile-estimate');
    await allyCheck.uncheck();
    const lineBack = await estimateLine();
    ok(lineBack.includes(`己方分量占 ${expectedAlone}%`) && !lineBack.includes('独自上是'), 'B06 撤下同伴后分量回到独自上估算');
    const hostileText = (await ui.locator('main').innerText()).replace(/\s+/g, ' ');
    ok(!/(胜率|胜算|成算|胜的把握|赢面)/.test(hostileText), 'B06 敌对方式页面不标胜率');
    await allyCheck.check();
    await ui.getByRole('button', { name: '亲自动手', exact: true }).click();
    const confirm = ui.getByRole('group', { name: '确认' });
    await confirm.waitFor();
    const confirmText = (await confirm.innerText()).replace(/\s+/g, ' ').trim();
    ok(confirmText.includes('确定动手') && !/[%％]/.test(confirmText) && !/(胜率|胜算|成算|胜的把握|赢面)/.test(confirmText),
      `B06 敌对确认文案不标胜率或百分数（${confirmText}）`);
    await shot(ui, 'B06-hostile-confirm');
    await confirm.getByRole('button', { name: '算了', exact: true }).click();
    ok(hostilePage.pageErrors.length === 0, 'B06 敌对夹具页面无脚本报错');
  } finally {
    await hostilePage.context.close().catch(() => undefined);
  }
};

// B07 小队交锋：合法上限内选队友与对手且不重叠；满额拒增/拒换并写中文原因；释放后再选；合法满队开打。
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
    const allyBoxOf = (name) => rowOf(name).locator('label.check').filter({ hasText: /^(同伴|雇（\d+ 钱）)$/ }).locator('input');
    const settle = () => page.waitForTimeout(140);
    const snapshot = async () => {
      const rows = await page.locator('.fighters tbody tr').evaluateAll((trs) => trs.map((tr) => ({
        name: tr.querySelector('.person')?.textContent?.trim() ?? '',
        checks: [...tr.querySelectorAll('label.check')].filter((label) => label.querySelector('input')?.checked === true)
          .map((label) => label.querySelector('span')?.textContent?.trim() ?? ''),
      })));
      const enemyNames = rows.filter((row) => row.checks.includes('对手')).map((row) => row.name).sort();
      const allyNames = rows.filter((row) => row.checks.some((check) => check === '同伴' || check.startsWith('雇'))).map((row) => row.name).sort();
      const feeText = await page.locator('main p').filter({ hasText: /^雇 \d+ 人/ }).allInnerTexts();
      const countText = (await page.locator('main p').filter({ hasText: /最多三名对手、两名同伴/ }).innerText()).trim();
      return { enemyNames, allyNames, feeText, countText };
    };
    const stateOf = (snap) => canonical({ enemyNames: snap.enemyNames, allyNames: snap.allyNames, feeText: snap.feeText, countText: snap.countText });
    const names = chosen.map((person) => person.name);
    const [e1, e2, e3] = names.slice(0, 3);
    const [a1, a2] = names.slice(3, 5);
    const spare = names[5];
    // 有空位时换边互斥。
    await boxOf(spare, '对手').check();
    await settle();
    await allyBoxOf(spare).check();
    await settle();
    let snap = await snapshot();
    ok(!snap.enemyNames.includes(spare) && snap.allyNames.includes(spare) && snap.enemyNames.length === 0 && snap.allyNames.length === 1,
      'B07 有空位时同一人从对手改选为同伴，对手勾选自动取消（双方互斥）');
    await boxOf(spare, '对手').check();
    await settle();
    snap = await snapshot();
    ok(snap.enemyNames.includes(spare) && !snap.allyNames.includes(spare) && snap.enemyNames.length === 1 && snap.allyNames.length === 0,
      'B07 有空位时从同伴改回对手，同伴勾选自动取消');
    await boxOf(spare, '对手').uncheck();
    await settle();
    // 合法上限内选择三名对手与两名同伴。
    for (const name of [e1, e2, e3]) { await boxOf(name, '对手').check(); await settle(); }
    for (const name of [a1, a2]) { await allyBoxOf(name).check(); await settle(); }
    const full = await snapshot();
    ok(full.enemyNames.length === 3 && full.allyNames.length === 2 && full.countText.includes('已选对手 3，同伴 2'),
      `B07 合法上限内选择三名对手与两名同伴后计数一致（${full.countText}）`);
    const overlapRows = await page.locator('.fighters tbody tr').evaluateAll((rows) => rows.map((row) => {
      const checks = [...row.querySelectorAll('label.check')].filter((label) => label.querySelector('input')?.checked === true)
        .map((label) => label.querySelector('span')?.textContent?.trim() ?? '');
      return checks;
    }));
    ok(overlapRows.every((checks) => checks.length <= 1), 'B07 合法上限内双方名单不重叠（同一人不会既是对手又是同伴）');
    // 满额拒增：第 3 名同伴、第 4 名对手均被禁用并就地写原因。
    const spareRowText = (await rowOf(spare).innerText()).replace(/\s+/g, ' ');
    ok(spareRowText.includes('对手已满，最多三人') && spareRowText.includes('同伴已满，最多两人'),
      `B07 满额侧未选项就地显示具体中文原因（${spareRowText}）`);
    const spareFoeDisabled = await boxOf(spare, '对手').isDisabled();
    const spareAllyDisabled = await allyBoxOf(spare).isDisabled();
    ok(spareFoeDisabled && spareAllyDisabled, 'B07 满额侧未选项的勾选框被禁用（无法加入第 3 名同伴或第 4 名对手）');
    const beforeAttempt = await snapshot();
    await boxOf(spare, '对手').click({ force: true }).catch(() => undefined);
    await allyBoxOf(spare).click({ force: true }).catch(() => undefined);
    await settle();
    const afterAttempt = await snapshot();
    ok(stateOf(beforeAttempt) === stateOf(afterAttempt), 'B07 点击满额侧禁用项不改变两侧名单、勾选、计数与费用（页面无法构造超限名单）');
    // 满额拒换：向满侧改选整次拒绝，原侧勾选保留。
    const e1Ally = allyBoxOf(e1);
    ok(await e1Ally.isDisabled() && (await rowOf(e1).innerText()).includes('同伴已满，最多两人'),
      'B07 同伴满额时向同伴侧改选被禁用并说明原因');
    const beforeSwitch = await snapshot();
    await e1Ally.click({ force: true }).catch(() => undefined);
    await settle();
    const afterSwitch = await snapshot();
    ok(afterSwitch.enemyNames.includes(e1) && afterSwitch.allyNames.length === 2 && stateOf(beforeSwitch) === stateOf(afterSwitch),
      'B07 向满额同伴侧改选整次拒绝，原对手勾选保留');
    const a1Foe = boxOf(a1, '对手');
    ok(await a1Foe.isDisabled() && (await rowOf(a1).innerText()).includes('对手已满，最多三人'),
      'B07 对手满额时向对手侧改选被禁用并说明原因');
    const beforeSwitch2 = await snapshot();
    await a1Foe.click({ force: true }).catch(() => undefined);
    await settle();
    const afterSwitch2 = await snapshot();
    ok(afterSwitch2.allyNames.includes(a1) && afterSwitch2.enemyNames.length === 3 && stateOf(beforeSwitch2) === stateOf(afterSwitch2),
      'B07 向满额对手侧改选整次拒绝，原同伴勾选保留');
    await shot(page, 'B07-full');
    // 释放后再选与取消再补入。
    await boxOf(e3, '对手').uncheck();
    await settle();
    ok(!(await boxOf(spare, '对手').isDisabled()), 'B07 对手侧释放一个名额后未选项恢复可选');
    await boxOf(spare, '对手').check();
    await settle();
    snap = await snapshot();
    ok(snap.enemyNames.length === 3 && snap.enemyNames.includes(spare) && !snap.enemyNames.includes(e3),
      'B07 释放对手名额后可补入新的对手并回到上限');
    await allyBoxOf(a2).uncheck();
    await settle();
    await allyBoxOf(a2).check();
    await settle();
    snap = await snapshot();
    ok(snap.allyNames.length === 2 && snap.allyNames.includes(a2) && snap.countText.includes('已选对手 3，同伴 2'),
      'B07 取消同伴勾选后可再补入，人数回到上限');
    const ready = await doState(page, page.locator('main'), '照章法切磋');
    ok(!ready.disabled, 'B07 合法满队（三对三含主角）时切磋按钮可用');
    await dismissNotices(page);
    await page.getByRole('button', { name: '照章法切磋', exact: true }).click();
    await page.locator('.notices .notice').last().waitFor({ state: 'visible' });
    const afterFight = await exportWorld(page);
    const fights = afterFight.events.filter((event) => event.type === 'combat' && event.who.includes(meId));
    const baseFights = base.events.filter((event) => event.type === 'combat' && event.who.includes(meId));
    ok(fights.length === baseFights.length + 1, 'B07 满额拒增与拒换没有产生交锋事件，合法开战只记一次');
    const fight = fights.at(-1);
    ok(fight !== undefined && fight.data.mode === 'sparring', 'B07 小队切磋后导出档记下一场交锋（mode=sparring）');
    if (fight === undefined) return;
    const [ours, theirs] = fight.data.sides;
    ok(ours.length === 3 && theirs.length === 3 && ours[0] === meId && new Set([...ours, ...theirs]).size === 6,
      `B07 导出档中己方 ${ours.length} 人、对方 ${theirs.length} 人且双方名单不重叠`);
    const sideNames = (ids) => ids.map((id) => afterFight.world.people[id].name).sort();
    ok(canonical(sideNames(theirs)) === canonical([e1, e2, spare].sort()) && canonical(sideNames(ours.slice(1))) === canonical([a1, a2].sort()),
      `B07 导出档交锋双方六人身份与页面所选一致（对方：${sideNames(theirs).join('、')}；同伴：${sideNames(ours.slice(1)).join('、')}）`);
    await nav(page, 'combat');
    await page.locator('.group-tabs').getByRole('button', { name: /^战报/ }).click();
    const log = page.locator('.log').first();
    await log.waitFor();
    const summaryText = (await log.locator('summary').innerText()).trim();
    ok(sparResultPattern(fight.data.result).test(summaryText) && [e1, e2, spare].some((name) => summaryText.includes(name)),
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

// B10 传授（按本版 teacherMinXp 与 teachingMonths 探针核对）、俘虏释放、主角逃脱成算与固定成败。
ITEMS.B10 = async (context) => {
  const { page, pageErrors } = context;
  await createWorld(page, { name: 'B10世界', seed: 'gap-b10' });
  await startPreset(page);
  const base = await exportWorld(page);
  const meId = base.world.player.id;
  const meLoc = base.world.people[meId].loc;
  const near = base.world.people.filter((person) => person.id !== meId && person.died === null && person.captive === null
    && person.activity === null && person.loc === meLoc);
  const probes = uniqueNamedPeople(base.world, [meId]).filter((person) => !base.world.offices.some((office) => office.holder === person.id)
    && !base.world.clans.some((clan) => clan.leader === person.id)).slice(0, 8);
  ok(probes.length === 8, `B10 夹具可选出八名同门槛探针人物（${probes.length}）`);
  if (probes.length < 8) return;
  const probeSkill = 'taijutsu';
  const probeSkillLabel = SKILL_NAME[probeSkill];
  const localTown = [...base.world.settlements].filter((item) => item.province === meLoc)
    .sort((a, b) => b.population - a.population || (a.id < b.id ? -1 : 1))[0];
  const hereNation = base.world.nations.find((nation) => nation.members.includes(localTown.id))?.id;
  const otherNation = base.world.nations.find((nation) => nation.id !== hereNation)?.id ?? null;
  const mirrorFixture = (values, extra) => stagedWorld(base, `B10探针${values[0]}`, (world) => {
    const me = world.people[meId];
    moveCoinsTo(world, meId, 30);
    me.loc = meLoc;
    me.activity = null;
    me.captive = null;
    me.escapeTried = null;
    me.nation = otherNation;
    probes.forEach((probe, index) => {
      const person = world.people[probe.id];
      person.loc = me.loc;
      person.activity = null;
      person.captive = null;
      person.nation = otherNation;
      person.skills[probeSkill] = values[index];
    });
    if (extra !== undefined) extra(world);
  });
  // 探针：用「请求授课」按钮状态找本版 teacherMinXp 的真实门槛（不照抄旧常数）。
  const probeRound = async (values) => {
    const staged = mirrorFixture(values, (world) => { world.people[meId].skills[probeSkill] = 0; });
    const probePage = await openPage();
    try {
      await importFixture(probePage.page, 'b10-probe.shinobi', staged.bytes);
      const ui = probePage.page;
      await nav(ui, 'combat');
      const out = [];
      for (let index = 0; index < probes.length; index += 1) {
        const name = probes[index].name;
        const row = ui.locator('.fighters tbody tr').filter({ has: ui.getByRole('button', { name, exact: true }) }).first();
        await row.locator('.person').click();
        const sheet = ui.locator('dialog[open]');
        await sheet.waitFor();
        await selectByLabel(sheet, '技能', probeSkillLabel);
        const state = await doState(ui, sheet, '请求授课');
        await ui.keyboard.press('Escape');
        await sheet.waitFor({ state: 'detached' });
        out.push({ value: values[index], disabled: state.disabled, reason: state.reason });
      }
      return out;
    } finally {
      await probePage.context.close().catch(() => undefined);
    }
  };
  const initialValues = [1, 10, 100, 300, 1000, 3000, 10000, 20000];
  let sample = await probeRound(initialValues);
  for (const entry of sample) {
    if (entry.disabled && entry.reason !== '所需技能经验不足') throw new Error(`门槛探针出现意外原因：${entry.value} ${entry.reason}`);
  }
  let threshold = 0;
  const lows = sample.filter((entry) => entry.disabled);
  const highs = sample.filter((entry) => !entry.disabled);
  if (lows.length > 0) {
    if (highs.length === 0) throw new Error('门槛高于探针上限');
    let low = Math.max(...lows.map((entry) => entry.value));
    let high = Math.min(...highs.map((entry) => entry.value));
    while (high - low > 1) {
      const span = high - low;
      let values = [];
      for (let step = 1; step <= 8; step += 1) {
        const value = low + Math.round((span * step) / 8);
        if (value > low && value <= high && !values.includes(value)) values.push(value);
      }
      if (values.length === 0) break;
      while (values.length < 8) values.push(values[values.length - 1]);
      const round = await probeRound(values);
      for (const entry of round) {
        if (entry.disabled && entry.reason !== '所需技能经验不足') throw new Error(`门槛探针出现意外原因：${entry.value} ${entry.reason}`);
      }
      const roundLow = round.filter((entry) => entry.disabled);
      const roundHigh = round.filter((entry) => !entry.disabled);
      if (roundLow.length > 0) low = Math.max(low, ...roundLow.map((entry) => entry.value));
      if (roundHigh.length > 0) high = Math.min(high, ...roundHigh.map((entry) => entry.value));
    }
    threshold = high;
  }
  record(`本版 teacherMinXp 探针结果：${threshold} 经验（页面禁用原因「所需技能经验不足」）`);
  ok(threshold >= 1, `B10 探针按页面行为得到本版教师经验门槛（${threshold}）`);
  const student = probes.find((item) => rankOf(item, 'teacher') === 0) ?? probes[0];
  const teachSkill = 'taijutsu';
  const highSkill = 'ninjutsu';
  const lowSkill = 'genjutsu';
  // 刚低于门槛：两个方向都禁用并给出中文原因。
  const lowFixture = stagedWorld(base, 'B10门槛不足夹具', (world) => {
    const me = world.people[meId];
    moveCoinsTo(world, meId, 30);
    me.loc = meLoc;
    me.activity = null;
    me.captive = null;
    me.nation = otherNation;
    me.skills[teachSkill] = Math.max(0, threshold - 1);
    me.skills[highSkill] = 0;
    me.skills[lowSkill] = 0;
    const pupil = world.people[student.id];
    pupil.loc = me.loc;
    pupil.activity = null;
    pupil.captive = null;
    pupil.nation = otherNation;
    pupil.skills[teachSkill] = 0;
    pupil.skills[highSkill] = 0;
    pupil.skills[lowSkill] = 0;
  });
  const lowPage = await openPage();
  try {
    await importFixture(lowPage.page, 'b10-low.shinobi', lowFixture.bytes);
    const ui = lowPage.page;
    await nav(ui, 'combat');
    const row = ui.locator('.fighters tbody tr').filter({ has: ui.getByRole('button', { name: student.name, exact: true }) }).first();
    await row.locator('.person').click();
    const sheet = ui.locator('dialog[open]');
    await sheet.waitFor();
    await selectByLabel(sheet, '技能', probeSkillLabel);
    const ask = await doState(ui, sheet, '请求授课');
    const teach = await doState(ui, sheet, '教对方');
    ok(ask.disabled && ask.reason === '所需技能经验不足', `B10 求教方向：教师经验低于本版门槛时禁用并给出中文原因（${ask.reason}）`);
    ok(teach.disabled && teach.reason === '所需技能经验不足', `B10 教对方方向：经验低于本版门槛时禁用并给出中文原因（${teach.reason}）`);
    await ui.keyboard.press('Escape');
    await sheet.waitFor({ state: 'detached' });
    ok(lowPage.pageErrors.length === 0, 'B10 门槛不足夹具页面无脚本报错');
  } finally {
    await lowPage.context.close().catch(() => undefined);
  }
  // 达到门槛且高于学生：显示用时、求教门槛行为与「教对方」开课到结课。
  const passFixture = stagedWorld(base, 'B10传授成功夹具', (world) => {
    const me = world.people[meId];
    moveCoinsTo(world, meId, 30);
    me.loc = meLoc;
    me.activity = null;
    me.captive = null;
    me.nation = otherNation;
    me.skills[teachSkill] = threshold;
    me.skills[highSkill] = 0;
    me.skills[lowSkill] = 0;
    const pupil = world.people[student.id];
    pupil.loc = me.loc;
    pupil.activity = null;
    pupil.captive = null;
    pupil.nation = otherNation;
    pupil.skills[teachSkill] = Math.max(0, threshold - 1);
    pupil.skills[highSkill] = threshold;
    pupil.skills[lowSkill] = Math.max(0, threshold - 1);
  });
  const passMe = passFixture.world.people[meId];
  const passStudent = passFixture.world.people[student.id];
  const meAge = passFixture.world.month - passMe.born;
  const passPage = await openPage();
  try {
    await importFixture(passPage.page, 'b10-pass.shinobi', passFixture.bytes);
    const ui = passPage.page;
    await nav(ui, 'combat');
    const row = ui.locator('.fighters tbody tr').filter({ has: ui.getByRole('button', { name: student.name, exact: true }) }).first();
    await row.locator('.person').click();
    const sheet = ui.locator('dialog[open]');
    await sheet.waitFor();
    await selectByLabel(sheet, '技能', probeSkillLabel);
    const sheetText = (await sheet.innerText()).replace(/\s+/g, ' ');
    const monthMatch = sheetText.match(new RegExp(`向${student.name}求教要学 (\\d+) 个月`));
    ok(monthMatch !== null && Number(monthMatch[1]) >= 1, `B10 传授确认前显示用时（按本版 teachingMonths：${monthMatch?.[1]} 个月）`);
    const baseMonths = Number(monthMatch?.[1] ?? 0) + 2 * rankOf(passStudent, 'teacher');
    const ownMonths = Math.max(1, baseMonths - 2 * rankOf(passMe, 'teacher'));
    const isElder = meAge >= 480 || passMe.conditions.some((item) => item.severity >= 3);
    const expectedMonths = isElder ? Math.ceil(ownMonths / 2) : ownMonths;
    const askState = await doState(ui, sheet, '请求授课');
    ok(askState.disabled && askState.reason === '所需技能经验不足',
      `B10 求教方向：对方经验低于本版门槛时禁用并给出中文原因（${askState.reason}）`);
    await selectByLabel(sheet, '技能', SKILL_NAME[highSkill]);
    const highState = await doState(ui, sheet, '请求授课');
    ok(!highState.disabled && passStudent.skills[highSkill] === threshold && passStudent.skills[highSkill] > passMe.skills[highSkill],
      `B10 求教方向：达到本版门槛且高于主角时可用（${SKILL_NAME[highSkill]}，${passStudent.skills[highSkill]} > ${passMe.skills[highSkill]}，门槛 ${threshold}）`);
    await selectByLabel(sheet, '技能', SKILL_NAME[lowSkill]);
    const lowState = await doState(ui, sheet, '请求授课');
    ok(lowState.disabled && lowState.reason === '所需技能经验不足', `B10 求教方向：刚低于门槛的教师被禁并说明原因（${lowState.reason}）`);
    await selectByLabel(sheet, '技能', probeSkillLabel);
    const teachState = await doState(ui, sheet, '教对方');
    ok(!teachState.disabled && passMe.skills[teachSkill] === threshold && passMe.skills[teachSkill] > passStudent.skills[teachSkill],
      `B10 教对方方向：达到门槛（${passMe.skills[teachSkill]}）且高于学生（${passStudent.skills[teachSkill]}）时可用`);
    if (teachState.disabled) return;
    await dismissNotices(ui);
    await sheet.getByRole('button', { name: '教对方', exact: true }).click();
    await ui.waitForFunction(() => {
      const found = [...document.querySelectorAll('dialog[open] button')].find((item) => item.textContent.trim() === '教对方');
      return found?.getAttribute('aria-disabled') === 'true';
    }, undefined, { timeout: 20000 });
    await ui.keyboard.press('Escape');
    await sheet.waitFor({ state: 'detached' });
    await nav(ui, 'home');
    await ui.waitForFunction((name) => (document.querySelector('#my-condition .now')?.textContent ?? '').includes(`教${name}`), student.name, { timeout: 15000 });
    const nowStarted = (await ui.locator('#my-condition .now').first().innerText()).replace(/\s+/g, ' ');
    ok(nowStarted.includes(`教${student.name}${probeSkillLabel}`) && nowStarted.includes(`还剩 ${expectedMonths} 个月`),
      `B10 开课后页面与 teachingMonths 一致（${nowStarted.slice(0, 40)}；推算 ${expectedMonths} 个月）`);
    await shot(ui, 'B10-teaching-start');
    const started = await exportWorld(ui);
    const startedEvent = [...started.events].reverse().find((event) => event.type === 'teaching_started' && event.who.includes(meId) && event.who.includes(student.id));
    ok(startedEvent !== undefined && startedEvent.data.skill === teachSkill && startedEvent.data.months === expectedMonths,
      `B10 开课事件记下本版 teachingMonths（${startedEvent?.data.months} 个月）`);
    ok(started.world.people[meId].activity?.kind === 'teach' && started.world.people[meId].activity.total === expectedMonths
      && started.world.people[meId].activity.student === student.id && started.world.people[student.id].activity?.kind === 'learn'
      && started.world.people[student.id].activity.teacher === meId, 'B10 开课导出档中双方活动与预计月数一致');
    await nav(ui, 'home');
    let taken = 0;
    while (taken < expectedMonths + 5) {
      await advanceOne(ui);
      taken += 1;
      const now = (await ui.locator('#my-condition .now').first().innerText()).replace(/\s+/g, ' ');
      if (!now.includes(`教${student.name}`)) break;
    }
    ok(taken === expectedMonths, `B10 授课按 teachingMonths 满 ${expectedMonths} 个月结课（实过 ${taken} 个月）`);
    const finished = await exportWorld(ui);
    const finishedEvent = [...finished.events].reverse().find((event) => event.type === 'teaching_finished' && event.who.includes(meId) && event.who.includes(student.id));
    ok(finishedEvent !== undefined && finishedEvent.data.skill === teachSkill, 'B10 结课导出档记下 teaching_finished（同师同生同技能）');
    ok(finished.world.people[meId].activity?.kind !== 'teach' && finished.world.people[student.id].activity?.kind !== 'learn'
      && finished.world.people[meId].taught === passMe.taught + 1, 'B10 结课后不再处于授课与求教活动，教师授课年资加一');
    ok(finished.world.people[student.id].skills[teachSkill] > passStudent.skills[teachSkill], 'B10 结课后学生该门经验高于开课前');
    ok(passPage.pageErrors.length === 0, 'B10 传授夹具页面无脚本报错');
  } finally {
    await passPage.context.close().catch(() => undefined);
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

  // 主角被俘：页面先显示与引擎同源的逃脱成算，再用固定随机计数分别跑成功与失败各一次。
  const captor = near[1] ?? near[0];
  const escapeSetup = (world) => {
    const me = world.people[meId];
    const holder = world.people[captor.id];
    me.captive = { by: captor.id, since: world.month };
    me.activity = null;
    me.escapeTried = null;
    me.freed = null;
    me.injuries = [];
    me.scars = [];
    holder.injuries = [];
    holder.scars = [];
    me.attr.agi = 6000;
    holder.attr.agi = 5000;
    return { me, holder };
  };
  const escapeProbeWorld = stagedWorld(base, 'B10逃脱成算夹具', (world) => {
    escapeSetup(world);
  });
  const escMe = escapeProbeWorld.world.people[meId];
  const escHolder = escapeProbeWorld.world.people[captor.id];
  const expectedChance = escapeChanceOf(escMe, escHolder, false);
  const expectedPct = percentText(expectedChance);
  const seed = escapeProbeWorld.world.seed;
  let counterSuccess = -1;
  let counterFailure = -1;
  for (let counter = 0; counter < 200000 && (counterSuccess < 0 || counterFailure < 0); counter += 1) {
    const success = drawAt(seed, counter, 'escape', 10000) < expectedChance;
    if (success && counterSuccess < 0) counterSuccess = counter;
    if (!success && counterFailure < 0) counterFailure = counter;
  }
  ok(counterSuccess >= 0 && counterFailure >= 0, `B10 夹具可固定逃脱成功与失败各一次的随机计数（成算 ${expectedPct}，基点 ${expectedChance}）`);
  record(`逃脱成算原始基点：页面显示 ${expectedPct}，引擎 escapeChance ${expectedChance} 基点`);
  const runEscape = async (mode, counter) => {
    const { bytes } = stagedWorld(base, `B10逃脱${mode}夹具`, (world) => {
      escapeSetup(world);
      world.rng = { ...(world.rng ?? {}), escape: counter };
    });
    const escapePage = await openPage();
    try {
      await importFixture(escapePage.page, `b10-escape-${mode}.shinobi`, bytes);
      const ui = escapePage.page;
      await nav(ui, 'home');
      const nowValue = (await ui.locator('#my-condition .now').first().innerText()).replace(/\s+/g, ' ');
      ok(nowValue.includes(`被${captor.name}囚禁`) && nowValue.includes(`逃脱的成算 ${expectedPct}`),
        `B10 主角被俘后点击前按 escapeChance 显示成算（${mode}：${nowValue.slice(0, 60)}）`);
      const escapeState = await doState(ui, ui.locator('#my-condition .now'), '尝试逃脱');
      ok(await ui.getByRole('button', { name: '尝试逃脱', exact: true }).isVisible() && !escapeState.disabled,
        `B10 主角被俘后「尝试逃脱」入口可见且可用（${mode}）`);
      await shot(ui, `B10-escape-${mode}-odds`);
      await dismissNotices(ui);
      await ui.getByRole('button', { name: '尝试逃脱', exact: true }).click();
      const notice = await waitToast(ui, /逃脱|脱了身|甩开|脱身|没逃掉/, 15000);
      const afterEscape = await exportWorld(ui);
      const escapeEvent = [...afterEscape.events].reverse().find((event) => (event.type === 'escape_succeeded' || event.type === 'escape_failed') && event.who[0] === meId);
      const expectType = mode === 'success' ? 'escape_succeeded' : 'escape_failed';
      ok(escapeEvent !== undefined && escapeEvent.type === expectType && Number(escapeEvent.data.chance) === expectedChance
        && percentText(Number(escapeEvent.data.chance)) === expectedPct,
        `B10 ${mode === 'success' ? '成功' : '失败'}逃脱事件 chance 与页面显示的成算精确同源（${expectedPct}，${escapeEvent?.data.chance} 基点）`);
      await nav(ui, 'home');
      const afterText = (await ui.locator('#my-condition .now').first().innerText()).replace(/\s+/g, ' ');
      if (mode === 'success') {
        ok(afterEscape.world.people[meId].captive === null && afterEscape.world.people[meId].freed === afterEscape.world.month
          && !afterText.includes('囚禁'), 'B10 逃脱成功时导出档中主角脱身（freed 记本月）且页面不再显示被囚');
        ok(await ui.getByRole('button', { name: '尝试逃脱', exact: true }).count() === 0, 'B10 逃脱成功后「尝试逃脱」入口消失');
        ok(/逃脱|脱了身|甩开/.test(notice), `B10 逃脱成功提示与结果一致（${notice}）`);
      } else {
        ok(afterEscape.world.people[meId].captive !== null && afterEscape.world.people[meId].escapeTried === afterEscape.world.month
          && afterText.includes(`被${captor.name}囚禁`), 'B10 逃脱失败时导出档中主角仍被囚且记为本月已试过');
        const retry = await doState(ui, ui.locator('#my-condition .now'), '尝试逃脱');
        ok(retry.disabled && retry.reason === '本月已经做过了', `B10 逃脱失败后同月不能重试并给出中文原因（${retry.reason}）`);
        ok(/逃脱|脱身|没逃掉/.test(notice) && notice.includes(expectedPct), `B10 逃脱失败提示含与事件同源的成算（${notice}）`);
      }
      ok(escapePage.pageErrors.length === 0, `B10 逃脱夹具页面无脚本报错（${mode}）`);
    } finally {
      await escapePage.context.close().catch(() => undefined);
    }
  };
  await runEscape('success', counterSuccess);
  await runEscape('failure', counterFailure);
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
