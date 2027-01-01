// 合仓 GAPFIX-B23 真实浏览器补测：设置页沙盒入口默认隐藏与影响提示、可选关注身故暂停。
// 先 npm run build，再 node tools/consolidation-smoke-sandbox.mjs。默认端口 4189，可用 EVIDENCE_PORT 覆盖。
// 产物只写 .tmp/，不写本机绝对路径。
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { chromium } from 'playwright-core';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.EVIDENCE_PORT ?? 4189);
const BASE_URL = `http://localhost:${PORT}/`;
const TMP = join(ROOT, '.tmp');
if (!existsSync(join(ROOT, 'dist', 'index.html'))) {
  console.error('没有 dist：请先执行 npm run build。');
  process.exit(2);
}
mkdirSync(TMP, { recursive: true });

// ---- 文案与拒绝原因从源码读取，不在脚本里另钉一份 ----
const readSource = (relative) => readFileSync(join(ROOT, relative), 'utf8');
const reasonOf = (code) => {
  const found = readSource('src/engine/reasons.ts').match(new RegExp(`${code}: '([^']+)'`));
  if (found === null) throw new Error(`读不到拒绝原因：${code}`);
  return found[1];
};
const R = { sandboxOff: reasonOf('SANDBOX_OFF') };
const pauseSource = readSource('src/ui/text.ts');
const PAUSE_WATCHED = pauseSource.match(/watched: '([^']+)'/)?.[1] ?? '你关注的人去世了';
const SANDBOX_HINT = '这里的改动会把此存档永久标为沙盒。关掉这个开关只是收起这些操作，不会撤销已经改过的东西。';
const WATCH_SEED = 'gap-sandbox-b23';
const ENTRY_SEED = 'gap-sandbox-ui';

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
  return condition;
};
const step = (text) => console.log(`\n${text}`);
const button = (scope, name, exact = true) => scope.getByRole('button', { name, exact });
const whenText = async (page) => (await page.locator('.when strong').innerText()).trim();
const monthText = (month) => `${Math.floor(month / 12) + 1} 年 ${(month % 12) + 1} 月`;
const eventsFingerprint = (events) => createHash('sha256').update(JSON.stringify(events), 'utf8').digest('hex');
const field = (scope, label) => scope.getByText(label, { exact: true }).first().locator('xpath=ancestor::label[contains(@class,"field")]');

const NAV_GROUPS = { home: '近况', saves: '系统', settings: '系统' };
const PAGE_NAMES = { home: '近况', saves: '存档', settings: '设置' };
async function nav(page, id) {
  const group = NAV_GROUPS[id];
  const rail = page.locator('.rail');
  await rail.waitFor();
  await rail.getByRole('button', { name: group, exact: true }).click();
  if (group === '系统') await page.locator('main .page-tabs').getByRole('button', { name: new RegExp(`^${PAGE_NAMES[id]}`) }).click();
  await page.waitForFunction((name) => document.querySelector('main.page > h1')?.textContent === name, PAGE_NAMES[id]);
}

const listen = (page, tag) => {
  page.on('pageerror', (error) => pageErrors.push(`${tag}：${error.message}`));
  page.on('console', (message) => { if (message.type() === 'error') pageErrors.push(`${tag}：${message.text()}`); });
  page.setDefaultTimeout(20000);
};
const openFresh = async () => {
  const context = await browser.newContext({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: 1, locale: 'zh-CN', acceptDownloads: true });
  const page = await context.newPage();
  listen(page, '页面');
  await page.goto(BASE_URL);
  return { context, page };
};

const waitAdvance = async (page, before, timeout = 90000) => {
  await page.waitForFunction((prev) => {
    const text = document.querySelector('.when strong')?.textContent?.trim() ?? '';
    return text !== '' && text !== prev && document.querySelector('.busy') === null;
  }, before, { timeout });
  await page.locator('.busy').waitFor({ state: 'detached', timeout: 5000 }).catch(() => undefined);
  return whenText(page);
};

