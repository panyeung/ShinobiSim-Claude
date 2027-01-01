// 合仓 GAP-EVID-PACE 真浏览器补证：B02 修行对账、B24 长推进取消（含 A3 前缀）与 M10-13 同 profile 双页补证。
// 需先 npm run build。默认端口 4191，可用 EVIDENCE_PORT 覆盖；产物只写 .tmp/，不提交。
import { spawn } from 'node:child_process';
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

    const sessionTest = readFileSync(join(ROOT, 'tests/store/session.test.ts'), 'utf8');
    ok(sessionTest.includes('lock: async () => () => {}') && sessionTest.includes('另一页已实练一月')
      && sessionTest.includes('expect(await stored()).toBe(before)'),
    'M10-13 无 Web Locks 路径的旧写 BRANCH_CHANGED 零覆盖由 tests/store/session.test.ts:14–45 覆盖（脚本引用，不重复造）');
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
