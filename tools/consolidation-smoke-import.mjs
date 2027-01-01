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

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.EVIDENCE_PORT ?? 4188);
const BASE_URL = `http://localhost:${PORT}/`;
const TMP = join(ROOT, '.tmp');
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