const dismissNotices = async (page) => {
  for (let i = 0; i < 4; i += 1) {
    const notice = page.locator('.notices .notice').last();
    if ((await notice.count()) === 0) return;
    await notice.getByRole('button', { name: '知道了' }).click({ timeout: 1000 }).catch(() => undefined);
    await page.waitForTimeout(100);
  }
};
const waitNotice = async (page, timeout = 20000) => {
  const item = page.locator('.notices .notice').last();
  await item.waitFor({ state: 'visible', timeout });
  const text = (await item.innerText()).trim();
  await item.getByRole('button', { name: '知道了' }).click({ timeout: 2000 }).catch(() => undefined);
  await page.waitForTimeout(120);
  return text;
};

const openWorld = async (page, name, seed) => {
  await page.getByText('还没有世界').waitFor();
  await button(page, '开始新的世界').click();
  await page.getByLabel('世界的名字（可不填）').fill(name);
  await page.getByRole('textbox', { name: '种子' }).fill(seed);
  await button(page, '创建世界').click();
  await page.locator('.start').waitFor({ timeout: 60000 });
  await page.getByRole('button', { name: /^直接用/ }).click();
  await page.locator('.shell').waitFor({ timeout: 60000 });
};

const exportSave = async (page, tag) => {
  await nav(page, 'saves');
  await page.locator('#share').waitFor();
  const target = join(TMP, `gap-sandbox-${process.pid}-${tag}.shinobi`);
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 120000 }),
    button(page, '导出世界文件').click(),
  ]);
  await download.saveAs(target);
  return JSON.parse(gunzipSync(readFileSync(target)).toString('utf8'));
};

const openReport = async (page) => {
  await page.locator('#decisions').getByRole('button', { name: /^消息/ }).click();
  await page.locator('#messages').waitFor({ timeout: 10000 });
};
const pauseBannerOf = async (page) => {
  const banner = page.locator('main .banner[data-pauses]');
  if ((await banner.count()) === 0) return null;
  return { text: (await banner.first().innerText()).trim(), keys: (await banner.first().getAttribute('data-pauses')) ?? '' };
};

