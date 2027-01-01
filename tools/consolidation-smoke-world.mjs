// 合仓 GAP-B 真实浏览器补测：B12 建机构/研究/建村、B13 宣战到休战、B14 起点月选人与遗迹探索。
// 先 npm run build，再 node tools/consolidation-smoke-world.mjs。默认端口 4185，可用 EVIDENCE_PORT 覆盖。
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { chromium } from 'playwright-core';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.EVIDENCE_PORT ?? 4185);
const BASE_URL = `http://localhost:${PORT}/`;
const TMP = join(ROOT, '.tmp');

// ---- 引擎常量：从源码读取，不在脚本里另钉一份数值 ----
const readSource = (relative) => readFileSync(join(ROOT, relative), 'utf8');
const contentSource = readSource('src/engine/content.ts');
const reasonsSource = readSource('src/engine/reasons.ts');
const parseRules = () => {
  const village = contentSource.match(/villageCostFood: (\d+), villageCostCoins: (\d+), villageMigrants: (\d+)/);
  const war = contentSource.match(/warFood: (\d+), warMaterials: (\d+)/);
  const guard = contentSource.match(/creatureGuardBP: (\d+)/);
  if (village === null || war === null || guard === null) throw new Error('读不到引擎规则常量');
  return {
    villageCostFood: Number(village[1]), villageCostCoins: Number(village[2]), villageMigrants: Number(village[3]),
    warFood: Number(war[1]), warMaterials: Number(war[2]), creatureGuardBP: Number(guard[1]),
  };
};
const RULES = parseRules();
const blueprintBlock = contentSource.match(/const blueprints: BlueprintDef\[\] = \[([\s\S]*?)\n\];/);
if (blueprintBlock === null) throw new Error('读不到机构蓝图表');
const BLUEPRINTS = [...blueprintBlock[1].matchAll(/\{ id: '([a-z-]+)', name: '([^']+)', desc: '[^']+', slots: \[([^\]]*)\], career: '[a-z]+', food: (\d+), materials: (\d+), upkeep: (\d+), needs: (null|'[^']+') \}/g)].map((m) => ({
  id: m[1], name: m[2], slots: [...m[3].matchAll(/'([^']+)'/g)].map((x) => x[1]),
  food: Number(m[4]), materials: Number(m[5]), upkeep: Number(m[6]), needs: m[7] === 'null' ? null : m[7].replace(/'/g, ''),
}));
const KNOWLEDGE = [...contentSource.matchAll(/know\('([^']+)', '([^']+)', \[([^\]]*)\], (\d+), (\d+), (\d+), (true|false),/g)].map((m) => ({
  id: m[1], name: m[2], needs: [...m[3].matchAll(/'([^']+)'/g)].map((x) => x[1]),
  points: Number(m[4]), materials: Number(m[5]), initial: m[7] === 'true',
}));
const RUINS = [...contentSource.matchAll(/id: '(u\d+)', name: '([^']+)', desc: '[^']+', provinces: \[([^\]]*)\], ward: (\d+)/g)].map((m) => ({
  id: m[1], name: m[2], provinces: [...m[3].matchAll(/'([^']+)'/g)].map((x) => x[1]), ward: Number(m[4]),
}));
const PROVINCES = [...contentSource.matchAll(/\{ id: '(p\d+)', name: '([^']+)', desc: '[^']+', terrain:/g)].map((m) => ({ id: m[1], name: m[2] }));
const PROVINCE_NAME = Object.fromEntries(PROVINCES.map((item) => [item.id, item.name]));
const PROVINCE_ID = Object.fromEntries(PROVINCES.map((item) => [item.name, item.id]));
const reasonOf = (code) => {
  const found = reasonsSource.match(new RegExp(`${code}: '([^']+)'`));
  if (found === null) throw new Error(`读不到拒绝原因：${code}`);
  return found[1];
};
const R = {
  institutionExists: reasonOf('INSTITUTION_EXISTS'),
  notResearchable: reasonOf('KNOWLEDGE_NOT_RESEARCHABLE'),
  researchBusy: reasonOf('RESEARCH_SLOT_BUSY'),
  insufficientStock: reasonOf('INSUFFICIENT_STOCK'),
  foundingCooldown: reasonOf('FOUNDING_COOLDOWN'),
  warTruce: reasonOf('WAR_TRUCE_ACTIVE'),
};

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
const makeFixture = (base, mutate) => {
  const save = structuredClone(base);
  mutate(save.world, save);
  save.hash = hashOf(save.world);
  return save;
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
const percentText = (bp) => `${(bp / 100).toFixed(bp % 100 === 0 ? 0 : 1)}%`;
const leadingInt = (text) => {
  const found = String(text).match(/-?\d+/);
  if (found === null) throw new Error(`读不到数字：${text}`);
  return Number(found[0]);
};

if (!existsSync(join(ROOT, 'dist', 'index.html'))) throw new Error('没有 dist：请先 npm run build');
mkdirSync(TMP, { recursive: true });
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: 'pipe' });
await new Promise((resolveReady, reject) => {
  const timer = setTimeout(() => reject(new Error('预览服务 20 秒内没有启动')), 20000);
  server.stdout.on('data', (data) => {
    if (String(data).includes(String(PORT))) {
      clearTimeout(timer);
      resolveReady();
    }
  });
  server.on('exit', (code) => {
    clearTimeout(timer);
    reject(new Error(`预览服务退出：${code}`));
  });
});
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const pageErrors = [];

