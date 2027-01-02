// 真实浏览器冒烟：node tools/browser-smoke.mjs [截图目录]。需先 npm run build。
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { chromium } from 'playwright-core';

const shots = process.argv[2] ?? null;
if (shots !== null) mkdirSync(shots, { recursive: true });
const PORT = Number(process.env.SMOKE_PORT ?? 4179);
const smokeUrl = process.env.SMOKE_URL ?? `http://localhost:${PORT}/`;
const server = process.env.SMOKE_URL === undefined
  ? spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'pipe' })
  : null;
if (server !== null) {
  await new Promise((resolve, reject) => {
    server.stdout.on('data', (data) => String(data).includes(String(PORT)) && resolve());
    server.on('exit', () => reject(new Error('预览服务没有启动')));
  });
}

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const errors = [];
let step = '';
const ok = (condition, text) => {
  if (!condition) throw new Error(text);
  console.log(`  通过：${text}`);
};
const PAGES = ['近况', '地图', '人物', '修行', '项目', '合约', '交锋', '家族', '天下', '榜单', '秘境', '情报', '编年史', '风物志', '存档', '设置'];

async function open(viewport, deviceScaleFactor = 2) {
  const context = await browser.newContext({ viewport, deviceScaleFactor, locale: 'zh-CN', acceptDownloads: true });
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(`${step}：${error.message}`));
  page.on('console', (message) => message.type() === 'error' && errors.push(`${step}：${message.text()}`));
  page.setDefaultTimeout(15000);
  await page.goto(smokeUrl);
  return { context, page };
}
const shot = async (page, name) => shots !== null && page.screenshot({ path: join(shots, `${name}.png`), fullPage: true });
// 在页面内按相对亮度核对文字。背景透明时传入承载文字的面板选择器。
const readable = (text, panel) => {
  const luminance = (rgb) => {
    const [r, g, b] = rgb.match(/\d+/g).map((n) => Number(n) / 255).map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ink = luminance(getComputedStyle(text).color);
  const paper = luminance(getComputedStyle(panel ? text.closest(panel) : text).backgroundColor);
  return (Math.max(ink, paper) + 0.05) / (Math.min(ink, paper) + 0.05) >= 4.5;
};
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const button = (page, name, exact = true) => page.getByRole('button', { name, exact });
const when = (page) => page.locator('.when strong').innerText();
// 与 engine/util.ts 的 canonical 同一写法，用来给改过的世界文件重算校验和。
const canonical = (value) => Array.isArray(value) ? `[${value.map(canonical).join(',')}]`
  : value === null || typeof value !== 'object' ? JSON.stringify(value)
    : `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
// 桌面六大类，手机从五个常用入口或更多菜单进入。用实际可见按钮走完每条路径。
const GROUPS = { 自己: ['修行', '项目', '合约', '交锋', '家族'], 世界: ['地图', '天下', '秘境', '情报'], 人物: ['人物', '榜单'], 记载: ['编年史', '风物志'], 系统: ['存档', '设置'] };
const homeTab = (page, name) => page.locator('main .subtabs').getByRole('button', { name: new RegExp(`^${name}`) }).click();
const pageTabs = (page) => page.locator('main .page-tabs');
const groupTab = (page, name) => page.locator('main .group-tabs').getByRole('button', { name: new RegExp(`^${name}`) }).click();
const openFold = async (page, title) => {
  const summary = page.locator('details.fold > summary', { hasText: title });
  if (!(await summary.evaluate((el) => el.parentElement.open))) await summary.click();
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
  if (name === '近况') await homeTab(page, '待办');
  else await pageTabs(page).getByRole('button', { name: new RegExp(`^${name}`) }).click();
};
const settled = async (page) => { await page.locator('.busy').waitFor({ state: 'detached' }); };
// 试运行在后台线程里一片一片推进。按住它下一次让出，等点完中止、后台收到取消再放行，不依赖机器速度。
const holdTrial = async (page) => {
  const [worker] = page.workers();
  if (worker === undefined) throw new Error('找不到运行试运行的后台线程');
  await worker.evaluate(() => {
    const schedule = self.setTimeout;
    const receive = self.onmessage;
    self.trialHold = { schedule, receive, cancelled: false, resume: null };
    self.onmessage = (event) => {
      if (event.data?.method === 'cancel') self.trialHold.cancelled = true;
      return receive?.call(self, event);
    };
    self.setTimeout = (run, ms, ...args) => {
      if (ms !== 0 || self.trialHold.resume !== null) return schedule(run, ms, ...args);
      self.setTimeout = schedule;
      self.trialHold.resume = () => schedule(run, ms, ...args);
      return 0;
    };
  });
  return async () => {
    await worker.evaluate(async () => {
      const hold = self.trialHold;
      for (let i = 0; i < 200 && !hold.cancelled; i += 1) await new Promise((resolve) => hold.schedule(resolve, 5));
      delete self.trialHold;
      self.onmessage = hold.receive;
      self.setTimeout = hold.schedule;
      if (!hold.cancelled) throw new Error('中止请求没有送到后台线程');
      if (hold.resume === null) throw new Error('试运行没有停在让出处');
      hold.resume();
    });
  };
};

async function newWorld(page, name) {
  await button(page, '开始新的世界').click();
  await page.getByLabel('世界的名字（可不填）').fill(name);
  await page.getByRole('textbox', { name: '种子' }).fill('smoke-4');
}

try {
  step = '断网首次翻阅';
  console.log(step);
  {
    // 独立上下文，断网前不进新世界或风物志，避免先前读过的文字掩盖缺漏。
    const { page, context } = await open({ width: 390, height: 844 }, 1);
    await page.getByText('还没有世界').waitFor();
    await page.route('**/*.webp', (route) => route.fulfill({ contentType: 'image/webp', body: 'invalid' }));
    await context.setOffline(true);
    await newWorld(page, '断网世界');
    ok(await page.getByRole('checkbox', { name: /赤沙的最后一口井/ }).isVisible(), '主菜单断网后首次新建仍有自带剧本');
    await button(page, '创建世界').press('Enter');
    await button(page, /^直接用/).press('Enter');
    await nav(page, '地图');
    await page.locator('.map .province').first().press('Enter');
    await page.locator('main button[aria-label^="翻看风物志里的"]').press('Enter');
    await page.locator('#lore details[open] .prose').first().waitFor();
    ok(await overflow(page) <= 0, '断网缺图时能从地图翻到风物志正文，手机不横向溢出');
    await context.close();
  }

  step = '主菜单';
  console.log(step);
  const { page } = await open({ width: 1360, height: 900 });
  await page.getByText('还没有世界').waitFor();
  await page.waitForTimeout(1500);
  await shot(page, 'menu');

  step = '新世界';
  console.log(step);
  await newWorld(page, '冒烟世界');
  await shot(page, 'new');
  const startTime = page.getByLabel('从何时开始');
  await startTime.selectOption({ label: '二十年之后' });
  await button(page, '创建世界').click();
  await page.locator('.busy progress[max="240"]').waitFor();
  ok(await button(page, '中止').evaluate(readable, '.busy'), '日间的中止按钮在进度栏内清晰可见');
  await button(page, '中止').click();
  await page.getByText('已取消创建。').waitFor();
  ok(await startTime.isVisible(), '推演前史时可以中止并留在创建页');
  await startTime.selectOption({ label: '第一代' });
  await button(page, '创建世界').click();
  await page.locator('.start').waitFor();
  await shot(page, 'start');
  ok(await page.locator('.advance').count() === 0 && await page.locator('.rail').count() === 0 && await page.locator('.way').count() === 5, '开局先单独选人，有五种方式');
  await page.getByRole('button', { name: /^直接用/ }).click();
  await page.locator('.shell').waitFor();
  ok((await when(page)) === '1 年 1 月', '创建世界并进入游戏');
  await homeTab(page, '目标');
  ok(await page.getByRole('heading', { name: '头几步' }).count() === 1, '新玩家看到头几步');
  await page.getByText('已经会了 1 件').waitFor();
  ok(true, '做过的一步不再列出');

  step = '界面主题';
  console.log(step);
  const scheme = (expected) => page.waitForFunction((value) => getComputedStyle(document.documentElement).colorScheme === value, expected);
  const theme = page.getByRole('combobox', { name: '界面主题' });
  const savedTheme = () => page.evaluate(() => JSON.parse(localStorage.getItem('shinobi-preferences')).theme);
  // 模拟升级前的偏好，保留刚选的页签。
  await page.evaluate(() => {
    const prefs = JSON.parse(localStorage.getItem('shinobi-preferences'));
    delete prefs.theme;
    localStorage.setItem('shinobi-preferences', JSON.stringify(prefs));
  });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.reload();
  await scheme('dark');
  await button(page, '打开').click();
  await page.locator('.shell').waitFor();
  ok(await page.locator('main .subtabs [aria-pressed=true]').innerText() === '目标', '记住上次打开的页签');
  await homeTab(page, '待办');
  await nav(page, '设置');
  ok(await theme.locator('option:checked').innerText() === '跟随系统', '旧偏好没有主题时跟随系统');
  await theme.selectOption({ label: '日间和纸' });
  await scheme('light');
  ok(await savedTheme() === 'light', '系统为夜间时可改用日间和纸');
  await page.emulateMedia({ colorScheme: 'light' });
  await theme.selectOption({ label: '夜间蓝染' });
  await scheme('dark');
  await page.reload();
  await scheme('dark');
  await button(page, '打开').click();
  await nav(page, '设置');
  ok(await savedTheme() === 'dark' && await theme.locator('option:checked').innerText() === '夜间蓝染', '刷新后仍用夜间蓝染');
  await theme.selectOption({ label: '跟随系统' });
  await scheme('light');
  ok(await savedTheme() === 'system', '恢复跟随系统');

  step = '玩一个月';
  console.log(step);
  const go = (name) => nav(page, name);
  await go('交锋');
  ok(await page.locator('.intro').count() === 1, '初次来到一页有一句说明');
  await page.getByLabel('对手').first().check();
  await button(page, '亲自切磋').press('Enter');
  await page.locator('.duel .standoff').waitFor();
  const duelNamed = page.getByRole('dialog', { name: '亲自指挥', exact: true });
  ok(await duelNamed.count() === 1 && await duelNamed.isVisible() && await page.getByRole('dialog').count() === 1,
    'M10-11 交锋弹窗以计算可访问名「亲自指挥」唯一可见');
  ok(await page.locator('.duel .omen').count() > 0, '亲自打时看到对手的起手');
  const duelHeading = page.locator('.duel h2');
  const duelHeadingFocused = () => page.waitForFunction(() => document.activeElement?.matches('.duel h2'));
  await duelHeadingFocused();
  ok(true, '键盘打开交锋时焦点在回合标题');
  ok(await page.locator('.advance button').first().evaluate((control) => {
    control.focus();
    return control !== document.activeElement;
  }), '交锋时背后的游戏按钮无法取得焦点');
  await shot(page, 'duel');
  const duelPaper = () => page.locator('.duel').evaluate((dialog) => getComputedStyle(dialog).backgroundColor);
  const dayPaper = await duelPaper();
  await page.emulateMedia({ colorScheme: 'dark' });
  await scheme('dark');
  ok(await duelPaper() !== dayPaper && await page.locator('.duel h2').evaluate(readable, '.duel')
    && await page.locator('.duel .omen').first().evaluate(readable), '交锋中切到夜间，回合标题与起手提示的对比度都达到 4.5 比 1');
  await shot(page, 'duel-dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await scheme('light');
  await duelHeadingFocused();
  ok(await duelPaper() === dayPaper, '系统恢复日间后交锋底色复原，仍聚焦当前回合');
  await page.keyboard.press('Escape');
  ok(await duelHeading.isVisible(), '交锋进行中按 Esc 保留当前回合');
  await page.setViewportSize({ width: 390, height: 844 });
  ok(await page.locator('.duel').evaluate((dialog) => dialog.scrollWidth <= dialog.clientWidth), '窄屏交锋界面不横向溢出');
  await page.getByRole('button', { name: /^格挡/ }).press('Enter');
  await page.getByRole('heading', { name: /第 2 回合/ }).waitFor();
  await duelHeadingFocused();
  ok(true, '键盘出招后焦点在新回合标题');
  await button(page, '剩下的照章法打').press('Enter');
  await page.getByRole('heading', { name: '这一场打完了' }).waitFor();
  await duelHeadingFocused();
  ok(true, '交锋结束时焦点在战报标题');
  await page.keyboard.press('Escape');
  await page.locator('.duel').waitFor({ state: 'detached' });
  await page.setViewportSize({ width: 1360, height: 900 });
  await groupTab(page, '战报');
  await page.locator('details.log').first().waitFor();
  ok(true, '切磋一场并看到战报');
  await groupTab(page, '交锋');
  await go('修行');
  await page.getByRole('button', { name: /^修习/ }).click();
  await go('交锋');
  ok(await page.locator('.intro').count() === 0, '第二次来就不再说明');
  await go('近况');
  await page.locator('.now .stitches').waitFor();
  ok(await page.locator('.now .stitches i').count() === 6, '修习进度画成六针');
  await button(page, '停下').click();
  await button(page, '确定').click();
  await go('地图');
  await page.keyboard.press('Tab');
  for (let i = 0; i < 12 && !(await page.evaluate(() => document.activeElement.matches('.map .province'))); i += 1) await page.keyboard.press('Tab');
  ok(await page.evaluate(() => document.activeElement.matches('.map .province')), '用 Tab 能走到地图上的省份');
  await page.locator('.map .province').nth(1).press('Enter');
  await page.getByRole('button', { name: /^动身前往/ }).click();
  await go('近况');
  await page.locator('.now .stitches').waitFor();
  ok(true, '用键盘选省份并动身');

  step = '推进';
  console.log(step);
  const before = await when(page);
  await button(page, '过一个月').click();
  await page.waitForFunction((text) => document.querySelector('.when strong').textContent !== text, before);
  ok((await when(page)) !== before, '推进一个月');

  step = '人生事件';
  console.log(step);
  // 连环故事也用 .roads 列选项，但不记进「走过的岔路」，要等到一件人生事件。
  const life = page.locator('section').filter({ hasText: '按自己的性情去做' }).locator('.roads');
  for (let i = 0; i < 40 && await life.count() === 0; i += 1) {
    const now = await when(page);
    await button(page, '过一年').click();
    await page.waitForFunction((text) => document.querySelector('.when strong').textContent !== text, now);
    await settled(page);
  }
  await life.first().waitFor();
  ok(await life.first().locator('li').count() >= 3, '遇到一件有取舍的事');
  await shot(page, 'life');
  // 做完这个决定可能当场又遇上一件（比如学会了新招），所以认选项有没有换掉，不数还剩几件。
  const asked = await life.first().innerText();
  await life.first().locator('button[aria-disabled=false]').first().click();
  await page.waitForFunction((text) => [...document.querySelectorAll('section')].every((item) => !item.textContent.includes('按自己的性情去做') || item.querySelector('.roads')?.innerText !== text), asked);
  await button(page, '详细资料').click();
  await page.locator('.marks li').first().waitFor();
  await shot(page, 'life-marks');
  ok(true, '做出选择并记入「走过的岔路」');
  await button(page, '小传').click();
  await page.locator('article.story').waitFor();
  await shot(page, 'story');
  const [drawn] = await Promise.all([page.waitForEvent('download'), button(page, '保存成图片').click()]);
  const picture = readFileSync(await drawn.path());
  if (shots !== null) writeFileSync(join(shots, 'poster.png'), picture);
  ok(picture.subarray(1, 4).toString() === 'PNG' && picture.length > 20_000, '小传保存成图片');
  await page.keyboard.press('Escape');

  step = '特别的合约';
  console.log(step);
  const special = page.locator('.rows li').filter({ hasText: /护送|失去音信|调解|活捉|潜入/ });
  await nav(page, '情报');
  await button(page, '全知').click();
  for (let i = 0; i < 60; i += 1) {
    await nav(page, '合约');
    if (await special.count() > 0) break;
    const now = await when(page);
    await button(page, '过一个月').click();
    await page.waitForFunction((text) => document.querySelector('.when strong').textContent !== text, now);
    await settled(page);
  }
  ok(await special.count() > 0, '由实况引出的合约出现在合约页');
  await shot(page, 'contracts');

  step = '差事';
  console.log(step);
  const errand = page.locator('.rows li').filter({ hasText: '要忙' }).filter({ has: page.locator('button[aria-disabled=false]') });
  for (let i = 0; i < 120; i += 1) {
    await nav(page, '合约');
    if (await errand.count() > 0) break;
    const now = await when(page);
    await button(page, '过一个月').click();
    await page.waitForFunction((text) => document.querySelector('.when strong').textContent !== text, now);
    await settled(page);
  }
  await shot(page, 'errands');
  await errand.first().getByRole('button', { name: '接下' }).click();
  await page.locator('.banner').filter({ hasText: '你正在履行' }).waitFor();
  await nav(page, '近况');
  await page.locator('.now').filter({ hasText: /的.+合约/ }).getByRole('button', { name: /^(开始|动身去)/ }).waitFor();
  await shot(page, 'errand-home');
  ok(true, '接下由内容写成的差事，近况里可以动手');
  await nav(page, '情报');
  await button(page, '角色所知').click();

  step = '求教和接约前的用时与开销';
  console.log(step);
  {
    const { page, context } = await open({ width: 390, height: 844 });
    await newWorld(page, '求教与运货');
    await page.getByLabel('世界规模').selectOption({ index: 0 });
    await button(page, '创建世界').click();
    await button(page, '直接用西尾茜开始').press('Enter');
    await nav(page, '修行');
    const teacher = page.locator('#train li').filter({ hasText: '药师答', has: button(page, '请求授课') });
    ok((await teacher.innerText()).includes('还差 3 钱') && await button(teacher, '请求授课').getAttribute('aria-disabled') === 'true', '正月能看清求教还差多少钱');
    const pass = async (months) => {
      for (let i = 0; i < months; i++) {
        const now = await when(page);
        await button(page, '过一个月').press('Enter');
        await page.waitForFunction((text) => document.querySelector('.when strong').textContent !== text, now);
        await settled(page);
      }
    };
    await pass(3);
    await nav(page, '修行');
    ok((await teacher.innerText()).includes('学 10 个月，开课时付学费 3 钱') && await button(teacher, '请求授课').getAttribute('aria-disabled') === 'false' && await overflow(page) <= 0, '四月能事先看到学费和课时，手机不横向溢出');
    await pass(7);
    await nav(page, '合约');
    const row = page.locator('#contracts li').filter({ hasText: '从磐丘堡运来 6 份材料' });
    ok((await row.innerText()).includes('取货 2 个月，送货 2 个月，路上共 4 个月') && await overflow(page) <= 0, '在发布地接运货合约计入取货和送货两段路程');
    await button(row, '接下').press('Enter');
    await page.locator('#contracts .banner').filter({ hasText: '路上共 4 个月' }).waitFor();
    ok(true, '接约后仍看得到尚未走完的路程');
    await context.close();
  }

  step = '各页面';
  console.log(step);
  for (const name of PAGES) {
    step = `页面${name}`;
    await nav(page, name);
    ok(await page.getByText('这一页显示不出来').count() === 0 && await overflow(page) <= 0, `${name}能显示且不横向溢出`);
    await shot(page, `page-${PAGES.indexOf(name)}`);
  }

  step = '声音';
  console.log(step);
  await page.evaluate(() => {
    window.heard = 0;
    // 录音用缓冲声源，它有独立的 start，合成声还会用振荡器。
    for (const proto of [AudioBufferSourceNode.prototype, OscillatorNode.prototype]) {
      const start = proto.start;
      proto.start = function (...args) { start.apply(this, args); window.heard += 1; };
    }
  });
  await nav(page, '设置');
  ok(await page.locator('details.fold > summary', { hasText: '试听各种声音' }).evaluate((el) => !el.parentElement.open), '声音试听清单默认收起');
  await openFold(page, '试听各种声音');
  await page.getByRole('button', { name: '试听「开战」' }).click();
  await page.waitForFunction(() => window.heard > 0);
  ok(await page.getByLabel('打开声音').isChecked() === false, '声音默认关闭，仍可试听');

  step = '系统页';
  console.log(step);
  ok(await page.locator('main .masthead .scene').count() === 1, '设置页有页头插图');
  ok(await page.locator('main .button.main').count() <= 1, '设置页只有一个主按钮');
  ok(await page.getByText('受控角色去世、剧本完成和模组要求暂停时总会停下').count() === 0, '设置页规则说明默认收起');
  await page.getByRole('button', { name: '何时停下说明' }).click();
  ok(await page.getByText('受控角色去世、剧本完成和模组要求暂停时总会停下').isVisible(), '规则说明收进说明按钮');
  await nav(page, '存档');
  ok(await page.locator('main .masthead .scene').count() === 1, '存档页有页头插图');
  ok(await page.locator('main .button.main').count() <= 1, '存档页只有一个主按钮');
  ok(await page.getByText('清除浏览器数据会一并清掉存档').count() === 0, '存档页规则说明默认收起');
  await page.getByRole('button', { name: '存档说明' }).click();
  ok(await page.getByText('清除浏览器数据会一并清掉存档').isVisible(), '存档规则说明收进说明按钮');
  await nav(page, '近况');
  await homeTab(page, '目标');
  await openFold(page, '东西在哪一页');
  await button(page, '停顿与代为打理').click();
  ok(await page.getByRole('heading', { name: '何时停下' }).isVisible(), '从词汇页跳到设置页的区块');
  await page.waitForFunction(() => window.scrollY > 0);
  ok(true, '跳转后滚到所在的区块');
  await nav(page, '近况');
  await homeTab(page, '目标');
  await openFold(page, '东西在哪一页');
  await button(page, '存档、分支与导出').click();
  ok(await page.locator('#saves').getByRole('heading', { name: '存档', exact: true }).isVisible(), '从词汇页跳到存档页的区块');
  await page.waitForFunction(() => window.scrollY > 0);
  ok(true, '跳到存档页后滚到所在的区块');

  step = '人物与记载页';
  console.log(step);
  for (const name of ['人物', '榜单', '编年史', '风物志']) {
    await nav(page, name);
    ok(await page.locator('main .masthead .scene').count() === 1, `${name}页有页头插图`);
    ok(await page.locator('main .button.main').count() <= 1, `${name}页只有一个主按钮`);
    ok(await overflow(page) <= 0, `${name}页不横向溢出`);
  }
  await nav(page, '人物');
  ok(await page.getByText('这里只列你见过、听说或同在一地的人').count() === 0, '人物页规则说明默认收起');
  await page.getByRole('button', { name: '人物说明' }).click();
  ok(await page.getByText('这里只列你见过、听说或同在一地的人').isVisible(), '人物页规则说明收进说明按钮');
  const personTabs = page.locator('main .section .tabs button');
  ok(await personTabs.count() >= 2, '人物页有分类页签');
  const chosenPersonTab = await personTabs.nth(1).innerText();
  await personTabs.nth(1).click();
  await nav(page, '榜单');
  await nav(page, '人物');
  ok((await page.locator('main .section .tabs button[aria-pressed="true"]').innerText()).startsWith(chosenPersonTab), '记住上次打开的人物分组');
  await page.locator('main .section .tabs button').first().click();
  await nav(page, '榜单');
  ok(await page.getByText('每年结一次榜，前十按名次得赏钱').count() === 0, '榜单页规则说明默认收起');
  await page.getByRole('button', { name: '排行榜说明' }).click();
  ok(await page.getByText('每年结一次榜，前十按名次得赏钱').isVisible(), '榜单页规则说明收进说明按钮');
  ok(await page.getByText('前三名的家族产业进项更多').count() === 0, '势力榜规则说明默认收起');
  await page.getByRole('button', { name: '势力榜说明' }).click();
  ok(await page.getByText('前三名的家族产业进项更多').isVisible(), '势力榜规则说明收进说明按钮');
  await nav(page, '编年史');
  ok(await page.getByText('只记着你经历的事和传遍各地的大事').count() === 0, '编年史规则说明默认收起');
  await page.getByRole('button', { name: '编年史说明' }).click();
  ok(await page.getByText('只记着你经历的事和传遍各地的大事').isVisible(), '编年史规则说明收进说明按钮');
  await nav(page, '风物志');
  await page.locator('main .section .tabs button').first().waitFor();
  ok(await page.getByText('人人都听说过的，这里都有').count() === 0, '风物志规则说明默认收起');
  await page.getByRole('button', { name: '风物志说明' }).click();
  ok(await page.getByText('人人都听说过的，这里都有').isVisible(), '风物志规则说明收进说明按钮');
  const loreTabs = page.locator('main .section .tabs button');
  ok(await loreTabs.count() >= 2, '风物志有类别页签');
  const chosenLoreTab = await loreTabs.nth(1).innerText();
  await loreTabs.nth(1).click();
  await nav(page, '编年史');
  await nav(page, '风物志');
  await page.locator('main .section .tabs button').first().waitFor();
  ok((await page.locator('main .section .tabs button[aria-pressed="true"]').innerText()).startsWith(chosenLoreTab), '记住上次打开的风物志类别');
  await nav(page, '地图');
  await page.locator('.map .province').first().press('Enter');
  const loreLink = page.locator('main button[aria-label^="翻看风物志里的"]');
  await loreLink.waitFor();
  await loreLink.click();
  await page.locator('main details.lore[open]').first().waitFor();
  ok(await page.locator('main details.lore[open]').count() === 1, '从地图翻看风物志会展开对应条目');
  ok((await page.locator('main .section .tabs button[aria-pressed="true"]').innerText()).startsWith('地理'), '从别处翻看风物志会切到条目所在的组');
  await nav(page, '近况');
  await homeTab(page, '目标');
  await openFold(page, '东西在哪一页');
  await button(page, '排行榜').click();
  ok(await page.locator('#board').getByRole('heading', { name: '排行榜', exact: true }).isVisible(), '从词汇页跳到榜单页的区块');
  await page.waitForFunction(() => window.scrollY > 0);
  ok(true, '跳到榜单页后滚到所在的区块');

  step = '世界页';
  console.log(step);
  for (const name of ['地图', '天下', '秘境', '情报']) {
    await nav(page, name);
    ok(await page.locator('main .masthead .scene').count() === 1, `${name}页有页头插图`);
    ok(await page.locator('main .button.main').count() <= 1, `${name}页只有一个主按钮`);
    ok(await overflow(page) <= 0, `${name}页不横向溢出`);
  }
  await nav(page, '天下');
  ok((await page.locator('main .group-tabs button[aria-pressed="true"]').innerText()).startsWith('诸国'), '天下页默认在诸国组');
  ok(await page.getByText('国库与税率只在本国或全知视角看得见').count() === 0, '诸国规则说明默认收起');
  await page.getByRole('button', { name: '诸国说明' }).click();
  ok(await page.getByText('国库与税率只在本国或全知视角看得见').isVisible(), '诸国规则说明收进说明按钮');
  const worldTabs = page.locator('main .group-tabs button');
  ok(await worldTabs.count() === 4, '天下页有四个分组页签');
  const chosenWorldGroup = await worldTabs.nth(2).innerText();
  await worldTabs.nth(2).click();
  ok(await page.getByRole('heading', { name: '地下组织与黑市' }).isVisible(), '天下组织组列着地下组织');
  await nav(page, '地图');
  await nav(page, '天下');
  ok((await page.locator('main .group-tabs button[aria-pressed="true"]').innerText()).startsWith(chosenWorldGroup), '记住上次打开的天下分组');
  await page.locator('main .group-tabs button').first().click();
  await nav(page, '秘境');
  ok((await page.locator('main .group-tabs button[aria-pressed="true"]').innerText()).startsWith('异力与契约'), '秘境页默认在异力与契约组');
  const mysteryTabs = page.locator('main .group-tabs button');
  ok(await mysteryTabs.count() >= 3, '秘境页有分组页签');
  await page.locator('main .group-tabs').getByRole('button', { name: /^遗迹与异兽/ }).click();
  ok(await page.locator('#ruins').getByRole('heading', { name: '遗迹', exact: true }).isVisible(), '秘境探索组列着遗迹');
  ok(await page.getByText('先打开封印，才能取出封存之物').count() === 0, '遗迹规则说明默认收起');
  await page.getByRole('button', { name: '遗迹说明' }).click();
  ok(await page.getByText('先打开封印，才能取出封存之物').isVisible(), '遗迹规则说明收进说明按钮');
  await nav(page, '天下');
  await nav(page, '秘境');
  ok((await page.locator('main .group-tabs button[aria-pressed="true"]').innerText()).startsWith('遗迹与异兽'), '记住上次打开的秘境分组');
  await nav(page, '情报');
  ok((await page.locator('main .group-tabs button[aria-pressed="true"]').innerText()).startsWith('所知'), '情报页默认在所知组');
  ok(await page.getByText('「角色所知」只显示你看见或听说的事').count() === 0, '视角规则说明默认收起');
  await page.getByRole('button', { name: '视角说明' }).click();
  ok(await page.getByText('「角色所知」只显示你看见或听说的事').isVisible(), '视角规则说明收进说明按钮');
  await page.locator('main .group-tabs').getByRole('button', { name: /^谍报/ }).click();
  ok(await page.locator('#infiltrate').getByRole('heading', { name: '潜入', exact: true }).isVisible(), '情报谍报组列着潜入');
  await nav(page, '近况');
  await homeTab(page, '目标');
  await openFold(page, '东西在哪一页');
  await button(page, '借贷').click();
  ok((await page.locator('main .group-tabs button[aria-pressed="true"]').innerText()).startsWith('借贷'), '从词汇页跳到借贷会切到借贷组');
  ok(await page.locator('#loans').getByRole('heading', { name: '借贷', exact: true }).isVisible(), '从词汇页跳到天下页的借贷区块');
  await page.waitForFunction(() => window.scrollY > 0);
  ok(true, '跳到借贷后滚到所在的区块');
  await nav(page, '近况');
  await homeTab(page, '目标');
  await openFold(page, '东西在哪一页');
  await button(page, '机构与知识').click();
  ok((await page.locator('main .group-tabs button[aria-pressed="true"]').innerText()).startsWith('学问'), '从词汇页跳到学问会切到学问组');
  ok(await page.locator('#institutions').getByRole('heading', { name: '机构', exact: true }).isVisible(), '从词汇页跳到天下页的机构区块');
  await nav(page, '情报');
  await page.locator('main .group-tabs').getByRole('button', { name: /^所知/ }).click();

  step = '尾兽跳转';
  console.log(step);
  {
    const { context, page } = await open({ width: 1360, height: 900 });
    await newWorld(page, '尾兽跳转');
    await button(page, '创建世界').click();
    await page.locator('.start').waitFor();
    await page.getByRole('button', { name: /^直接用/ }).click();
    await page.locator('.shell').waitFor();
    await nav(page, '存档');
    const [download] = await Promise.all([page.waitForEvent('download'), button(page, '导出世界文件').click()]);
    const file = join(tmpdir(), `smoke-beast-${process.pid}.shinobi`);
    await download.saveAs(file);
    const save = JSON.parse(gunzipSync(readFileSync(file)).toString());
    const { world } = save;
    const loose = world.beasts.find((item) => item.host === null);
    if (loose === undefined) throw new Error('新世界没有野外的尾兽');
    loose.province = world.people[world.player.id].loc;
    save.hash = createHash('sha256').update(canonical(world)).digest('hex');
    writeFileSync(file, gzipSync(JSON.stringify(save)));
    await button(page, '回到主菜单').click();
    await page.locator('input[type=file]').setInputFiles(file);
    await page.getByText('世界已导入').waitFor();
    await nav(page, '天下');
    ok((await page.locator('main .group-tabs button[aria-pressed="true"]').innerText()).startsWith('诸国'), '天下页先在诸国组');
    await nav(page, '近况');
    await button(page, '去天下页看看').click();
    ok((await page.locator('main .group-tabs button[aria-pressed="true"]').innerText()).startsWith('组织'), '近况的尾兽提示会切到组织组');
    await page.locator('#beasts').getByRole('heading', { name: '尾兽', exact: true }).waitFor();
    ok(true, '近况的尾兽提示跳到天下页的尾兽区块');
    await page.waitForFunction(() => window.scrollY > 0);
    ok(true, '跳到尾兽后滚到所在的区块');
    await context.close();
  }

  step = '分组与页签';
  console.log(step);
  await nav(page, '修行');
  ok((await page.locator('main .group-tabs button[aria-pressed="true"]').innerText()).startsWith('修炼'), '修行页默认在修炼组');
  await groupTab(page, '招式');
  ok(await page.getByRole('heading', { name: '技法' }).isVisible(), '切到招式组');
  await nav(page, '项目');
  await nav(page, '修行');
  ok((await page.locator('main .group-tabs button[aria-pressed="true"]').innerText()).startsWith('招式'), '记住上次打开的组');
  await groupTab(page, '修炼');
  await nav(page, '近况');
  await homeTab(page, '目标');
  await openFold(page, '东西在哪一页');
  await button(page, '修习与招式').click();
  ok((await page.locator('main .group-tabs button[aria-pressed="true"]').innerText()).startsWith('招式'), '从词汇页跳到招式会切到所在的组');

  step = '当面转告';
  console.log(step);
  {
    const { page, context } = await open({ width: 1360, height: 900 });
    await page.getByText('还没有世界').waitFor();
    await newWorld(page, '转告世界');
    await button(page, '创建世界').click();
    await page.locator('.start').waitFor();
    await page.getByRole('button', { name: /^直接用/ }).click();
    await page.locator('.shell').waitFor();
    await nav(page, '存档');
    const [download] = await Promise.all([page.waitForEvent('download'), button(page, '导出世界文件').click()]);
    const file = join(tmpdir(), `smoke-relay-${process.pid}.shinobi`);
    await download.saveAs(file);
    const save = JSON.parse(gunzipSync(readFileSync(file)).toString());
    const base = save.world;
    const meId = base.player.id;
    const baseMe = base.people[meId];
    const places = base.provinces.filter((id) => id !== baseMe.loc);
    if (places.length < 2) throw new Error('世界省份不足以摆出转告局面');
    const [believed, actual] = places;
    const living = base.people.filter((person) => person.id !== meId && person.died === null);
    const healer = living.find((person) => base.month - person.born >= 216) ?? living[0];
    const recipient = living.find((person) => person.id !== healer.id && base.month - person.born >= 216) ?? living.find((person) => person.id !== healer.id);
    const weakHealer = living.find((person) => person.id !== healer.id && person.id !== recipient.id);
    if (healer === undefined || recipient === undefined || weakHealer === undefined) throw new Error('人物不足以摆出转告局面');
    const world = structuredClone(base);
    const me = world.people[meId];
    const target = world.people[recipient.id];
    const doctor = world.people[healer.id];
    for (const person of world.people) if (person.died === null && person.id !== meId && person.id !== recipient.id && person.loc === me.loc) person.loc = actual;
    doctor.loc = actual;
    doctor.died = null;
    me.loc = baseMe.loc;
    me.died = null;
    me.captive = null;
    me.activity = null;
    delete me.seekPlan;
    delete me.relayReceipts;
    target.loc = baseMe.loc;
    target.died = null;
    target.captive = null;
    target.activity = null;
    target.beliefs = [];
    delete target.seekPlan;
    delete target.relayReceipts;
    me.beliefs = [
      { topic: 'location', subject: String(healer.id), value: believed, confidence: 10000, source: 'witness', learned: world.month },
      { topic: 'location', subject: String(weakHealer.id), value: actual, confidence: 1000, source: recipient.id, learned: world.month - 1 },
      { topic: 'alive', subject: String(healer.id), value: 'yes', confidence: 10000, source: 'witness', learned: world.month },
    ];
    const reset = (next) => writeFileSync(file, gzipSync(JSON.stringify({ ...save, world: next, hash: createHash('sha256').update(canonical(next)).digest('hex') })));
    reset(world);
    await button(page, '回到主菜单').click();
    await page.locator('input[type=file]').setInputFiles(file);
    await page.getByText('世界已导入').waitFor();
    await page.locator('.shell').waitFor();
    await nav(page, '情报');
    const panel = page.locator('#relay');
    ok(await panel.getByRole('heading', { name: '当面转告', exact: true }).isVisible(), '情报所知组列着当面转告');
    const row = panel.locator('.rows > li').first();
    ok(await panel.locator('.rows > li').count() === 1, '只列自己已知且能转告的一条位置消息');
    const rowText = await row.innerText();
    ok(rowText.includes(healer.name) && !rowText.includes(weakHealer.name) && !rowText.includes('%'), '转告区只写记下的去向，不列弱消息或原信度');
    const select = row.getByRole('combobox');
    ok(await select.locator('option').count() >= 1 && await select.getByRole('option', { name: recipient.name, exact: true }).count() === 1, '只把同地在场的人列为转告对象');
    await select.selectOption({ label: recipient.name });
    await button(row, '转告').click();
    await page.locator('.notices').filter({ hasText: '告诉了' }).waitFor();
    await shot(page, 'relay-delivered');
    await button(page.locator('.notices'), '知道了').click();
    await row.getByText('已经转述给对方了').waitFor();
    ok(await button(row, '转告').getAttribute('aria-disabled') === 'true', '同月重发在界面上给出可公开的拒绝原因');
    await shot(page, 'relay-refused');
    await context.close();

    const mobile = await open({ width: 390, height: 844 });
    await mobile.page.locator('input[type=file]').setInputFiles(file);
    await mobile.page.getByText('世界已导入').waitFor();
    await mobile.page.locator('.shell').waitFor();
    await nav(mobile.page, '情报');
    const phonePanel = mobile.page.locator('#relay');
    ok(await overflow(mobile.page) <= 0 && await phonePanel.locator('.rows > li').count() === 1, '手机上当面转告一栏不横向溢出');
    const phoneRow = phonePanel.locator('.rows > li').first();
    await phoneRow.getByRole('combobox').selectOption({ label: recipient.name });
    await phoneRow.getByRole('combobox').focus();
    await button(phoneRow, '转告').focus();
    await button(phoneRow, '转告').press('Enter');
    await mobile.page.locator('.notices').filter({ hasText: '告诉了' }).waitFor();
    await shot(mobile.page, 'relay-phone');
    ok(await overflow(mobile.page) <= 0, '手机键盘完成转告后不横向溢出');
    await mobile.context.close();
  }

  step = '决策观察';
  console.log(step);
  {
    // 页签就是当前页时不再点它，避免决定面板初次读取重绘与点击抢同一次布局。
    const goIntel = async (target) => {
      await target.locator('.rail').getByRole('button', { name: '世界', exact: true }).click();
      const tab = pageTabs(target).getByRole('button', { name: /^情报/ });
      await tab.waitFor();
      if (await tab.getAttribute('aria-pressed') !== 'true') await tab.click();
    };
    // 等月份真的翻过去再离开近况：忙条要 200 毫秒后才渲染，settled 可能立刻返回，
    // 此时切去情报页会在推进完成回到近况时被压掉，决策观察面板随之消失。
    const advanceOneMonth = async (target) => {
      const before = await when(target);
      await button(target, '过一个月').click();
      await target.waitForFunction((text) => document.querySelector('.when strong')?.textContent !== text, before);
      await settled(target);
    };
    const { page, context } = await open({ width: 1360, height: 900 });
    await page.getByText('还没有世界').waitFor();
    await newWorld(page, '诊断世界');
    await button(page, '创建世界').click();
    await page.locator('.start').waitFor();
    await page.getByRole('button', { name: /^直接用/ }).click();
    await page.locator('.shell').waitFor();
    await goIntel(page);
    ok(await page.locator('main .group-tabs button').count() === 2 && await page.locator('main .group-tabs').getByRole('button', { name: /^诊断/ }).count() === 0, '开发开关默认关闭，情报页没有诊断分组');
    ok(await page.getByText('未记录').count() === 0, '默认关闭时情报页不带观察记录');
    await page.locator('#view').getByRole('button', { name: '全知', exact: true }).click();
    ok(await page.locator('main .group-tabs button').count() === 2 && await page.locator('main .group-tabs').getByRole('button', { name: /^诊断/ }).count() === 0, '切到全知视角也不是开发授权，仍没有诊断分组');
    await page.locator('#view').getByRole('button', { name: '角色所知', exact: true }).click();
    await nav(page, '存档');
    const [download] = await Promise.all([page.waitForEvent('download'), button(page, '导出世界文件').click()]);
    const file = join(tmpdir(), `smoke-decision-${process.pid}.shinobi`);
    await download.saveAs(file);
    const save = JSON.parse(gunzipSync(readFileSync(file)).toString());
    const base = save.world;
    const meId = base.player.id;
    const baseMe = base.people[meId];
    const places = base.provinces.filter((id) => id !== baseMe.loc);
    if (places.length < 2) throw new Error('世界省份不足以摆出决策观察局面');
    const [believed, actual] = places;
    const adults = base.people.filter((person) => person.id !== meId && person.died === null && base.month - person.born >= 216);
    const doctorBase = adults[0];
    const witnessBase = adults.find((person) => person.id !== doctorBase.id) ?? doctorBase;
    if (doctorBase === undefined) throw new Error('没有合适医师摆出决策观察局面');
    const world = structuredClone(base);
    const me = world.people[meId];
    const doctor = world.people[doctorBase.id];
    const witness = world.people[witnessBase.id];
    for (const person of world.people) {
      if (person.loc === me.loc) person.careers = person.careers.filter((job) => job.career !== 'healer');
    }
    me.loc = baseMe.loc;
    me.died = null;
    me.captive = null;
    me.activity = null;
    delete me.seekPlan;
    delete me.relayReceipts;
    me.conditions = [];
    me.injuries = [{ area: 'arm', level: 3, months: 6 }];
    me.vitality = 1000;
    me.energy = 1000;
    me.temper.caution = 10000;
    me.skills.taijutsu = 350;
    me.beliefs = [{ topic: 'location', subject: String(doctor.id), value: believed, confidence: 6000, source: witness.id, learned: world.month - 1 }];
    world.player.assist = { ...world.player.assist, enabled: true, seekTreatment: true, allowTravel: true, restBelow: 0, focus: null };
    doctor.loc = actual;
    doctor.died = null;
    doctor.captive = null;
    doctor.activity = null;
    doctor.careers = [{ career: 'healer', rank: 1, since: world.month, issuer: world.settlements[0].id }];
    const reset = (next) => writeFileSync(file, gzipSync(JSON.stringify({ ...save, world: next, hash: createHash('sha256').update(canonical(next)).digest('hex') })));
    reset(world);
    await button(page, '回到主菜单').click();
    await page.locator('input[type=file]').setInputFiles(file);
    await page.getByText('世界已导入').waitFor();
    await page.locator('.shell').waitFor();
    await nav(page, '设置');
    await page.getByRole('checkbox', { name: /开启决策观察/ }).check();
    await goIntel(page);
    ok(await page.locator('main .group-tabs').getByRole('button', { name: /^诊断/ }).count() === 1, '打开开发开关后情报页多出诊断分组');
    await groupTab(page, '诊断');
    const panel = page.locator('#decisions');
    ok(await panel.getByRole('heading', { name: '决策观察', exact: true }).isVisible(), '诊断分组列着决策观察');
    const living = world.people.filter((person) => person.died === null);
    const personIndex = 1 + living.findIndex((person) => person.id === meId);
    await panel.locator('select').first().selectOption({ index: personIndex });
    await panel.getByText('未记录').waitFor();
    ok(await panel.getByText('未记录').isVisible(), '还没推进时明确显示未记录');
    await nav(page, '近况');
    await advanceOneMonth(page);
    await goIntel(page);
    await panel.getByText('实际选择').waitFor();
    const facts = await panel.locator('dl.facts').innerText();
    ok(facts.includes('选人与时点') && facts.includes('寻医') && facts.includes('下次复查') && facts.includes('实际选择') && !(await panel.innerText()).includes('未记录'), '推进后显示实际选择、计划与下次复查');
    await openFold(page, '决定详情');
    const detail = await panel.innerText();
    ok(detail.includes('行动排名') && detail.includes('本次采纳') && detail.includes('分数') && detail.includes('改道依据') && detail.includes('可信度 6000') && detail.includes('本次首选'), '决定详情列出行动排名、受阻与线索依据');
    await shot(page, 'decision-desktop');
    const beforeReads = await panel.innerText();
    for (let i = 0; i < 10; i += 1) {
      await button(panel, '重新读取').click();
      await page.waitForTimeout(10);
    }
    ok(await panel.innerText() === beforeReads, '连续读取十次决定记录内容不变');
    await button(panel, '清除记录').click();
    await panel.getByText('未记录').waitFor();
    ok(await panel.getByText('未记录').isVisible(), '清除后回到未记录');
    await nav(page, '设置');
    await page.getByRole('checkbox', { name: /开启决策观察/ }).uncheck();
    await goIntel(page);
    ok(await page.locator('main .group-tabs').getByRole('button', { name: /^诊断/ }).count() === 0 && await page.locator('#decisions').count() === 0, '关闭开发开关后情报页不再有诊断分组');
    ok((await page.locator('main .group-tabs button[aria-pressed="true"]').innerText()).startsWith('所知'), '关闭诊断后回到普通所知分组');
    await nav(page, '设置');
    await page.getByRole('checkbox', { name: /开启决策观察/ }).check();
    await goIntel(page);
    await groupTab(page, '诊断');
    await panel.getByText('未记录').waitFor();
    ok(await panel.getByText('未记录').isVisible(), '重新打开调试不保留上次关闭前的记录');
    await context.close();

    const mobile = await open({ width: 390, height: 844 });
    await mobile.page.locator('input[type=file]').setInputFiles(file);
    await mobile.page.getByText('世界已导入').waitFor();
    await mobile.page.locator('.shell').waitFor();
    await nav(mobile.page, '设置');
    await mobile.page.getByRole('checkbox', { name: /开启决策观察/ }).check();
    await goIntel(mobile.page);
    await groupTab(mobile.page, '诊断');
    const phonePanel = mobile.page.locator('#decisions');
    await phonePanel.locator('select').first().selectOption({ index: personIndex });
    await phonePanel.getByText('未记录').waitFor();
    await nav(mobile.page, '近况');
    await advanceOneMonth(mobile.page);
    await goIntel(mobile.page);
    await phonePanel.getByText('实际选择').waitFor();
    const summary = phonePanel.locator('details.fold summary', { hasText: '决定详情' });
    await summary.focus();
    await summary.press('Enter');
    await phonePanel.getByText('行动排名').waitFor();
    ok(await overflow(mobile.page) <= 0, '手机上决策观察与展开详情不横向溢出');
    await shot(mobile.page, 'decision-phone');
    await summary.press('Enter');
    ok(await mobile.page.getByText('行动排名').count() === 0, '手机上可用键盘收起决定详情');
    await mobile.context.close();
  }

  step = '赶路途中的村落见闻';
  console.log(step);
  {
    const { page, context } = await open({ width: 390, height: 844 });
    await newWorld(page, '途经渡津');
    await page.getByRole('textbox', { name: '种子' }).fill('map-1');
    await page.getByLabel('世界规模').selectOption({ index: 0 });
    await button(page, '创建世界').click();
    await button(page, '直接用川濑秋水开始').press('Enter');
    await nav(page, '地图');
    const map = page.locator('svg.map');
    await button(map, '苇桥').press('Enter');
    await page.getByText(/途经渡津/).waitFor();
    await page.getByRole('button', { name: /^动身前往/ }).press('Enter');
    await nav(page, '近况');
    await button(page, '停下').waitFor();
    await button(page, '过一个月').press('Enter');
    await page.locator('.when strong').filter({ hasText: '1 年 2 月' }).waitFor();
    await settled(page);
    const village = async () => {
      await nav(page, '地图');
      await map.getByRole('button', { name: /^渡津/ }).press('Enter');
      return page.locator('main section').filter({ has: page.getByRole('heading', { name: '渡津', exact: true }) }).innerText();
    };
    const hidden = await village();
    ok(hidden.includes('你不清楚那里的近况') && !/在此地的人|行情|人口|争取主事|川濑海/.test(hidden), '途经渡津时看不到当地居民、行情和主事');
    ok((await page.locator('main .caption').innerText()).includes('前往苇桥还需 1 个月') && await map.locator('.route.on').count() === 1 && await overflow(page) <= 0, '途中能辨认剩余路段与时间，手机不横向溢出');
    await shot(page, 'map-passing');
    const remaining = await map.locator('.route.on title').textContent();
    await button(map, '苇桥').press('Enter');
    ok(await page.getByRole('button', { name: /^动身前往/ }).count() === 0, '途中查看目的地不再显示重新出发的用时');
    await button(map, '砺石谷').press('Enter');
    ok(await map.locator('.route.on title').textContent() === remaining, '途中查看别处仍标出正在走的路');
    await nav(page, '情报');
    await button(page, '全知').press('Enter');
    const all = await village();
    ok(all.includes('在此地的人') && all.includes('行情') && !all.includes('争取主事'), '全知可以看当地实况，仍须到场才能自荐');
    await nav(page, '情报');
    await button(page, '角色所知').press('Enter');
    ok(await village() === hidden, '恢复普通视角后没有留下全知消息');
    await nav(page, '近况');
    await button(page, '停下').press('Enter');
    await button(page, '确定').press('Enter');
    await button(page, '确定').waitFor({ state: 'detached' });
    const stopped = await village();
    ok(stopped.includes('在此地的人') && stopped.includes('行情') && stopped.includes('争取主事'), '实际停留后能查看当地情况和争取主事');
    await context.close();
  }

  step = '角色所知里的过路人';
  console.log(step);
  {
    const { page, context } = await open({ width: 390, height: 844 });
    await newWorld(page, '过路人');
    await page.getByRole('textbox', { name: '种子' }).fill('after-2');
    await page.getByLabel('世界规模').selectOption({ index: 0 });
    await page.getByLabel('从何时开始').selectOption({ label: '五年之后' });
    await button(page, '创建世界').click();
    await page.locator('.start').waitFor({ timeout: 60_000 });
    await button(page, '直接用佐仓信开始').press('Enter');
    await nav(page, '人物');
    const people = page.locator('#people');
    const sheet = page.locator('dialog[open]');
    const close = async () => { await page.keyboard.press('Escape'); await sheet.waitFor({ state: 'detached' }); };
    // 佐仓直二月途经苇桥，三个月里主角都只有同一条旧闻。
    for (const month of [1, 2, 3]) {
      if (month > 1) {
        await button(page, '过一个月').press('Enter');
        await page.locator('.when strong').filter({ hasText: `6 年 ${month} 月` }).waitFor();
        await settled(page);
        await nav(page, '人物');
      }
      await button(people, '有所耳闻').press('Enter');
      await button(people, '佐仓直').press('Enter');
      await sheet.getByText(/据说在苇桥/).waitFor();
      ok(await button(sheet, '一起消磨时间').count() === 0 && await sheet.locator('.talk').count() === 0 && (await sheet.innerText()).includes('佐仓信拉着佐仓直'), `${month} 月能看旧闻和共同经历，没有当面互动`);
      if (month === 2) {
        ok(await sheet.getByText('预计寿命').count() === 0, '远方人物的伤病不会从寿命折损中泄露');
        await button(sheet, '看共同经历').press('Enter');
        const history = sheet.getByRole('group', { name: '生平记录' });
        await history.getByText(/佐仓信拉着佐仓直/).waitFor();
        ok(await history.evaluate((el) => el === document.activeElement) && await button(history, '共同经历').getAttribute('aria-pressed') === 'true', '从关系跳到共同经历，键盘焦点跟随');
        await button(history, '所知往事').press('Enter');
        ok(await button(history, '所知往事').getAttribute('aria-pressed') === 'true' && await sheet.evaluate((el) => el.scrollWidth <= el.clientWidth) && await overflow(page) <= 0, '可切回所知往事，手机档案不横向溢出');
        await shot(page, 'heard-history');
      }
      await close();
      if (month === 2) {
        await button(people, '同在此地').press('Enter');
        await button(people, '浅井晴').press('Enter');
        await sheet.waitFor();
        ok(await button(sheet, '一起消磨时间').getAttribute('aria-disabled') === 'false' && await sheet.getByText('预计寿命').isVisible(), '同在一地的人仍可相处');
        await close();
      }
    }
    await context.close();
  }

  step = '切换视角';
  console.log(step);
  await nav(page, '情报');
  await button(page, '全知').click();
  for (const name of ['近况', '地图', '人物', '家族', '天下', '榜单', '秘境', '情报', '编年史']) {
    step = `全知${name}`;
    await nav(page, name);
    if (name === '人物') {
      const people = page.locator('#people');
      await button(people, '所有在世者').press('Enter');
      const next = button(people, '下一页');
      const previous = button(people, '上一页');
      const rows = people.locator('tbody tr');
      ok(await rows.count() === 100 && await previous.isDisabled(), '人物名单首页显示一百人');
      await next.press('Enter');
      await next.press('Enter');
      const subject = rows.first().locator('.person');
      const personName = await subject.innerText();
      ok((await people.innerText()).includes('第 201 至') && await next.isDisabled(), '能翻到第二百零一人，末页停止翻页');
      await subject.press('Enter');
      await page.locator('dialog[open]').waitFor();
      await page.keyboard.press('Escape');
      await page.locator('dialog[open]').waitFor({ state: 'detached' });
      ok((await people.innerText()).includes('第 201 至') && await subject.innerText() === personName, '关闭人物详情保留页码与人物');
      await previous.press('Enter');
      ok((await people.innerText()).includes('第 101 至'), '键盘可以返回上一页');
      const field = people.getByLabel('按姓名查找');
      await field.fill(personName);
      ok(await subject.innerText() === personName && await next.count() === 0, '姓名筛选覆盖全部页');
      await field.fill('');
      ok(await previous.isDisabled(), '清空姓名回到第一页');
      await next.press('Enter');
      await button(people, '同在此地').press('Enter');
      await button(people, '所有在世者').press('Enter');
      ok(await previous.isDisabled(), '切换人物分组后从第一页开始');
      await button(people, '同在此地').press('Enter');
    }
    if (await page.getByText('这一页显示不出来').count() > 0) throw new Error(`${name}在全知视角下出错`);
  }
  await page.locator('main .person').first().click();
  await page.locator('dialog[open]').waitFor();
  ok(await page.locator('dialog[open]').getByRole('img', { name: /的(木偶像|画像)/ }).count() > 0, '人物有自己的样子');
  await shot(page, 'person');
  await page.keyboard.press('Escape');
  await page.locator('dialog[open]').waitFor({ state: 'detached' });
  ok(true, '人物详情可用 Esc 关闭');

  step = '存档';
  console.log(step);
  await nav(page, '存档');
  await button(page, '保存快照').click();
  await page.getByText('快照已保存').waitFor();
  await button(page, '修改分支名').click();
  await page.getByLabel('新的分支名').fill('北方/山路');
  await button(page, '保存名称').click();
  await page.locator('#branches').getByText('北方/山路', { exact: true }).waitFor();
  const [download] = await Promise.all([page.waitForEvent('download'), button(page, '导出世界文件').click()]);
  const file = join(tmpdir(), `smoke-${process.pid}.shinobi`);
  ok(/-北方-山路-\d+\.shinobi$/u.test(download.suggestedFilename()), '导出文件名带分支名，并替换路径分隔符');
  await download.saveAs(file);
  ok(readFileSync(file).length > 1000, '导出世界文件');
  await button(page, '从现在另开分支').click();
  await page.getByText('已建立并打开分支').waitFor();
  ok(true, '另开分支');
  await button(page, '修改分支名').click();
  await page.getByLabel('新的分支名').fill('  远行  ');
  await page.keyboard.press('Enter');
  await page.locator('#branches').getByText('远行', { exact: true }).waitFor();
  const saved = await when(page);
  await button(page, '过一年').click();
  await page.waitForFunction((text) => document.querySelector('.when strong').textContent !== text, saved);
  await settled(page);
  await page.reload();
  await button(page, '打开').nth(1).waitFor();
  ok(await button(page, '打开').count() === 2, '刷新后两条分支都在');
  const savedBranches = page.locator('li').filter({ has: button(page, '打开') });
  ok(await savedBranches.filter({ hasText: '远行' }).count() === 1 && await savedBranches.filter({ hasText: '北方/山路' }).count() === 1, '推进并刷新后仅当前分支改名');
  await page.locator('input[type=file]').setInputFiles(file);
  await page.getByText('世界已导入').waitFor();
  ok((await when(page)) === saved, '导入的世界停在导出那一刻');
  await nav(page, '存档');
  await page.locator('#branches').getByText('北方/山路', { exact: true }).waitFor();
  ok(await page.locator('#branches li').count() === 1 && await page.locator('#snapshots li').count() === 0, '导回后保留分支原名，不复制快照');
  await button(page, '回到主菜单').click();

  step = '主菜单查找存档';
  const searchWorld = page.getByRole('searchbox', { name: '查找世界、分支或主角' });
  await button(page, '打开').nth(2).waitFor();
  const resumeBefore = await page.locator('.resume-world').innerText();
  await searchWorld.fill('  远行  ');
  await page.getByText('找到 1 个世界，列出各自的全部分支。').waitFor();
  ok(await button(page, '打开').count() === 2 && await savedBranches.filter({ hasText: '北方/山路' }).count() === 1, '按分支名找到原世界，保留同一世界的其他分支');
  await button(page, '删除').click();
  await page.getByText(/全部 2 条分支（北方\/山路、远行）/).waitFor();
  await button(page, '算了').click();
  await searchWorld.fill('从未创建过的世界');
  await page.getByText(/没找到相符的世界/).waitFor();
  ok(await button(page, '打开').count() === 0 && await page.locator('.resume-world').innerText() === resumeBefore, '搜索无结果仍保留最近保存入口');
  await button(page, '清空搜索').press('Enter');
  ok(await button(page, '打开').count() === 3 && await searchWorld.evaluate((input) => input === document.activeElement), '键盘清空搜索后显示全部存档并归还焦点');

  step = '存档点回退';
  console.log(step);
  {
    const { context, page } = await open({ width: 390, height: 844 });
    await newWorld(page, '回退世界');
    await button(page, '创建世界').click();
    await page.getByRole('button', { name: /^直接用/ }).click();
    await nav(page, '存档');
    const snapshot = async (name) => {
      await page.getByLabel('给新的快照或分支起名').fill(name);
      await button(page, '保存快照').click();
      await page.locator('#snapshots').getByText(name, { exact: true }).waitFor();
    };
    const rename = button(page, '修改分支名');
    await rename.click();
    const field = page.getByLabel('新的分支名');
    ok(await field.inputValue() === '主线' && await field.evaluate((input) => input === document.activeElement), '改名时聚焦并带入当前名称');
    await field.fill('   ');
    ok(await button(page, '保存名称').isDisabled(), '不能保存空白分支名');
    await field.fill('走'.repeat(40));
    ok(await overflow(page) <= 0, '手机编辑长分支名不横溢');
    await page.keyboard.press('Escape');
    ok(await rename.evaluate((node) => node === document.activeElement) && await page.locator('#branches strong').innerText() === '主线', '取消改名保留原名并归还焦点');
    await snapshot('出发前');
    await button(page, '过一个月').click();
    await page.locator('.when strong').filter({ hasText: '1 年 2 月' }).waitFor();
    await nav(page, '存档');
    await snapshot('抵达后');
    const first = page.locator('#snapshots li').filter({ hasText: '出发前' });
    await button(first, '回到此刻').click();
    await first.getByText('回到快照「出发前」（1 年 1 月）？将抹去之后的历史和 1 个存档点。').waitFor();
    const rewindGroup = first.getByRole('group', { name: '确认', exact: true });
    ok(await rewindGroup.count() === 1 && (await rewindGroup.innerText()).replace(/\s+/g, ' ').includes('回到快照「出发前」（1 年 1 月）？将抹去之后的历史和 1 个存档点。')
      && await rewindGroup.getByRole('button', { name: '确定', exact: true }).count() === 1
      && await rewindGroup.getByRole('button', { name: '算了', exact: true }).count() === 1
      && await page.locator('dialog[open]').count() === 0,
      'M10-11 回退快照为行内确认组（非模态）：group 名「确认」，写明目标快照与将抹去的历史，含确定和算了');
    await snapshot('又一份');
    ok(await button(first, '确定').count() === 0, '新增受影响的快照后旧回退确认失效');
    await button(first, '回到此刻').click();
    ok(await first.getByText(/之后的历史和 2 个存档点/).isVisible() && await overflow(page) <= 0, '回退确认列明目标和将删除的存档点数量，手机不溢出');
    const rewindAgain = first.getByRole('group', { name: '确认', exact: true });
    ok(await rewindAgain.count() === 1 && (await rewindAgain.innerText()).replace(/\s+/g, ' ').includes('回到快照「出发前」（1 年 1 月）？将抹去之后的历史和 2 个存档点。')
      && await rewindAgain.getByRole('button', { name: '确定', exact: true }).count() === 1
      && await rewindAgain.getByRole('button', { name: '算了', exact: true }).count() === 1
      && await page.locator('dialog[open]').count() === 0,
      'M10-11 新增快照后重开回退仍为行内确认组：问题更新为 2 个存档点，含确定和算了且不是模态');
    await button(first, '确定').press('Enter');
    await page.locator('.when strong').filter({ hasText: '1 年 1 月' }).waitFor();
    await page.locator('#snapshots').getByText('抵达后', { exact: true }).waitFor({ state: 'detached' });
    ok(await page.locator('#snapshots li').count() === 1 && await first.isVisible(), '回退后保留目标快照，清除后来的快照');
    await button(first, '删除').click();
    await first.getByText('删除快照「出发前」（1 年 1 月）？').waitFor();
    const deleteSnap = first.getByRole('group', { name: '确认', exact: true });
    ok(await deleteSnap.count() === 1 && (await deleteSnap.innerText()).replace(/\s+/g, ' ').includes('删除快照「出发前」（1 年 1 月）？')
      && await deleteSnap.getByRole('button', { name: '确定', exact: true }).count() === 1
      && await deleteSnap.getByRole('button', { name: '算了', exact: true }).count() === 1
      && await page.locator('dialog[open]').count() === 0,
      'M10-11 删除快照为行内确认组（非模态）：group 名「确认」，写明目标快照，含确定和算了');
    await button(first, '算了').click();
    await button(first, '删除').click();
    await button(first, '确定').click();
    await page.locator('#snapshots').getByText(/还没有快照/).waitFor();
    ok(true, '核对名称和年月后可以取消或删除当前分支快照');
    await context.close();
  }

  step = '两个标签页删除时间线';
  console.log(step);
  {
    const { context, page: tabOne } = await open({ width: 1360, height: 900 });
    await tabOne.getByText('还没有世界').waitFor();
    await newWorld(tabOne, '两页世界');
    await button(tabOne, '创建世界').click();
    await tabOne.locator('.start').waitFor();
    await tabOne.getByRole('button', { name: /^直接用/ }).click();
    await tabOne.locator('.shell').waitFor();
    await nav(tabOne, '存档');
    await button(tabOne, '保存快照').click();
    await tabOne.getByText('快照已保存').waitFor();
    await button(tabOne, '从现在另开分支').click();
    await tabOne.getByText('已建立并打开分支').waitFor();
    await button(tabOne, '回到主菜单').click();
    const card = tabOne.locator('.block').filter({ has: tabOne.locator('h3', { hasText: '两页世界' }) });
    await card.waitFor();
    ok(await card.locator('ul.rows li').count() === 2, '时间线有两条分支');
    const tabTwo = await context.newPage();
    tabTwo.on('pageerror', (error) => errors.push(`${step}：${error.message}`));
    tabTwo.on('console', (message) => message.type() === 'error' && errors.push(`${step}：${message.text()}`));
    tabTwo.setDefaultTimeout(15000);
    await tabTwo.goto(smokeUrl);
    const cardTwo = tabTwo.locator('.block').filter({ has: tabTwo.locator('h3', { hasText: '两页世界' }) });
    await cardTwo.waitFor();
    await cardTwo.locator('ul.rows li').filter({ hasText: '主线' }).getByRole('button', { name: '打开' }).click();
    await tabTwo.locator('.shell').waitFor();
    await card.getByRole('button', { name: '删除', exact: true }).click();
    const deleteWorld = card.getByRole('group', { name: '确认', exact: true });
    await deleteWorld.waitFor();
    ok(await deleteWorld.count() === 1
      && /永久删除创建于 .+ 的「两页世界」及全部 2 条分支（主线、分支 1）和存档点？/.test((await deleteWorld.innerText()).replace(/\s+/g, ' '))
      && await deleteWorld.getByRole('button', { name: '确定', exact: true }).count() === 1
      && await deleteWorld.getByRole('button', { name: '算了', exact: true }).count() === 1
      && await tabOne.locator('dialog[open]').count() === 0,
      'M10-11 删除时间线为行内确认组（非模态）：group 名「确认」，写明世界、两条分支与存档点，含确定和算了');
    await card.getByRole('button', { name: '确定', exact: true }).click();
    const notice = tabOne.locator('.notice.bad');
    await notice.waitFor();
    ok((await notice.innerText()).includes('另一个标签页'), '任一分支在别的标签页打开时拒绝删除整条时间线');
    ok(await card.locator('ul.rows li').count() === 2, '被拒绝后两条分支都还在');
    await tabOne.setViewportSize({ width: 390, height: 844 });
    await button(card, '删除').click();
    ok(await card.getByText(/永久删除创建于 .+ 的「两页世界」及全部 2 条分支（主线、分支 1）和存档点？/).isVisible() && await overflow(tabOne) <= 0, '手机删除确认列明世界、分支名及存档点');
    await nav(tabTwo, '存档');
    await tabTwo.getByLabel('给新的快照或分支起名').fill('刚建的分支');
    await button(tabTwo, '从现在另开分支').click();
    await tabTwo.getByText('已建立并打开分支').waitFor();
    await button(tabTwo, '回到主菜单').click();
    await cardTwo.getByText('刚建的分支').waitFor();
    await button(card, '确定').click();
    await notice.getByText(/世界存档已有变动/).waitFor();
    await card.getByText('刚建的分支').waitFor();
    ok(await card.locator('ul.rows li').count() === 3, '旧确认不能删除新分支，菜单刷新后显示三条分支');
    await button(card, '删除').click();
    await card.getByText(/全部 3 条分支（主线、分支 1、刚建的分支）/).waitFor();
    const deleteWorldAgain = card.getByRole('group', { name: '确认', exact: true });
    ok(await deleteWorldAgain.count() === 1
      && /全部 3 条分支（主线、分支 1、刚建的分支）/.test((await deleteWorldAgain.innerText()).replace(/\s+/g, ' '))
      && await deleteWorldAgain.getByRole('button', { name: '确定', exact: true }).count() === 1
      && await deleteWorldAgain.getByRole('button', { name: '算了', exact: true }).count() === 1,
      'M10-11 世界在别处新增分支后行内确认仍为 group 名「确认」并列出最新三条分支');
    await button(card, '算了').click();
    ok(await card.locator('ul.rows li').count() === 3, '取消删除保留全部分支');
    await button(card.locator('li').filter({ hasText: '刚建的分支' }), '打开').click();
    await nav(tabOne, '存档');
    const rootRow = tabOne.locator('#branches li').filter({ hasText: '主线' });
    ok(await button(rootRow, '删除').isDisabled() && await rootRow.getByText('主线分支不能删除').isVisible(),
      '根（主线）行无可用删除入口并显示禁因');
    await button(tabOne.locator('#branches li').filter({ hasText: '分支 1' }), '切换到此').click();
    await tabOne.locator('.when span').filter({ hasText: '，分支 1' }).waitFor();
    await nav(tabOne, '存档');
    await tabOne.locator('#branches li').filter({ hasText: '分支 1（正在进行）' }).waitFor();
    await tabOne.getByLabel('给新的快照或分支起名（可不填）').fill('孙分支');
    await button(tabOne, '从现在另开分支').click();
    await tabOne.locator('#branches li').filter({ hasText: '孙分支（正在进行）' }).waitFor();
    const parentRow = tabOne.locator('#branches li').filter({ hasText: '分支 1' });
    ok(await button(parentRow, '删除').isDisabled() && await parentRow.getByText('这条分支还有子分支，不能删除').isVisible(),
      '有子分支的父分支行禁删并显示禁因');
    await tabOne.getByLabel('给新的快照或分支起名（可不填）').fill('孙支快照');
    await button(tabOne, '保存快照').click();
    await tabOne.locator('#snapshots').getByText('孙支快照', { exact: true }).waitFor();
    await button(tabOne.locator('#branches li').filter({ hasText: '刚建的分支' }), '切换到此').click();
    await tabOne.locator('.when span').filter({ hasText: '，刚建的分支' }).waitFor();
    await nav(tabOne, '存档');
    await tabOne.locator('#branches li').filter({ hasText: '刚建的分支（正在进行）' }).waitFor();
    const original = tabOne.locator('#branches li').filter({ hasText: '孙分支' });
    await button(original, '删除').click();
    const deleteBranch = original.getByRole('group', { name: '确认', exact: true });
    await deleteBranch.waitFor();
    ok(await deleteBranch.count() === 1
      && /永久删除分支「孙分支」（1 年 1 月，.+）及其 1 个存档点？/.test((await deleteBranch.innerText()).replace(/\s+/g, ' '))
      && await deleteBranch.getByRole('button', { name: '确定', exact: true }).count() === 1
      && await deleteBranch.getByRole('button', { name: '算了', exact: true }).count() === 1
      && await tabOne.locator('dialog[open]').count() === 0,
      'M10-11 删除分支为行内确认组（非模态）：group 名「确认」，写明分支名、年月、主角与存档点数，含确定和算了');
    ok(await original.getByText(/永久删除分支「孙分支」（1 年 1 月，.+）及其 1 个存档点？/).isVisible() && await overflow(tabOne) <= 0, '手机删除叶支前列明名称、年月、主角及存档点数量');
    // tabTwo 的菜单列表是孙分支建立前读的，重新挂载菜单才能看到它。
    await button(tabTwo, '模组').click();
    await button(tabTwo, '返回').waitFor();
    await button(tabTwo, '返回').click();
    await cardTwo.getByText('孙分支').waitFor();
    await button(cardTwo.locator('li').filter({ hasText: '孙分支' }), '打开').click();
    await nav(tabTwo, '存档');
    await button(original, '切换到此').click();
    await notice.getByText(/另一个标签页中打开/).waitFor();
    await tabOne.getByLabel('给新的快照或分支起名').fill('切换失败后保存');
    await button(tabOne, '保存快照').click();
    await tabOne.locator('#snapshots').getByText('切换失败后保存').waitFor();
    ok(await tabOne.locator('#branches li').filter({ hasText: '刚建的分支（正在进行）' }).count() === 1, '切换到占用中的分支失败后仍可在原分支保存快照');
    await button(tabTwo, '保存快照').click();
    await tabTwo.getByText('快照已保存').waitFor();
    await button(tabTwo, '回到主菜单').click();
    await cardTwo.waitFor();
    await button(original, '确定').click();
    await notice.getByText(/分支存档已有变动/).waitFor();
    await button(original, '删除').click();
    await original.getByText(/及其 2 个存档点？/).waitFor();
    ok(await tabOne.locator('#branches li').count() === 4, '旧确认不能删除新增快照的分支，重试时列出最新数量');
    await button(original, '算了').click();
    await button(original, '删除').click();
    await button(original, '确定').press('Enter');
    await original.waitFor({ state: 'detached' });
    ok(await tabOne.locator('#branches li').count() === 3, '重新确认只删除选中的叶支');
    ok(await button(parentRow, '删除').isEnabled() && await parentRow.getByText('这条分支还有子分支，不能删除').count() === 0,
      '删掉叶支后父分支解除禁删');
    await button(tabOne, '回到主菜单').click();
    await button(card, '删除').click();
    await card.getByText(/全部 3 条分支（主线、分支 1、刚建的分支）/).waitFor();
    await button(card, '确定').press('Enter');
    await tabOne.getByText('还没有世界').waitFor();
    ok(true, '占用解除后一次删掉整条时间线');
    await context.close();
  }

  step = '盟约';
  console.log(step);
  {
    const { context, page } = await open({ width: 1360, height: 900 });
    const rail = (name) => nav(page, name);
    const advance = async () => {
      const now = await when(page);
      await button(page, '过一个月').click();
      await page.waitForFunction((text) => document.querySelector('.when strong').textContent !== text, now);
      await settled(page);
    };
    const download = async (name) => {
      await rail('存档');
      const [got] = await Promise.all([page.waitForEvent('download'), button(page, '导出世界文件').click()]);
      const path = join(tmpdir(), `smoke-${name}-${process.pid}.shinobi`);
      await got.saveAs(path);
      return path;
    };
    const load = async (path) => {
      await button(page, '回到主菜单').click();
      await page.locator('input[type=file]').setInputFiles(path);
      await page.getByText('世界已导入').waitFor();
    };
    await newWorld(page, '盟约');
    await button(page, '创建世界').click();
    await page.locator('.start').waitFor();
    await page.getByText('自由自定', { exact: true }).click();
    await page.getByRole('textbox', { name: '姓名' }).fill('阿盟');
    await button(page, '创造此人').click();

    // 改存档摆出局面：玩家做只有一镇的国家的某影，隔着一个小盟国才打得到最强的一国。
    const file = await download('alliance');
    const save = JSON.parse(gunzipSync(readFileSync(file)).toString());
    const { world } = save;
    const [own, near, far] = world.nations;
    // 版图上国家多，只留三国。挨着赤沙的炎阳与荻关归盟国，免得强国直接接壤。
    const beside = ['s5', 'sf1', 'ss2'];
    const rest = world.settlements.map((item) => item.id).filter((id) => id !== 's6' && !beside.includes(id));
    Object.assign(own, { members: ['s6'], capital: 's6', ruler: world.player.id });
    Object.assign(near, { members: beside, capital: 's5' });
    Object.assign(far, { members: rest, capital: rest[0] });
    for (const item of world.nations.slice(3)) world.money.out += item.purse.coins;
    const gone = new Set(world.nations.slice(3).map((item) => item.id));
    world.nations = [own, near, far];
    // 不留俘虏的国家不肯结盟，这里要看的是兵力那一条。
    for (const item of world.nations) item.customs.captives = 'plain';
    for (const person of world.people) if (gone.has(person.nation)) person.nation = far.id;
    const capitals = new Set(world.nations.map((item) => item.capital));
    world.schools = world.schools.filter((item) => capitals.has(item.settlement));
    world.hospitals = world.hospitals.filter((item) => capitals.has(item.settlement));
    Object.assign(world.settlements.find((item) => item.id === 's6').stock, { food: 300, materials: 100 });
    save.hash = createHash('sha256').update(canonical(world)).digest('hex');
    writeFileSync(file, gzipSync(JSON.stringify(save)));
    await load(file);

    await rail('天下');
    const block = (nation) => page.locator('main .block').filter({ has: page.locator('h3', { hasText: nation.name }) });
    const off = async (locator) => (await locator.getAttribute('aria-disabled')) === 'true';
    const pact = (nation) => block(nation).locator('dl, .facts').getByText(/与.+结盟，至/);
    ok(await block(near).getByText('对方现在愿意结盟').count() === 1 && await block(far).getByText('对方现在愿意结盟').count() === 0, '天下页标出谁愿意结盟');
    ok(await off(button(block(far), '提议结盟')) && await block(far).getByText('没有同时强过两国的第三国').count() === 1, '强国不肯结盟并说明原因');
    ok(await off(button(block(far), '宣战')), '不接壤的国家打不到');
    await button(block(near), '提议结盟').click();
    await pact(own).waitFor();
    ok(await off(button(block(near), '宣战')) && await off(button(block(far), '提议结盟')), '对方答应结盟，盟国之间不能开战');
    await button(block(far), '宣战').click();
    await button(block(far), '确定').click();
    await block(own).getByText(`远征军借道${near.name}`).waitFor();
    ok(true, '借盟国的道宣战');
    await advance();
    // 过了一个月可能弹出待定的抉择而离开天下页，回去再看。
    await rail('天下');
    await block(own).getByText(`远征军借道${near.name}`).waitFor();
    await shot(page, 'alliance');

    const kept = async (label) => {
      await rail('天下');
      await pact(own).waitFor();
      await block(own).getByText(`远征军借道${near.name}`).waitFor();
      ok(true, label);
    };
    await rail('存档');
    await button(page, '保存快照').click();
    await page.getByText('快照已保存').waitFor();
    const after = await download('alliance-war');
    await page.reload();
    await button(page, '打开').first().click();
    await page.locator('.shell').waitFor();
    await kept('刷新后读档，盟约与远征都在');
    await rail('存档');
    await load(after);
    await kept('导出再导入，盟约与远征都在');

    await button(block(near), '撕毁盟约').click();
    await button(block(near), '确定').click();
    await button(block(near), '提议结盟').waitFor();
    ok(await pact(own).count() === 0 && await off(button(block(near), '宣战')), '撕毁盟约后两国暂时休战');
    await advance();
    await rail('天下');
    ok(await block(own).getByText('远征军借道').count() === 0, '盟约没了远征军撤回');
    await rail('编年史');
    const chronicle = await page.locator('main').innerText();
    ok(/订下盟约|结为同盟|守望相助/.test(chronicle) && /撕毁了与|盟约作废|翻了脸/.test(chronicle) && /借道|让开道路|远征军穿过/.test(chronicle), '结盟、借道与毁约都记进编年史');
    await context.close();
  }

  step = '和谈';
  console.log(step);
  {
    const { context, page } = await open({ width: 1360, height: 900 });
    const rail = (name) => nav(page, name);
    await newWorld(page, '和谈');
    await button(page, '创建世界').click();
    await page.locator('.start').waitFor();
    await page.getByText('自由自定', { exact: true }).click();
    await page.getByRole('textbox', { name: '姓名' }).fill('阿和');
    await button(page, '创造此人').click();
    await rail('存档');
    const [got] = await Promise.all([page.waitForEvent('download'), button(page, '导出世界文件').click()]);
    const file = join(tmpdir(), `smoke-peace-${process.pid}.shinobi`);
    await got.saveAs(file);
    const save = JSON.parse(gunzipSync(readFileSync(file)).toString());
    const [own, foe] = save.world.nations;
    const load = async (world) => {
      writeFileSync(file, gzipSync(JSON.stringify({ ...save, world, hash: createHash('sha256').update(canonical(world)).digest('hex') })));
      await rail('存档');
      await button(page, '回到主菜单').click();
      await page.locator('input[type=file]').setInputFiles(file);
      await page.getByText('世界已导入').waitFor();
      await button(page.locator('.notices'), '知道了').click();
      await page.locator('.shell').waitFor();
    };
    // 改存档摆出局面：本国与另一国打了三个月，占着上风。
    const me = save.world.player.id;
    const fighting = structuredClone(save.world);
    fighting.wars = [{ id: 'w-peace', aggressor: own.id, defender: foe.id, declared: fighting.month - 3, score: 3, morale: [100, 20], foodA: 0, foodD: 0, materialsA: 0, materialsD: 0, casualtiesA: 0, casualtiesD: 0, vacantA: 0, vacantD: 0 }];
    fighting.truces = [];
    fighting.alliances = [];
    const terms = { payer: foe.id, coins: 5, town: false, vassal: false, captives: true, years: 2 };
    Object.assign(fighting.people[me], { nation: own.id, loc: fighting.settlements.find((item) => item.id === own.capital).province });
    const ruling = structuredClone(fighting);
    ruling.nations[0].ruler = me;

    const envoy = structuredClone(fighting);
    Object.assign(envoy.wars[0], { score: 0, morale: [100, 100] });
    envoy.parley = { mission: { war: 'w-peace', nation: own.id, person: me, role: 'envoy', terms, expires: envoy.month + 1 } };
    await load(envoy);
    await rail('近况');
    const parley = page.locator('section').filter({ has: page.getByRole('heading', { name: '和谈', exact: true }) });
    await parley.getByText(`要你出使${foe.name}`).waitFor();
    await parley.getByText('请在本月答复').waitFor();
    await shot(page, 'peace-mission');
    await button(parley, '动身').click();
    await parley.waitFor({ state: 'detached' });
    ok(true, '国民接到出使的差事，动身后当场了结');

    await load({ ...ruling, parley: { offer: { war: 'w-peace', nation: own.id, terms, expires: ruling.month + 1 } } });
    await rail('近况');
    await parley.getByText(`${foe.name}送来和议`).waitFor();
    await parley.getByText('请在本月答复').waitFor();
    await shot(page, 'peace-offer');
    await page.setViewportSize({ width: 390, height: 844 });
    ok(await overflow(page) <= 0, '390 像素宽下和议不横向溢出');
    await parley.scrollIntoViewIfNeeded();
    if (shots !== null) await page.screenshot({ path: join(shots, 'peace-offer-phone.png') });
    await page.setViewportSize({ width: 1360, height: 900 });
    await button(parley, '应下').click();
    await parley.getByRole('group', { name: '确认' }).getByText('赔款 5 钱').waitFor();
    await button(parley, '确定').click();
    await parley.waitFor({ state: 'detached' });
    await rail('天下');
    const block = (nation) => page.locator('main .block').filter({ has: page.locator('h3', { hasText: nation.name }) });
    ok(await button(block(foe), '撕毁和约').count() === 1 && await block(own).getByRole('region', { name: '和谈条件' }).count() === 0, '某影应下敌国的和议，停战并立下和约');

    await load(ruling);
    await rail('天下');
    const form = page.getByRole('region', { name: '和谈条件' });
    const sign = button(form, '按条件议和');
    await form.getByLabel('赔款').selectOption({ label: '24 钱' });
    ok(await form.getByLabel('赔款').inputValue() === '24' && await form.getByLabel('赔款').locator('option').count() === 31, '赔款能逐钱选到三十钱');
    await form.getByLabel('赔款').selectOption({ label: '30 钱' });
    await form.getByLabel('谁出让').selectOption({ label: foe.name });
    await form.getByLabel('割让前线城镇').check();
    await form.getByLabel('称附庸').check();
    ok(await sign.getAttribute('aria-disabled') === 'true' && await form.locator('.do small').count() === 1, '条件谈不成时说明原因');
    await form.scrollIntoViewIfNeeded();
    if (shots !== null) await page.screenshot({ path: join(shots, 'peace-terms.png') });
    await page.setViewportSize({ width: 390, height: 844 });
    ok(await overflow(page) <= 0, '390 像素宽下和谈条件不横向溢出');
    await form.scrollIntoViewIfNeeded();
    if (shots !== null) await page.screenshot({ path: join(shots, 'peace-terms-phone.png') });

    // 只用键盘改条件、议和。
    const chosen = (label) => form.getByLabel(label).evaluate((item) => item.selectedOptions[0].textContent);
    await form.getByLabel('谁出让').focus();
    await page.keyboard.press('Tab');
    // 在 macOS 的 Chromium 里方向键不改下拉框，按文字选最稳。
    await page.keyboard.type('5');
    ok(await chosen('赔款') === '5 钱', '键盘改得了赔款');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Space');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Space');
    ok(!await form.getByLabel('割让前线城镇').isChecked() && !await form.getByLabel('称附庸').isChecked(), '键盘勾得掉割地与附庸');
    await form.getByText('对方现在肯应').waitFor();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await button(form, '确定').waitFor();
    await form.getByLabel('赔款').selectOption({ label: '6 钱' });
    ok(await sign.isVisible() && await button(form, '确定').count() === 0, '改动赔款后旧的议和确认失效');
    await sign.focus();
    await page.keyboard.press('Enter');
    const confirmation = form.getByRole('group', { name: '确认' });
    await confirmation.getByText('赔款 6 钱').waitFor();
    ok(await overflow(page) <= 0, '390 像素宽下确认列明新条件且不溢出');
    await button(form, '确定').focus();
    await page.keyboard.press('Enter');
    await form.waitFor({ state: 'detached' });
    await button(block(foe), '撕毁和约').waitFor();
    ok(true, '键盘议得成和，两国立下和约');
    await block(foe).scrollIntoViewIfNeeded();
    if (shots !== null) await page.screenshot({ path: join(shots, 'peace-treaty-phone.png') });
    await page.setViewportSize({ width: 1360, height: 900 });
    await page.reload();
    await button(page, '打开').first().click();
    await page.locator('.shell').waitFor();
    await rail('天下');
    await button(block(foe), '撕毁和约').click();
    // 点撕毁时原按钮就已换成确认框，等确认框关闭才表示命令返回。
    const tear = block(foe).getByRole('group', { name: '确认' });
    await button(tear, '确定').click();
    await tear.waitFor({ state: 'detached' });
    ok(await button(block(foe), '撕毁和约').count() === 0, '刷新后仍能撕毁和约，执行后不能再次撕毁');
    await rail('编年史');
    const records = page.locator('#chronicle .events li');
    await records.filter({ hasText: `${foe.name}与${own.name}议和，${foe.name}赔款 6 钱` }).waitFor();
    await records.filter({ hasText: `${own.name}撕毁了与${foe.name}的和约` }).waitFor();
    ok(true, '编年史记下双方议定的赔款和撕毁和约的国家');
    const search = page.getByLabel('查找文字');
    await search.fill('赔款');
    await search.pressSequentially(' 6 ');
    await page.keyboard.insertText('钱');
    ok(await search.inputValue() === '赔款 6 钱' && await records.count() === 1 && (await records.innerText()).includes('议和'), '逐字查找保留赔款金额前后的空格');
    await context.close();
  }

  step = '争取主事';
  console.log(step);
  {
    const { context, page } = await open({ width: 1360, height: 900 });
    const rail = (name) => nav(page, name);
    await newWorld(page, '主事');
    await button(page, '创建世界').click();
    await page.locator('.start').waitFor();
    await page.getByText('自由自定', { exact: true }).click();
    await page.getByRole('textbox', { name: '姓名' }).fill('阿主');
    await button(page, '创造此人').click();

    // 改存档摆出局面：玩家行政了得、当地有三人支持；另有一个野心更大的人，等玩家上任后来争。
    await rail('存档');
    const [got] = await Promise.all([page.waitForEvent('download'), button(page, '导出世界文件').click()]);
    const file = join(tmpdir(), `smoke-office-${process.pid}.shinobi`);
    await got.saveAs(file);
    const save = JSON.parse(gunzipSync(readFileSync(file)).toString());
    const { world } = save;
    const me = world.people[world.player.id];
    const town = world.settlements.find((item) => item.province === me.loc);
    const free = world.people.filter((person) => person.id !== me.id && person.died === null && person.captive === null && world.month - person.born >= 240
      && !world.offices.some((office) => office.holder === person.id));
    const [rival, ...friends] = free.slice(0, 7);
    const able = (person, administration) => { Object.assign(person, { loc: me.loc, renown: 100 }); person.skills.administration = administration; };
    able(me, 9000);
    able(rival, 9500);
    rival.temper.ambition = 9000;
    friends.forEach((friend, index) => {
      friend.loc = me.loc;
      world.relations[`${friend.id}>${index < 3 ? me.id : rival.id}`] = { trust: 3000, affection: 3000, fear: 0, obligation: 0, rivalry: 0 };
    });
    save.hash = createHash('sha256').update(canonical(world)).digest('hex');
    writeFileSync(file, gzipSync(JSON.stringify(save)));
    await button(page, '回到主菜单').click();
    await page.locator('input[type=file]').setInputFiles(file);
    await page.getByText('世界已导入').waitFor();

    await rail('地图');
    const block = page.locator('main .block').filter({ has: page.locator('h3', { hasText: town.name }) });
    ok(!(await button(block, '自荐主事').isVisible()), '争取主事默认收起');
    await block.getByText('争取主事').click();
    ok(await block.getByText('现在自荐能接任').count() === 1, '自荐前看得到双方评分与结果');
    await shot(page, 'office-bid');
    await button(block, '自荐主事').click();
    await button(block, '确定').click();
    await block.getByText('主事之位').waitFor();
    ok(true, '自荐成功，当上主事');
    await rail('近况');
    const now = await when(page);
    await button(page, '过一个月').click();
    await page.waitForFunction((text) => document.querySelector('.when strong').textContent !== text, now);
    await settled(page);
    await page.locator('p.warn').getByText('主事之位不稳').waitFor();
    ok(true, '有人逼近时首页提醒');
    await shot(page, 'office-warning');
    await rail('编年史');
    const chronicle = await page.locator('main').innerText();
    ok(chronicle.includes(town.name) && /主事之位不稳|该让|早作打算/.test(chronicle), '提醒记进编年史');
    await context.close();
  }

  step = '身后事';
  console.log(step);
  {
    const { context, page } = await open({ width: 1360, height: 900 });
    const rail = (name) => nav(page, name);
    const dialog = page.locator('dialog[open]');
    const close = async () => { await page.keyboard.press('Escape'); await dialog.waitFor({ state: 'detached' }); };
    const advance = async (name) => {
      const now = await when(page);
      await button(page, name).click();
      await page.waitForFunction((text) => document.querySelector('.when strong').textContent !== text, now);
      await settled(page);
    };
    await newWorld(page, '身后事');
    // 演变十年后，这一局能先后收两名年轻的外姓弟子。
    await page.getByRole('textbox', { name: '种子' }).fill('after-2');
    await page.getByLabel('从何时开始').selectOption({ index: 2 });
    await button(page, '创建世界').click();
    await page.locator('.start').waitFor({ timeout: 120_000 });
    await page.getByText('自由自定', { exact: true }).click();
    await page.getByRole('textbox', { name: '姓名' }).fill('老松');
    await page.getByLabel('年龄（月）').fill('600');
    await page.getByText(/^技能经验/).click();
    for (const skill of ['忍术', '体术', '幻术']) await page.getByLabel(`${skill}经验`).fill('900');
    await button(page, '创造此人').click();
    // 命令在 worker 里执行，等换上了人再往下走。
    await page.locator('.when span').filter({ hasText: '老松' }).waitFor();

    // 风见氏的秘传限本族，指名传授里不出现。向一个外姓人传体术，再收一个徒弟，继承人才有得改选。
    const lesson = async (label) => {
      await rail('近况');
      await page.locator('.now .stitches').waitFor();
      ok(await page.locator('.now .stitches i').count() === 6, label);
      for (let i = 0; i < 12 && await page.locator('.now .stitches').count() > 0; i += 1) await advance('过一个月');
    };
    // 同在一地的人下课后可能走开，每次都重新找。
    const teachOne = async (taken) => {
      await rail('人物');
      await page.locator('main table tbody tr').first().waitFor();
      // 只收年纪轻的：后面要压短寿命，徒弟得活得过师父。
      const rows = await page.locator('main table tbody tr').evaluateAll((list) => list.map((row) => ({ name: row.querySelector('.person').innerText, age: parseInt(row.cells[1].innerText, 10) })));
      for (const { name } of rows.filter((item) => item.age <= 30 && !item.name.startsWith('风见') && !taken.includes(item.name))) {
        await page.locator('main table .person').getByText(name, { exact: true }).first().click();
        await dialog.waitFor();
        const skills = dialog.getByRole('combobox', { name: '技能' });
        if (await skills.count() === 0) { await close(); continue; }
        await skills.selectOption({ label: '体术' });
        const secret = dialog.getByRole('combobox', { name: '指名传授' });
        if (await secret.count() > 0 && (await secret.locator('option').allInnerTexts()).includes('风切')) throw new Error('外姓人不该能学风切');
        const teach = button(dialog, '教对方');
        if (await teach.getAttribute('aria-disabled') === 'true') { await close(); continue; }
        await teach.click();
        await close();
        return name;
      }
      throw new Error('附近没有可教的外姓人');
    };
    const first = await teachOne([]);
    await lesson(`向外姓的${first}授课，晚年只要六个月`);
    const second = await teachOne([first]);
    await lesson(`再教${second}体术`);
    await rail('家族');
    await groupTab(page, '继承');
    const heir = page.getByRole('combobox', { name: '继承人' });
    const will = page.getByRole('combobox', { name: '遗愿' });
    // 最后指定默认顺序里排第二的那位，接手时才看得出指定起了作用。
    const order = await page.locator('.heirs li .person').allInnerTexts();
    ok(order.length === 2 && order.includes(first) && order.includes(second), '两个徒弟都在继承顺序里');
    const chosen = order[1];
    for (const name of [order[0], chosen]) {
      await heir.selectOption({ label: name });
      await button(page, '指定').click();
      await page.getByText('（已指定）').waitFor();
      await page.locator('p').filter({ hasText: '（已指定）' }).getByText(name).waitFor();
    }
    ok(true, '指定继承人并改选');
    const wishes = await will.locator('option').allInnerTexts();
    const ruins = wishes.filter((item) => item.startsWith('探一探'));
    await will.selectOption({ index: 1 });
    await button(page, '立下').click();
    await page.getByText('已立遗愿').waitFor();
    await will.selectOption({ label: ruins[0] });
    await button(page, '立下').click();
    await page.getByText(`已立遗愿：${ruins[0]}`).waitFor();
    ok(true, '立遗愿并改立');
    await shot(page, 'legacy');

    await rail('存档');
    await button(page, '保存快照').click();
    await page.getByText('快照已保存').waitFor();
    const [download] = await Promise.all([page.waitForEvent('download'), button(page, '导出世界文件').click()]);
    const file = join(tmpdir(), `smoke-legacy-${process.pid}.shinobi`);
    await download.saveAs(file);
    const kept = async (label) => {
      await rail('家族');
      await groupTab(page, '继承');
      await page.locator('p').filter({ hasText: '（已指定）' }).getByText(chosen).waitFor();
      await page.getByText(`已立遗愿：${ruins[0]}`).waitFor();
      ok(true, label);
    };
    await page.reload();
    await button(page, '打开').first().click();
    await page.locator('.shell').waitFor();
    await kept('刷新后读档，继承人与遗愿都在');
    await rail('存档');
    await button(page, '回到主菜单').click();
    await page.locator('input[type=file]').setInputFiles(file);
    await page.getByText('世界已导入').waitFor();
    await kept('导出再导入，继承人与遗愿都在');

    // 寿命压到一半，很快寿终。
    await rail('设置');
    const sandbox = page.locator('#sandbox');
    const showSandbox = sandbox.getByRole('checkbox', { name: '显示沙盒操作' });
    ok(!(await showSandbox.isChecked()) && await sandbox.getByLabel('寿命（一万为常态）').count() === 0, '沙盒操作默认收起，寿命输入不显示');
    await showSandbox.check();
    const lifespan = page.getByLabel('寿命（一万为常态）');
    ok(await lifespan.isVisible() && await sandbox.getByText('这里的改动会把此存档永久标为沙盒。关掉这个开关只是收起这些操作，不会撤销已经改过的东西。', { exact: true }).isVisible(),
      '打开显示沙盒操作后出现影响提示与寿命输入');
    const apply = button(page, '应用');
    await lifespan.fill('5000');
    await apply.click();
    await button(page, '确定').waitFor();
    await lifespan.fill('5500');
    ok(await apply.isVisible() && await button(page, '确定').count() === 0, '修改寿命后撤销沙盒确认');
    await lifespan.fill('5000');
    ok(await apply.isVisible() && await button(page, '确定').count() === 0, '改回原寿命也不能沿用旧确认');
    await apply.click();
    await button(page, '确定').click();
    await rail('近况');
    for (let i = 0; i < 60 && await page.getByRole('heading', { name: '老松的一生' }).count() === 0; i += 1) await advance('过一年');
    await page.getByRole('heading', { name: '老松的一生' }).waitFor();
    ok(await page.getByRole('heading', { name: chosen, exact: true }).count() === 1, '身故后由指定的继承人接手');
    ok(await page.locator('main').getByText(ruins[0]).count() > 0, '接手的人身上带着遗愿');
    await shot(page, 'legacy-heir');
    await rail('编年史');
    ok(await page.getByText(/遗愿|托付的事/).count() > 0, '编年史记下遗愿交接');
    await context.close();
  }

  step = '模组引用的撤销与重做';
  console.log(step);
  {
    const { context, page } = await open({ width: 390, height: 844 });
    await button(page, '模组').click();
    await button(page, '新建模组').click();
    const after = page.getByLabel('须先加载');
    const conflicts = page.getByLabel('互斥');
    await after.fill('mod-a');
    await after.fill('mod-b');
    await conflicts.fill('mod-c');
    await button(page, '撤销').click();
    ok(await conflicts.inputValue() === '' && await after.inputValue() === 'mod-b', '撤销互斥编号不影响加载顺序');
    await button(page, '撤销').click();
    ok(await after.inputValue() === 'mod-a', '撤销恢复先前的加载顺序');
    await button(page, '重做').click();
    await button(page, '重做').click();
    ok(await after.inputValue() === 'mod-b' && await conflicts.inputValue() === 'mod-c', '重做恢复两栏编号');
    await button(page, '撤销').click();
    await button(page, '撤销').click();
    await after.focus();
    await after.press('End');
    await page.keyboard.insertText('，');
    await page.keyboard.insertText('mod-d');
    await button(page, '撤销').click();
    ok(await after.inputValue() === 'mod-a，', '撤销到分隔符时仍能接着输入');
    await button(page, '重做').click();
    ok(await after.inputValue() === 'mod-a，mod-d', '重做恢复完整输入');
    await button(page, '返回').click();
    await button(page, '编辑').click();
    ok(await after.inputValue() === 'mod-a mod-d' && await conflicts.inputValue() === '', '重开草稿只保留最终选定的编号');
    await context.close();
  }

  step = '模组草稿上限';
  console.log(step);
  {
    const { context, page } = await open({ width: 390, height: 844 });
    await button(page, '模组').click();
    const title = page.getByLabel('标题', { exact: true });
    const createDraft = async (name) => {
      await button(page, '新建模组').click();
      await title.fill(name);
      await button(page, '返回').click();
    };
    for (let i = 1; i <= 16; i += 1) {
      await createDraft(`草稿第${i}份`);
      await page.getByText(`草稿第${i}份`, { exact: true }).waitFor();
    }
    await createDraft('还没存下的草稿');
    await page.getByText(/没有保存.*16 份草稿/).waitFor();
    ok(await title.inputValue() === '还没存下的草稿', '草稿满时返回仍保留编辑内容');
    await button(page, '放弃修改').click();
    await button(page, '算了').click();
    ok(await title.isVisible() && await overflow(page) <= 0, '取消放弃后仍能在手机上编辑');

    const other = await context.newPage();
    await other.goto(smokeUrl);
    await button(other, '模组').click();
    const row = other.locator('li').filter({ hasText: '草稿第16份' });
    await button(row, '删除').click();
    await button(row, '确定').click();
    await row.waitFor({ state: 'detached' });
    await other.close();
    await button(page, '重试保存并返回').click();
    await button(page, '新建模组').waitFor();
    await page.reload();
    await button(page, '模组').click();
    await page.getByText('还没存下的草稿', { exact: true }).waitFor();
    ok(true, '腾出位置后重试能保存，刷新后仍在');
    await createDraft('明确放弃的草稿');
    await button(page, '放弃修改').click();
    await button(page, '确定').click();
    await page.getByText('还没存下的草稿', { exact: true }).waitFor();
    ok(await page.getByText('明确放弃的草稿').count() === 0, '确认放弃后返回草稿列表');
    await context.close();
  }

  step = '模组编辑器';
  console.log(step);
  await button(page, '模组').click();
  await button(page, '新建模组').click();
  await page.getByLabel('标题', { exact: true }).fill('冒烟模组');
  await button(page, '规则事件').click();
  await button(page, '添加规则').click();
  await shot(page, 'editor-rules');
  await button(page, '人生事件').click();
  await button(page, '添加人生事件').click();
  await page.getByLabel('正文').fill('河上漂来一盏灯。');
  await page.getByLabel('多年后有回响').first().check();
  await page.getByLabel('加一个后果').first().selectOption({ label: '耗费能量' });
  await page.getByText('玩家会看到：耗 200 能量').waitFor();
  await page.getByLabel('加一个后果').first().selectOption({ label: '学会一招' });
  await page.getByRole('combobox', { name: '招式', exact: true }).selectOption({ label: '流火' });
  await page.getByText('学会「流火」').first().waitFor();
  ok(await overflow(page) <= 0, '人生事件编辑页不横向溢出');
  await shot(page, 'editor-life');
  await page.getByLabel('怎样遇到').selectOption({ label: '某件事发生的当月' });
  await page.getByLabel('时机').selectOption({ label: '被异兽所伤（只关自己）' });
  await page.getByLabel('只限某一个').check();
  await page.getByRole('combobox', { name: '异兽', exact: true }).selectOption({ label: '河蛟' });
  await button(page, '添加条件').click();
  await page.getByRole('combobox', { name: '条件', exact: true }).selectOption({ label: '某处遗迹的状况' });
  await page.getByRole('combobox', { name: '遗迹', exact: true }).selectOption({ label: '观潮窟' });
  await page.locator('.rule-editor .banner', { hasText: '只限河蛟' }).filter({ hasText: '须观潮窟已经打开' }).waitFor();
  ok(await overflow(page) <= 0, '条件与时机可以指名异兽和遗迹');
  await shot(page, 'editor-named');
  await button(page, '粘贴连环故事').click();
  const pasteStory = page.getByRole('dialog', { name: '粘贴连环故事', exact: true });
  await pasteStory.waitFor();
  ok(await pasteStory.count() === 1 && await pasteStory.isVisible() && await page.getByRole('dialog').count() === 1,
    'M10-11 粘贴连环故事弹窗以计算可访问名唯一可见');
  await page.getByLabel('故事的 JSON').fill('{"id":"x"}');
  await page.getByRole('dialog').getByRole('alert').waitFor();
  await page.getByLabel('故事的 JSON').fill(readFileSync('content/stories/late-letter.json', 'utf8'));
  await page.getByText('「迟到的信」没有发现问题').waitFor();
  await button(page, '放进模组').click();
  await page.getByText('16 步，6 个结局').waitFor();
  ok(await overflow(page) <= 0, '编辑器可以粘贴连环故事');
  await shot(page, 'editor-story');
  const storyRow = page.locator('.now').filter({ hasText: '迟到的信' });
  await storyRow.getByRole('button', { name: '修改', exact: true }).click();
  const editStory = page.getByRole('dialog', { name: '修改连环故事', exact: true });
  await editStory.waitFor();
  ok(await editStory.count() === 1 && await editStory.isVisible() && await page.getByRole('dialog').count() === 1,
    'M10-11 修改连环故事弹窗以计算可访问名唯一可见');
  await editStory.getByRole('button', { name: '关闭', exact: true }).click();
  await page.locator('dialog[open]').waitFor({ state: 'detached' });
  await button(page, '粘贴差事').click();
  await page.getByLabel('差事的 JSON').fill(readFileSync('content/errands/dig-well.json', 'utf8'));
  await button(page, '放进模组').click();
  await button(page, '世界与剧本').click();
  await button(page, '粘贴风物志').click();
  await page.getByLabel('风物志的 JSON').fill(JSON.stringify({ id: 'smoke-song', about: null, title: '冒烟的歌', group: '风俗', parts: [{ text: '有人在雾里唱歌。' }] }));
  await button(page, '放进模组').click();
  await page.getByText('风俗，1 段').waitFor();
  ok(await overflow(page) <= 0, '编辑器可以粘贴风物志');
  await button(page, '制度与知识').click();
  await button(page, '粘贴学问').click();
  await page.getByLabel('学问的 JSON').fill(JSON.stringify({ id: 'smoke-knot', name: '试绳', desc: '绳上打几个结，算得清借出去多少粮。', needs: ['k03'], points: 40, materials: 1, helps: { at: 'council', gives: { order: 40 } } }));
  await button(page, '放进模组').click();
  await button(page, '粘贴制度').click();
  await page.getByLabel('制度的 JSON').fill(JSON.stringify({ id: 'smoke-yard', name: '试坊', desc: '晾布的竹架高过屋顶。', posts: ['染头'], career: 'artisan', food: 10, materials: 3, upkeep: 1, needs: 'k-smoke-knot', gives: { materials: 1 } }));
  await button(page, '放进模组').click();
  await page.getByText('每月多产材料 1；维护粮食 1').waitFor();
  ok(await overflow(page) <= 0, '编辑器可以粘贴学问，再粘贴要用它的制度');
  await shot(page, 'editor-civics');
  await button(page, '世界与剧本').click();
  await button(page, '粘贴地方').click();
  await page.getByLabel('地方的 JSON').fill(JSON.stringify([
    { type: 'place', id: 'smoke-isle', name: '雾洲', desc: '江心一片沙地，早晚都看不见岸。', terrain: '沙洲', roads: [{ to: 'p2', months: 1 }], town: { name: '雾洲渡', nation: 'own', clan: 'c-smoke-fog', food: 30, materials: 10, foodMade: 9, foodUsed: 7, materialsMade: 3, materialsUsed: 3 } },
    { type: 'clan', id: 'smoke-fog', name: '雾岛氏', desc: '撑船为生的一家，说话声音很轻。', home: 's-smoke-isle', bloodline: { name: '雾息', desc: '能在水下闭气半刻钟。训练幻术时经验多一成。', skill: 'genjutsu' }, art: { name: '沉篙', desc: '竹篙没进水里，再从脚边出来。', skill: 'taijutsu', minXp: 300, energy: 50, hit: 100, power: 30, distances: [1], area: 'leg' } },
  ]));
  await button(page, '放进模组').click();
  await page.getByText('雾洲渡').first().waitFor();
  ok(await overflow(page) <= 0, '编辑器可以一次粘贴彼此指名的地方与家族');
  await shot(page, 'editor-place');
  await button(page, '家族与职业').click();
  await page.locator('.override input').first().fill('试作之家');
  await page.getByText('没有发现问题').waitFor();
  ok(await overflow(page) <= 0, '编辑器不横向溢出');
  await button(page, '试运行').click();
  await page.getByText('规则触发次数').waitFor();
  await shot(page, 'editor-trial');
  const duration = page.getByRole('combobox', { name: '时长' });
  const report = page.getByText('规则触发次数');
  await duration.selectOption({ label: '5 年' });
  await page.getByText('草稿或时长已变，请重新试运行。').waitFor();
  ok(await report.count() === 0, '切换时长后不再显示旧报告');
  await duration.selectOption({ label: '10 年' });
  const releaseTrial = await holdTrial(page);
  await button(page, '试运行').click();
  await page.locator('.busy progress[max="120"]').waitFor();
  await button(page, '中止').click();
  await releaseTrial();
  await page.getByText('已中止试运行。').waitFor();
  ok(await report.count() === 0, '中止后不显示残缺的试运行报告');
  await duration.selectOption({ label: '1 年' });
  await button(page, '试运行').click();
  await report.waitFor();
  await page.locator('.override input').first().fill('试作新家');
  ok(await report.count() === 0, '草稿有变化时不再显示旧报告');
  await button(page, '撤销').click();
  ok(await report.count() === 0, '撤销后仍须重新试运行');
  await button(page, '试运行').click();
  await report.waitFor();
  await page.getByText('本次试运行共 12 个月。').waitFor();
  ok(await page.getByText(/^迟到的信：\d+$/u).count() === 1 && await page.getByText(/^打井：\d+$/u).count() === 1, '新报告列出连环故事开篇和差事发布次数');
  await page.setViewportSize({ width: 390, height: 844 });
  ok(await overflow(page) <= 0, '手机上模组试运行报告不横向溢出');
  await page.setViewportSize({ width: 1360, height: 900 });
  const [pack] = await Promise.all([page.waitForEvent('download'), button(page, '导出模组').click()]);
  const modFile = join(tmpdir(), `smoke-${process.pid}.shinobimod.json`);
  await pack.saveAs(modFile);
  await page.getByText('已保存到本机').waitFor();
  await button(page, '返回').click();
  await page.locator('input[type=file]').setInputFiles(modFile);
  await page.getByText('已安装「冒烟模组」').waitFor();
  ok(true, '导出的模组能重新安装');
  await shot(page, 'mods');
  const bad = join(tmpdir(), `smoke-${process.pid}-bad.json`);
  writeFileSync(bad, '{"format":"shinobi-mod","script":"alert(1)"}');
  await page.locator('input[type=file]').setInputFiles(bad);
  await page.locator('.notice.bad').waitFor();
  const why = await page.locator('.notice.bad').innerText();
  ok(why.includes('没有写') && !/invalid|expected|required/iu.test(why), '坏模组被拒绝并用中文说明原因');
  await button(page, '新建模组').click();
  await page.getByRole('group', { name: '依赖' }).getByLabel(/冒烟模组/).check();
  await button(page, '规则事件').click();
  await button(page, '添加规则').click();
  await button(page, '添加条件').click();
  await page.getByRole('combobox', { name: '条件', exact: true }).selectOption({ label: '身在某省' });
  await page.getByRole('combobox', { name: '省份', exact: true }).selectOption({ label: '雾洲' });
  await page.getByText('没有发现问题').waitFor();
  ok(await overflow(page) <= 0, '依赖别的模组，就能指名它添加的地方');
  await shot(page, 'editor-lent');
  await page.getByText('已保存到本机').waitFor();
  await button(page, '返回').click();
  await button(page, '新建模组').waitFor();
  await button(page, '返回').click();
  await newWorld(page, '模组世界');
  await page.getByLabel(/冒烟模组/).check();
  await button(page, '创建世界').click();
  await page.getByRole('button', { name: /^直接用/ }).click();
  await page.locator('.shell').waitFor();
  await nav(page, '天下');
  await page.getByRole('row', { name: /试绳/ }).filter({ hasText: '议会：设在国都时每月合法性多 40' }).waitFor();
  ok(await overflow(page) <= 0, '模组添加的学问列在天下一页');
  await shot(page, 'nations-mod');
  await nav(page, '设置');
  ok((await page.locator('main').innerText()).includes('冒烟模组 1.0.0'), '用模组创建世界');

  step = '切换自定方式';
  console.log(step);
  for (const free of [false, true]) {
    const { context, page } = await open(free ? { width: 1360, height: 900 } : { width: 390, height: 844 });
    await newWorld(page, '两份草稿');
    await button(page, '创建世界').press('Enter');
    const choose = (way) => page.getByRole('button', { name: new RegExp('^' + way) }).press('Enter');
    const name = page.getByLabel('姓名');
    const age = page.getByLabel('年龄（月）');
    const skills = page.locator('details.fold > summary', { hasText: '技能经验' });
    const xp = page.getByLabel('体术经验');
    await choose('自由自定');
    await name.fill('阿夏');
    await age.fill('72');
    await skills.press('Enter');
    await xp.fill('310');
    await skills.press('Enter');
    await choose('平衡自定');
    ok(await name.inputValue() === '' && await age.inputValue() === '216' && await page.locator('.points').innerText() === '已用 0 / 100 点', '平衡自定不带入自由自定的姓名、年龄与收起的技能经验');
    await name.fill('阿秋');
    await age.fill('240');
    await skills.press('Enter');
    await xp.fill('300');
    await choose('自由自定');
    ok(await name.inputValue() === '阿夏' && await age.inputValue() === '72' && await xp.inputValue() === '310', '返回自由自定保留原值');
    await choose('平衡自定');
    ok(await name.inputValue() === '阿秋' && await age.inputValue() === '240' && await xp.inputValue() === '300'
      && await page.locator('.points').innerText() === '已用 30 / 100 点' && await overflow(page) <= 0, '返回平衡自定只计算本页的点数');
    if (free) await choose('自由自定');
    await button(page, '创造此人').press('Enter');
    await nav(page, '存档');
    const [file] = await Promise.all([page.waitForEvent('download'), button(page, '导出世界文件').press('Enter')]);
    const { world } = JSON.parse(gunzipSync(readFileSync(await file.path())).toString());
    const me = world.people[world.player.id];
    ok(world.player.unrestricted === free && me.name === (free ? '阿夏' : '阿秋') && world.month - me.born === (free ? 72 : 240)
      && me.skills.taijutsu === (free ? 310 : 300), '导出的主角与所选草稿和自由标记一致');
    await context.close();
  }

  step = '剧本固定开局';
  console.log(step);
  {
    const { context, page } = await open({ width: 390, height: 844 });
    await page.evaluate(() => localStorage.setItem('shinobi-preferences', JSON.stringify({ homeTab: 'news' })));
    await page.reload();
    await button(page, '模组').click();
    await button(page, '新建模组').click();
    await page.getByLabel('标题', { exact: true }).fill('固定开局模组');
    await button(page, '世界与剧本').click();
    await button(page, '添加剧本').click();
    await page.getByLabel('固定种子（留空则由玩家决定）').fill('fixed-start');
    await page.getByLabel('从何时开始').selectOption({ label: '五年之后' });
    await button(page, '安装到本机').click();
    await page.getByText(/已安装「固定开局模组」/).waitFor();
    await button(page, '返回').click();
    await button(page, '安装「四方岁时」').click();
    const seasons = page.getByRole('checkbox', { name: /四方岁时/ });
    await seasons.check();
    await page.getByLabel('组合名称').fill('旧组合');
    await button(page, '保存组合').click();
    await page.getByText('旧组合', { exact: true }).waitFor();
    const installed = page.locator('details').filter({ has: seasons });
    await installed.locator('summary').focus();
    await page.keyboard.press('Enter');
    await button(installed, '卸载').click();
    await button(installed, '确定').click();
    await seasons.waitFor({ state: 'detached' });
    await button(page, '安装「四方岁时」').click();
    await seasons.check();
    const combination = page.getByLabel('组合名称');
    await combination.fill('四方开局');
    await button(page, '保存组合').click();
    const saved = page.getByRole('listitem').filter({ hasText: '四方开局' });
    await saved.getByText('1 个模组').waitFor();
    const fixed = page.getByRole('checkbox', { name: /固定开局模组/ });
    await fixed.check();
    await combination.fill(' 四方开局 ');
    await button(page, '覆盖组合').click();
    await button(page, '算了').click();
    ok(await saved.getByText('1 个模组').isVisible(), '取消覆盖保留原组合');
    await button(page, '覆盖组合').click();
    await fixed.uncheck();
    await fixed.check();
    ok(await button(page, '确定').count() === 0, '改动勾选后旧确认失效');
    await button(page, '覆盖组合').click();
    await combination.fill('四方开局');
    ok(await button(page, '确定').count() === 0, '编辑名称后旧确认失效');
    await button(page, '覆盖组合').click();
    ok(await page.getByText('用所选的 2 个模组覆盖「四方开局」原有的 1 个模组？').isVisible() && await overflow(page) <= 0, '手机上确认列明组合名和覆盖前后的数量');
    await button(page, '确定').click();
    await saved.getByText('2 个模组').waitFor();
    await button(page, '返回').click();
    await newWorld(page, '固定种子世界');
    ok(await button(page, '旧组合（组合已空）').isDisabled(), '卸载后变空的组合不可选用');
    const seed = page.getByRole('textbox', { name: '种子' });
    const pack = page.getByRole('checkbox', { name: /固定开局模组/ });
    const start = page.getByLabel('从何时开始');
    const create = button(page, '创建世界');
    await start.selectOption({ label: '十年之后' });
    const well = page.getByRole('checkbox', { name: /赤沙的最后一口井/ });
    await well.check();
    const useSet = button(page, '四方开局（2 个模组）');
    await useSet.click();
    ok(await seasons.isChecked() && await pack.isChecked() && !(await well.isChecked()), '选用已保存组合替换原有勾选，并选中组合内的剧本');
    ok(await seed.inputValue() === 'fixed-start' && !(await seed.isEditable()) && await button(page, '换一颗').isDisabled(), '剧本固定种子时显示实际种子并禁止随机更换');
    ok(await start.inputValue() === '五年之后' && !(await start.isEditable()) && await overflow(page) <= 0, '手机上可见剧本指定的开局时间');
    const opening = page.locator('.opening-summary');
    ok((await opening.innerText()).includes('6 年 1 月'), '创建前预告剧本实际接手的年月');
    await pack.uncheck();
    ok((await opening.innerText()).includes('11 年 1 月'), '取消剧本时预告恢复到自选年月');
    ok(await seed.inputValue() === 'smoke-4' && await start.locator('option:checked').innerText() === '十年之后', '取消剧本后恢复自选种子与开局时间');
    await button(page, '清空勾选').click();
    ok(!(await seasons.isChecked()) && !(await pack.isChecked()), '清空勾选不删除组合');
    await seed.fill('');
    ok(await create.isDisabled() && (await opening.innerText()).includes('请填入种子'), '普通开局不能使用空种子，创建按钮旁说明原因');
    await useSet.focus();
    await page.keyboard.press('Enter');
    ok(await seasons.isChecked() && await pack.isChecked(), '手动调整后仍能用键盘重新选用原组合');
    ok(await create.isEnabled(), '清空自选种子后仍可使用固定种子的剧本');
    await create.click();
    await page.locator('.shell').waitFor();
    ok(await when(page) === '6 年 1 月', '按剧本指定时间开局');
    const active = page.locator('main .subtabs [aria-pressed=true]');
    ok((await active.innerText()).startsWith('待办'), '剧本自带主角时先看待办，不沿用上一局的消息页');
    await homeTab(page, '目标');
    ok(await page.getByText('决定你是谁', { exact: true }).count() === 0 && await button(page, '去修行').isVisible()
      && await page.locator('.goals li').count() > 0, '剧本保留实际目标和后续指引，跳过选人提示');
    await homeTab(page, '消息');
    await nav(page, '存档');
    await button(page, '回到主菜单').press('Enter');
    await button(page, '继续「固定种子世界」').press('Enter');
    ok((await active.innerText()).startsWith('消息') && await page.evaluate(() => !JSON.parse(localStorage.getItem('shinobi-preferences')).learned.includes('who')), '继续剧本保留消息页，跳过选人不改变全局学习进度');
    await nav(page, '设置');
    await page.getByText('fixed-start', { exact: true }).waitFor();
    ok((await page.locator('main').innerText()).includes('四方岁时 1.0.0'), '组合中的附加模组随剧本开局生效');
    await nav(page, '编年史');
    const history = page.locator('#chronicle');
    const year = history.getByLabel('年份');
    const topic = history.getByLabel('主题');
    const search = history.getByLabel('查找文字');
    const mine = history.getByLabel('只看与我有关的');
    const major = history.getByLabel('略去日常琐事');
    const reset = button(history, '恢复默认筛选');
    await year.selectOption({ label: '第 1 年' });
    ok(await history.locator('.year').count() === 1 && await history.getByRole('heading', { name: '第 1 年' }).isVisible(), '五年后开局可直接查看第一年');
    await topic.selectOption({ label: '邦国' });
    await mine.check();
    await major.check();
    await search.fill('本年没有这条记录');
    ok(await history.getByText('没有符合条件的记录。').isVisible() && await overflow(page) <= 0, '手机组合筛选无结果时不溢出');
    await nav(page, '风物志');
    await nav(page, '编年史');
    ok(await year.locator('option:checked').innerText() === '第 1 年' && await topic.locator('option:checked').innerText() === '邦国'
      && await mine.isChecked() && await major.isChecked() && await search.inputValue() === '本年没有这条记录', '切页返回编年史保留组合筛选');
    await reset.press('Enter');
    ok(await year.locator('option:checked').innerText() === '全部年份' && await topic.locator('option:checked').innerText() === '全部' && await search.inputValue() === '' && !(await mine.isChecked()) && !(await major.isChecked()) && await history.locator('.year').count() > 0, '键盘恢复当前视角的默认筛选并重新显示记录');
    await search.fill('切换视角前的查找');
    await nav(page, '情报');
    await button(page, '全知').click();
    await nav(page, '编年史');
    ok(await search.inputValue() === '' && await major.isChecked(), '切换视角后使用新视角的默认筛选');
    const oldest = history.getByLabel('从最早记录读起');
    await oldest.press('Space');
    const firstYear = history.locator('.year h3').first();
    const forward = button(history, '接着往后读');
    const earliestBatch = await history.locator('.events li').count();
    ok(await firstYear.getAttribute('aria-label') === '第 1 年' && await overflow(page) <= 0, '手机顺读从第一年开始，页面不溢出');
    await forward.press('Enter');
    await nav(page, '人物');
    await nav(page, '编年史');
    ok(await oldest.isChecked() && await history.locator('.events li').count() > earliestBatch, '顺读翻页后切回编年史保留方向和进度');
    await reset.press('Enter');
    ok(!await oldest.isChecked() && await firstYear.getAttribute('aria-label') !== '第 1 年', '恢复默认后从最近的记录读起');
    const more = button(history, '再往前翻');
    const firstBatch = await history.locator('.events li').count();
    await more.click();
    ok(await history.locator('.events li').count() > firstBatch, '全知视角可以翻看更早的记录');
    const expanded = await history.locator('.events li').count();
    await nav(page, '人物');
    await nav(page, '编年史');
    ok(await history.locator('.events li').count() === expanded && await reset.isEnabled(), '切页后保留已展开记录，仅翻页也能恢复默认');
    await reset.click();
    ok(await history.locator('.events li').count() === firstBatch && await more.isVisible(), '恢复默认筛选后从首批记录开始');
    await major.uncheck();
    await reset.click();
    ok(await major.isChecked() && await reset.isDisabled(), '全知视角恢复默认时略去日常琐事');
    await major.uncheck();
    await search.fill('仅本次打开时使用');
    ok(await page.evaluate(() => !JSON.stringify(localStorage).includes('仅本次打开时使用')), '查找文字不写入本机偏好');
    await nav(page, '存档');
    await button(page, '回到主菜单').click();
    await button(page, '打开').first().click();
    await page.locator('.shell').waitFor();
    await nav(page, '编年史');
    ok(await search.inputValue() === '' && await major.isChecked() && await reset.isDisabled(), '重新打开同一存档不带入查找文字或筛选');
    await context.close();
  }

  step = '自带的剧本包';
  console.log(step);
  await nav(page, '存档');
  await button(page, '回到主菜单').click();
  await newWorld(page, '赤沙世界');
  await page.getByRole('checkbox', { name: /赤沙的最后一口井/ }).check();
  ok(await page.getByRole('textbox', { name: '种子' }).isEditable() && await button(page, '换一颗').isEnabled(), '剧本未指定种子时仍能自行选择');
  // 暂缓这一次组合检查，等玩家点中止后再交给后台，避免测试依赖机器速度。
  await page.evaluate(() => {
    const send = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (message, ...args) {
      if (message.method !== 'checkSet') return send.call(this, message, ...args);
      Worker.prototype.postMessage = send;
      window.resumeModCheck = () => send.call(this, message, ...args);
    };
  });
  await button(page, '创建世界').click();
  await page.waitForFunction(() => typeof window.resumeModCheck === 'function');
  await button(page, '中止').click();
  await page.evaluate(() => {
    window.resumeModCheck();
    delete window.resumeModCheck;
  });
  await settled(page);
  ok(await button(page, '创建世界').isVisible() && await page.getByRole('checkbox', { name: /赤沙的最后一口井/ }).isChecked(), '模组检查中止后留在创建页并保留勾选');
  await page.getByText('已取消创建。').waitFor();
  await button(page, '创建世界').click();
  await page.locator('.shell').waitFor();
  await homeTab(page, '目标');
  ok(await page.locator('.goals li').count() >= 3, '用自带的剧本包创建世界并看到目标');
  await shot(page, 'pack');

  step = '童年开局';
  console.log(step);
  const kid = await open({ width: 390, height: 844 });
  await kid.page.evaluate(() => localStorage.setItem('shinobi-preferences', JSON.stringify({ homeTab: 'goals' })));
  await kid.page.reload();
  await newWorld(kid.page, '童年世界');
  await button(kid.page, '创建世界').click();
  await kid.page.locator('.start').waitFor();
  await kid.page.getByText('从童年开始', { exact: true }).click();
  await shot(kid.page, 'child-choose');
  await button(kid.page, '从六岁开始').click();
  await kid.page.locator('.roads').first().waitFor();
  ok(await kid.page.getByText('还是个孩子').count() === 1 && await kid.page.locator('.first-month').count() === 0, '上次停在目标页签，新开六岁主角仍先看到决定，不提示成人修习');
  ok(await overflow(kid.page) <= 0, '手机上童年开局不横向溢出');
  await shot(kid.page, 'child-start');
  let answered = 0;
  let rite = false;
  for (let i = 0; i < 80 && !rite; i += 1) {
    if (await kid.page.locator('.roads').count() > 0) {
      rite = await kid.page.getByRole('heading', { name: '成年礼' }).count() > 0;
      if (rite) await shot(kid.page, 'child-rite');
      const open = await kid.page.locator('.roads').count();
      await kid.page.locator('.roads').first().locator('button[aria-disabled="false"]').first().click();
      await kid.page.waitForFunction((count) => document.querySelectorAll('.roads').length < count, open);
      await settled(kid.page);
      answered += 1;
    } else {
      const before = await when(kid.page);
      await button(kid.page, '过到下一件事').click();
      await kid.page.waitForFunction((old) => document.querySelector('.when strong')?.textContent !== old, before);
      await settled(kid.page);
    }
  }
  ok(rite && answered >= 18, `一路过到成年礼，共拿了 ${answered} 次主意`);
  await shot(kid.page, 'child-grown');

  step = '手机';
  console.log(step);
  const phone = await open({ width: 390, height: 844 });
  await phone.page.waitForTimeout(1500);
  await shot(phone.page, 'phone-menu');
  await newWorld(phone.page, '手机世界');
  await button(phone.page, '创建世界').click();
  await phone.page.locator('.start').waitFor();
  const phonePreview = phone.page.locator('.start-preview');
  ok(/\d+\s*岁/.test(await phonePreview.innerText()) && await phonePreview.locator('.doll').isVisible(), '开局预览显示预选主角的年龄和肖像');
  await shot(phone.page, 'phone-start');
  for (const way of ['选一个人', '从童年开始', '从出生开始', '自由自定', '平衡自定']) {
    await phone.page.getByText(way, { exact: true }).click();
    if (way === '选一个人') {
      await phone.page.getByRole('combobox', { name: '出生国' }).selectOption({ label: '不限' });
      const people = phone.page.getByRole('combobox', { name: '人物' });
      const selected = await people.locator('option:checked').innerText();
      const preview = await phone.page.locator('.way .start-preview strong').innerText();
      ok(await people.locator('option').count() > 60 && selected.startsWith(preview + '，') && preview === await phonePreview.first().locator('strong').innerText(), '不限出生国时，六十人之后的预选人物仍在列表中，选项与预览一致');
    }
    ok(await phone.page.locator('.start .button.main').count() === 1 && await phone.page.locator('.way .button.main').isVisible(), `展开「${way}」后只有这一种开局方式突出显示`);
    const wide = await overflow(phone.page);
    if (wide > 0) throw new Error(`手机上开局「${way}」横向溢出 ${wide} 像素`);
    await shot(phone.page, `phone-start-${way}`);
  }
  await phone.page.getByText('平衡自定', { exact: true }).click();
  await phone.page.getByRole('button', { name: /^直接用/ }).click();
  await phone.page.locator('.shell').waitFor();
  const railPhone = phone.page.locator('.rail');
  ok((await railPhone.locator('button').allInnerTexts()).join('、') === '近况、角色、家族、世界、更多', '手机五个常用入口按顺序排列');
  const morePage = button(railPhone, '更多');
  await morePage.press('Enter');
  const moreDialog = phone.page.getByRole('dialog', { name: '更多页面' });
  ok((await moreDialog.locator('button').allInnerTexts()).slice(1).join('、') === '人物、榜单、编年史、风物志、存档、设置', '更多菜单保留人物、记载和系统的全部入口');
  await phone.page.keyboard.press('Escape');
  await moreDialog.waitFor({ state: 'hidden' });
  ok(await morePage.evaluate(el => document.activeElement === el), '退出更多菜单后焦点回到入口');
  await button(railPhone, '角色').press('Enter');
  await phone.page.locator('#train').waitFor();
  await groupTab(phone.page, '装备');
  ok(await phone.page.locator('#gear').isVisible(), '角色页两步可查装备');
  await groupTab(phone.page, '修炼');
  await button(railPhone, '家族').press('Enter');
  await groupTab(phone.page, '族中');
  await nav(phone.page, '近况');
  await button(railPhone, '家族').press('Enter');
  await phone.page.locator('#tree').waitFor();
  ok(true, '即使上次查看族中，手机从近况一次进入族谱');
  await nav(phone.page, '近况');
  await button(phone.page, '查看族谱').focus();
  await button(phone.page, '查看族谱').press('Enter');
  await phone.page.locator('#tree').waitFor();
  await button(railPhone, '近况').press('Enter');
  await phone.page.waitForFunction(() => document.activeElement?.textContent === '查看族谱');
  ok(await button(phone.page, '休养三个月').isVisible(), '返回近况时焦点回到族谱入口，也可直接安排休养');
  for (const name of PAGES) {
    step = `手机${name}`;
    await nav(phone.page, name);
    if (name === '家族') {
      const tree = phone.page.locator('#tree');
      const chosen = tree.locator('.tree-node[aria-pressed=true]');
      const self = await chosen.locator('b').innerText();
      await chosen.press('ArrowUp');
      const parent = await chosen.locator('b').innerText();
      ok(parent !== self && await chosen.evaluate((el) => el === document.activeElement && el.clientWidth >= 140), '族谱方向键可选父母，焦点跟随所选人物');
      for (const view of ['血脉', '权力', '关系', '家族']) await button(tree, view).press('Enter');
      ok(await chosen.locator('b').innerText() === parent, '四个视图间切换保留所选人物');
      await button(tree, '折叠后代').press('Enter');
      ok(await tree.locator('.tree-node .tree-self').count() === 0, '折叠后代时不会从伴侣一边绕回');
      await button(tree, '展开后代').press('Enter');
      await chosen.press('Home');
      const searchKin = tree.getByRole('searchbox');
      const scope = tree.getByLabel('名单范围');
      await searchKin.fill(parent);
      await scope.selectOption({ label: '图中人物' });
      await searchKin.fill('');
      ok(await scope.isVisible() && await scope.locator('option:checked').innerText() === '图中人物', '清空姓名后名单仍显示当前范围');
      await searchKin.press('ArrowDown');
      ok(await tree.locator('.tree-directory li button').first().evaluate(el => el === document.activeElement), '向下键进入名单首项');
      const firstKin = tree.locator('.tree-directory li button').first();
      await firstKin.dispatchEvent('keydown', { key: 'Escape', isComposing: true });
      ok(await firstKin.evaluate(el => el === document.activeElement), '输入法组字期间退出键不收起名单');
      await phone.page.keyboard.press('Escape');
      ok(!await scope.isVisible() && await searchKin.evaluate(el => el === document.activeElement), '从名单按退出键收起并返回查找框');
      await searchKin.fill(parent);
      await searchKin.press('Escape');
      ok(!await scope.isVisible(), '退出键收起名单');
      await searchKin.fill(parent);
      ok(await scope.locator('option:checked').innerText() === '全部已知人物', '重新搜索时恢复全部已知人物');
      await searchKin.dispatchEvent('keydown', { key: 'Enter', isComposing: true });
      ok(await scope.isVisible() && await chosen.locator('b').innerText() === self, '输入法选字时回车不切换人物');
      await searchKin.press('Enter');
      await tree.locator('.tree-directory').waitFor({ state: 'hidden' });
      ok(await chosen.locator('b').innerText() === parent && await overflow(phone.page) <= 0, '手机从名单查人并居中，不撑宽页面');
      await button(tree, '回到自己').press('Enter');
      ok(await chosen.locator('b').innerText() === self, '键盘可回到自己');
      ok(await button(tree, '回到自己').evaluate((el) => el === document.activeElement &&
        el.getBoundingClientRect().top >= document.querySelector('.top').getBoundingClientRect().bottom), '回到自己后焦点留在按钮上，时间栏不遮挡');
      await searchKin.fill(parent);
      await searchKin.press('ArrowDown');
      await phone.page.keyboard.press('Enter');
      ok(await chosen.locator('b').innerText() === parent, '名单首项可用回车选人');
      await button(tree, '回到自己').press('Enter');
      ok(await chosen.locator('b').innerText() === self && await button(tree, '回到自己').evaluate(el => el === document.activeElement &&
        el.getBoundingClientRect().top >= document.querySelector('.top').getBoundingClientRect().bottom), '从首项选人后立刻返回，焦点仍在回到自己按钮上');
      await searchKin.fill(self);
      ok(await tree.evaluate(async (el) => {
        el.querySelector('.tree-directory li button').click();
        // 只观察本次选人提交，不能留到下一帧再抢走后续操作的焦点。
        await Promise.resolve();
        return document.activeElement === el.querySelector('.tree-node[aria-pressed=true]');
      }), '名单重选本人时，焦点随本次选人回到画布');
      await shot(phone.page, 'phone-family');
    }
    if (name === '秘境') {
      const tabs = await phone.page.locator('main .mystery-tabs button').evaluateAll(items => items.map(item => {
        const rect = item.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(item);
        return { width: rect.width, height: rect.height, lines: range.getClientRects().length };
      }));
      ok(tabs.length === 4 && tabs.every(t => t.width >= 44 && t.height >= 44 && t.lines === 1), '手机秘境分组文字不折行，触控区域至少四十四像素');
    }
    const wide = await overflow(phone.page);
    if (wide > 0) throw new Error(`手机上${name}横向溢出 ${wide} 像素`);
    if (['近况', '地图', '修行', '秘境', '编年史', '设置'].includes(name)) await shot(phone.page, `phone-${PAGES.indexOf(name)}`);
  }
  ok(true, '390 像素宽下十六个页面都不横向溢出');

  step = '手机首月修习';
  console.log(step);
  // 记住另一个分组，验证首月入口能直接带到修习区。
  await nav(phone.page, '修行');
  await groupTab(phone.page, '招式');
  await nav(phone.page, '近况');
  const firstMonth = phone.page.locator('main .first-month');
  await button(firstMonth, '安排一次修习').press('Enter');
  await phone.page.locator('#train').getByLabel('月数').fill('24');
  const practice = phone.page.locator('#train');
  await button(practice, '连续修习').press('Enter');
  const planner = phone.page.getByRole('dialog', { name: '连续修习' });
  const planMonths = planner.getByLabel('修习月数');
  // macOS 上全选是 Command+a，Control+a 只会把光标移到开头。
  await planMonths.press(`${process.platform === 'darwin' ? 'Meta' : 'Control'}+a`);
  await phone.page.keyboard.press('1');
  await phone.page.keyboard.press('2');
  await phone.page.keyboard.press('Tab');
  ok(await planMonths.inputValue() === '12' && (await planner.locator('.practice-ledger strong').innerText()).includes('练满 12 个月')
    && await planner.getByRole('progressbar', { name: '连续修习进度' }).getAttribute('max') === '12', '快速键入十二个月后立即移焦，输入值、目标和进度上限一致');
  await planner.getByRole('combobox', { name: '方式' }).selectOption({ label: '苦修，每月一钱' });
  ok(await button(planner, '开始推进').isDisabled() && await button(planner, '单步').isDisabled()
    && (await planner.innerText()).includes('预算') && await planner.evaluate(el => el.scrollWidth <= el.clientWidth), '手机上零预算不能自动苦修，计划窗口不横向溢出');
  await button(planner, '取消计划').press('Enter');
  ok(await when(phone.page) === '1 年 1 月' && await practice.locator('.training-plan').count() === 0, '取消未开始的计划不发命令也不过月');
  const regular = practice.getByRole('button', { name: /^修习，/ });
  await regular.press('Enter');
  await practice.locator('.training-plan').waitFor();
  ok((await practice.innerText()).includes('共 24 个月，尚未结算') && await regular.getAttribute('aria-disabled') === 'true'
    && await practice.locator('.training-result').count() === 0, '安排修习不预报成果，不能重复按键重置计划');
  await nav(phone.page, '近况');
  await phone.page.locator('.now .stitches').waitFor();
  ok(await phone.page.locator('.now .stitches i').count() === 24 && await overflow(phone.page) <= 0, '手机近况能完整显示二十四个月的修习进度');
  const dismissTraining = button(phone.page.locator('.notices'), '知道了');
  if (await dismissTraining.isVisible()) await dismissTraining.click();
  await button(phone.page, '停下').press('Enter');
  const confirmStop = phone.page.locator('.now .confirm');
  await button(confirmStop, '算了').focus();
  await phone.page.evaluate(() => window.scrollTo(0, 0));
  await phone.page.keyboard.press('Shift+Tab');
  ok(await button(confirmStop, '确定').evaluate((el) => {
    const box = el.getBoundingClientRect();
    const rail = document.querySelector('.rail').getBoundingClientRect();
    const space = parseFloat(getComputedStyle(document.documentElement).scrollPaddingBottom);
    return space >= rail.height + 5 && el.matches(':focus-visible') && box.bottom + 5 <= rail.top && el.contains(document.elementFromPoint(box.left + box.width / 2, box.bottom - 1));
  }), '手机键盘移到停下确认时，按钮和焦点圈都在底栏上方');
  await button(confirmStop, '算了').press('Enter');
  await button(phone.page, '过一个月').click();
  await phone.page.locator('.when strong').filter({ hasText: '1 年 2 月' }).waitFor();
  ok(await firstMonth.count() === 0, '按回车从首月引导进入修习，安排普通修习并过一个月后引导消失');
  await nav(phone.page, '修行');
  const receipt = practice.locator('.training-result');
  ok((await receipt.innerText()).includes('已练 1/24 个月') && (await receipt.innerText()).includes('修习消耗 110 能量')
    && await practice.locator('.training-skill').getByRole('meter', { name: '体术到下一境的进度' }).isVisible() && await overflow(phone.page) <= 0, '推进一次后切页仍能看见实际修习结果和可读的进度');
  await regular.press('Enter');
  ok((await practice.locator('.training-plan').innerText()).includes('剩 23 个月'), '再次按下相同修习保留进度');
  const [phoneName, phoneBranch] = (await phone.page.locator('.when span').innerText()).split('，');
  await nav(phone.page, '存档');
  await button(phone.page, '回到主菜单').click();
  const phoneResume = await phone.page.locator('.resume-world').innerText();
  ok(['手机世界', phoneBranch, phoneName].every(value => value && phoneResume.includes(value)) && await overflow(phone.page) <= 0, '手机菜单的续玩区显示世界、分支和主角姓名，页面不横向溢出');

  const phoneSearch = phone.page.getByRole('searchbox', { name: '查找世界、分支或主角' });
  for (const word of ['机世', '没有这个人', phoneName]) {
    await phoneSearch.fill(word);
    const expected = word === '没有这个人' ? 0 : 1;
    ok(await button(phone.page, '打开').count() === expected && await overflow(phone.page) <= 0, `手机查找「${word}」时结果正确且不横向溢出`);
  }

  step = '夜间缺图';
  await phone.page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await phone.page.route('**/*.webp', route => route.fulfill({ contentType: 'image/webp', body: 'invalid' }));
  await phone.page.reload();
  await phone.page.locator('.cover .map').waitFor();
  await button(phone.page, '打开').click();
  await nav(phone.page, '近况');
  await phone.page.locator('main svg.doll').first().waitFor();
  await phone.page.locator('main .masthead').waitFor({ state: 'hidden' });
  ok(await overflow(phone.page) <= 0, '夜间缺图时封面改用地图，人物改用木偶像，页头不留空框');

  step = '手机连续修习';
  await nav(phone.page, '修行');
  await button(practice, '停下').press('Enter');
  await button(practice, '确定').press('Enter');
  await practice.locator('.training-plan').waitFor({ state: 'hidden' });
  await button(practice, '连续修习').press('Enter');
  await planner.getByLabel('修习月数').fill('1');
  await button(planner, '10×').press('Enter');
  const target = planner.locator('.practice-ledger strong');
  await target.filter({ hasText: '练满 1 个月' }).waitFor();
  ok(await button(planner, '开始推进').isEnabled(), '面板显示练满 1 个月，且可以开始推进');
  await button(planner, '开始推进').press('Enter');
  await button(planner, '查看结果').waitFor();
  ok((await planner.innerText()).includes('已过 1 个月，修习 1 个月，休养 0 个月') && await when(phone.page) === '1 年 3 月', '十倍速到达单月目标即停，区分自然月和实练月');
  await button(planner, '查看结果').press('Enter');
  ok(await practice.locator('.training-result').isVisible() && await overflow(phone.page) <= 0, '键盘可返回修行页核对真实月结');

  step = '手机消息与待办';
  await nav(phone.page, '近况');
  await homeTab(phone.page, '消息');
  const inbox = phone.page.locator('#messages');
  const selectNews = (label) => inbox.getByLabel('筛选消息').selectOption({ label });
  await selectNews('日常');
  await inbox.locator('details summary').first().press('Enter');
  ok(await inbox.locator('details[open] .events li').count() >= 1, '日常合并后能用键盘翻开明细');
  await selectNews('全部');
  await button(inbox, '这页全读').press('Enter');
  await selectNews('未读');
  ok(!await inbox.locator('.dispatch').count() && await overflow(phone.page) <= 0, '已读后能筛出未读，手机消息不越出页面');
  await nav(phone.page, '修行');
  await button(practice, '连续修习').press('Enter');
  await planner.getByLabel('修习月数').fill('12');
  await button(planner, '10×').press('Enter');
  await button(planner, '开始推进').press('Enter');
  await button(planner, '查看近况').press('Enter');
  await homeTab(phone.page, '消息');
  const pause = phone.page.locator('[data-pauses]');
  const summons = inbox.locator('.dispatch[data-level="待办"]').filter({ hasText: '应召出战' });
  await summons.waitFor();
  const pauseId = await summons.getAttribute('data-notice');
  ok(await pause.getAttribute('data-pauses') === pauseId && await inbox.locator('.dispatch[data-notice="' + pauseId + '"]').count() === 1, '快速推进遇军令只停一次，停下的缘由和待办共用同一条消息');
  await button(pause, '有事等你决定').press('Enter');
  await phone.page.waitForFunction(() => document.activeElement?.matches('.dispatch[data-level="待办"]'));
  await button(summons, '标为已读').press('Enter');
  await button(summons, '去处理').press('Enter');
  const decision = phone.page.locator('#decision-summons');
  ok(await decision.evaluate(el => document.activeElement === el && el.getBoundingClientRect().top >= document.querySelector('.top').getBoundingClientRect().bottom), '已读不替玩家答复，跳转后待办焦点避开时间栏');
  const stoppedAt = await when(phone.page);
  await button(decision, '留下不去').press('Enter');
  await phone.page.waitForFunction(() => document.activeElement?.matches('.practice-next button'));
  await button(phone.page, '继续修习').press('Enter');
  await button(planner, '继续推进').waitFor();
  ok(await when(phone.page) === stoppedAt && await planner.getByLabel('剩余预算（钱）').inputValue() === '0', '答复后回到原计划，不额外过月，恢复前重查授权');
  await button(planner, '关闭').press('Enter');

  step = '保护暂停的修习计划';
  await nav(phone.page, '存档');
  await button(phone.page, '回到主菜单').click();
  await newWorld(phone.page, '计划世界');
  await button(phone.page, '创建世界').click();
  await phone.page.getByRole('button', { name: /^直接用/ }).click();
  await nav(phone.page, '修行');
  await button(practice, '连续修习').press('Enter');
  await planner.getByLabel('修习月数').fill('6');
  await planner.getByLabel('剩余预算').fill('3');
  await button(planner, '单步').press('Enter');
  await button(planner, '继续推进').waitFor();
  await button(planner, '关闭').press('Enter');
  const pausedMonth = await when(phone.page);
  await phone.page.reload();
  await button(phone.page, '继续「计划世界」').click();
  await nav(phone.page, '修行');
  const resumePlan = button(practice, '查看上次的体术计划');
  await resumePlan.press('Enter');
  ok(await planner.getByLabel('剩余预算').inputValue() === '0' && await planner.getByLabel('修习月数').inputValue() === '6'
    && await when(phone.page) === pausedMonth, '重读存档保留目标，不恢复预算或自动推进');
  await button(planner, '关闭').press('Enter');
  await button(practice, '连续修习').press('Enter');
  const replacePlan = planner.getByRole('checkbox', { name: /替换上次的体术计划/ });
  ok(await button(planner, '单步').isDisabled() && await button(planner, '开始推进').isDisabled()
    && (await planner.innerText()).includes('练满 6 个月，已练 1 个月') && await planner.evaluate(el => el.scrollWidth <= el.clientWidth), '新计划提示旧目标，确认前不能单步或开始');
  await replacePlan.press('Space');
  ok(await button(planner, '开始推进').isEnabled() && await button(planner, '单步').isEnabled(), '确认替换后可开始或单步');
  await button(planner, '取消计划').press('Enter');
  ok(await resumePlan.isVisible() && await when(phone.page) === pausedMonth, '勾选后取消新计划仍保留暂停的计划');
  await button(practice, '连续修习').press('Enter');
  const targetMonths = planner.getByLabel('修习月数');
  await targetMonths.fill('4');
  await targetMonths.press('Tab');
  const fourMonths = planner.locator('.practice-ledger strong').filter({ hasText: '练满 4 个月' });
  await fourMonths.waitFor();
  ok(!await replacePlan.isChecked(), '重新打开新计划需要重新确认');
  await replacePlan.press('Space');
  await button(planner, '单步').press('Enter');
  await button(planner, '继续推进').waitFor();
  ok(await fourMonths.isVisible() && await replacePlan.count() === 0, '首步结算保留新目标并撤下替换提示');
  await button(planner, '关闭').press('Enter');
  await resumePlan.press('Enter');
  await fourMonths.waitFor();
  ok(await targetMonths.inputValue() === '4', '首步保存后重开，修习月数与新目标一致');
  ok(await replacePlan.count() === 0, '继续已保存的计划无需再次确认');
  await button(planner, '取消计划').press('Enter');

  if (errors.length > 0) throw new Error(`页面报错：\n${errors.join('\n')}`);
  console.log('浏览器冒烟全部通过');
} catch (error) {
  console.error(`「${step}」失败：${error.message}`);
  if (errors.length > 0) console.error(errors.join('\n'));
  if (shots !== null) for (const context of browser.contexts()) for (const page of context.pages()) await page.screenshot({ path: join(shots, 'failure.png') });
  process.exitCode = 1;
} finally {
  await browser.close();
  server?.kill();
}