const scenarioSandboxEntry = async () => {
  step('一、设置页沙盒入口默认隐藏与影响提示');
  const { context, page } = await openFresh();
  try {
    await openWorld(page, '沙盒入口世界', ENTRY_SEED);
    const base = await exportSave(page, 'entry-base');
    const baseCount = base.world.people.length;
    ok(base.world.player.sandboxed === false && base.world.settings.lifespanBP === 10000 && base.world.settings.manualBirth === false,
      'B23 基线：未改沙盒前 sandboxed=false、lifespanBP=10000、manualBirth=false');

    await nav(page, 'settings');
    const sandbox = page.locator('#sandbox');
    const toggle = sandbox.getByRole('checkbox', { name: '显示沙盒操作' });
    ok(await toggle.count() === 1 && await toggle.isVisible() && !(await toggle.isChecked()), 'B23 设置「沙盒」区有本地展示开关且默认关闭');
    ok(await sandbox.getByLabel('寿命（一万为常态）').count() === 0, 'B23 默认关闭时不渲染寿命输入');
    ok(await sandbox.getByRole('checkbox', { name: '允许手动添加新生儿' }).count() === 0, 'B23 默认关闭时不渲染手动出生勾选');
    ok(await button(sandbox, '应用').count() === 0, 'B23 默认关闭时不渲染应用按钮');
    ok(await button(sandbox, '添加新生儿').count() === 0 && await sandbox.getByText('父母之一', { exact: true }).count() === 0,
      'B23 默认关闭时不渲染父母选择与添加新生儿控件');
    ok(await sandbox.getByText(SANDBOX_HINT, { exact: true }).count() === 0, 'B23 默认关闭时不显示影响提示');

    await toggle.check();
    ok(await sandbox.getByText(SANDBOX_HINT, { exact: true }).count() === 1, 'B23 开启后显示固定的永久沙盒与不撤销提示');
    ok(await sandbox.getByLabel('寿命（一万为常态）').isVisible()
      && await sandbox.getByRole('checkbox', { name: '允许手动添加新生儿' }).isVisible()
      && await button(sandbox, '应用').isVisible()
      && await button(sandbox, '添加新生儿').isVisible()
      && await sandbox.getByText('父母之一', { exact: true }).isVisible(),
    'B23 开启后渲染寿命、手动出生、应用、父母选择与添加新生儿全部操作');

    await button(sandbox, '应用').click();
    await sandbox.getByRole('group', { name: '确认' }).waitFor();
    ok(await button(page, '确定').isVisible() && await button(page, '算了').isVisible(), 'B23 开启后点应用出现「确定」与「算了」');
    const applyConfirm = sandbox.getByRole('group', { name: '确认', exact: true });
    ok(await applyConfirm.count() === 1 && await applyConfirm.isVisible()
      && (await applyConfirm.innerText()).includes('存档会永久标记为沙盒。')
      && await applyConfirm.getByRole('button', { name: '确定', exact: true }).count() === 1
      && await applyConfirm.getByRole('button', { name: '算了', exact: true }).count() === 1
      && await page.locator('dialog[open]').count() === 0,
    'M10-11 沙盒应用为行内确认组：group 名为「确认」，写明存档会永久标记为沙盒，含确定与算了且不是模态');
    await toggle.uncheck();
    ok(await button(page, '确定').count() === 0 && await button(page, '算了').count() === 0
      && await sandbox.getByLabel('寿命（一万为常态）').count() === 0,
    'B23 关闭开关立即隐藏操作控件并卸载挂起的「确定」「算了」');
    await toggle.check();
    ok(await button(page, '确定').count() === 0, 'B23 重新开启后不保留上次挂起的确认');

    const afterToggle = await exportSave(page, 'entry-after-toggle');
    ok(afterToggle.world.revision === base.world.revision && afterToggle.hash === base.hash
      && eventsFingerprint(afterToggle.events) === eventsFingerprint(base.events),
    'B23 开关只写本地偏好：世界的 revision、hash 与导出档不变');

    await nav(page, 'settings');
    const sandboxApply = page.locator('#sandbox');
    await dismissNotices(page);
    await sandboxApply.getByLabel('寿命（一万为常态）').fill('5000');
    await button(sandboxApply, '应用').click();
    await sandboxApply.getByRole('group', { name: '确认' }).getByRole('button', { name: '确定' }).click();
    await waitNotice(page);
    const afterLife = await exportSave(page, 'entry-after-lifespan');
    ok(afterLife.world.player.sandboxed === true && afterLife.world.settings.lifespanBP === 5000 && afterLife.world.settings.manualBirth === false,
      'B23 改寿命并应用：sandboxed=true、lifespanBP=5000、manualBirth 仍 false');
    ok(afterLife.world.revision === base.world.revision + 1,
      `B23 应用寿命命令只增加一次修订（${base.world.revision} → ${afterLife.world.revision}）`);

    await nav(page, 'settings');
    const sandboxClose = page.locator('#sandbox');
    await sandboxClose.getByRole('checkbox', { name: '显示沙盒操作' }).uncheck();
    ok(await button(sandboxClose, '应用').count() === 0 && await sandboxClose.getByLabel('寿命（一万为常态）').count() === 0,
      'B23 应用后关闭开关立即收起控件');
    const afterClose = await exportSave(page, 'entry-after-close');
    ok(afterClose.world.player.sandboxed === true && afterClose.world.settings.lifespanBP === 5000 && afterClose.hash === afterLife.hash,
      'B23 关闭展示开关不撤销已应用的沙盒标记与设置（导出档一致）');

    await nav(page, 'settings');
    const sandboxReject = page.locator('#sandbox');
    await sandboxReject.getByRole('checkbox', { name: '显示沙盒操作' }).check();
    const doBirth = sandboxReject.locator('span.do').filter({ hasText: '添加新生儿' }).first();
    const birthButton = doBirth.getByRole('button', { name: '添加新生儿', exact: true });
    const rejectReason = (await doBirth.locator('small').count()) === 0 ? '' : (await doBirth.locator('small').first().innerText()).trim();
    ok(await birthButton.getAttribute('aria-disabled') === 'true' && rejectReason === R.sandboxOff,
      `B23 未启用允许手动添加新生儿时添加被拒并显示中文原因（${R.sandboxOff}）`);
    await birthButton.click({ force: true });
    await page.waitForTimeout(200);
    const afterReject = await exportSave(page, 'entry-after-reject');
    ok(afterReject.world.people.length === baseCount && afterReject.hash === afterLife.hash,
      'B23 添加被拒后世界不变（人数与导出档一致）');

    await nav(page, 'settings');
    const sandboxManual = page.locator('#sandbox');
    await dismissNotices(page);
    await sandboxManual.getByRole('checkbox', { name: '允许手动添加新生儿' }).check();
    await button(sandboxManual, '应用').click();
    await sandboxManual.getByRole('group', { name: '确认' }).getByRole('button', { name: '确定' }).click();
    await waitNotice(page);
    const afterManual = await exportSave(page, 'entry-after-manual');
    ok(afterManual.world.settings.manualBirth === true && afterManual.world.player.sandboxed === true,
      'B23 启用允许手动添加新生儿后应用成功且沙盒标记保留');

    await nav(page, 'settings');
    const sandboxBirth = page.locator('#sandbox');
    const parentSelect = field(sandboxBirth, '父母之一').locator('select').first();
    await parentSelect.waitFor();
    const parentOptions = await parentSelect.locator('option').evaluateAll((items) => items.map((item) => ({ value: item.value, text: item.textContent?.trim() ?? '' })));
    const parent = parentOptions.find((item) => item.text !== '无');
    ok(parent !== undefined, 'B23 父母选择列出可用的在世成年人');
    let addedId = null;
    if (parent !== undefined) {
      const adults = afterManual.world.people.filter((person) => person.died === null && person.captive === null
        && !person.loc.startsWith('e') && person.activity?.kind !== 'travel'
        && afterManual.world.month - person.born >= 216);
      const parentId = adults[Number(parent.value) - 1]?.id;
      await parentSelect.selectOption(parent.value);
      const doRow = sandboxBirth.locator('span.do').filter({ hasText: '添加新生儿' }).first();
      const btn = doRow.getByRole('button', { name: '添加新生儿', exact: true });
      ok(await btn.getAttribute('aria-disabled') === 'false', 'B23 启用并选好父母后添加新生儿可执行');
      await dismissNotices(page);
      await btn.click();
      await waitNotice(page);
      const afterBirth = await exportSave(page, 'entry-after-birth');
      const added = afterBirth.world.people.filter((person) => !afterManual.world.people.some((old) => old.id === person.id));
      if (added.length === 1) addedId = added[0].id;
      ok(afterBirth.world.people.length === afterManual.world.people.length + 1 && added.length === 1
        && parentId !== undefined && added[0].parents.includes(parentId),
      `B23 合法添加新生儿：人数 +1 且新人物记下父母（${afterManual.world.people.length} → ${afterBirth.world.people.length}）`);
      ok(added.length === 1 && added[0].died === null && afterBirth.world.player.sandboxed === true
        && afterBirth.world.settings.lifespanBP === 5000 && afterBirth.world.settings.manualBirth === true,
      'B23 导出档在案：新人物在世，sandboxed、lifespanBP、manualBirth 保留');
    }

    await nav(page, 'settings');
    const sandboxAgain = page.locator('#sandbox');
    await sandboxAgain.getByRole('checkbox', { name: '显示沙盒操作' }).uncheck();
    ok(await sandboxAgain.getByRole('checkbox', { name: '允许手动添加新生儿' }).count() === 0 && await sandboxAgain.getByLabel('寿命（一万为常态）').count() === 0,
      'B23 再次关闭开关立即隐藏全部操作');
    const beforeReload = await exportSave(page, 'entry-before-reload');
    await page.reload();
    await button(page, '打开').first().waitFor({ timeout: 30000 });
    const card = page.locator('.block').filter({ hasText: '沙盒入口世界' });
    await card.waitFor();
    await card.getByRole('button', { name: '打开', exact: true }).click();
    await page.locator('.shell').waitFor({ timeout: 90000 });
    await nav(page, 'settings');
    const sandboxReload = page.locator('#sandbox');
    ok(!(await sandboxReload.getByRole('checkbox', { name: '显示沙盒操作' }).isChecked())
      && await button(sandboxReload, '应用').count() === 0
      && await sandboxReload.getByLabel('寿命（一万为常态）').count() === 0,
    'B23 刷新重开后展示开关仍关闭且操作控件不渲染');
    const afterReload = await exportSave(page, 'entry-after-reload');
    ok(afterReload.world.player.sandboxed === true && afterReload.world.settings.lifespanBP === 5000
      && afterReload.world.settings.manualBirth === true
      && afterReload.world.people.length === beforeReload.world.people.length
      && afterReload.world.people.some((person) => person.id === addedId && person.died === null)
      && afterReload.hash === beforeReload.hash,
    'B23 重开后沙盒标记与事实（lifespanBP、manualBirth、新增人物）全部保留，导出档一致');
  } catch (error) {
    const message = `沙盒入口执行中断：${error instanceof Error ? error.message : String(error)}`;
    failures.push(message);
    console.log(`  失败：${message}`);
    await page.screenshot({ path: join(TMP, `gap-sandbox-entry-fail-${process.pid}.png`) }).catch(() => undefined);
  } finally {
    await context.close().catch(() => undefined);
  }
};