// ---- 浏览器辅助 ----
function watch(page) {
  page.setDefaultTimeout(20000);
  page.on('pageerror', (error) => pageErrors.push(String(error?.message ?? error)));
  page.on('console', (message) => { if (message.type() === 'error') pageErrors.push(message.text()); });
  return page;
}
const openPage = async () => {
  const context = await browser.newContext({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: 1, locale: 'zh-CN', acceptDownloads: true });
  const page = watch(await context.newPage());
  await page.goto(BASE_URL);
  return { context, page };
};
const button = (scope, name, exact = true) => scope.getByRole('button', { name, exact });
const escapeRe = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const field = (scope, label) => scope.getByText(label, { exact: true }).first().locator('xpath=ancestor::label[contains(@class,"field")]');
const selectedText = async (scope, label) => {
  const select = field(scope, label).locator('select').first();
  await select.waitFor({ state: 'visible' });
  return select.evaluate((el) => el.options[el.selectedIndex]?.textContent?.trim() ?? '');
};
const pickSelect = async (scope, label, wanted) => {
  const select = field(scope, label).locator('select').first();
  await select.waitFor({ state: 'visible' });
  const labels = (await select.locator('option').allTextContents()).map((text) => text.trim());
  const hit = typeof wanted === 'number'
    ? labels[wanted]
    : labels.find((text) => text === wanted) ?? labels.find((text) => text.startsWith(wanted)) ?? labels.find((text) => text.includes(wanted));
  if (hit === undefined) throw new Error(`下拉「${label}」没有找到选项：${String(wanted)}`);
  await select.selectOption({ label: hit });
  return hit;
};
const ariaDisabled = async (locator) => (await locator.getAttribute('aria-disabled')) === 'true';
const doOf = (scope, text) => scope.locator('span.do').filter({ hasText: text }).first();
const doReason = async (doLocator) => {
  const small = doLocator.locator('small');
  return (await small.count()) === 0 ? '' : (await small.first().innerText()).trim();
};
const dismissNotices = async (page) => {
  const buttons = await page.locator('.notices .notice button').all();
  for (const entry of buttons) await entry.click({ timeout: 1000 }).catch(() => undefined);
};
const waitNotice = async (page, pattern, timeout = 20000) => {
  const item = page.locator('.notices .notice span').filter({ hasText: pattern }).last();
  await item.waitFor({ state: 'visible', timeout });
  return (await item.innerText()).trim();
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
async function groupTab(page, label) {
  const tabs = page.locator('main .group-tabs');
  await tabs.waitFor();
  await tabs.getByRole('button', { name: new RegExp(`^${label}`) }).click();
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
    name: 'world-gap.shinobi', mimeType: 'application/gzip', buffer: encodeSave(save),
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

// ---- 夹具整备（导入校验要求的世界不变量在下面逐项保持） ----
function ensureAllBlueprintsAndKnowledge(world) {
  world.blueprints = [...new Set([...world.blueprints, ...BLUEPRINTS.map((item) => item.id)])];
  const existing = new Set(world.knowledge.map((item) => item.id));
  for (const def of KNOWLEDGE) {
    if (existing.has(def.id)) continue;
    world.knowledge.push({
      id: def.id, status: def.initial ? 'known' : 'unknown', invented: null, inventor: null, carriers: [], archive: null,
    });
  }
}
function ensureAdultPlayer(world) {
  const eligible = (person) => person !== undefined && person.died === null && person.captive === null
    && world.month - person.born >= 216 && person.loc.startsWith('p') && person.clan !== null;
  let person = world.people[world.player.id];
  if (!eligible(person)) {
    const next = world.people.find(eligible);
    if (next === undefined) throw new Error('夹具找不到可用的成年主角');
    world.player.id = next.id;
    person = next;
    world.player.former = (world.player.former ?? []).filter((id) => id !== person.id);
    world.player.heir = null;
    world.player.will = null;
    world.player.charge = null;
  }
  world.player.chosen = true;
  return person;
}
function resetWorldForStaging(world) {
  world.wars = [];
  world.truces = [];
  world.alliances = [];
  world.parley = {};
  world.research = [];
  world.institutions = [];
  world.foundingCooldown = {};
  world.delegations = [];
  world.pending = [];
  world.crossroads = [];
  delete world.duty;
}
const town = (save, id) => save.world.settlements.find((item) => item.id === id);
const nationOf = (world, settlementId) => world.nations.find((item) => item.members.includes(settlementId));

// ---- B12 夹具：主角受托可动用本城存量、学院可在界面建立并由主角任免执事、可建村 ----
function stageB12(save) {
  const world = save.world;
  ensureAllBlueprintsAndKnowledge(world);
  resetWorldForStaging(world);
  const person = ensureAdultPlayer(world);
  const own = nationOf(world, 's1');
  person.nation = own.id;
  person.loc = 'p1';
  person.activity = null;
  person.careers = [{ career: 'researcher', rank: 3, since: world.month, issuer: '' }];
  person.skills.scholarship = 600;
  // 用委托而非官职取得动用存量之权：辞去学院职务后委托仍在，仍可建立机构与建村。
  const delegatorId = own.ruler !== null && own.ruler !== undefined && own.ruler !== person.id
    ? own.ruler
    : world.people.find((item) => item.id !== person.id && item.died === null).id;
  world.delegations = [{ id: 'd-b12', settlement: 's1', from: delegatorId, to: person.id, permissions: ['spend'], until: world.month + 60 }];
  // 一位住在邻省的成年族人在建村时可选为村长。
  const rogues = new Set((world.rogues ?? []).map((item) => item.person));
  const governor = world.people.find((item) => item.id !== person.id && item.died === null && item.captive === null
    && item.clan !== null && world.month - item.born >= 216 && !rogues.has(item.id) && item.loc.startsWith('p'));
  if (governor === undefined) throw new Error('夹具找不到可用的村长人选');
  governor.loc = 'p2';
  governor.activity = null;
}
function stageB12Shortage(save) {
  const world = save.world;
  world.research = [];
  world.foundingCooldown = {};
  const parent = town(save, 's1');
  if (parent.stock.coins > 0) world.money.out += parent.stock.coins;
  parent.stock.food = 0;
  parent.stock.materials = 0;
  parent.stock.coins = 0;
  const person = world.people[world.player.id];
  if (person.coins > 0) {
    world.money.out += person.coins;
    person.coins = 0;
  }
}

// ---- B13 夹具：主角为一国之主，与邻国接壤，首月开战 ----
function stageB13(save) {
  const world = save.world;
  resetWorldForStaging(world);
  const person = ensureAdultPlayer(world);
  const own = nationOf(world, 's1');
  const foe = world.nations.find((item) => item.id !== own.id);
  if (foe === undefined) throw new Error('夹具找不到邻国');
  person.nation = own.id;
  person.loc = town(save, 's1').province;
  person.activity = null;
  person.captive = null;
  own.ruler = person.id;
  if (!own.members.includes('s1') || !foe.members.includes('s4')) throw new Error('夹具国家版图与预期不符');
}

async function scenarioB12(base) {
  console.log('\n=== B12 建机构、研究、建村 ===');
  const { context, page } = await openPage();
  try {
    const fixture = makeFixture(base, (world, save) => stageB12(save));
    await importSave(page, fixture);
    const world0 = fixture.world;
    const player = world0.people[world0.player.id];
    const s1Name = world0.settlements.find((item) => item.id === 's1').name;
    const academy = BLUEPRINTS.find((item) => item.id === 'academy');
    const water = KNOWLEDGE.find((item) => item.id === 'k05');
    const smelt = KNOWLEDGE.find((item) => item.id === 'k06');
    const scroll = KNOWLEDGE.find((item) => item.id === 'k12');
    const artisanRank = (player.careers.find((item) => item.career === 'artisan')?.rank) ?? 0;
    const academyMaterials = academy.materials === 0 ? 0 : Math.max(1, academy.materials - artisanRank);

    await nav(page, 'nations');
    await groupTab(page, '学问');
    const inst = page.locator('#institutions');
    await inst.getByRole('heading', { name: '机构', exact: true }).waitFor();
    ok(await inst.getByText('没有机构。').count() === 1, 'B12 初始没有机构');

    await pickSelect(inst, '种类', academy.name);
    const hintText = (await field(inst, '种类').locator('small').innerText()).trim();
    ok(hintText.includes(`需要粮食 ${academy.food}、材料 ${academyMaterials}`),
      `B12 建立机构显示成本（粮食 ${academy.food}、材料 ${academyMaterials}）`);
    await inst.getByRole('button', { name: '建立', exact: true }).click();
    const foundedNotice = await waitNotice(page, academy.name);
    ok(foundedNotice.includes(academy.name) && foundedNotice.includes(s1Name), 'B12 建立机构成功并提示结果');
    const row = inst.locator('ul.rows > li').filter({ hasText: `${s1Name}的${academy.name}` });
    await row.waitFor();
    const rowText0 = await row.textContent();
    ok(rowText0.includes(`${academy.slots[0]}：`) && rowText0.includes(`${academy.slots[1]}：`),
      `B12 建立机构后显示槽位（${academy.slots[0]}、${academy.slots[1]}）`);
    ok(rowText0.includes(`${academy.slots[0]}：${player.name}`), `B12 建立后自动补位到${academy.slots[0]}（${player.name}）`);
    await inst.getByRole('button', { name: '辞去职务', exact: true }).click();
    const resignConfirm = inst.getByRole('group', { name: '确认' });
    await resignConfirm.waitFor();
    await resignConfirm.getByRole('button', { name: '确定', exact: true }).click();
    await row.getByText('空缺').first().waitFor();
    ok((await row.textContent()).includes(`${academy.slots[0]}：空缺`), `B12 辞去职务后${academy.slots[0]}槽位变为空缺`);
    const slotBtn = row.getByRole('button', { name: new RegExp(`^(竞任|出任)${escapeRe(academy.slots[0])}$`) });
    ok(await slotBtn.count() === 1 && !(await ariaDisabled(slotBtn)), `B12 空缺槽位可由主角出任（${academy.slots[0]}）`);
    await slotBtn.click();
    await row.getByRole('button', { name: player.name, exact: true }).waitFor();
    ok((await row.textContent()).includes(`${academy.slots[0]}：${player.name}`), `B12 重新出任后槽位变为${player.name}`);
    ok(await row.getByRole('button', { name: new RegExp(`^(竞任|出任)${escapeRe(academy.slots[0])}$`) }).count() === 0,
      'B12 已任该槽位后不再显示出任按钮');

    await inst.getByRole('heading', { name: '开始研究', exact: true }).waitFor();
    const waterDo = doOf(inst, water.name);
    ok(await waterDo.count() === 1, `B12 研究列表列出${water.name}`);
    const waterLabel = (await waterDo.getByRole('button').innerText()).trim();
    ok(waterLabel === `${water.name}，${water.points} 点`, `B12 开始研究显示成本（${water.name}，${water.points} 点）`);
    ok(!(await ariaDisabled(waterDo.getByRole('button'))), `B12 ${water.name}研究开始前可用`);
    const scrollDo = doOf(inst, scroll.name);
    ok(await ariaDisabled(scrollDo.getByRole('button')) && (await doReason(scrollDo)) === R.notResearchable,
      `B12 研究禁用有中文原因（${scroll.name}：${R.notResearchable}）`);
    await waterDo.getByRole('button').click();
    const researchNotice = await waitNotice(page, water.name);
    ok(researchNotice.includes(water.name) && /研究|钻研|弄通/.test(researchNotice), 'B12 开始研究成功并提示结果');
    await row.getByText(`正在研究${water.name}`).waitFor();
    ok((await row.textContent()).includes(`${water.points} 点`), `B12 机构行显示研究进度（${water.points} 点）`);
    const smeltDo = doOf(inst, smelt.name);
    ok(await ariaDisabled(smeltDo.getByRole('button')) && (await doReason(smeltDo)) === R.researchBusy,
      `B12 同时只能研究一项，其余禁用并给中文原因（${R.researchBusy}）`);

    // 重复建立同类机构被拒，输入保留。
    await pickSelect(inst, '种类', academy.name);
    const duplicateDo = doOf(inst, '建立');
    const duplicateBtn = duplicateDo.getByRole('button', { name: '建立', exact: true });
    ok(await ariaDisabled(duplicateBtn) && (await doReason(duplicateDo)) === R.institutionExists,
      `B12 重复建立同类机构被拒并给中文原因（${R.institutionExists}）`);
    const retainedSite = await selectedText(inst, '地点');
    const retainedKind = await selectedText(inst, '种类');
    await duplicateBtn.click().catch(() => undefined);
    await page.waitForTimeout(100);
    ok((await selectedText(inst, '地点')) === retainedSite && (await selectedText(inst, '种类')) === retainedKind
      && retainedKind.includes(academy.name), 'B12 建立机构被拒后保留地点与种类输入');

    // 导出建立机构与开始研究后的存档，供建村对比。
    const beforeVillage = await exportSave(page);
    await nav(page, 'nations');
    await groupTab(page, '学问');
    const villageScope = page.locator('#institutions');
    await villageScope.getByRole('heading', { name: '开辟新村', exact: true }).waitFor();
    const villageText = await villageScope.innerText();
    ok(villageText.includes(`花费粮食 ${RULES.villageCostFood}、钱币 ${RULES.villageCostCoins}，迁出 ${RULES.villageMigrants} 人`),
      `B12 开辟新村显示条件（粮食 ${RULES.villageCostFood}、钱币 ${RULES.villageCostCoins}、迁出 ${RULES.villageMigrants} 人）`);
    await pickSelect(villageScope, '由谁出资', s1Name);
    const provinceLabels = (await field(villageScope, '建在').locator('select option').allTextContents()).map((text) => text.trim());
    const provincePick = provinceLabels[Math.min(1, provinceLabels.length - 1)];
    await pickSelect(villageScope, '建在', provincePick);
    const governorLabels = (await field(villageScope, '村长').locator('select option').allTextContents()).map((text) => text.trim());
    ok(governorLabels.length > 0 && governorLabels[0] !== '请选择', 'B12 开辟新村列出可选村长');
    const governorPick = governorLabels.find((text) => !text.startsWith(`${player.name}，`)) ?? governorLabels[0];
    const governorName = governorPick.split('，')[0];
    await pickSelect(villageScope, '村长', governorPick);
    const openBtn = villageScope.getByRole('button', { name: '开辟', exact: true });
    ok(!(await ariaDisabled(openBtn)), 'B12 条件满足时开辟新村可用');
    await openBtn.click();
    const villageConfirm = villageScope.getByRole('group', { name: '确认' });
    await villageConfirm.waitFor();
    const villageConfirmText = (await villageConfirm.innerText()).trim();
    ok(villageConfirmText.includes('开辟新村'), 'B12 开辟新村确认框可读');
    await villageConfirm.getByRole('button', { name: '确定', exact: true }).click();
    const villageNotice = await waitNotice(page, '新村');
    ok(villageNotice.includes('新村') && villageNotice.includes(governorName), 'B12 开辟新村成功并提示结果');
    const afterVillage = await exportSave(page);
    const beforeWorld = beforeVillage.world;
    const afterWorld = afterVillage.world;
    const newTown = afterWorld.settlements.find((item) => !beforeWorld.settlements.some((old) => old.id === item.id));
    const beforeParent = beforeWorld.settlements.find((item) => item.id === 's1');
    const afterParent = afterWorld.settlements.find((item) => item.id === 's1');
    ok(newTown !== undefined && newTown.parent === 's1', 'B12 导出档出现母城为本城的新定居点');
    if (newTown !== undefined) {
      ok(newTown.province === PROVINCE_ID[provincePick] && newTown.name.length > 0 && villageNotice.includes(newTown.name),
        `B12 新村建在所选省份（${provincePick}），名称与提示一致`);
      ok(newTown.population === RULES.villageMigrants && newTown.stock.food === RULES.villageCostFood && newTown.stock.coins === RULES.villageCostCoins,
        `B12 新村人口与库房符合条件（${RULES.villageMigrants} 人、粮食 ${RULES.villageCostFood}、钱币 ${RULES.villageCostCoins}）`);
      ok(beforeParent.population - afterParent.population === RULES.villageMigrants
        && beforeParent.stock.food - afterParent.stock.food === RULES.villageCostFood
        && beforeParent.stock.coins - afterParent.stock.coins === RULES.villageCostCoins,
      'B12 母城人口与钱粮按条件扣减');
      const office = afterWorld.offices.find((item) => item.settlement === newTown.id);
      ok(office !== undefined && afterWorld.people[office.holder]?.name === governorName, `B12 村长由所选人选担任（${governorName}）`);
      ok(afterVillage.events.some((event) => event.type === 'village_founded' && event.data?.settlement === newTown.id),
        'B12 建村记进事件');
    }

    // 冷却期内再建被拒并保留已改的输入。
    await nav(page, 'nations');
    await groupTab(page, '学问');
    const cooldownScope = page.locator('#institutions');
    const otherProvince = (await field(cooldownScope, '建在').locator('select option').allTextContents())
      .map((text) => text.trim()).find((text) => text !== provincePick && PROVINCE_ID[text] !== 'p1');
    if (otherProvince !== undefined) await pickSelect(cooldownScope, '建在', otherProvince);
    const cooldownDo = doOf(cooldownScope, '开辟');
    const cooldownBtn = cooldownDo.getByRole('button', { name: '开辟', exact: true });
    const cooldownReason = await doReason(cooldownDo);
    ok(await ariaDisabled(cooldownBtn) && cooldownReason === R.foundingCooldown,
      `B12 冷却期拒绝建村并给中文原因（${cooldownReason}）`);
    const keptPayer = await selectedText(cooldownScope, '由谁出资');
    const keptProvince = await selectedText(cooldownScope, '建在');
    await cooldownBtn.click().catch(() => undefined);
    await page.waitForTimeout(100);
    ok((await selectedText(cooldownScope, '由谁出资')) === keptPayer && (await selectedText(cooldownScope, '建在')) === keptProvince,
      'B12 建村被拒后保留出资地与目标省份输入');

    // 第二种夹具：库房与主角都没钱，研究与建村都应禁用并说明资源不足。
    const shortage = makeFixture(afterVillage, (world, save) => stageB12Shortage(save));
    await importSave(page, shortage);
    await nav(page, 'nations');
    await groupTab(page, '学问');
    const shortageScope = page.locator('#institutions');
    await shortageScope.getByRole('heading', { name: '开始研究', exact: true }).waitFor();
    const shortageWater = doOf(shortageScope, water.name);
    ok(await ariaDisabled(shortageWater.getByRole('button')) && (await doReason(shortageWater)) === R.insufficientStock,
      `B12 资源不足时研究禁用并给中文原因（${R.insufficientStock}）`);
    const shortageText = await shortageScope.innerText();
    ok(shortageText.includes('眼下补不上差额'), 'B12 建村资金不足时显示补不上差额条件');
    const shortProvinceLabels = (await field(shortageScope, '建在').locator('select option').allTextContents()).map((text) => text.trim());
    const shortPick = shortProvinceLabels.find((text) => PROVINCE_ID[text] !== 'p1' && PROVINCE_ID[text] !== newTown?.province) ?? shortProvinceLabels[0];
    await pickSelect(shortageScope, '建在', shortPick);
    const keptShort = {
      payer: await selectedText(shortageScope, '由谁出资'),
      province: await selectedText(shortageScope, '建在'),
      governor: await selectedText(shortageScope, '村长'),
    };
    const shortDo = doOf(shortageScope, '开辟');
    const shortReason = await doReason(shortDo);
    ok(await ariaDisabled(shortDo.getByRole('button')) && shortReason === R.insufficientStock,
      `B12 资源不足时开辟新村禁用并给中文原因（${shortReason}）`);
    await shortDo.getByRole('button').click().catch(() => undefined);
    await page.waitForTimeout(100);
    const keptShortAfter = {
      payer: await selectedText(shortageScope, '由谁出资'),
      province: await selectedText(shortageScope, '建在'),
      governor: await selectedText(shortageScope, '村长'),
    };
    ok(keptShort.payer === keptShortAfter.payer && keptShort.province === keptShortAfter.province && keptShort.governor === keptShortAfter.governor,
      'B12 资源不足拒绝建村后保留三处输入');
  } catch (error) {
    failures.push(`B12 执行中断：${error instanceof Error ? error.message : String(error)}`);
    console.log(`  异常：${failures.at(-1)}`);
    await page.screenshot({ path: join(TMP, 'gap-world-b12-fail.png') }).catch(() => undefined);
  } finally {
    await context.close().catch(() => undefined);
  }
}

async function readTownFacts(page, provinceId, townName) {
  await nav(page, 'map');
  const provinceName = PROVINCE_NAME[provinceId];
  const province = page.locator('svg.map g.province[role="button"]').filter({ hasText: provinceName }).first();
  await province.waitFor();
  await province.focus();
  await province.press('Enter');
  await page.locator('main .section header h2').filter({ hasText: provinceName }).first().waitFor();
  const block = page.locator('main .block').filter({ has: page.locator('h3', { hasText: townName }) }).first();
  await block.waitFor();
  const facts = await block.evaluate((element) => {
    const out = {};
    for (const row of element.querySelectorAll('.facts > div')) {
      out[row.querySelector('dt')?.textContent?.trim() ?? ''] = row.querySelector('dd')?.textContent?.trim() ?? '';
    }
    return out;
  });
  if (facts['人口'] === undefined || facts['粮食'] === undefined || facts['材料'] === undefined) throw new Error(`读不到${townName}的概况`);
  return { pop: leadingInt(facts['人口']), food: leadingInt(facts['粮食']), materials: leadingInt(facts['材料']) };
}

async function scenarioB13(base) {
  console.log('\n=== B13 宣战到休战 ===');
  const { context, page } = await openPage();
  try {
    const fixture = makeFixture(base, (world, save) => stageB13(save));
    await importSave(page, fixture);
    const world0 = fixture.world;
    const own = nationOf(world0, 's1');
    const foe = world0.nations.find((item) => item.id !== own.id);
    const ownName = own.name;
    const foeName = foe.name;
    const townOwn = world0.settlements.find((item) => item.id === 's1');
    const townFoe = world0.settlements.find((item) => item.id === 's4');
    await setAllView(page);
    const uiBefore = {
      own: await readTownFacts(page, townOwn.province, townOwn.name),
      foe: await readTownFacts(page, townFoe.province, townFoe.name),
    };
    const beforeSave = await exportSave(page);
    const beforeOwn = beforeSave.world.settlements.find((item) => item.id === 's1');
    const beforeFoe = beforeSave.world.settlements.find((item) => item.id === 's4');
    ok(uiBefore.own.pop === beforeOwn.population && uiBefore.own.food === beforeOwn.stock.food && uiBefore.own.materials === beforeOwn.stock.materials,
      'B13 宣战前本国国都人口与物资和导出档一致');
    ok(uiBefore.foe.pop === beforeFoe.population && uiBefore.foe.food === beforeFoe.stock.food && uiBefore.foe.materials === beforeFoe.stock.materials,
      'B13 宣战前对方国都人口与物资和导出档一致');

    await nav(page, 'nations');
    const nationBlock = (name) => page.locator('main .block').filter({ has: page.locator('h3', { hasText: name }) }).first();
    const foeBlock = nationBlock(foeName);
    const warBtn = foeBlock.getByRole('button', { name: '宣战', exact: true });
    await warBtn.waitFor();
    ok(!(await ariaDisabled(warBtn)), 'B13 接壤国家可以宣战');
    await warBtn.click();
    const confirm = foeBlock.getByRole('group', { name: '确认' });
    await confirm.waitFor();
    const confirmText = (await confirm.innerText()).trim();
    console.log(`  记录：宣战确认文案=${confirmText}`);
    ok(confirmText.includes(`向${foeName}宣战`) && confirmText.includes('每月') && confirmText.includes('粮食') && confirmText.includes('材料'),
      'B13 宣战二次确认说明每月消耗国都的粮食与材料');
    const fiveWorld = world0.provinces.includes('pf1');
    const k07Known = world0.knowledge.find((item) => item.id === 'k07')?.status === 'known';
    const ownFoodCost = Math.max(1, RULES.warFood - (k07Known ? 1 : 0) - (fiveWorld && own.members.includes('s1') ? 1 : 0));
    const foodCostShown = new RegExp(`粮食[^0-9]*${ownFoodCost}|${ownFoodCost}[^0-9]*粮食`).test(confirmText);
    const materialCostShown = new RegExp(`材料[^0-9]*${RULES.warMaterials}|${RULES.warMaterials}[^0-9]*材料`).test(confirmText);
    ok(foodCostShown && materialCostShown,
      `B13 宣战二次确认显示军需成本数值（每月粮食 ${ownFoodCost}、材料 ${RULES.warMaterials}）`);
    await confirm.getByRole('button', { name: '确定', exact: true }).click();
    const warNotice = await waitNotice(page, foeName);
    ok(warNotice.includes(ownName) && warNotice.includes(foeName) && /宣战|开了战|兵戎相见/.test(warNotice), 'B13 宣战成功并提示结果');
    await confirm.waitFor({ state: 'detached' }).catch(() => undefined);
    await nav(page, 'nations');
    const ownBlock = nationBlock(ownName);
    await ownBlock.getByText(`与${foeName}交战`).waitFor();
    ok(true, 'B13 宣战后本国战事显示与对方交战');
    await ownBlock.getByRole('button', { name: '提议罢兵', exact: true }).waitFor();
    dismissNotices(page);

    const monthBefore = (await page.locator('.when strong').innerText()).trim();
    await button(page, '过一个月').click();
    await page.waitForFunction((previous) => {
      const text = document.querySelector('.when strong')?.textContent?.trim();
      return text !== undefined && text !== previous && document.querySelector('.busy') === null;
    }, monthBefore, { timeout: 60000 });
    await dismissNotices(page);
    const uiAfter = {
      own: await readTownFacts(page, townOwn.province, townOwn.name),
      foe: await readTownFacts(page, townFoe.province, townFoe.name),
    };
    const afterSave = await exportSave(page);
    const afterOwn = afterSave.world.settlements.find((item) => item.id === 's1');
    const afterFoe = afterSave.world.settlements.find((item) => item.id === 's4');
    ok(afterSave.world.wars.length === 1 && afterSave.world.wars[0].aggressor === own.id && afterSave.world.wars[0].defender === foe.id,
      'B13 宣战并过一个月后导出档记下这场战争');
    const war = afterSave.world.wars[0];
    const supplyKnown = afterSave.world.knowledge.find((item) => item.id === 'k07')?.status === 'known';
    const five = afterSave.world.provinces.includes('pf1');
    const post = (nation) => five && nation.members.includes('s1');
    const expectedFoodOwn = Math.max(1, RULES.warFood - (supplyKnown ? 1 : 0) - (post(own) ? 1 : 0));
    const expectedFoodFoe = Math.max(1, RULES.warFood - (supplyKnown ? 1 : 0) - (post(foe) ? 1 : 0));
    ok(war !== undefined && war.foodA === expectedFoodOwn && war.foodD === expectedFoodFoe
      && war.materialsA === RULES.warMaterials && war.materialsD === RULES.warMaterials,
    `B13 宣战后一月双方军需按引擎规则扣除（本国粮食 ${expectedFoodOwn}、对方粮食 ${expectedFoodFoe}，材料 ${RULES.warMaterials}）`);
    const ownBeforeSum = beforeSave.world.settlements.filter((item) => own.members.includes(item.id)).reduce((total, item) => total + item.population, 0);
    const ownAfterSum = afterSave.world.settlements.filter((item) => own.members.includes(item.id)).reduce((total, item) => total + item.population, 0);
    const foeBeforeSum = beforeSave.world.settlements.filter((item) => foe.members.includes(item.id)).reduce((total, item) => total + item.population, 0);
    const foeAfterSum = afterSave.world.settlements.filter((item) => foe.members.includes(item.id)).reduce((total, item) => total + item.population, 0);
    ok(war !== undefined && war.casualtiesA > 0 && war.casualtiesD > 0
      && ownBeforeSum - ownAfterSum === war.casualtiesA && foeBeforeSum - foeAfterSum === war.casualtiesD,
    'B13 宣战后一月双方人口变化与导出档伤亡一致');
    for (const [label, beforeTown, afterTown, uiB, uiA] of [
      [townOwn.name, beforeOwn, afterOwn, uiBefore.own, uiAfter.own],
      [townFoe.name, beforeFoe, afterFoe, uiBefore.foe, uiAfter.foe],
    ]) {
      ok(uiA.pop === afterTown.population && uiB.pop - uiA.pop === beforeTown.population - afterTown.population,
        `B13 ${label}人口前后变化与导出档一致`);
      ok(uiA.food === afterTown.stock.food && uiB.food - uiA.food === beforeTown.stock.food - afterTown.stock.food,
        `B13 ${label}粮食前后变化与导出档一致`);
      ok(uiA.materials === afterTown.stock.materials && uiB.materials - uiA.materials === beforeTown.stock.materials - afterTown.stock.materials,
        `B13 ${label}材料前后变化与导出档一致`);
    }

    await nav(page, 'nations');
    const peaceBlock = nationBlock(ownName);
    await peaceBlock.getByRole('button', { name: '提议罢兵', exact: true }).click();
    const peaceNotice = await waitNotice(page, /战争结束|收兵|停了战|罢兵/);
    ok(peaceNotice.includes(ownName) && peaceNotice.includes(foeName), 'B13 提议罢兵成功并提示结果');
    await dismissNotices(page);
    await nav(page, 'nations');
    const truceFoe = nationBlock(foeName);
    const truceBtn = truceFoe.getByRole('button', { name: '宣战', exact: true });
    await truceFoe.getByText(/休战至/).first().waitFor();
    const truceDo = doOf(truceFoe, '宣战');
    ok(await ariaDisabled(truceBtn) && (await doReason(truceDo)) === R.warTruce,
      `B13 停战期内宣战禁用并给中文原因（${R.warTruce}）`);
    ok((await truceFoe.textContent()).includes('休战至'), 'B13 停战期内显示休战截止月份');
  } catch (error) {
    failures.push(`B13 执行中断：${error instanceof Error ? error.message : String(error)}`);
    console.log(`  异常：${failures.at(-1)}`);
    await page.screenshot({ path: join(TMP, 'gap-world-b13-fail.png') }).catch(() => undefined);
  } finally {
    await context.close().catch(() => undefined);
  }
}

async function expandWay(page, title) {
  const way = page.locator('.way').filter({ has: page.locator('h2 button', { hasText: title }) }).first();
  await way.waitFor();
  const header = way.locator('h2 button');
  if ((await header.getAttribute('aria-expanded')) !== 'true') await header.click();
  return way;
}
async function chooseStartPerson(page, placeName) {
  const way = await expandWay(page, '选一个人');
  await pickSelect(way, '出生国', '不限');
  const select = field(way, '人物').locator('select').first();
  await select.waitFor({ state: 'visible' });
  const options = await select.locator('option').evaluateAll((items) => items.map((item) => ({ value: item.value, text: item.textContent.trim() })));
  if (options.length === 0) throw new Error('起点选人列表为空');
  const chosen = placeName === undefined
    ? options[0]
    : options.find((item) => item.text.split('，').at(-1).trim() === placeName);
  if (chosen === undefined) throw new Error(`起点选人列表没有住在${placeName}的人物`);
  await select.selectOption(chosen.value);
  await way.getByRole('button', { name: '成为此人', exact: true }).click();
  await page.locator('.shell').waitFor();
  return chosen.text.split('，')[0].trim();
}

async function scenarioB14() {
  console.log('\n=== B14 起点月选人与遗迹探索 ===');
  let context;
  let page;
  try {
    ({ context, page } = await openPage());
    await createWorldForm(page, { name: '起点补测', seed: 'gap-world-b14' });
    ok(await page.locator('.start').isVisible() && await page.locator('.rail').count() === 0 && await page.locator('.way').count() === 5,
      'B14 标准世界（第一代）在起点月停在选人窗口');
    const pickedFirst = await chooseStartPerson(page, undefined);
    ok(await page.locator('.start').count() === 0 && await page.locator('.shell').isVisible(), 'B14 起点月窗口选人后关闭');
    ok((await page.locator('.when strong').innerText()).trim() === '1 年 1 月', 'B14 起点月为第一代（1 年 1 月）');
    let save = await exportSave(page);
    let world = save.world;
    let player = world.people[world.player.id];
    if (!world.ruins.some((ruin) => ruin.province === player.loc)) {
      // 同一颗种子换个起点人物：选住在有遗迹省份的人。
      const ruinProvinceName = PROVINCE_NAME[world.ruins[0].province];
      console.log(`  记录：首位人选${pickedFirst}所在省无遗迹，换同种子世界里住在${ruinProvinceName}的人选`);
      await context.close();
      ({ context, page } = await openPage());
      await createWorldForm(page, { name: '起点补测', seed: 'gap-world-b14' });
      await chooseStartPerson(page, ruinProvinceName);
      ok(await page.locator('.start').count() === 0 && await page.locator('.shell').isVisible(), 'B14 起点月窗口选人后关闭');
      save = await exportSave(page);
      world = save.world;
      player = world.people[world.player.id];
    }
    const ruin = world.ruins.find((item) => item.province === player.loc);
    ok(ruin !== undefined, 'B14 起点月所选人物所在省有可探索的遗迹');
    if (ruin === undefined) return;
    const ruinDef = RUINS.find((item) => item.id === ruin.id);
    if (ruinDef === undefined) throw new Error(`读不到遗迹定义：${ruin.id}`);
    const guarded = world.creatures.some((creature) => creature.alive && creature.province === ruin.province
      && (creature.goal === 'guard' || creature.goal === 'hoard'));
    const ward = Math.min(9000, ruinDef.ward + (guarded ? RULES.creatureGuardBP : 0));
    const low = 10000 - ward;
    const calm = { success: low, wound: 10000 - (low + 1000) };
    const boldEdge = Math.min(9900, low + 1500);
    const bold = { success: Math.min(9500, low + 500), wound: 10000 - boldEdge };
    const expectedOdds = `谨慎：得手 ${percentText(calm.success)}，负伤 ${percentText(calm.wound)}。大胆：得手 ${percentText(bold.success)}，负伤 ${percentText(bold.wound)}，且伤势更重`;

    await nav(page, 'mystery');
    await page.locator('main .mystery-tabs').getByRole('button', { name: /^遗迹与异兽/ }).click();
    const ruinRow = page.locator('#ruins ul.rows > li').filter({ hasText: ruinDef.name }).first();
    await ruinRow.waitFor();
    const rowText = await ruinRow.textContent();
    ok(rowText.includes(expectedOdds), `B14 探索前显示谨慎与大胆的得手、负伤概率（${expectedOdds}）`);
    ok(await ruinRow.getByRole('button', { name: '谨慎探索', exact: true }).isVisible()
      && await ruinRow.getByRole('button', { name: '大胆探索', exact: true }).isVisible(),
    'B14 遗迹提供谨慎探索与大胆探索两个操作');
    await ruinRow.getByRole('button', { name: '谨慎探索', exact: true }).click();
    const exploreNotice = await waitNotice(page, new RegExp(escapeRe(ruinDef.name)));
    ok(exploreNotice.includes(player.name) && exploreNotice.includes(ruinDef.name)
      && /探索|探看|走了一遭|负伤|封印|文物|刻文|旧日|古物/.test(exploreNotice),
    'B14 执行一次探索后有可读结果');
    await page.waitForFunction(() => (document.querySelector('#ruins')?.textContent ?? '').includes('已探索 1/6 次'));
    ok(true, 'B14 探索后遗迹次数更新为 1/6');
    const afterExplore = await exportSave(page);
    const afterRuin = afterExplore.world.ruins.find((item) => item.id === ruin.id);
    ok(afterRuin !== undefined && afterRuin.explorations === 1 && afterRuin.lastExplored === afterExplore.world.month,
      'B14 导出档记下本次探索（次数 1，月份为当月）');
    ok(afterExplore.events.some((event) => event.type === 'ruin_explored' && event.data?.ruin === ruin.id && event.who.includes(player.id)),
      'B14 导出档记下探索事件');
  } catch (error) {
    failures.push(`B14 执行中断：${error instanceof Error ? error.message : String(error)}`);
    console.log(`  异常：${failures.at(-1)}`);
    if (page !== undefined) await page.screenshot({ path: join(TMP, 'gap-world-b14-fail.png') }).catch(() => undefined);
  } finally {
    await context?.close().catch(() => undefined);
  }
}

async function createBaseSave() {
  const { context, page } = await openPage();
  try {
    await createWorldForm(page, { name: '补测底档', seed: 'gap-world-base', startLabel: '第一代' });
    await choosePresetStart(page);
    return await exportSave(page);
  } finally {
    await context.close().catch(() => undefined);
  }
}

try {
  console.log('合仓 GAP-B 真实浏览器补测：B12 / B13 / B14');
  const base = await createBaseSave();
  await scenarioB12(base);
  await scenarioB13(base);
  await scenarioB14();
  if (pageErrors.length > 0) {
    console.log(`  记录：运行期间页面/控制台报错 ${pageErrors.length} 条`);
    for (const text of pageErrors.slice(0, 10)) console.log(`    ${text}`);
  }
  console.log(`\n断言合计：${assertions} 条，失败 ${failures.length} 条。`);
  if (failures.length > 0) {
    for (const item of failures) console.log(`  - ${item}`);
    process.exitCode = 1;
  } else {
    console.log('浏览器补测全部通过。');
  }
} catch (error) {
  console.error(`运行失败：${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  await browser.close().catch(() => undefined);
  server.kill();
}
