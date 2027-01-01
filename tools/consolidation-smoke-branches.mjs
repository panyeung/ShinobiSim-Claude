// 合仓 GAPFIX-STORE 分支保护、模组引用与目录故障真浏览器补测：node tools/consolidation-smoke-branches.mjs
// 需先 npm run build。默认端口 4187，可用 EVIDENCE_PORT 覆盖；产物只写 .tmp/，不提交。
// 覆盖 B17（分支根/父删保护）、B19（模组被引用时卸载禁用）、M10-14（目录读取失败可重试与删除失败保留数据）。
// 预期注入规则：消息含「（注入）」的 pageerror/console error 是脚本自己注入的失败，不计入未预期错误；其余任何错误都失败。
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { chromium } from 'playwright-core';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.EVIDENCE_PORT ?? 4187);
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
const EXPECTED_INJECTED = '（注入）';
const failures = [];
const pageErrors = [];
const ignoredInjected = [];
let checks = 0;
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
const eventsFingerprint = (events) => createHash('sha256').update(JSON.stringify(events), 'utf8').digest('hex');

const listen = (page, tag) => {
  const record = (text) => {
    if (text.includes(EXPECTED_INJECTED)) {
      console.log(`  [注入错误已排除] ${text.split('\n')[0]}`);
      ignoredInjected.push(`${tag}：${text}`);
    } else pageErrors.push(`${tag}：${text}`);
  };
  page.on('pageerror', (error) => record(error.message));
  page.on('console', (message) => { if (message.type() === 'error') record(message.text()); });
  page.setDefaultTimeout(12000);
};

const open = async (viewport) => {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, locale: 'zh-CN', acceptDownloads: true });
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

const enterWorld = async (page, name, seed) => {
  await button(page, '开始新的世界').click();
  await page.getByLabel('世界的名字（可不填）').fill(name);
  await page.getByRole('textbox', { name: '种子' }).fill(seed);
  await button(page, '创建世界').click();
  await page.locator('.start').waitFor({ timeout: 60000 });
  await page.getByRole('button', { name: /^直接用/ }).click();
  await page.locator('.shell').waitFor({ timeout: 60000 });
};

const backToMenu = async (page) => {
  await nav(page, '存档');
  await button(page, '回到主菜单').click();
  await page.locator('.menu').waitFor();
};

const exportWorld = async (page, tag) => {
  await page.locator('#share').waitFor();
  const target = join(TMP, `gap-store-${process.pid}-${tag}.shinobi`);
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 60000 }),
    button(page, '导出世界文件').click(),
  ]);
  await download.saveAs(target);
  const json = JSON.parse(gunzipSync(readFileSync(target)).toString('utf8'));
  return { json, worldHash: json.hash, fingerprint: eventsFingerprint(json.events) };
};

const switchTo = async (page, name) => {
  await button(page.locator('#branches li').filter({ hasText: name }), '切换到此').click();
  await page.locator('.when span').filter({ hasText: `，${name}` }).waitFor();
  await nav(page, '存档');
  await page.locator('#branches li').filter({ hasText: `${name}（正在进行）` }).waitFor();
};