/** 建一个只做了关注所需设置的干净世界：去掉可选中断、关掉亲自指挥、沙盒寿命减半。 */
const setupWatchedWorld = async (page, name) => {
  await openWorld(page, name, WATCH_SEED);
  await nav(page, 'settings');
  const interrupts = page.locator('#interrupts input[type=checkbox]');
  for (const box of await interrupts.all()) if (await box.isChecked()) await box.uncheck();
  const manualSkill = page.locator('#manual input[type=checkbox]').first();
  if (await manualSkill.isChecked()) await manualSkill.uncheck();
  const sandbox = page.locator('#sandbox');
  await sandbox.getByRole('checkbox', { name: '显示沙盒操作' }).check();
  await dismissNotices(page);
  await sandbox.getByLabel('寿命（一万为常态）').fill('5000');
  await button(sandbox, '应用').click();
  await sandbox.getByRole('group', { name: '确认' }).getByRole('button', { name: '确定' }).click();
  await waitNotice(page);
};

const oldestVisible = (save) => {
  const w = save.world;
  const me = w.people[w.player.id];
  const candidates = w.people.filter((person) => person.id !== w.player.id && person.died === null
    && person.captive === null && !person.loc.startsWith('e') && person.activity?.kind !== 'travel'
    && person.loc === me.loc);
  const oldest = [...candidates].sort((a, b) => a.born - b.born)[0];
  return { candidates, oldest, me, index: candidates.indexOf(oldest) };
};

/** 在设置页的关注下拉里选第 optionIndex 个选项（0 = 不关注，1 起为候选人物）。 */
const pickWatched = async (page, optionIndex) => {
  await nav(page, 'settings');
  const select = field(page.locator('#watched'), '推进时提醒').locator('select').first();
  await select.waitFor();
  const labels = await select.locator('option').evaluateAll((items) => items.map((item) => item.textContent?.trim() ?? ''));
  await select.selectOption(String(optionIndex));
  await page.waitForTimeout(120);
  const chosen = await select.evaluate((element) => element.options[element.selectedIndex]?.textContent?.trim() ?? '');
  return { labels, chosen };
};

const watchResult = { stopMonth: -1, saveAtStop: null, setupHash: null, targetId: null };

const scenarioWatchedStay = async () => {
  step('二、A 关注后推进到其真实身故当月');
  const { context, page } = await openFresh();
  try {
    await setupWatchedWorld(page, '关注保留世界');
    const setup = await exportSave(page, 'watch-a-setup');
    const { oldest, candidates, me, index } = oldestVisible(setup);
    ok(oldest !== undefined && candidates.length > 0, `B23 关注候选：同地可见在世非主角共 ${candidates.length} 人，最年长的是 ${oldest?.name ?? '无'}（${oldest === undefined ? '-' : Math.floor((setup.world.month - oldest.born) / 12)} 岁，索引 ${index}）`);
    if (oldest === undefined) return;
    ok(me.activity?.kind !== 'travel', 'B23 主角不在途中，同地人物都可见');
    const picked = await pickWatched(page, index + 1);
    ok(picked.chosen.includes(oldest.name), `B23 关注下拉选中后显示姓名（${picked.chosen}）`);
    const afterPick = await exportSave(page, 'watch-a-picked');
    ok(afterPick.hash === setup.hash && afterPick.world.revision === setup.world.revision && afterPick.world.month === setup.world.month,
      'B23 选择关注只写本地偏好，不改世界、不立即推进（hash、revision、月份不变）');

    let paused = null;
    for (let round = 0; round < 12; round += 1) {
      await nav(page, 'home');
      const before = await whenText(page);
      await button(page, '过一年').click();
      await waitAdvance(page, before);
      await openReport(page);
      const banner = await pauseBannerOf(page);
      if (banner !== null) {
        if (banner.text.includes(PAUSE_WATCHED)) {
          paused = banner;
          break;
        }
        console.log(`  记录：第 ${round + 1} 次推进先被其它原因停下：${banner.text.replace(/\s+/g, ' ')}`);
      }
    }
    if (!ok(paused !== null, `B23 推进中出现「${PAUSE_WATCHED}」暂停`)) return;
    const stopped = await exportSave(page, 'watch-a-stop');
    const stopMonth = stopped.world.month;
    const death = stopped.events.find((event) => event.type === 'death' && event.who[0] === oldest.id);
    ok(stopped.world.player.id === setup.world.player.id, 'B23 关注身故暂停时主角未变');
    ok(death !== undefined && death.month === stopMonth, `B23 停在真实 death 事件当月（第 ${stopMonth} 月，${monthText(stopMonth)}）`);
    if (death !== undefined) {
      ok(paused.keys.split(/\s+/).includes(`event-${death.id}`), `B23 暂停缘由定位到该人当月真实 death 事件（event-${death.id}）`);
    }
    const text = paused.text.replace(/\s+/g, ' ');
    ok(text.includes(PAUSE_WATCHED), `B23 暂停显示中文原因「${PAUSE_WATCHED}」`);
    ok(!JSON.stringify(stopped).includes('"watched"'), 'B23 导出档没有新增 watched 世界字段（关注不进存档）');

    // 关注者已故后（读取校验视为未关注）继续推进成功。
    await nav(page, 'home');
    const beforeContinue = await whenText(page);
    await button(page, '过一个月').click();
    await waitAdvance(page, beforeContinue);
    await openReport(page);
    const laterBanner = await pauseBannerOf(page);
    const later = await exportSave(page, 'watch-a-after');
    ok(later.world.month === stopMonth + 1 && later.world.player.id === setup.world.player.id
      && (laterBanner === null || !laterBanner.text.includes(PAUSE_WATCHED)),
    `B23 关注者身故后继续推进成功（第 ${later.world.month} 月，不再因关注额外停）`);
    Object.assign(watchResult, { stopMonth, saveAtStop: stopped, setupHash: setup.hash, targetId: oldest.id });
  } catch (error) {
    const message = `关注保留执行中断：${error instanceof Error ? error.message : String(error)}`;
    failures.push(message);
    console.log(`  失败：${message}`);
    await page.screenshot({ path: join(TMP, `gap-sandbox-watch-a-fail-${process.pid}.png`) }).catch(() => undefined);
  } finally {
    await context.close().catch(() => undefined);
  }
};