// IndexedDB 在后台线程里执行，page.addInitScript 不注入 worker；
// 因此改用等价注入：在后台线程里给 IDBObjectStore.prototype 打一次性的失败补丁。
const inWorker = async (page, inject, arg) => {
  const [worker] = page.workers();
  if (worker === undefined) throw new Error('找不到运行存取的后台线程');
  return worker.evaluate(inject, arg);
};
const injectGetAll = (page, times, message = `读取世界列表失败${EXPECTED_INJECTED}`, stores = ['timelines', 'branches']) => inWorker(page, ([left, text, names]) => {
  const original = IDBObjectStore.prototype.getAll;
  let remaining = left;
  IDBObjectStore.prototype.getAll = function patched(...args) {
    if (remaining > 0 && names.includes(this.name)) {
      remaining -= 1;
      if (remaining === 0) IDBObjectStore.prototype.getAll = original;
      throw new Error(text);
    }
    return original.apply(this, args);
  };
}, [times, message, stores]);
const injectDelete = (page, times, message = `删除事务失败${EXPECTED_INJECTED}`) => inWorker(page, ([left, text]) => {
  const original = IDBObjectStore.prototype.delete;
  let remaining = left;
  IDBObjectStore.prototype.delete = function patched(...args) {
    if (remaining > 0) {
      remaining -= 1;
      if (remaining === 0) IDBObjectStore.prototype.delete = original;
      throw new Error(text);
    }
    return original.apply(this, args);
  };
}, [times, message]);
const startRequestLog = (page) => inWorker(page, () => {
  if (self.__smokeRequests === undefined) {
    self.__smokeRequests = 0;
    self.__smokeReplies = 0;
    const original = self.onmessage;
    self.onmessage = (event) => {
      self.__smokeRequests += 1;
      return original.call(self, event);
    };
    const post = self.postMessage.bind(self);
    self.postMessage = (message, ...rest) => {
      if (message !== null && typeof message === 'object' && !('progress' in message)) self.__smokeReplies += 1;
      return post(message, ...rest);
    };
  }
  return { requests: self.__smokeRequests, replies: self.__smokeReplies };
});
const requestLog = (page) => inWorker(page, () => ({ requests: self.__smokeRequests ?? 0, replies: self.__smokeReplies ?? 0 }));
const waitIdle = async (page, minRequests) => {
  const start = Date.now();
  for (;;) {
    const log = await requestLog(page);
    if (log.replies === log.requests && log.requests >= minRequests) return log;
    if (Date.now() - start > 8000) throw new Error(`后台线程请求未在限定时间内结束：${JSON.stringify(log)}`);
    await page.waitForTimeout(30);
  }
};