const scenarioWatchedCleared = async () => {
  step('三、B 未死前清除关注再推进到死亡当月');
  const { context, page } = await openFresh();
  try {
    const { stopMonth, targetId, saveAtStop, setupHash } = watchResult;
    ok(Number.isInteger(stopMonth) && stopMonth > 0 && saveAtStop !== null,
      `B23 已从 A 得到真实死亡月份（第 ${stopMonth} 月）`);
    if (!Number.isInteger(stopMonth) || stopMonth <= 0 || saveAtStop === null) return;
    await setupWatchedWorld(page, '关注清除世界');
    const setup = await exportSave(page, 'watch-b-setup');
    ok(setup.hash === setupHash, 'B23 同种子同设置的两个世界起点一致（导出 hash 相同）');
    const { oldest, index } = oldestVisible(setup);
    ok(oldest !== undefined && oldest.id === targetId, 'B23 同种子世界里选到的是同一位最年长可见人物');
    if (oldest === undefined) return;
    await pickWatched(page, index + 1);
    const cleared = await pickWatched(page, 0);
    ok(cleared.chosen === '不关注', `B23 可在未死前清除关注（选项变回「${cleared.chosen}」）`);
    const afterClear = await exportSave(page, 'watch-b-cleared');
    ok(afterClear.hash === setup.hash && afterClear.world.month === setup.world.month,
      'B23 清除关注只写本地偏好，不改世界、不立即推进');

    await nav(page, 'home');
    let month = setup.world.month;
    while (month + 12 <= stopMonth) {
      const before = await whenText(page);
      await button(page, '过一年').click();
      await waitAdvance(page, before);
      month += 12;
    }
    while (month < stopMonth) {
      const before = await whenText(page);
      await button(page, '过一个月').click();
      await waitAdvance(page, before);
      month += 1;
    }
    ok(await whenText(page) === monthText(stopMonth), `B23 已推进到真实死亡当月（第 ${stopMonth} 月，${monthText(stopMonth)}）`);
    await openReport(page);
    const banner = await pauseBannerOf(page);
    ok(banner === null || !banner.text.includes(PAUSE_WATCHED),
      `B23 未死前清除关注后再推进到死亡当月，不出现「${PAUSE_WATCHED}」额外暂停`);
    const atMonth = await exportSave(page, 'watch-b-at-stop');
    const death = atMonth.events.find((event) => event.type === 'death' && event.who[0] === targetId);
    ok(death !== undefined && death.month === stopMonth, 'B23 第 B 世界同月确有该人的真实 death 事件');
    ok(atMonth.hash === saveAtStop.hash && eventsFingerprint(atMonth.events) === eventsFingerprint(saveAtStop.events)
      && atMonth.world.player.id === saveAtStop.world.player.id,
    'B23 同一输入下 A 与 B 的世界逐字段一致（hash、事件、主角相同），关注只影响暂停原因');
    // 清理后继续推进成功。
    await nav(page, 'home');
    const beforeNext = await whenText(page);
    await button(page, '过一个月').click();
    const afterNext = await waitAdvance(page, beforeNext);
    const next = await exportSave(page, 'watch-b-next');
    ok(next.world.month === stopMonth + 1 && afterNext === monthText(stopMonth + 1),
      `B23 清除关注后继续推进成功（到第 ${next.world.month} 月）`);
  } catch (error) {
    const message = `关注清除执行中断：${error instanceof Error ? error.message : String(error)}`;
    failures.push(message);
    console.log(`  失败：${message}`);
    await page.screenshot({ path: join(TMP, `gap-sandbox-watch-b-fail-${process.pid}.png`) }).catch(() => undefined);
  } finally {
    await context.close().catch(() => undefined);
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

  console.log('合仓 GAPFIX-B23 真浏览器补测：沙盒入口默认隐藏与影响提示、关注身故暂停');
  await scenarioSandboxEntry();
  await scenarioWatchedStay();
  await scenarioWatchedCleared();

  ok(pageErrors.length === 0, `B23 全程没有页面错误或控制台错误${pageErrors.length > 0 ? `：${pageErrors.slice(0, 3).join('；')}` : ''}`);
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