const section = async (title, work) => {
  step(title);
  try {
    await work();
  } catch (error) {
    const message = `${title} 流程异常：${error instanceof Error ? error.message : String(error)}`;
    failures.push(message);
    console.log(`  失败：${message}`);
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

  await section('B17 分支根与父删保护', async () => {
    const { context, page } = await open({ width: 1360, height: 900 });
    try {
      await page.getByText('还没有世界').waitFor();
      await enterWorld(page, '分支目录世界', 'gap-store-b17');
      await nav(page, '存档');
      await page.locator('#branches li').filter({ hasText: '主线（正在进行）' }).waitFor();

      await page.getByLabel('给新的快照或分支起名（可不填）').fill('分支 1');
      await button(page, '从现在另开分支').click();
      await page.locator('#branches li').filter({ hasText: '分支 1（正在进行）' }).waitFor();
      const rootRow = page.locator('#branches li').filter({ hasText: '主线' });
      ok(await button(rootRow, '删除').isDisabled() && await rootRow.getByText('主线分支不能删除').isVisible(),
        'B17 主线不是当前分支时删除入口禁用并显示「主线分支不能删除」');
      const branch1Before = await exportWorld(page, 'b17-branch1-before');

      await page.getByLabel('给新的快照或分支起名（可不填）').fill('孙分支');
      await button(page, '从现在另开分支').click();
      await page.locator('#branches li').filter({ hasText: '孙分支（正在进行）' }).waitFor();
      const parentRow = page.locator('#branches li').filter({ hasText: '分支 1' });
      ok(await button(parentRow, '删除').isDisabled() && await parentRow.getByText('这条分支还有子分支，不能删除').isVisible(),
        'B17 有子分支的父分支删除入口禁用并显示「这条分支还有子分支，不能删除」');
      await page.getByLabel('给新的快照或分支起名（可不填）').fill('叶前快照');
      await button(page, '保存快照').click();
      await page.locator('#snapshots').getByText('叶前快照', { exact: true }).waitFor();
      const leafBefore = await exportWorld(page, 'b17-leaf-before');
      ok(leafBefore.json.branchName === '孙分支', 'B17 叶支导出档记录分支名「孙分支」');

      await button(page.locator('#branches li').filter({ hasText: '主线' }), '切换到此').click();
      await page.locator('.when span').filter({ hasText: '，主线' }).waitFor();
      await nav(page, '存档');
      await page.locator('#branches li').filter({ hasText: '主线（正在进行）' }).waitFor();
      const mainBefore = await exportWorld(page, 'b17-main-before');

      const leafRow = page.locator('#branches li').filter({ hasText: '孙分支' });
      ok(await button(leafRow, '删除').isEnabled(), 'B17 叶支提供可点的删除确认');
      await button(leafRow, '删除').click();
      const confirm = leafRow.locator('.confirm');
      await confirm.waitFor();
      const confirmText = await confirm.innerText();
      ok(confirmText.includes('孙分支') && confirmText.includes('1 年 1 月') && confirmText.includes('1 个存档点'),
        `B17 叶支删除确认写明名称、年月与存档点数：${confirmText.split('\n')[0]}`);
      await button(leafRow, '确定').click();
      await leafRow.waitFor({ state: 'detached' });
      ok(await page.locator('#branches li').count() === 2, 'B17 删除叶支后主线与分支 1 仍在，孙分支已消失');
      ok(await button(parentRow, '删除').isEnabled() && await parentRow.getByText('这条分支还有子分支，不能删除').count() === 0,
        'B17 删叶后父分支解除禁删');
      const mainAfter = await exportWorld(page, 'b17-main-after');
      ok(mainAfter.worldHash === mainBefore.worldHash && mainAfter.fingerprint === mainBefore.fingerprint && mainAfter.json.branchName === '主线',
        'B17 只删叶支：主线导出档的世界与历史不变');
      await switchTo(page, '分支 1');
      const branch1After = await exportWorld(page, 'b17-branch1-after');
      ok(branch1After.worldHash === branch1Before.worldHash && branch1After.fingerprint === branch1Before.fingerprint && branch1After.json.branchName === '分支 1',
        'B17 只删叶支：分支 1 导出档的世界与历史不变');

      await button(page, '回到主菜单').click();
      const card = page.locator('.block').filter({ has: page.locator('h3', { hasText: '分支目录世界' }) });
      await card.waitFor();
      await button(card, '删除').click();
      await card.getByText(/全部 2 条分支（主线、分支 1）/).waitFor();
      await button(card, '确定').press('Enter');
      await page.getByText('还没有世界').waitFor();
      ok(await button(page, '开始新的世界').isVisible(), 'B17 整档删除仍可用，删除后回到空菜单');
    } finally {
      await context.close();
    }

    const { context: renameContext, page: renamePage } = await open({ width: 1360, height: 900 });
    try {
      await renamePage.getByText('还没有世界').waitFor();
      await enterWorld(renamePage, '改名世界', 'gap-store-b17-rename');
      await nav(renamePage, '存档');
      await button(renamePage, '修改分支名').click();
      await renamePage.getByLabel('新的分支名').fill('久远之始');
      await button(renamePage, '保存名称').click();
      await renamePage.locator('#branches li').filter({ hasText: '久远之始（正在进行）' }).waitFor();
      await renamePage.getByLabel('给新的快照或分支起名（可不填）').fill('分支甲');
      await button(renamePage, '从现在另开分支').click();
      await renamePage.locator('#branches li').filter({ hasText: '分支甲（正在进行）' }).waitFor();
      const renamedRoot = renamePage.locator('#branches li').filter({ hasText: '久远之始' });
      ok(await button(renamedRoot, '删除').isDisabled() && await renamedRoot.getByText('主线分支不能删除').isVisible(),
        'B17 根改名后仍按 from 判根，显示「主线分支不能删除」');
    } finally {
      await renameContext.close();
    }
  });

  await section('B19 模组被引用时卸载禁用', async () => {
    const { context, page } = await open({ width: 1360, height: 900 });
    try {
      await page.getByText('还没有世界').waitFor();
      await button(page, '模组').click();
      await button(page, '安装「四方岁时」').waitFor();
      await button(page, '安装「四方岁时」').click();
      await page.getByText(/已安装「四方岁时」/).waitFor();
      await button(page, '返回').click();
      await page.locator('.menu').waitFor();

      await button(page, '开始新的世界').click();
      await page.getByLabel('世界的名字（可不填）').fill('目录世界');
      await page.getByRole('checkbox', { name: /四方岁时/ }).check();
      await page.getByRole('textbox', { name: '种子' }).fill('gap-store-b19');
      await button(page, '创建世界').click();
      await page.locator('.start').waitFor({ timeout: 60000 });
      await page.getByRole('button', { name: /^直接用/ }).click();
      await page.locator('.shell').waitFor({ timeout: 60000 });
      await backToMenu(page);
      await button(page, '模组').click();
      const modRow = page.locator('details.block').filter({ hasText: '四方岁时' });
      await modRow.waitFor();
      await modRow.locator('summary').click();
      await modRow.getByText('目录世界 · 主线').first().waitFor();
      const beforeRequests = (await startRequestLog(page)).requests;
      const unload = modRow.getByRole('button', { name: '卸载', exact: true });
      ok(await unload.isDisabled(), 'B19 本分支引用模组时卸载入口禁用');
      ok(await modRow.getByText(/仍被使用：目录世界 · 主线/).isVisible(), 'B19 禁用处列出占用世界与分支名并给出中文原因');
      await unload.evaluate((node) => node.click());
      await page.waitForTimeout(400);
      ok((await requestLog(page)).requests === beforeRequests, 'B19 点击禁用的卸载入口不发任何请求');
      ok(await modRow.locator('.confirm').count() === 0, 'B19 被引用时不弹卸载确认');

      await button(page, '返回').click();
      const card = page.locator('.block').filter({ has: page.locator('h3', { hasText: '目录世界' }) });
      await card.waitFor();
      await button(card, '删除').click();
      await button(card, '确定').press('Enter');
      await page.getByText('还没有世界').waitFor();

      await button(page, '模组').click();
      const freeRow = page.locator('details.block').filter({ hasText: '四方岁时' });
      await freeRow.waitFor();
      await freeRow.locator('summary').click();
      await freeRow.getByText('没有世界在用').waitFor();
      const freeUnload = freeRow.getByRole('button', { name: '卸载', exact: true });
      ok(await freeUnload.isEnabled(), 'B19 删掉引用世界后卸载入口恢复可用');
      const beforeUninstall = (await startRequestLog(page)).requests;
      await freeUnload.click();
      await freeRow.getByText('卸载这个模组？').waitFor();
      await button(freeRow, '确定').click();
      await page.getByText('还没有安装模组。').waitFor();
      ok((await requestLog(page)).requests > beforeUninstall, 'B19 确认卸载真的发出请求并卸载成功');
    } finally {
      await context.close();
    }
  });

  await section('M10-14 目录读取失败可重试与删除失败保留数据', async () => {
    const { context, page } = await open({ width: 1360, height: 900 });
    try {
      await page.getByText('还没有世界').waitFor();
      await enterWorld(page, '目录世界一', 'gap-store-dir-a');
      await backToMenu(page);
      await enterWorld(page, '目录世界二', 'gap-store-dir-b');
      await backToMenu(page);
      const first = page.locator('.block').filter({ has: page.locator('h3', { hasText: '目录世界一' }) });
      const second = page.locator('.block').filter({ has: page.locator('h3', { hasText: '目录世界二' }) });
      await first.waitFor();
      await second.waitFor();
      ok(await button(page, '开始新的世界').isVisible(), 'M10-14 准备两个世界供删除对照');

      // 首次读取失败（无已知列表）：从模组页返回重新挂载菜单时注入一次读取失败。
      // 后台线程计数确保模组页自己的三次初始读取都已完成，注入只会落在菜单的读取上。
      const beforeMods = (await startRequestLog(page)).requests;
      await button(page, '模组').click();
      await button(page, '返回').waitFor();
      await waitIdle(page, beforeMods + 3);
      await injectGetAll(page, 1);
      await button(page, '返回').click();
      const menuAlert = page.locator('.stale-read p.error[role="alert"]');
      await menuAlert.waitFor();
      const initialText = await menuAlert.innerText();
      ok(initialText.includes('读取世界列表') && initialText.includes('列表可能不是最新'),
        `M10-14 首次读取失败显示失败对象与影响：${initialText}`);
      ok(await page.getByText('还没有世界').count() === 0 && await page.getByText('正在读取…').count() === 0,
        'M10-14 首次读取失败不冒充空库也不停在正在读取');
      ok(await button(page, '开始新的世界').isEnabled() && await button(page, '模组').isEnabled()
        && await page.locator('input[type=file][accept*=".shinobi"]').count() === 1,
        'M10-14 首次读取失败时开始新世界、导入世界文件与模组仍可用');
      await button(page, '重试读取').click();
      await first.waitFor();
      ok(await second.isVisible() && await menuAlert.count() === 0, 'M10-14 点击重试读取后世界列表恢复且错误消失');

      // 删除读取失败一次（删除事务先读 branches，随后刷新列表再读 timelines）：显示原因、保留原项并标已过期。
      await button(first, '删除').click();
      await injectGetAll(page, 2);
      await button(first, '确定').click();
      const badNotice = page.locator('.notices .notice.bad').filter({ hasText: '读取世界列表失败' }).last();
      await badNotice.waitFor({ state: 'visible' });
      ok((await badNotice.innerText()).includes('读取世界列表失败'), 'M10-14 删除失败在通知区显示中文原因');
      await menuAlert.waitFor();
      const staleText = await menuAlert.innerText();
      ok(staleText.includes('读取世界列表') && staleText.includes('已过期'),
        `M10-14 读取世界列表失败保留上次列表并标已过期：${staleText}`);
      ok(await first.isVisible() && await second.isVisible(), 'M10-14 删除失败后原世界条目仍在');
      await button(page, '重试读取').click();
      await menuAlert.waitFor({ state: 'detached' });
      ok(await first.isVisible() && await second.isVisible(), 'M10-14 重试读取后两个世界仍原样保留');

      // 删除事务中止一次：条目仍在，重试后只删目标。
      await button(first, '删除').click();
      await injectDelete(page, 1);
      await button(first, '确定').click();
      const deleteNotice = page.locator('.notices .notice.bad').filter({ hasText: '删除事务失败' }).last();
      await deleteNotice.waitFor({ state: 'visible' });
      const deleteText = await deleteNotice.innerText();
      ok(deleteText.includes('删除事务失败'), `M10-14 删除事务中止时显示中文原因：${deleteText.split('\n')[0]}`);
      await page.waitForTimeout(300);
      ok(await first.isVisible() && await second.isVisible(), 'M10-14 删除事务中止后原项与数据仍在');
      await button(first, '删除').click();
      await button(first, '确定').press('Enter');
      await first.waitFor({ state: 'detached' });
      ok(await second.isVisible() && await page.locator('.block').count() === 1, 'M10-14 重试删除后只删目标，另一世界保留');
    } finally {
      await context.close();
    }
  });

  ok(pageErrors.length === 0, `全程没有未预期的页面错误或控制台错误（注入失败按「（注入）」标记排除：${ignoredInjected.length} 条）${pageErrors.length > 0 ? `：${pageErrors.slice(0, 3).join('；')}` : ''}`);
} catch (error) {
  const message = `流程中断：${error instanceof Error ? error.message : String(error)}`;
  failures.push(message);
  console.error(`失败：${message}`);
} finally {
  if (browser !== null) await browser.close().catch(() => undefined);
  if (server !== null) server.kill();
}

const failed = failures.length;
console.log(`\n断言 ${checks} 条，通过 ${checks - failures.length} 条，失败 ${failed} 条。`);
if (failed > 0) process.exit(1);
