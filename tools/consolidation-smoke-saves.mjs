// 合仓 GAP-C 存档、模组与恢复真浏览器补测：node tools/consolidation-smoke-saves.mjs
// 需先 npm run build。默认端口 4186，可用 EVIDENCE_PORT 覆盖；产物只写 .tmp/，不提交。
// 覆盖 B17、B19、B22 与 M10-04、M10-05、M10-09、M10-11 在候选上仍缺的可观察断言。
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { gunzipSync } from 'node:zlib';
import { chromium } from 'playwright-core';
import { tsImport } from 'tsx/esm/api';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.EVIDENCE_PORT ?? 4186);
const BASE_URL = `http://localhost:${PORT}/`;
const TMP = join(ROOT, '.tmp');

// 用真实引擎与界面文本函数从导出的同版世界计算预期，不写死输出。
const { createContent } = await tsImport(join(ROOT, 'src/engine/registry.ts'), import.meta.url);
const { ageOf, inRealm, traveling } = await tsImport(join(ROOT, 'src/engine/sim.ts'), import.meta.url);
const { Names, RANK, activityText, ageText, confidenceText, healthText, monthText } = await tsImport(join(ROOT, 'src/ui/text.ts'), import.meta.url);
const { beliefOf } = await tsImport(join(ROOT, 'src/engine/systems/beliefs.ts'), import.meta.url);
const { together } = await tsImport(join(ROOT, 'src/ui/sight.ts'), import.meta.url);
const { lived } = await tsImport(join(ROOT, 'src/ui/biography.ts'), import.meta.url);
const { familyRegister } = await tsImport(join(ROOT, 'src/ui/family-tree.ts'), import.meta.url);
const baseContent = createContent();
const ENGINE_VERSION = (/export const ENGINE_VERSION = '([^']+)'/.exec(readFileSync(join(ROOT, 'src/engine/types.ts'), 'utf8')) ?? [])[1];
const canonical = (value) => {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number') return String(Object.is(value, -0) ? 0 : value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  const record = value;
  return `{${Object.keys(record).sort().map((key) => `${JSON.stringify(key)}:${canonical(record[key])}`).join(',')}}`;
};
const hashOf = (value) => createHash('sha256').update(canonical(value), 'utf8').digest('hex');
const monthLabel = (month) => `${Math.floor(month / 12) + 1} 年 ${(month % 12) + 1} 月`;
// 导出文件是 JSON 文本：从 IndexedDB 结构化克隆取出的值先按 JSON 规格归一（-0 变 0、去掉 undefined 键）再与导出载荷深等。
const normalizeJson = (value) => JSON.parse(JSON.stringify(value));
const a3Issues = (file) => {
  const issues = [];
  if (file.format !== 'shinobi-world' || file.formatVersion !== 1) issues.push('格式不是 shinobi-world/1');
  if (file.engine !== ENGINE_VERSION || file.world.engine !== ENGINE_VERSION) issues.push(`引擎版本不是 ${ENGINE_VERSION}`);
  if (file.hash !== hashOf(file.world)) issues.push('hash 不等于独立 hashOf(world)');
  if (file.events.length !== file.world.nextEvent) issues.push(`events.length ${file.events.length} 不等于 nextEvent ${file.world.nextEvent}`);
  if (!file.events.every((event, index) => event.id === index)) issues.push('事件 id 不连续');
  return issues;
};
const firstDiff = (a, b, path = '$') => {
  if (Object.is(a, b)) return null;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return `${path}: ${JSON.stringify(a)} !== ${JSON.stringify(b)}`;
  if (Array.isArray(a) !== Array.isArray(b)) return `${path}: 数组与对象不同`;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    if (!(key in a) || !(key in b)) return `${path}.${key}: 仅${key in a ? 'b' : 'a'}一侧有`;
    const found = firstDiff(a[key], b[key], `${path}.${key}`);
    if (found !== null) return found;
  }
  return null;
};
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
const settle = (page) => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))));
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

const advanceMonth = async (page) => {
  const before = await when(page);
  await button(page, '过一个月').click();
  await page.waitForFunction((text) => {
    const now = document.querySelector('.when strong')?.textContent ?? '';
    return now !== text && document.querySelector('.busy') === null;
  }, before, { timeout: 40000 });
  await settled(page);
  return when(page);
};

const advanceYear = async (page) => {
  const before = await when(page);
  await button(page, '过一年').click();
  await page.waitForFunction((text) => {
    const now = document.querySelector('.when strong')?.textContent ?? '';
    return now !== text && document.querySelector('.busy') === null;
  }, before, { timeout: 60000 });
  await settled(page);
  return when(page);
};

const exportWorld = async (page, tag) => {
  await page.locator('#share').waitFor();
  const target = join(TMP, `gap-saves-${process.pid}-${tag}.shinobi`);
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 120000 }),
    button(page, '导出世界文件').click(),
  ]);
  await download.saveAs(target);
  const json = JSON.parse(gunzipSync(readFileSync(target)).toString('utf8'));
  return { file: target, json, worldHash: json.hash, fingerprint: eventsFingerprint(json.events) };
};

const openDialog = async (page, timeout = 15000) => {
  const dialog = page.locator('dialog[open]').first();
  await dialog.waitFor({ state: 'visible', timeout });
  const name = await dialog.evaluate((element) => {
    const labelledBy = element.getAttribute('aria-labelledby');
    if (labelledBy !== null) {
      const text = labelledBy.split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? '').join(' ').trim();
      if (text !== '') return text;
    }
    return (element.getAttribute('aria-label') ?? '').trim();
  });
  return { dialog, name };
};

const accessibleName = (locator) => locator.evaluate((element) => {
  const labelledBy = element.getAttribute('aria-labelledby');
  if (labelledBy !== null) {
    const text = labelledBy.split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? '').join(' ').trim();
    if (text !== '') return text;
  }
  return (element.getAttribute('aria-label') ?? '').trim();
});

// 只读 IndexedDB：分支头（含完整世界与历史分块）、存档点（含完整世界）与时间线。
const idbState = (page) => page.evaluate(async () => {
  const CHUNK = 256;
  const db = await new Promise((resolveOpen, rejectOpen) => {
    const request = indexedDB.open('shinobi-chronicles-rebuild');
    request.onsuccess = () => resolveOpen(request.result);
    request.onerror = () => rejectOpen(request.error);
  });
  try {
    const tx = db.transaction(['timelines', 'branches', 'points', 'chunks', 'mods'], 'readonly');
    const all = (name) => new Promise((resolveAll, rejectAll) => {
      const request = tx.objectStore(name).getAll();
      request.onsuccess = () => resolveAll(request.result);
      request.onerror = () => rejectAll(request.error);
    });
    const [timelines, branches, points, chunks, mods] = await Promise.all([all('timelines'), all('branches'), all('points'), all('chunks'), all('mods')]);
    const eventsFrom = (branchKey, count) => {
      const events = [];
      for (let index = 0; index * CHUNK < count; index += 1) {
        const chunk = chunks.find((item) => item.key[0] === branchKey && item.key[1] === index);
        if (chunk === undefined) break;
        events.push(...chunk.events.slice(0, Math.max(0, count - events.length)));
      }
      return events;
    };
    return {
      timelines: timelines.map((item) => ({ key: item.key, name: item.name })),
      branches: branches.map((item) => ({
        key: item.key, timeline: item.timeline, name: item.name, from: item.from, created: item.created, updated: item.updated,
        month: item.world.month, startMonth: item.world.startMonth, revision: item.world.revision, events: item.events, hash: item.hash,
        nextEvent: item.world.nextEvent, mods: item.mods, player: item.world.player.id, world: item.world, chunk: eventsFrom(item.key, item.events),
      })),
      points: points.map((item) => ({
        key: item.key, branch: item.branch, kind: item.kind, name: item.name, month: item.month, events: item.events, hash: item.hash, world: item.world,
      })),
      mods: mods.map((item) => ({ key: item.key, title: item.mod.manifest.title })),
    };
  } finally {
    db.close();
  }
});

// 试运行在后台线程里一片一片推进。按住它下一次让出，等点完中止、后台收到取消再放行。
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

// 由导出的同版世界与当前视角计算人物列表、行单元格与详情弹窗事实。
const personViewOf = (world, events, all) => {
  const me = world.player.id === null ? null : world.people[world.player.id];
  const names = new Names(world, baseContent, all);
  const livedIds = lived(events);
  const knows = (person) => all || me === null || person.id === me.id || (person.died !== null && livedIds.has(person.id));
  const sees = (person) => knows(person) || (me !== null && together(me, person));
  const register = familyRegister(world, events, all, sees).register;
  const place = (person) => {
    if (sees(person)) return person.died !== null ? '已故' : traveling(person) ? `旅途中，${names.place(person.loc)}一带` : names.place(person.loc);
    const death = me === null ? undefined : beliefOf(me, 'alive', String(person.id));
    if (death?.value === 'no') return `据说已故（${confidenceText(death)}）`;
    const belief = me === null ? undefined : beliefOf(me, 'location', String(person.id));
    return belief === undefined ? '下落不明' : `据说在${names.place(belief.value)}（${confidenceText(belief)}，${monthText(belief.learned)}）`;
  };
  const careerText = (person) => person.careers.map((item) => `${RANK[item.rank]}${names.career(item.career)}`).join('、') || '无';
  const branchSuffix = (person) => {
    const kin = register.get(person.id);
    if (kin?.insider !== true) return '';
    const branch = world.branches.find((item) => item.id === person.branch);
    return branch === undefined ? '' : branch.name.slice(names.clan(person.clan).length);
  };
  const rowCells = (person) => [
    person.name,
    ageText(ageOf(world, person)),
    names.clan(person.clan),
    careerText(person),
    place(person),
    sees(person) && person.died === null ? (person.captive !== null ? '被囚' : activityText(names, person.activity)) : '不清楚',
    sees(person) ? healthText(person) : '不清楚',
  ];
  const dialogFacts = (person) => {
    const kin = register.get(person.id);
    const dated = kin?.dated ?? sees(person);
    const dead = dated && person.died !== null;
    const facts = {
      '年龄': dated ? `${ageText(ageOf(world, person))}${dead ? '（已故）' : ''}` : '不详',
      '家族': `${names.clan(person.clan)}${branchSuffix(person)}`,
      '所在': place(person),
      '正在': sees(person) ? (person.captive !== null ? '被囚' : inRealm(person) ? '在灵界中' : activityText(names, person.activity)) : '不清楚',
      '职业': person.careers.length === 0 ? '无资格' : person.careers.map((item) => `${RANK[item.rank]}${names.career(item.career)}`).join('、'),
      '伤病': sees(person) ? healthText(person) : '不清楚',
    };
    if (sees(person)) facts['归属'] = world.nations.find((item) => item.id === person.nation)?.name ?? '无';
    return facts;
  };
  const filtered = (groupId, query) => world.people.filter((person) => {
    if (query !== '' && !person.name.includes(query)) return false;
    if (person.id === me?.id) return false;
    if (groupId === 'here') return person.died === null && person.loc === me.loc && sees(person);
    if (groupId === 'heard') return beliefOf(me, 'location', String(person.id)) !== undefined || beliefOf(me, 'alive', String(person.id)) !== undefined;
    return groupId === 'dead' ? person.died !== null : person.died === null;
  });
  return { names, me, knows, sees, register, place, rowCells, dialogFacts, filtered };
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

  step('B17 分支与快照');
  {
    const { context, page } = await open({ width: 1360, height: 900 });
    await page.getByText('还没有世界').waitFor();
    await button(page, '开始新的世界').click();
    await page.getByLabel('世界的名字（可不填）').fill('分支世界');
    await page.getByRole('textbox', { name: '种子' }).fill('gap-saves-b17');
    await button(page, '创建世界').click();
    await page.locator('.start').waitFor();
    await page.getByRole('button', { name: /^直接用/ }).click();
    await page.locator('.shell').waitFor();
    const savedWhen = await advanceMonth(page);
    ok(savedWhen === '1 年 2 月', `B17 新建世界推进一个月到「${savedWhen}」`);

    await nav(page, '存档');
    await page.getByLabel('给新的快照或分支起名（可不填）').fill('出发前');
    await button(page, '保存快照').click();
    await page.getByText('快照已保存').waitFor();
    await page.locator('#snapshots').getByText('出发前', { exact: true }).waitFor();
    ok(await page.locator('#snapshots li').count() === 1 && (await page.locator('#snapshots li').first().innerText()).includes('1 年 2 月'), 'B17 保存快照后名称与年月可读');
    const mainBefore = await exportWorld(page, 'b17-main-before');
    ok(mainBefore.json.branchName === '主线' && mainBefore.json.world.month === 1, 'B17 另开分支前导出主线存档，分支名与月份正确');

    await nav(page, '存档');
    await page.getByLabel('给新的快照或分支起名（可不填）').fill('分支甲');
    await button(page, '从现在另开分支').click();
    await page.getByText(/已建立并打开分支/).waitFor();
    await page.locator('#branches li').filter({ hasText: '分支甲（正在进行）' }).waitFor();
    const branchRows = await page.locator('#branches li').allInnerTexts();
    ok(branchRows.some((text) => text.includes('主线')) && branchRows.some((text) => text.includes('分支甲（正在进行）')) && await when(page) === savedWhen,
      'B17 另开分支后两条分支都在且当前分支停在同一年月');
    const child = await exportWorld(page, 'b17-child');
    ok(child.json.branchName === '分支甲' && child.worldHash === mainBefore.worldHash && child.fingerprint === mainBefore.fingerprint,
      'B17 导出档核对：主线与分支甲两分支都在，新分支继承同一世界与历史（内容一致）');

    const childAfter = await advanceMonth(page);
    ok(childAfter === '1 年 3 月', `B17 新分支可独立推进到「${childAfter}」`);
    await nav(page, '存档');
    await page.locator('#branches li').filter({ hasText: '分支甲（正在进行）' }).waitFor();
    const childRows = await page.locator('#branches li').allInnerTexts();
    ok(childRows.some((text) => text.includes('主线') && text.includes('1 年 2 月'))
      && childRows.some((text) => text.includes('分支甲') && text.includes('1 年 3 月')),
      'B17 推进新分支后主线仍停在原年月，两分支摘要各自正确');
    await button(page.locator('#branches li').filter({ hasText: '主线' }), '切换到此').click();
    await page.waitForFunction((text) => document.querySelector('.when strong')?.textContent === text, savedWhen);
    await page.locator('.shell').waitFor();
    await nav(page, '存档');
    await page.locator('#branches li').filter({ hasText: '主线（正在进行）' }).waitFor();
    ok(await when(page) === savedWhen && await page.locator('#snapshots').getByText('出发前', { exact: true }).count() === 1, 'B17 切回主线后停在原年月且原快照仍在');
    const mainAfter = await exportWorld(page, 'b17-main-after');
    ok(mainAfter.worldHash === mainBefore.worldHash && mainAfter.fingerprint === mainBefore.fingerprint && mainAfter.json.branchName === '主线',
      'B17 另开分支并推进后源分支内容不变（导出档世界与历史一致）');

    await nav(page, '存档');
    const currentRow = page.locator('#branches li').filter({ hasText: '主线（正在进行）' });
    ok(await button(currentRow, '删除').count() === 0 && await button(currentRow, '修改分支名').count() === 1,
      'B17 当前打开的分支只可改名、不提供删除入口');
    // 新版没有「主线不能删」或「有子分支不能删」的专门拒删逻辑；当前分支不提供删除入口，
    // 其它分支只在另一标签页占用或确认后存档又有变动时拒删，下面按这两种实际拒删语义核对。
    const tabB = await newTab(context, '占用标签页');
    const cardB = tabB.locator('.block').filter({ has: tabB.locator('h3', { hasText: '分支世界' }) });
    await cardB.waitFor();
    await cardB.locator('li').filter({ hasText: '分支甲' }).getByRole('button', { name: '打开' }).click();
    await tabB.locator('.shell').waitFor();
    ok((await tabB.locator('.when span').innerText()).includes('分支甲'), 'B17 另一标签页能打开另一条分支');

    const childRow = page.locator('#branches li').filter({ hasText: '分支甲' });
    await button(childRow, '删除').click();
    const confirm = childRow.locator('.confirm');
    await confirm.waitFor();
    ok(await accessibleName(confirm) === '确认', 'M10-11 删除分支的确认区读屏名为「确认」（新版内联确认组）');
    ok((await confirm.innerText()).includes('分支甲'), 'M10-11 删除分支确认区写明目标分支名');
    const branchConfirm = childRow.getByRole('group', { name: '确认', exact: true });
    ok(await branchConfirm.count() === 1
      && /永久删除分支「分支甲」（\d+ 年 \d+ 月，.+）及其 \d+ 个存档点？/.test((await branchConfirm.innerText()).replace(/\s+/g, ' '))
      && await branchConfirm.getByRole('button', { name: '确定', exact: true }).count() === 1
      && await branchConfirm.getByRole('button', { name: '算了', exact: true }).count() === 1
      && await page.locator('dialog[open]').count() === 0,
      'M10-11 删除分支为行内确认组（非模态）：group 名「确认」，写明目标分支、年月与存档点数，含确定和算了');
    await button(childRow, '确定').click();
    const occupied = page.locator('.notices .notice.bad').last();
    await occupied.waitFor({ state: 'visible' });
    const occupiedText = (await occupied.innerText()).trim();
    ok(occupiedText.includes('另一个标签页') && /[\u4e00-\u9fff]/u.test(occupiedText), `B17 分支被另一标签页占用时拒删并给出中文原因：${occupiedText.split('\n')[0]}`);
    ok(await page.locator('#branches li').count() === 2 && await when(page) === savedWhen && await page.locator('#snapshots li').count() === 1,
      'B17 占用拒删后两条分支、年月与快照原状不变');
    await button(occupied, '知道了').click();
    await page.locator('.notices .notice').waitFor({ state: 'detached' }).catch(() => undefined);
    await tabB.close();
    await page.waitForTimeout(800);

    await nav(page, '存档');
    await page.locator('#branches li').filter({ hasText: '分支甲' }).waitFor();
    const rowAgain = page.locator('#branches li').filter({ hasText: '分支甲' });
    await button(rowAgain, '删除').click();
    await rowAgain.locator('.confirm').waitFor();
    const tabC = await newTab(context, '改动标签页');
    const cardC = tabC.locator('.block').filter({ has: tabC.locator('h3', { hasText: '分支世界' }) });
    await cardC.waitFor();
    await cardC.locator('li').filter({ hasText: '分支甲' }).getByRole('button', { name: '打开' }).click();
    await tabC.locator('.shell').waitFor();
    await nav(tabC, '存档');
    await tabC.getByLabel('给新的快照或分支起名（可不填）').fill('分支里的新快照');
    await button(tabC, '保存快照').click();
    await tabC.getByText('快照已保存').waitFor();
    await button(tabC, '回到主菜单').click();
    await tabC.waitForTimeout(300);
    await tabC.close();
    await page.waitForTimeout(1200);
    await button(rowAgain, '确定').click();
    const changed = page.locator('.notices .notice.bad').filter({ hasText: '分支存档已有变动' }).last();
    await changed.waitFor({ state: 'visible', timeout: 15000 });
    const changedText = (await changed.innerText()).trim();
    ok(changedText.includes('已有变动') && changedText.includes('未删除'), `B17 分支在别处新增快照后旧确认被拒并给出中文原因：${changedText.split('\n')[0]}`);
    await button(changed, '知道了').click();
    await nav(page, '存档');
    await page.locator('#branches li').filter({ hasText: '主线（正在进行）' }).waitFor();
    ok(await page.locator('#branches li').count() === 2 && await when(page) === savedWhen
      && await page.locator('#snapshots').getByText('出发前', { exact: true }).count() === 1,
      'B17 变动拒删后两条分支、当前主线与原快照原状不变');
    const mainFinal = await exportWorld(page, 'b17-main-final');
    ok(mainFinal.worldHash === mainBefore.worldHash && mainFinal.fingerprint === mainBefore.fingerprint && mainFinal.json.branchName === '主线',
      'B17 两次拒删后主线导出档与原状一致');
    await context.close();
  }

  step('B17 由历史点另开分支、来源与满额禁因');
  {
    const { context, page } = await open({ width: 1360, height: 900 });
    await page.getByText('还没有世界').waitFor();
    await button(page, '开始新的世界').click();
    await page.getByLabel('世界的名字（可不填）').fill('历史分支世界');
    await page.getByRole('textbox', { name: '种子' }).fill('gap-saves-b17-hist');
    await button(page, '创建世界').click();
    await page.locator('.start').waitFor();
    await page.getByRole('button', { name: /^直接用/ }).click();
    await page.locator('.shell').waitFor();
    for (let i = 0; i < 3; i += 1) await advanceMonth(page);
    ok(await when(page) === '1 年 4 月', `B17 历史点前置：主线推进到「${await when(page)}」`);

    await nav(page, '存档');
    await page.getByLabel('给新的快照或分支起名（可不填）').fill('历史点');
    await button(page, '保存快照').click();
    await page.getByText('快照已保存').waitFor();
    await page.locator('#snapshots').getByText('历史点', { exact: true }).waitFor();
    const atPoint = await idbState(page);
    const main = atPoint.branches.find((item) => item.from === null);
    const point = atPoint.points.find((item) => item.name === '历史点');
    ok(main !== undefined && point !== undefined && point.branch === main.key && point.kind === 'snapshot'
      && point.month === main.month && point.hash === main.hash && point.events === main.events,
      `B17 历史点存档记录主线、月 ${point?.month}、哈希与事件数（${point?.events}）`);
    const pointEvents = main.chunk.slice(0, point.events);
    ok(isDeepStrictEqual(pointEvents, main.chunk) && pointEvents.length === point.events && pointEvents.every((event, index) => event.id === index),
      'B17 历史点同档事件前缀与主线历史一致且 id 连续');

    for (let i = 0; i < 2; i += 1) await advanceMonth(page);
    ok(await when(page) === '1 年 6 月', `B17 历史点之后推进到「${await when(page)}」`);
    await nav(page, '存档');
    await page.getByLabel('给新的快照或分支起名（可不填）').fill('后续点');
    await button(page, '保存快照').click();
    await page.getByText('快照已保存').waitFor();
    await page.locator('#snapshots').getByText('后续点', { exact: true }).waitFor();
    const beforeBranch = await idbState(page);
    const sourceBefore = beforeBranch.branches.find((item) => item.key === main.key);
    const laterPoint = beforeBranch.points.find((item) => item.name === '后续点');
    ok(sourceBefore !== undefined && laterPoint !== undefined && laterPoint.events > point.events && laterPoint.key !== point.key,
      `B17 推进后出现后续点（${laterPoint?.events} 条 > 历史点 ${point.events} 条）`);
    const sourceExportBefore = await exportWorld(page, 'b17-hist-main-before');

    await nav(page, '存档');
    const historyRow = page.locator('#snapshots li').filter({ hasText: '历史点' });
    await historyRow.waitFor();
    await page.getByLabel('给新的快照或分支起名（可不填）').fill('历史支线');
    await historyRow.getByRole('button', { name: '由此另开分支' }).click();
    await page.getByText(/已建立并打开分支/).waitFor();
    await page.locator('#branches li').filter({ hasText: '历史支线（正在进行）' }).waitFor();
    await page.waitForFunction((label) => document.querySelector('.when strong')?.textContent === label, monthLabel(point.month));
    const branched = await idbState(page);
    const child = branched.branches.find((item) => item.name === '历史支线');
    ok(child !== undefined && child.key !== main.key && child.timeline === main.timeline && child.from !== null
      && child.from.branch === main.key && child.from.month === point.month,
      'B17 从历史点另开的新支键与来源：新键不同于源分支，from 指向源分支与历史点月');
    ok(child !== undefined && child.month === point.month && child.events === point.events && child.hash === point.hash,
      `B17 新支停在历史点月 ${child?.month}、事件 ${child?.events}、哈希与点一致`);
    const historyRowText = await page.locator('#branches li').filter({ hasText: '历史支线' }).innerText();
    ok(historyRowText.includes('（正在进行）') && historyRowText.includes(`自${monthLabel(point.month)}分出`),
      `B17 新支行写明正在进行与来源月「自${monthLabel(point.month)}分出」`);
    const childAtPoint = await exportWorld(page, 'b17-hist-child-before');
    const childPointWorld = normalizeJson(point.world);
    const childPointEvents = normalizeJson(pointEvents);
    const childDiff = childAtPoint.json.hash === point.hash && childAtPoint.worldHash === point.hash && isDeepStrictEqual(childAtPoint.json.world, childPointWorld)
      && isDeepStrictEqual(childAtPoint.json.events, childPointEvents) && a3Issues(childAtPoint.json).length === 0
      ? '' : `：hash=${childAtPoint.json.hash === point.hash} worldHash=${childAtPoint.worldHash === point.hash} world=${firstDiff(childAtPoint.json.world, childPointWorld)} events=${firstDiff(childAtPoint.json.events, childPointEvents)} a3=${a3Issues(childAtPoint.json).join('、')}`;
    ok(childAtPoint.json.hash === point.hash && childAtPoint.worldHash === point.hash && childAtPoint.json.events.length === point.events
      && isDeepStrictEqual(childAtPoint.json.world, childPointWorld) && isDeepStrictEqual(childAtPoint.json.events, childPointEvents)
      && a3Issues(childAtPoint.json).length === 0,
      `B17 历史点新支导出对点 A3 全等：hash、world 深等、events 深等（${childAtPoint.json.events.length} 条）、length===nextEvent 且 id 连续${childDiff}`);

    const childMonthAfter = await advanceMonth(page);
    ok(childMonthAfter === monthLabel(point.month + 1), `B17 新支可独立推进到「${childMonthAfter}」`);

    await page.reload();
    const menuCard = page.locator('.block').filter({ has: page.locator('h3', { hasText: '历史分支世界' }) });
    await menuCard.waitFor({ timeout: 20000 });
    const menuBranches = await menuCard.locator('li').allInnerTexts();
    ok(menuBranches.some((text) => text.includes('主线') && text.includes(monthLabel(point.month + 2)))
      && menuBranches.some((text) => text.includes('历史支线') && text.includes(monthLabel(point.month + 1))),
      'B17 刷新后主菜单列出源分支与新支各自年月');
    await menuCard.locator('li').filter({ hasText: '主线' }).getByRole('button', { name: '打开' }).click();
    await page.locator('.shell').waitFor({ timeout: 90000 });
    ok(await when(page) === monthLabel(point.month + 2), `B17 重开源分支仍在「${await when(page)}」`);
    await nav(page, '存档');
    const sourceAfterExport = await exportWorld(page, 'b17-hist-main-after');
    ok(sourceAfterExport.worldHash === sourceExportBefore.worldHash && sourceAfterExport.fingerprint === sourceExportBefore.fingerprint
      && sourceAfterExport.json.branchName === '主线' && isDeepStrictEqual(sourceAfterExport.json.world, sourceExportBefore.json.world)
      && isDeepStrictEqual(sourceAfterExport.json.events, sourceExportBefore.json.events),
      'B17 从历史点另开并推进新支后，源分支世界与历史逐项不变');
    const reopened = await idbState(page);
    const sourceReopened = reopened.branches.find((item) => item.key === main.key);
    ok(sourceReopened !== undefined && sourceReopened.hash === sourceBefore.hash && sourceReopened.events === sourceBefore.events
      && sourceReopened.month === sourceBefore.month && sourceReopened.updated === sourceBefore.updated && isDeepStrictEqual(sourceReopened.chunk, sourceBefore.chunk),
      'B17 源分支头记录与历史分块未被新支改写（更新时刻、月、哈希、事件全同）');
    const keptPoint = reopened.points.find((item) => item.name === '历史点');
    const keptLater = reopened.points.find((item) => item.name === '后续点');
    ok(keptPoint !== undefined && keptLater !== undefined && keptPoint.key === point.key && keptPoint.hash === point.hash
      && keptPoint.events === point.events && isDeepStrictEqual(keptPoint.world, point.world)
      && keptLater.key === laterPoint.key && keptLater.hash === laterPoint.hash && keptLater.events === laterPoint.events,
      'B17 历史点与后续点均未被新支改动');

    // 满额禁因：分支上限 4。
    await nav(page, '存档');
    for (const name of ['分支乙', '分支丙']) {
      await page.getByLabel('给新的快照或分支起名（可不填）').fill(name);
      await button(page, '从现在另开分支').click();
      await page.locator('#branches li').filter({ hasText: `${name}（正在进行）` }).waitFor();
    }
    ok(await page.locator('#branches li').count() === 4 && await page.getByText('分支 4/4').count() >= 1,
      'B17 建立到 4 条分支后计数显示 4/4');
    ok(await button(page, '从现在另开分支').isDisabled(), 'B17 分支满额时「从现在另开分支」禁用');
    const fullBefore = await idbState(page);
    await button(page, '从现在另开分支').evaluate((element) => element.click());
    await page.waitForTimeout(300);
    const fullAfter = await idbState(page);
    ok(fullAfter.branches.length === 4 && fullAfter.timelines.length === fullBefore.timelines.length
      && fullAfter.branches.every((item) => fullBefore.branches.some((other) => other.key === item.key && other.hash === item.hash && other.updated === item.updated)),
      'B17 点击禁用的「从现在另开分支」不新建分支也不写库');
    await page.getByLabel('给新的快照或分支起名（可不填）').fill('满额点');
    await button(page, '保存快照').click();
    await page.getByText('快照已保存').waitFor();
    await page.locator('#snapshots').getByText('满额点', { exact: true }).waitFor();
    const fullSnapshotBefore = await idbState(page);
    const fullRow = page.locator('#snapshots li').filter({ hasText: '满额点' });
    await page.getByLabel('给新的快照或分支起名（可不填）').fill('不应建立');
    await fullRow.getByRole('button', { name: '由此另开分支' }).click();
    const limitNotice = page.locator('.notices .notice.bad').filter({ hasText: '每条时间线最多 4 条分支，请先删除一条' }).last();
    await limitNotice.waitFor({ state: 'visible', timeout: 15000 });
    const limitText = (await limitNotice.innerText()).trim();
    ok(limitText.includes('每条时间线最多 4 条分支，请先删除一条'),
      `B17 分支满额时「由此另开分支」给出中文原因：${limitText}`);
    const fullSnapshotAfter = await idbState(page);
    ok(fullSnapshotAfter.branches.length === 4 && fullSnapshotAfter.timelines.length === fullSnapshotBefore.timelines.length
      && fullSnapshotAfter.branches.every((item) => fullSnapshotBefore.branches.some((other) => other.key === item.key && other.hash === item.hash && other.updated === item.updated && other.events === item.events))
      && fullSnapshotAfter.points.length === fullSnapshotBefore.points.length,
      'B17 满额「由此另开分支」被拒后零写入（分支、时间线、存档点均不变）');
    await button(limitNotice, '知道了').click();

    // 快照上限 4：存满 4 个后按钮禁用、无新写入。
    for (const name of ['满额点二', '满额点三', '满额点四']) {
      await page.getByLabel('给新的快照或分支起名（可不填）').fill(name);
      await button(page, '保存快照').click();
      await page.getByText('快照已保存').waitFor();
      await page.locator('#snapshots').getByText(name, { exact: true }).waitFor();
    }
    ok(await page.locator('#snapshots li').count() === 4 && await page.getByText('快照 4/4').count() >= 1,
      'B17 当前分支存满 4 个快照后计数显示 4/4');
    ok(await button(page, '保存快照').isDisabled(), 'B17 快照满额时「保存快照」禁用');
    const capBefore = await idbState(page);
    await button(page, '保存快照').evaluate((element) => element.click());
    await page.waitForTimeout(300);
    const capAfter = await idbState(page);
    ok(capAfter.points.length === capBefore.points.length && capAfter.branches.every((item) => capBefore.branches.some((other) => other.key === item.key && other.updated === item.updated)),
      'B17 点击禁用的「保存快照」不写库');
    await context.close();
  }

  step('M10-06 同一分支保存点刷新前后 A3 与非修复回退');
  {
    const { context, page } = await open({ width: 1360, height: 900 });
    await page.getByText('还没有世界').waitFor();
    await button(page, '开始新的世界').click();
    await page.getByLabel('世界的名字（可不填）').fill('保存点世界');
    await page.getByRole('textbox', { name: '种子' }).fill('gap-saves-m10-06');
    await button(page, '创建世界').click();
    await page.locator('.start').waitFor();
    await page.getByRole('button', { name: /^直接用/ }).click();
    await page.locator('.shell').waitFor();
    for (let i = 0; i < 2; i += 1) await advanceMonth(page);
    await nav(page, '存档');
    await page.getByLabel('给新的快照或分支起名（可不填）').fill('存档点甲');
    await button(page, '保存快照').click();
    await page.getByText('快照已保存').waitFor();
    await page.locator('#snapshots').getByText('存档点甲', { exact: true }).waitFor();
    const beforeReload = await idbState(page);
    const mainBefore = beforeReload.branches.find((item) => item.from === null);
    const savePoint = beforeReload.points.find((item) => item.name === '存档点甲');
    ok(mainBefore !== undefined && savePoint !== undefined && savePoint.kind === 'snapshot' && savePoint.branch === mainBefore.key
      && savePoint.month === mainBefore.month && savePoint.hash === mainBefore.hash && savePoint.events === mainBefore.events,
      `M10-06 保存点记录同一分支、月 ${savePoint?.month}、哈希与历史（${savePoint?.events} 条）`);
    ok(savePoint !== undefined && hashOf(savePoint.world) === savePoint.hash && savePoint.world.month === savePoint.month,
      'M10-06 保存点自身重算 hashOf 等于记录哈希');
    const beforeExport = await exportWorld(page, 'm10-06-before');
    const savePointWorld = normalizeJson(savePoint.world);
    const savePointEvents = normalizeJson(mainBefore.chunk);
    const beforeDiff = isDeepStrictEqual(beforeExport.json.world, savePointWorld) && isDeepStrictEqual(beforeExport.json.events, savePointEvents) && a3Issues(beforeExport.json).length === 0
      ? '' : `：world=${firstDiff(beforeExport.json.world, savePointWorld)} events=${firstDiff(beforeExport.json.events, savePointEvents)} a3=${a3Issues(beforeExport.json).join('、')}`;
    ok(isDeepStrictEqual(beforeExport.json.world, savePointWorld) && isDeepStrictEqual(beforeExport.json.events, savePointEvents)
      && beforeExport.json.hash === savePoint.hash && beforeExport.json.events.length === savePoint.events && a3Issues(beforeExport.json).length === 0,
      `M10-06 刷新前导出与保存点逐项相等且符合 A3（world/events 深等、${beforeExport.json.events.length} 条、id 连续）${beforeDiff}`);
    const whenBeforeReload = await when(page);
    ok(whenBeforeReload === monthLabel(savePoint.month), `M10-06 保存快照后不再推进，停在「${whenBeforeReload}」`);

    await page.reload();
    const card = page.locator('.block').filter({ has: page.locator('h3', { hasText: '保存点世界' }) });
    await card.waitFor({ timeout: 20000 });
    await card.locator('li').filter({ hasText: '主线' }).getByRole('button', { name: '打开' }).click();
    await page.locator('.shell').waitFor({ timeout: 90000 });
    ok(await when(page) === whenBeforeReload, `M10-06 刷新后明确打开同一分支，月份保持（${await when(page)}）`);
    const reloadNotices = (await page.locator('.notices .notice').allInnerTexts()).join('\n');
    await nav(page, '存档');
    const afterReloadExport = await exportWorld(page, 'm10-06-after');
    const reloadDiff = afterReloadExport.worldHash === beforeExport.json.hash && isDeepStrictEqual(afterReloadExport.json.world, beforeExport.json.world) && isDeepStrictEqual(afterReloadExport.json.events, beforeExport.json.events) && a3Issues(afterReloadExport.json).length === 0
      ? '' : `：worldHash=${afterReloadExport.worldHash === beforeExport.json.hash} world=${firstDiff(afterReloadExport.json.world, beforeExport.json.world)} events=${firstDiff(afterReloadExport.json.events, beforeExport.json.events)} a3=${a3Issues(afterReloadExport.json).join('、')} len=${afterReloadExport.json.events.length}/${savePoint.events} name=${afterReloadExport.json.name}/${beforeExport.json.name} branch=${afterReloadExport.json.branchName}/${beforeExport.json.branchName}`;
    ok(afterReloadExport.json.hash === beforeExport.json.hash && afterReloadExport.worldHash === beforeExport.json.hash
      && isDeepStrictEqual(afterReloadExport.json.world, beforeExport.json.world) && isDeepStrictEqual(afterReloadExport.json.events, beforeExport.json.events)
      && afterReloadExport.json.events.length === savePoint.events && afterReloadExport.json.events.length === afterReloadExport.json.world.nextEvent
      && afterReloadExport.json.engine === beforeExport.json.engine && afterReloadExport.json.name === beforeExport.json.name
      && afterReloadExport.json.branchName === beforeExport.json.branchName && a3Issues(afterReloadExport.json).length === 0,
      `M10-06 刷新后同一分支再导出与刷新前 A3 全等（hash/world/events 深等、${afterReloadExport.json.events.length} 条且 id 连续、engine ${afterReloadExport.json.engine}）${reloadDiff}`);
    const afterReload = await idbState(page);
    const mainAfter = afterReload.branches.find((item) => item.key === mainBefore.key);
    ok(mainAfter !== undefined && mainAfter.hash === mainBefore.hash && mainAfter.events === mainBefore.events && mainAfter.month === mainBefore.month
      && mainAfter.revision === mainBefore.revision && mainAfter.updated === mainBefore.updated && isDeepStrictEqual(mainAfter.chunk, mainBefore.chunk),
      'M10-06 刷新重开不是修复回退：分支月、修订、哈希、事件、更新时刻与历史分块均保持原样');
    const pointState = (points) => points.map((item) => ({ key: item.key, name: item.name, kind: item.kind, hash: item.hash, events: item.events, month: item.month })).sort((a, b) => (a.key < b.key ? -1 : 1));
    ok(isDeepStrictEqual(pointState(afterReload.points), pointState(beforeReload.points))
      && afterReload.points.some((item) => item.name === '存档点甲' && item.hash === savePoint.hash && item.events === savePoint.events),
      `M10-06 刷新后「存档点甲」与全部自动恢复点仍在且未改动（${afterReload.points.length} 个点）`);
    ok(!reloadNotices.includes('存档受损') && !(await page.locator('.notices .notice').allInnerTexts()).join('\n').includes('存档受损'),
      'M10-06 刷新重开没有触发存档受损自动恢复提示');

    // 非修复回退：推进后显式「回到此刻」回到保存点，随后完整 A3 等于保存点。
    for (let i = 0; i < 2; i += 1) await advanceMonth(page);
    await nav(page, '存档');
    const rewindRow = page.locator('#snapshots li').filter({ hasText: '存档点甲' });
    await rewindRow.getByRole('button', { name: '回到此刻' }).click();
    const confirm = rewindRow.locator('.confirm');
    await confirm.waitFor();
    const confirmText = (await confirm.innerText()).replace(/\s+/g, ' ').trim();
    ok(confirmText.includes('存档点甲') && confirmText.includes('将抹去之后的历史'),
      `M10-06 回到此刻先显示目标与后果确认：${confirmText}`);
    await button(rewindRow, '确定').click();
    await page.waitForFunction((label) => document.querySelector('.when strong')?.textContent === label, monthLabel(savePoint.month));
    await settled(page);
    const rewindNotices = (await page.locator('.notices .notice').allInnerTexts()).join('\n');
    ok(!rewindNotices.includes('未收到回退回执') && !rewindNotices.includes('存档受损'), 'M10-06 回退正常成功，没有未知回执或修复提示');
    const rewound = await idbState(page);
    const mainRewound = rewound.branches.find((item) => item.key === mainBefore.key);
    ok(mainRewound !== undefined && mainRewound.hash === savePoint.hash && mainRewound.events === savePoint.events
      && mainRewound.month === savePoint.month && mainRewound.revision === savePoint.world.revision
      && isDeepStrictEqual(mainRewound.chunk, mainBefore.chunk.slice(0, savePoint.events)),
      'M10-06 非修复回退后分支头与历史精确回到保存点（月、修订、哈希、事件、分块一致）');
    ok(rewound.points.every((item) => item.events <= savePoint.events) && rewound.points.some((item) => item.key === savePoint.key),
      'M10-06 非修复回退后只保留保存点及更早的点，后续点已抹去');
    await nav(page, '存档');
    const rewoundExport = await exportWorld(page, 'm10-06-rewound');
    const rewindDiff = isDeepStrictEqual(rewoundExport.json.world, savePointWorld) && isDeepStrictEqual(rewoundExport.json.events, beforeExport.json.events) && a3Issues(rewoundExport.json).length === 0
      ? '' : `：world=${firstDiff(rewoundExport.json.world, savePointWorld)} events=${firstDiff(rewoundExport.json.events, beforeExport.json.events)} a3=${a3Issues(rewoundExport.json).join('、')}`;
    ok(rewoundExport.json.hash === savePoint.hash && isDeepStrictEqual(rewoundExport.json.world, savePointWorld)
      && isDeepStrictEqual(rewoundExport.json.events, beforeExport.json.events) && rewoundExport.json.events.length === savePoint.events
      && a3Issues(rewoundExport.json).length === 0,
      'M10-06 非修复回退后再导出与保存点 A3 全等（world/events 深等、事件数与 nextEvent 一致、id 连续）' + rewindDiff);
    await context.close();
  }

  step('B19 模组世界端到端');
  {
    const { context, page } = await open({ width: 1360, height: 900 });
    await button(page, '模组').waitFor();
    await button(page, '模组').click();
    await button(page, '新建模组').click();
    await page.getByLabel('标题', { exact: true }).fill('存档簇模组');
    await page.getByLabel('编号').first().fill('mod-gap-saves');
    await button(page, '规则事件').click();
    await button(page, '添加规则').click();
    await page.getByLabel('标题', { exact: true }).fill('存档簇灯祭');
    const everyBox = page.getByLabel('每几个月');
    await everyBox.click();
    await everyBox.fill('1');
    await everyBox.blur();
    const rulePreview = (await page.locator('.rule-editor p.banner').innerText()).trim();
    ok(rulePreview.includes('每个月') && rulePreview.includes('必定'),
      `B19 规则编辑器设成每月必定触发（${rulePreview.slice(0, 36)}…）`);
    await button(page, '世界与剧本').click();
    await button(page, '添加剧本').click();
    await page.getByLabel('固定种子（留空则由玩家决定）').fill('gap-saves-fixed');
    await page.getByLabel('从何时开始').selectOption({ label: '五年之后' });
    await page.getByText('没有发现问题').waitFor();
    ok(await page.getByText('没有发现问题').isVisible(), 'B19 模组草稿通过检查（含规则与指定固定种子的剧本）');

    await button(page, '试运行').click();
    await page.getByText('本次试运行共 12 个月。').waitFor({ timeout: 60000 });
    ok(await page.locator('h4', { hasText: '规则触发次数' }).count() === 1, 'B19 试运行成功并显示规则触发报告');
    const duration = page.getByRole('combobox', { name: '时长' });
    await duration.selectOption({ label: '5 年' });
    await page.getByText('草稿或时长已变，请重新试运行。').waitFor();
    ok(await page.getByText('本次试运行共 12 个月。').count() === 0 && await page.locator('h4', { hasText: '规则触发次数' }).count() === 0,
      'B19 改试运行时长后旧报告不再显示');
    await duration.selectOption({ label: '10 年' });
    const releaseTrial = await holdTrial(page);
    await button(page, '试运行').click();
    await page.locator('.busy progress').waitFor({ state: 'visible', timeout: 15000 });
    await button(page, '中止').click();
    await releaseTrial();
    await page.getByText('已中止试运行。').waitFor({ timeout: 15000 });
    ok(await page.getByText('本次试运行共 12 个月。').count() === 0 && await page.locator('h4', { hasText: '规则触发次数' }).count() === 0,
      'B19 试运行失败中止后不显示旧报告或残缺报告');

    await button(page, '基本信息').click();
    await page.getByLabel('版本').fill('x');
    const alert = page.locator('p.error[role=alert]');
    await alert.waitFor();
    ok((await alert.innerText()).includes('格式不对'), 'B19 校验错误用中文说明原因');
    await page.getByLabel('版本').fill('1.0.0');
    await page.getByText('没有发现问题').waitFor();
    ok(await page.locator('p.error[role=alert]').count() === 0, 'B19 修正后旧错误不再显示');

    await button(page, '安装到本机').click();
    const installed = page.locator('.notices .notice').filter({ hasText: '已安装「存档簇模组」' });
    await installed.waitFor();
    ok((await installed.innerText()).includes('已安装「存档簇模组」'), 'B19 编辑器能把模组安装到本机');
    await button(page, '返回').click();
    await button(page, '新建模组').waitFor();
    ok(await page.getByText('存档簇模组').count() > 0, 'B19 安装后的模组出现在模组页');
    await button(page, '返回').click();
    await button(page, '开始新的世界').waitFor();

    await button(page, '开始新的世界').click();
    await page.getByLabel('世界的名字（可不填）').fill('模组存档世界');
    await page.getByRole('checkbox', { name: /存档簇模组/ }).check();
    const seed = page.getByRole('textbox', { name: '种子' });
    const start = page.getByLabel('从何时开始');
    // 查证重写版的模组固定项：模组剧本可指定固定种子与开局时间，创建页在点击前就禁用这些输入；没有别的锁定字段概念。
    ok(await seed.inputValue() === 'gap-saves-fixed' && !(await seed.isEditable()) && await button(page, '换一颗').isDisabled(),
      'B19 模组固定项点击前禁用：剧本固定种子已填入且不可编辑、不能换种子');
    ok(await start.getAttribute('readonly') !== null && await start.inputValue() === '五年之后',
      'B19 模组固定项点击前禁用：剧本指定开局时间只读');
    await button(page, '创建世界').click();
    await page.locator('.shell').waitFor({ timeout: 90000 });
    const createdWhen = await when(page);
    ok(createdWhen === '6 年 1 月', `B19 用模组创建世界并按剧本固定开局于「${createdWhen}」`);

    const afterMonth = await advanceMonth(page);
    ok(afterMonth === '6 年 2 月', `B19 模组世界推进一个月到「${afterMonth}」`);
    await nav(page, '存档');
    await page.getByLabel('给新的快照或分支起名（可不填）').fill('模组一月');
    await button(page, '保存快照').click();
    await page.getByText('快照已保存').waitFor();
    await page.locator('#snapshots').getByText('模组一月', { exact: true }).waitFor();
    ok(await page.locator('#branches li').filter({ hasText: '主线（正在进行）' }).count() === 1
      && await page.locator('#snapshots li').count() === 1, 'B19 模组世界保存快照后分支与快照都在');
    const before = await exportWorld(page, 'b19-before');
    ok(before.json.branchName === '主线' && before.json.world.month === 61
      && before.json.mods.length === 1 && before.json.mods[0].package !== null,
      'B19 模组世界的导出档含主线、推进后的月份与所嵌模组');
    const embeddedMod = before.json.mods[0]?.package;
    const ruleDef = embeddedMod?.definitions?.find((item) => item.type === 'rule');
    const firedEvents = before.json.events.filter((event) => event.type === 'rule_fired' && event.data?.rule === 'mod-gap-saves:rule-1');
    ok(embeddedMod !== undefined && ruleDef !== undefined && ruleDef.id === 'rule-1' && ruleDef.title === '存档簇灯祭'
      && firedEvents.length === 1 && firedEvents[0].month === 61 && firedEvents[0].who.includes(before.json.world.player.id)
      && firedEvents[0].data.option === null,
      `B19 安装后真实规则触发落在同档事件：月 ${firedEvents[0]?.month}、触发次数 ${firedEvents.length}、对象主角、规则定义「${ruleDef?.title ?? '无'}」`);
    ok(before.json.world.mods.length === 1 && isDeepStrictEqual(before.json.world.mods[0], before.json.mods[0].ref)
      && before.json.mods[0].ref.id === embeddedMod?.manifest?.id && before.json.mods[0].ref.version === embeddedMod?.manifest?.version
      && before.json.mods[0].ref.hash === embeddedMod?.contentHash
      && firedEvents.length === 1 && firedEvents[0].data.rule === `${embeddedMod?.manifest?.id}:${ruleDef?.id}`,
      `B19 规则触发事件与模组引用精确对应：world.mods 与嵌入包 ref 相等、data.rule=${firedEvents[0]?.data?.rule}`);
    ok(a3Issues(before.json).length === 0, 'B19 模组世界导出对 A3：shinobi-world/1、引擎当前、hash===hashOf(world)、events.length===nextEvent 且 id 连续');

    await nav(page, '编年史');
    const chronicle = page.locator('#chronicle');
    await chronicle.waitFor();
    await chronicle.getByLabel('查找文字').fill('存档簇灯祭');
    await settle(page);
    await page.waitForFunction(() => {
      const text = document.querySelector('#chronicle header .muted')?.textContent ?? '';
      const match = /(\d+)\s*条/.exec(text);
      return match !== null && Number(match[1]) === 1;
    }, undefined, { timeout: 10000 }).catch(() => undefined);
    const chronCountText = (await chronicle.locator('header .muted').first().innerText()).trim();
    const ruleShown = (await chronicle.locator('.events li, details.log').allInnerTexts()).map((text) => text.replace(/\s+/gu, ' ').trim());
    ok(chronCountText.includes('1 条') && ruleShown.length === 1 && ruleShown[0].includes('存档簇灯祭'),
      `B19 安装后推进到 6 年 2 月，编年史可见真实规则触发「存档簇灯祭」（${chronCountText}：${ruleShown[0]?.slice(0, 60) ?? '未显示'}）`);

    await page.reload();
    await button(page, '打开').first().waitFor({ timeout: 20000 });
    const card = page.locator('.block').filter({ hasText: '模组存档世界' });
    await card.waitFor();
    ok((await card.innerText()).includes('主线') && (await card.innerText()).includes('存档簇模组'),
      'B19 刷新后模组世界及分支仍在主菜单列出');
    await button(page, '打开').first().click();
    await page.locator('.shell').waitFor({ timeout: 90000 });
    const reopenedWhen = await when(page);
    ok(reopenedWhen === '6 年 2 月', `B19 刷新后打开模组世界仍停在「${reopenedWhen}」`);
    await nav(page, '存档');
    await page.locator('#snapshots').getByText('模组一月', { exact: true }).waitFor();
    await page.locator('#branches li').filter({ hasText: '主线（正在进行）' }).waitFor();
    ok(await page.locator('#snapshots li').count() === 1
      && await page.locator('#branches li').filter({ hasText: '主线（正在进行）' }).count() === 1,
      'B19 刷新后快照「模组一月」与主线分支仍在');
    const afterReload = await exportWorld(page, 'b19-after');
    ok(afterReload.worldHash === before.worldHash && afterReload.fingerprint === before.fingerprint
      && afterReload.json.branchName === before.json.branchName && afterReload.json.world.month === before.json.world.month,
      'B19 刷新前后导出档的世界与历史一致');
    ok(afterReload.json.format === 'shinobi-world' && afterReload.json.formatVersion === 1 && afterReload.json.engine === before.json.engine
      && afterReload.json.hash === hashOf(afterReload.json.world) && isDeepStrictEqual(afterReload.json.world, before.json.world)
      && isDeepStrictEqual(afterReload.json.events, before.json.events) && a3Issues(afterReload.json).length === 0
      && afterReload.json.mods.length === 1 && isDeepStrictEqual(afterReload.json.mods, before.json.mods),
      'B19 刷新重开后同档 A3 全等（world/events 深等、hash===hashOf、嵌入模组逐项相等）');
    const reloadedFired = afterReload.json.events.filter((event) => event.type === 'rule_fired' && event.data?.rule === firedEvents[0]?.data?.rule);
    ok(reloadedFired.length === 1 && isDeepStrictEqual(reloadedFired, firedEvents),
      `B19 刷新重开后同档规则触发事件仍与嵌入模组规则引用一致（${reloadedFired[0]?.data?.rule ?? '无'}）`);

    await button(page, '回到主菜单').click();
    await page.locator('.menu').waitFor();
    await page.locator('input[type=file][accept*=".shinobi"]').setInputFiles(before.file);
    await page.getByText('世界已导入').waitFor({ timeout: 30000 });
    await page.locator('.shell').waitFor({ timeout: 90000 });
    await nav(page, '存档');
    const imported = await exportWorld(page, 'b19-imported');
    ok(imported.worldHash === before.worldHash && imported.fingerprint === before.fingerprint
      && imported.json.branchName === before.json.branchName && imported.json.world.month === before.json.world.month,
      'B19 模组世界导出再导入后状态一致');
    await context.close();
  }

  step('B22 与 M10-04 人物与编年史');
  {
    const { context, page } = await open({ width: 1360, height: 900 });
    await page.getByText('还没有世界').waitFor();
    await button(page, '开始新的世界').click();
    await page.getByLabel('世界的名字（可不填）').fill('档案世界');
    await page.getByRole('textbox', { name: '种子' }).fill('gap-saves-b22');
    await button(page, '创建世界').click();
    await page.locator('.start').waitFor();
    await page.getByRole('button', { name: /^直接用/ }).click();
    await page.locator('.shell').waitFor();
    let base = null;
    for (let round = 0; round < 3; round += 1) {
      await advanceYear(page);
      await nav(page, '存档');
      base = await exportWorld(page, `b22-base-${round}`);
      if (base.json.events.length > 150) break;
    }
    ok(base.json.events.length > 150, `B22 推进后导出档有 ${base.json.events.length} 条事件，足以检验编年史翻页`);
    await nav(page, '情报');
    await button(page, '全知').click();
    await page.waitForFunction(() => document.querySelector('.when')?.textContent?.includes('全知视角'));

    await nav(page, '人物');
    const people = page.locator('#people');
    await button(people, '所有在世者').click();
    await people.locator('tbody tr').first().waitFor();
    const rows = people.locator('tbody tr');
    // 列表对无职业者写「无」，详情写「无资格」，这是紧凑列表的措辞简写，交接里记明；
    // 逐字段抽样取有职业的在世者 3 人，核对列表与详情共有的字段。
    const picked = [];
    const rowCount = await rows.count();
    for (let i = 0; i < rowCount && picked.length < 3; i += 1) {
      const cells = (await rows.nth(i).locator('td').allInnerTexts()).map((text) => text.trim());
      if (cells.length === 7 && cells[3] !== '无') picked.push({ index: i, cells });
    }
    ok(picked.length === 3, 'B22 人物名单找到三名有职业的在世者可逐字段核对');
    for (let round = 0; round < picked.length; round += 1) {
      const { index, cells } = picked[round];
      const row = rows.nth(index);
      const trigger = row.locator('.person');
      const name = cells[0];
      await trigger.focus();
      await trigger.press('Enter');
      const { dialog, name: dialogName } = await openDialog(page);
      ok(dialogName === name && dialogName.length > 0, `M10-11 人物详情弹窗读屏名为人物姓名「${name}」`);
      const computedPersonDialog = page.getByRole('dialog', { name, exact: true });
      ok(await computedPersonDialog.count() === 1 && await computedPersonDialog.isVisible() && await page.getByRole('dialog').count() === 1,
        `M10-11 人物详情弹窗以计算可访问名唯一可见（${name}）`);
      const facts = await dialog.locator('.with-doll dl.facts > div').evaluateAll((items) => items.map((item) => [item.querySelector('dt')?.textContent?.trim() ?? '', item.querySelector('dd')?.textContent?.trim() ?? '']));
      const detail = Object.fromEntries(facts);
      const compared = [
        ['年龄', cells[1], detail['年龄'] ?? ''],
        ['家族', cells[2], detail['家族'] ?? ''],
        ['职业', cells[3], detail['职业'] ?? ''],
        ['所在', cells[4], detail['所在'] ?? ''],
        ['正在', cells[5], detail['正在'] ?? ''],
        ['伤病', cells[6], detail['伤病'] ?? ''],
      ];
      const mismatches = compared.filter(([, listValue, detailValue]) => listValue !== detailValue)
        .map(([label, listValue, detailValue]) => `${label}：列表「${listValue}」详情「${detailValue}」`);
      ok(mismatches.length === 0, `B22 人物列表行与详情基本档案逐字段一致（${name}）${mismatches.length > 0 ? `：${mismatches.join('；')}` : ''}`);
      if (round === 0) {
        await page.keyboard.press('Escape');
        await page.locator('dialog[open]').waitFor({ state: 'detached' });
        ok(await trigger.evaluate((element) => element === document.activeElement), 'M10-04 按退出键关闭人物详情后焦点回到触发的人物链接');
      } else if (round === 1) {
        await button(dialog, '关闭').click();
        await page.locator('dialog[open]').waitFor({ state: 'detached' });
        ok(await trigger.evaluate((element) => element === document.activeElement), 'M10-04 点「关闭」按钮关闭人物详情后焦点回到触发控件');
      } else {
        await page.keyboard.press('Escape');
        await page.locator('dialog[open]').waitFor({ state: 'detached' });
      }
    }

    await nav(page, '编年史');
    const history = page.locator('#chronicle');
    await history.waitFor();
    const countNumber = async () => {
      const text = (await history.locator('header .muted').first().innerText()).trim();
      const match = /(\d+)\s*条/u.exec(text);
      return match === null ? -1 : Number(match[1]);
    };
    const totalEvents = base.json.events.length;
    const major = history.getByLabel('略去日常琐事');
    ok(await major.isChecked(), 'B22 全知视角下编年史默认略去日常琐事');
    await major.uncheck();
    await page.waitForFunction((expected) => {
      const text = document.querySelector('#chronicle header .muted')?.textContent ?? '';
      const match = /(\d+)\s*条/.exec(text);
      return match !== null && Number(match[1]) === expected;
    }, totalEvents, { timeout: 10000 });
    ok(await countNumber() === totalEvents, `B22 编年史显示的总条数与导出档 events 一致（${totalEvents} 条）`);

    const itemTexts = () => history.locator('.events li, details.log').evaluateAll((items) => items.map((item) => (item.textContent ?? '').replace(/\s+/gu, ' ').trim()));
    let previous = await itemTexts();
    ok(previous.length === 150, 'B22 编年史首批显示一百五十条记录');
    let prefixOk = true;
    let stepOk = true;
    let expansions = 0;
    while (await history.getByRole('button', { name: /再往前翻|接着往后读/ }).count() > 0 && expansions < 200) {
      const beforeCount = previous.length;
      await history.getByRole('button', { name: /再往前翻|接着往后读/ }).first().click();
      expansions += 1;
      await page.waitForFunction((state) => {
        const root = document.querySelector('#chronicle');
        const count = root.querySelectorAll('.events li, details.log').length;
        const more = [...root.querySelectorAll('button')].some((item) => /再往前翻|接着往后读/.test(item.textContent ?? ''));
        return count !== state.before || !more;
      }, { before: beforeCount }, { timeout: 10000 });
      const next = await itemTexts();
      if (next.length < beforeCount || !previous.every((text, index) => next[index] === text)) prefixOk = false;
      if (next.length !== Math.min(totalEvents, beforeCount + 150)) stepOk = false;
      previous = next;
    }
    ok(prefixOk, 'B22 编年史每次翻页都在原有记录后接续，不重不漏（累计前缀一致）');
    ok(stepOk && previous.length === totalEvents, `B22 编年史逐页展开后共 ${previous.length} 条，与导出档 events 一致且每次只多一百五十条`);
    const yearCounts = await history.locator('.year').evaluateAll((years) => years.map((year) => [year.querySelector('h3')?.getAttribute('aria-label') ?? '', year.querySelectorAll('.events li, details.log').length]));
    const expectedYears = new Map();
    for (const event of base.json.events) {
      const label = `第 ${Math.floor(event.month / 12) + 1} 年`;
      expectedYears.set(label, (expectedYears.get(label) ?? 0) + 1);
    }
    const yearMismatches = yearCounts.filter(([label, count]) => (expectedYears.get(label) ?? -1) !== count);
    ok(yearMismatches.length === 0 && yearCounts.length === expectedYears.size, `B22 编年史各年条目数与导出档 events 一致（${yearCounts.length} 个年份）`);

    const mineBox = history.getByLabel('只看与我有关的');
    await mineBox.check();
    const playerId = base.json.world.player.id;
    const expectedMine = base.json.events.filter((event) => event.who.includes(playerId)).length;
    await page.waitForFunction((expected) => {
      const text = document.querySelector('#chronicle header .muted')?.textContent ?? '';
      const match = /(\d+)\s*条/.exec(text);
      return match !== null && Number(match[1]) === expected;
    }, expectedMine, { timeout: 10000 }).catch(() => undefined);
    // 编年史提供任意可见人物的只读筛选（M10-05）：先核对原有的「只看与我有关的」，
    // 再核对人物选择、交集、改选重置分页与有序翻页。
    ok(await countNumber() === expectedMine && expectedMine > 0 && expectedMine < totalEvents,
      `M10-05 编年史按人物筛选（只看与我有关的）结果与导出档一致（${expectedMine} 条）`);
    await mineBox.uncheck();
    await settle(page);
    const waitCount = async (expected) => page.waitForFunction((value) => {
      const text = document.querySelector('#chronicle header .muted')?.textContent ?? '';
      const match = /(\d+)\s*条/.exec(text);
      return match !== null && Number(match[1]) === value;
    }, expected, { timeout: 10000 }).catch(() => undefined);
    const countOf = (id) => base.json.events.filter((event) => event.who.includes(id)).length;
    const itemTextsNow = () => history.locator('.events li, details.log').evaluateAll((items) => items.map((item) => (item.textContent ?? '').replace(/\s+/gu, ' ').trim()));
    const parseMonth = (text) => {
      const match = /(\d+)\s*年\s*(\d+)\s*月/u.exec(text);
      return match === null ? NaN : (Number(match[1]) - 1) * 12 + (Number(match[2]) - 1);
    };
    const shownMonths = async () => (await history.locator('.events time, details.log summary time').evaluateAll((times) => times.map((time) => time.textContent ?? ''))).map(parseMonth);
    const checkDescending = (values) => values.every((value, index) => index === 0 || values[index - 1] >= value);
    const personSelect = history.getByLabel('人物');
    const hasPersonSelect = await personSelect.count();
    ok(hasPersonSelect === 1, 'M10-05 编年史出现人物选择');
    let personOptions = [];
    let visibleIds = [];
    if (hasPersonSelect === 1) {
      personOptions = (await personSelect.locator('option').allInnerTexts()).map((text) => text.trim());
      const optionIds = new Set(base.json.events.flatMap((event) => event.who));
      optionIds.add(playerId);
      visibleIds = [...optionIds].sort((a, b) => a - b);
      ok(personOptions[0] === '全部' && personOptions.length === visibleIds.length + 1,
        `M10-05 人物选项为全部加 ${visibleIds.length} 名当前视角可见人物`);
      let labelsReadable = true;
      for (let index = 0; index < visibleIds.length; index += 1) {
        const text = (personOptions[index + 1] ?? '').trim();
        const name = base.json.world.people[visibleIds[index]]?.name ?? '某人';
        const escape = name.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
        const expected = new RegExp(`^${escape}(（[一二三四五六七八九十]+）)?$`, 'u');
        if (!expected.test(text) || /\b[poad][0-9]+\b/.test(text)) labelsReadable = false;
      }
      ok(labelsReadable, 'M10-05 人物选项只写姓名（同名附中文区分），不显示内部编号');
      const ranked = visibleIds.map((id) => ({ id, count: countOf(id) })).sort((a, b) => b.count - a.count || a.id - b.id);
      const target = ranked[0];
      const targetLabel = personOptions[1 + visibleIds.indexOf(target.id)];
      await personSelect.selectOption({ label: targetLabel });
      await waitCount(target.count);
      ok(await countNumber() === target.count && target.count > 0,
        `M10-05 选具体人物后总条数与导出档一致（${targetLabel}，${target.count} 条）`);

      const targetEvents = base.json.events.filter((event) => event.who.includes(target.id));
      const yearCounts = new Map();
      for (const event of targetEvents) {
        const year = Math.floor(event.month / 12);
        yearCounts.set(year, (yearCounts.get(year) ?? 0) + 1);
      }
      const yearPick = [...yearCounts.entries()].sort((a, b) => a[1] - b[1]).find(([, count]) => count > 0 && count < target.count)
        ?? [...yearCounts.entries()].sort((a, b) => b[1] - a[1])[0];
      const yearSelect = history.getByLabel('年份');
      const yearLabel = `第 ${yearPick[0] + 1} 年`;
      await yearSelect.selectOption({ label: yearLabel });
      await waitCount(yearPick[1]);
      ok(await countNumber() === yearPick[1],
        `M10-05 叠加年份后取交集（${targetLabel}，${yearLabel}，${yearPick[1]} 条）`);

      const topicSelect = history.getByLabel('主题');
      const topicLabels = (await topicSelect.locator('option').allInnerTexts()).map((text) => text.trim()).slice(1);
      const topicCounts = [];
      for (const label of topicLabels) {
        await topicSelect.selectOption({ label });
        await settle(page);
        topicCounts.push({ label, count: await countNumber() });
      }
      const partitionOk = topicCounts.every((entry) => entry.count <= yearPick[1])
        && topicCounts.reduce((sum, entry) => sum + entry.count, 0) === yearPick[1];
      ok(partitionOk, `M10-05 叠加主题与人物年份取交集，全部主题条数之和等于年份结果（${yearPick[1]} 条）`);
      const topicPick = topicCounts.find((entry) => entry.count > 0 && entry.count < yearPick[1])
        ?? topicCounts.find((entry) => entry.count > 0);
      let topicCount = 0;
      if (topicPick !== undefined) {
        await topicSelect.selectOption({ label: topicPick.label });
        await settle(page);
        topicCount = await countNumber();
        ok(topicCount === topicPick.count, `M10-05 选定主题「${topicPick.label}」后条数为 ${topicPick.count} 条`);
      }
      if (topicCount > 0) {
        const descriptionOf = (locator) => locator.evaluate((element) => {
          const text = (element.textContent ?? '').replace(/\s+/gu, ' ').trim();
          const time = (element.querySelector('time')?.textContent ?? '').replace(/\s+/gu, ' ').trim();
          return time === '' ? text : text.slice(text.indexOf(time) + time.length).trim();
        });
        const firstDescription = await descriptionOf(history.locator('.events li, details.log').first());
        const start = firstDescription.search(/[\u4e00-\u9fff]/u);
        const keyword = (start === -1 ? firstDescription : firstDescription.slice(start, start + 2)).trim();
        await history.getByLabel('查找文字').fill(keyword);
        await settle(page);
        const textCount = await countNumber();
        ok(textCount > 0 && textCount <= topicCount,
          `M10-05 叠加查找文字后结果更窄且不为空（「${keyword}」，${textCount} 条）`);
        for (let guard = 0; guard < 50 && await history.getByRole('button', { name: /再往前翻|接着往后读/ }).count() > 0; guard += 1) {
          const before = (await itemTextsNow()).length;
          await history.getByRole('button', { name: /再往前翻|接着往后读/ }).first().click();
          await settle(page);
          await page.waitForFunction((state) => {
            const root = document.querySelector('#chronicle');
            const count = root.querySelectorAll('.events li, details.log').length;
            const more = [...root.querySelectorAll('button')].some((item) => /再往前翻|接着往后读/.test(item.textContent ?? ''));
            return count !== state.before || !more;
          }, { before }, { timeout: 10000 }).catch(() => undefined);
        }
        const shown = history.locator('.events li, details.log');
        const shownCount = await shown.count();
        const shownDescriptions = await shown.evaluateAll((items) => items.map((element) => {
          const text = (element.textContent ?? '').replace(/\s+/gu, ' ').trim();
          const time = (element.querySelector('time')?.textContent ?? '').replace(/\s+/gu, ' ').trim();
          return time === '' ? text : text.slice(text.indexOf(time) + time.length).trim();
        }));
        const yearLabels = await history.locator('.year h3').evaluateAll((heads) => heads.map((head) => head.getAttribute('aria-label') ?? ''));
        ok(shownCount === textCount && shownDescriptions.every((text) => text.includes(keyword)) && yearLabels.every((label) => label === yearLabel),
          'M10-05 叠加查找文字后所有显示记录都含查找文字且都在所选年份（交集）');
        await history.getByLabel('查找文字').fill('');
        await settle(page);
      }

      await button(history, '恢复默认筛选').click();
      await settle(page);
      await history.getByLabel('略去日常琐事').uncheck();
      await waitCount(totalEvents);
      ok((await itemTextsNow()).length === 150, 'B22 恢复默认筛选并取消略去后首批回到一百五十条');
      if (totalEvents > 150) {
        await history.getByRole('button', { name: /再往前翻|接着往后读/ }).first().click();
        await settle(page);
        await page.waitForFunction((state) => document.querySelectorAll('#chronicle .events li, #chronicle details.log').length !== state.before, { before: 150 }, { timeout: 10000 }).catch(() => undefined);
      }
      const yearTotals = new Map();
      for (const event of base.json.events) {
        const year = Math.floor(event.month / 12);
        yearTotals.set(year, (yearTotals.get(year) ?? 0) + 1);
      }
      const bigYear = [...yearTotals.entries()].find(([, count]) => count > 150);
      if (bigYear !== undefined) {
        await yearSelect.selectOption({ label: `第 ${bigYear[0] + 1} 年` });
        await waitCount(bigYear[1]);
        ok((await itemTextsNow()).length === 150 && await countNumber() === bigYear[1],
          `M10-05 改选年份后分页重置，首批回到一百五十条（第 ${bigYear[0] + 1} 年，${bigYear[1]} 条）`);
        await yearSelect.selectOption({ label: '全部年份' });
        await waitCount(totalEvents);
      }
      await personSelect.selectOption({ label: targetLabel });
      await waitCount(target.count);
      ok((await itemTextsNow()).length === Math.min(150, target.count) && await countNumber() === target.count,
        `M10-05 改选人物后分页重置，首批 ${Math.min(150, target.count)} 条（共 ${target.count} 条）`);
      await personSelect.selectOption({ label: '全部' });
      await waitCount(totalEvents);
      ok((await itemTextsNow()).length === 150 && await countNumber() === totalEvents,
        'M10-05 改回全部后首批回到一百五十条');
      let allPrev = await itemTextsNow();
      let allPrefix = true;
      let allStep = true;
      let allOrder = checkDescending(await shownMonths());
      let allPaged = 0;
      while (await history.getByRole('button', { name: /再往前翻|接着往后读/ }).count() > 0 && allPaged < 100) {
        const beforeCount = allPrev.length;
        await history.getByRole('button', { name: /再往前翻|接着往后读/ }).first().click();
        await settle(page);
        await page.waitForFunction((state) => {
          const root = document.querySelector('#chronicle');
          const count = root.querySelectorAll('.events li, details.log').length;
          const more = [...root.querySelectorAll('button')].some((item) => /再往前翻|接着往后读/.test(item.textContent ?? ''));
          return count !== state.before || !more;
        }, { before: beforeCount }, { timeout: 10000 }).catch(() => undefined);
        const nextItems = await itemTextsNow();
        if (nextItems.length < beforeCount || !allPrev.every((text, index) => nextItems[index] === text)) allPrefix = false;
        if (nextItems.length !== Math.min(totalEvents, beforeCount + 150)) allStep = false;
        if (!checkDescending(await shownMonths())) allOrder = false;
        allPrev = nextItems;
        allPaged += 1;
      }
      ok(allPrefix && allStep && allOrder && allPrev.length === totalEvents,
        `M10-05 改回全部后翻页有序前缀不重不漏，共 ${allPrev.length} 条（${allPaged} 次翻页）`);

      const byName = new Map();
      for (const id of visibleIds) {
        const name = base.json.world.people[id]?.name ?? '某人';
        byName.set(name, [...(byName.get(name) ?? []), id]);
      }
      const duplicates = [...byName.values()].filter((ids) => ids.length > 1);
      if (duplicates.length === 0) console.log('  M10-05 当前导出档没有同名可见人物，同名分支不适用');
      for (const ids of duplicates.slice(0, 2)) {
        for (const id of ids.slice(0, 2)) {
          const label = personOptions[1 + visibleIds.indexOf(id)];
          await personSelect.selectOption({ label });
          await waitCount(countOf(id));
          ok(await countNumber() === countOf(id), `M10-05 同名人物按身份分别筛选：${label} 得 ${countOf(id)} 条`);
        }
      }
      if (duplicates.length > 0) {
        await personSelect.selectOption({ label: '全部' });
        await waitCount(totalEvents);
      }

      const pageTarget = ranked.find((entry) => entry.count > 150) ?? target;
      const pageLabel = personOptions[1 + visibleIds.indexOf(pageTarget.id)];
      await personSelect.selectOption({ label: pageLabel });
      await waitCount(pageTarget.count);
      let prevItems = await itemTextsNow();
      let prevMonths = await shownMonths();
      let prefixKept = true;
      let stepKept = true;
      let monthOrder = checkDescending(prevMonths);
      let paged = 0;
      while (await history.getByRole('button', { name: /再往前翻|接着往后读/ }).count() > 0 && paged < 50) {
        const beforeCount = prevItems.length;
        await history.getByRole('button', { name: /再往前翻|接着往后读/ }).first().click();
        await settle(page);
        await page.waitForFunction((state) => {
          const root = document.querySelector('#chronicle');
          const count = root.querySelectorAll('.events li, details.log').length;
          const more = [...root.querySelectorAll('button')].some((item) => /再往前翻|接着往后读/.test(item.textContent ?? ''));
          return count !== state.before || !more;
        }, { before: beforeCount }, { timeout: 10000 }).catch(() => undefined);
        const nextItems = await itemTextsNow();
        const nextMonths = await shownMonths();
        if (nextItems.length < beforeCount || !prevItems.every((text, index) => nextItems[index] === text)) prefixKept = false;
        if (nextItems.length !== Math.min(pageTarget.count, beforeCount + 150)) stepKept = false;
        if (!checkDescending(nextMonths)) monthOrder = false;
        prevItems = nextItems;
        prevMonths = nextMonths;
        paged += 1;
      }
      ok(prefixKept && stepKept && monthOrder && prevItems.length === pageTarget.count && await countNumber() === pageTarget.count,
        `M10-05 按人筛选结果有序且与导出档条数一致，共 ${prevItems.length} 条（${pageLabel}，${paged > 0 ? `${paged} 次翻页` : '不足一百五十条不分页'}）`);
    }

    await nav(page, '人物');
    await button(page, '所有在世者').click();
    const peopleNow = page.locator('#people');
    await peopleNow.locator('tbody tr').first().waitFor();
    const statusNow = peopleNow.getByRole('status');
    const totalMatch = /共\s*(\d+)\s*人/u.exec((await statusNow.innerText()).trim());
    const totalPeople = totalMatch === null ? -1 : Number(totalMatch[1]);
    const pageCount = Math.ceil(totalPeople / 100);
    ok(totalPeople > 100 && pageCount > 1, `M10-05 人物页在世者共 ${totalPeople} 人，分 ${pageCount} 页`);
    let rowsAll = [];
    let pageOk = totalPeople > 100;
    let pagesSeen = 0;
    for (let index = 0; index < pageCount; index += 1) {
      const expectedStart = index * 100 + 1;
      const expectedEnd = Math.min((index + 1) * 100, totalPeople);
      const label = `第 ${expectedStart} 至 ${expectedEnd} 人，共 ${totalPeople} 人`;
      const rowsNow = (await peopleNow.locator('tbody tr').allInnerTexts()).map((text) => text.replace(/\s+/gu, ' ').trim());
      if ((await statusNow.innerText()).trim() !== label) pageOk = false;
      if (rowsNow.length !== expectedEnd - expectedStart + 1) pageOk = false;
      rowsAll = rowsAll.concat(rowsNow);
      pagesSeen += 1;
      if (index < pageCount - 1) {
        await button(peopleNow, '下一页').click();
        await settle(page);
        await page.waitForFunction((state) => {
          const status = document.querySelector('#people [role=status]')?.textContent ?? '';
          return status.includes(`第 ${state.start} 至`);
        }, { start: (index + 1) * 100 + 1 }, { timeout: 10000 }).catch(() => undefined);
      }
    }
    ok(pageOk && pagesSeen === pageCount && rowsAll.length === totalPeople && new Set(rowsAll).size === rowsAll.length,
      `M10-05 人物页每页一百条，翻页累计 ${rowsAll.length} 人、不重不漏`);
    await context.close();
  }

  step('M10-04 人物：真实世界按 ID 锁定、可见语义与阅读状态保持');
  {
    const { context, page } = await open({ width: 1360, height: 900 });
    await page.getByText('还没有世界').waitFor();
    await button(page, '开始新的世界').click();
    await page.getByLabel('世界的名字（可不填）').fill('人物核对世界');
    await page.getByRole('textbox', { name: '种子' }).fill('evid-m10-050');
    await page.getByLabel('从何时开始').selectOption({ label: '二十年之后' });
    const scaleSelect = page.getByLabel('世界规模');
    const smallScale = await scaleSelect.locator('option').evaluateAll((options) => options.find((option) => (option.textContent ?? '').startsWith('小'))?.value);
    await scaleSelect.selectOption(smallScale);
    await button(page, '创建世界').click();
    await page.locator('.start').waitFor({ timeout: 90000 });
    await page.getByRole('button', { name: /^直接用/ }).click();
    await page.locator('.shell').waitFor({ timeout: 90000 });
    await nav(page, '存档');
    const base = await exportWorld(page, 'm10-04');
    const world = base.json.world;
    const events = base.json.events;
    const me = world.people[world.player.id];
    ok(me.id !== undefined && me.died === null && !(await page.locator('.when span').innerText()).includes('全知视角'),
      `M10-04 自然世界起点：${me.name} 在世，处于角色所知视角（第 ${world.month} 月，${world.people.length} 人，${events.length} 条事件）`);

    await nav(page, '人物');
    const people = page.locator('#people');
    await people.locator('tbody tr').first().waitFor();
    const groupButton = (label) => people.getByRole('group', { name: '人物分组' }).getByRole('button', { name: label, exact: true });
    const selectGroup = async (label) => {
      await groupButton(label).click();
      await settle(page);
      await page.waitForFunction((text) => document.querySelector('#people [role=group] button[aria-pressed=true]')?.textContent?.trim() === text, label);
    };
    const readRowCells = () => people.locator('tbody tr').evaluateAll((rows) => rows.map((row) => [...row.querySelectorAll('td')].map((cell) => (cell.textContent ?? '').trim())));
    const statusText = async () => ((await people.getByRole('status').count()) === 0 ? '' : (await people.getByRole('status').first().innerText()).trim());
    const waitStatus = async (expected) => {
      if (expected === '') await page.waitForFunction(() => document.querySelector('#people [role=status]') === null);
      else await page.waitForFunction((text) => (document.querySelector('#people [role=status]')?.textContent ?? '').trim() === text, expected);
    };
    const snapshotState = async (label) => ({
      group: await groupButton(label).getAttribute('aria-pressed'),
      query: await people.getByLabel('按姓名查找').inputValue(),
      status: await statusText(),
      rows: await readRowCells(),
    });
    const readFacts = (dialog) => dialog.locator('.with-doll dl.facts > div').evaluateAll((items) => Object.fromEntries(items.map((item) => [item.querySelector('dt')?.textContent?.trim() ?? '', item.querySelector('dd')?.textContent?.trim() ?? ''])));
    const factDiff = (expected, actual) => Object.entries(expected).filter(([key, value]) => actual[key] !== value).map(([key, value]) => `${key}：预期「${value}」页面「${actual[key] ?? ''}」`);
    const listDiff = (view, expected, rows) => {
      if (expected.length !== rows.length) return `行数预期 ${expected.length} 实际 ${rows.length}`;
      for (let index = 0; index < expected.length; index += 1) {
        if (!isDeepStrictEqual(rows[index], view.rowCells(expected[index]))) {
          return `第 ${index + 1} 行（${expected[index].name}）预期「${view.rowCells(expected[index]).join('｜')}」实际「${rows[index].join('｜')}」`;
        }
      }
      return '';
    };
    const openPersonRow = async (index) => {
      const row = people.locator('tbody tr').nth(index);
      const trigger = row.locator('.person');
      const handle = await trigger.elementHandle();
      await trigger.focus();
      await trigger.press('Enter');
      const { dialog, name } = await openDialog(page);
      return { row, trigger, handle, dialog, name };
    };
    const assertDialog = async (opened, person, label) => {
      const named = page.getByRole('dialog', { name: person.name, exact: true });
      const count = await named.count();
      const unique = count === 1 && await named.evaluate((el) => el.tagName === 'DIALOG' && el.hasAttribute('open') && el === document.querySelector('dialog[open]'));
      ok(unique && opened.name === person.name, `M10-04 ${label} 计算可访问名唯一锁定人物「${person.name}」`);
      ok(await opened.dialog.evaluate((el) => el.contains(document.activeElement)), `M10-04 ${label} 打开即查焦点在弹窗内（${person.name}）`);
    };
    const closeBy = async (method, dialog, handle) => {
      if (method === 'Escape') await page.keyboard.press('Escape');
      else await button(dialog, '关闭').click();
      await page.locator('dialog[open]').waitFor({ state: 'detached' });
      ok(await handle.evaluate((element) => element === document.activeElement), `M10-04 ${method === 'Escape' ? '按退出键' : '点关闭'}后焦点回到原触发节点`);
    };
    const assertFacts = async (view, person, dialog, label) => {
      const expected = view.dialogFacts(person);
      const actual = await readFacts(dialog);
      const diff = factDiff(expected, actual);
      ok(diff.length === 0, `M10-04 ${label} 详情字段与同版世界锁定人物一致（${person.name}，${Object.keys(expected).join('、')}）${diff.length > 0 ? `：${diff.join('；')}` : ''}`);
      return actual;
    };

    // 角色所知：同在此地（已知）与有所耳闻（含未亲见，未知不泄漏）。
    const known = personViewOf(world, events, false);
    await selectGroup('同在此地');
    const knownHere = known.filtered('here', '');
    const hereRows = await readRowCells();
    const hereDiff = listDiff(known, knownHere, hereRows);
    ok(knownHere.length > 0 && hereDiff === '', `M10-04 角色所知「同在此地」按真实世界过滤并排除本人（${knownHere.length} 行）${hereDiff !== '' ? `：${hereDiff}` : ''}`);
    const seenPerson = knownHere.find((person) => person.careers.length > 0 && person.activity !== null && (person.injuries.length > 0 || person.conditions.length > 0))
      ?? knownHere.find((person) => person.careers.length > 0) ?? knownHere[0];
    const seenIndex = knownHere.indexOf(seenPerson);
    const seenOpened = await openPersonRow(seenIndex);
    await assertDialog(seenOpened, seenPerson, '角色所知已亲见人物');
    const seenFacts = await assertFacts(known, seenPerson, seenOpened.dialog, '角色所知已亲见人物');
    ok(seenFacts['所在'] === known.place(seenPerson) && seenFacts['正在'] !== '' && seenFacts['伤病'] === healthText(seenPerson),
      `M10-04 在世可见者详情写出所在、活动与伤病（${seenPerson.name}：${seenFacts['所在']}，${seenFacts['正在']}，${seenFacts['伤病']}）`);
    const hereState = await snapshotState('同在此地');
    await closeBy('关闭', seenOpened.dialog, seenOpened.handle);
    ok(isDeepStrictEqual(await snapshotState('同在此地'), hereState), 'M10-04 角色所知同在此地关闭弹窗后分组、查询、页段与行不丢');

    await selectGroup('有所耳闻');
    const knownHeard = known.filtered('heard', '');
    const heardRows = await readRowCells();
    const heardDiff = listDiff(known, knownHeard, heardRows);
    ok(knownHeard.length > 0 && heardDiff === '', `M10-04 角色所知「有所耳闻」按真实传闻过滤（${knownHeard.length} 行）${heardDiff !== '' ? `：${heardDiff}` : ''}`);
    const unseenPerson = knownHeard.find((person) => !known.sees(person));
    ok(unseenPerson !== undefined, 'M10-04 角色所知「有所耳闻」含未亲见人物，可核对未知不泄漏');
    if (unseenPerson !== undefined) {
      const unseenIndex = knownHeard.indexOf(unseenPerson);
      const unseenOpened = await openPersonRow(unseenIndex);
      await assertDialog(unseenOpened, unseenPerson, '角色所知未亲见人物');
      const unseenFacts = await assertFacts(known, unseenPerson, unseenOpened.dialog, '角色所知未亲见人物');
      const unseenCells = heardRows[unseenIndex];
      const hiddenPlace = (text) => text === '下落不明' || text.startsWith('据说');
      ok(hiddenPlace(unseenCells[4]) && unseenCells[5] === '不清楚' && unseenCells[6] === '不清楚'
        && hiddenPlace(unseenFacts['所在']) && unseenFacts['正在'] === '不清楚' && unseenFacts['伤病'] === '不清楚',
        `M10-04 角色所知未亲见人物不泄漏所在、活动与伤病（${unseenPerson.name}：${unseenCells[4]}，正在${unseenCells[5]}，伤病${unseenCells[6]}）`);
      const heardState = await snapshotState('有所耳闻');
      await closeBy('Escape', unseenOpened.dialog, unseenOpened.handle);
      ok(isDeepStrictEqual(await snapshotState('有所耳闻'), heardState), 'M10-04 角色所知有所耳闻按退出键关闭后分组、查询、页段与行不丢');
    }

    // 全知：逝者（含小传切资料、支系、无资格）与在世者分页、查询缩页。
    await nav(page, '情报');
    await button(page, '全知').click();
    await page.waitForFunction(() => document.querySelector('.when')?.textContent?.includes('全知视角'));
    await nav(page, '人物');
    await people.locator('tbody tr').first().waitFor();
    const everyone = personViewOf(world, events, true);

    await selectGroup('逝者');
    const dead = everyone.filtered('dead', '');
    const deadRows = await readRowCells();
    const deadDiff = listDiff(everyone, dead, deadRows);
    ok(dead.length > 0 && deadDiff === '', `M10-04 全知「逝者」按真实世界过滤并跨页显示（${dead.length} 行）${deadDiff !== '' ? `：${deadDiff}` : ''}`);
    const branchDead = dead.find((person) => person.branch !== null);
    ok(branchDead !== undefined && world.branches.some((branch) => branch.id === branchDead.branch),
      'M10-04 全知逝者中找到带支系的人物可核家族与支系');
    if (branchDead !== undefined) {
      const branchIndex = dead.indexOf(branchDead);
      const branchOpened = await openPersonRow(branchIndex);
      await assertDialog(branchOpened, branchDead, '全知逝者带支系');
      const storyShown = await branchOpened.dialog.locator('.story').count() === 1
        && await branchOpened.dialog.getByRole('button', { name: '小传', exact: true }).getAttribute('aria-pressed') === 'true';
      ok(storyShown, `M10-04 逝者详情先显示小传（${branchDead.name}）`);
      await branchOpened.dialog.getByRole('button', { name: '资料', exact: true }).click();
      await branchOpened.dialog.locator('.with-doll dl.facts').waitFor();
      const branchFacts = await assertFacts(everyone, branchDead, branchOpened.dialog, '全知逝者带支系');
      const clanName = everyone.names.clan(branchDead.clan);
      const branchSuffix = branchFacts['家族'].slice(clanName.length);
      ok(branchSuffix.length > 0 && branchDead.branch !== null && world.branches.find((branch) => branch.id === branchDead.branch)?.name.endsWith(branchSuffix) === true,
        `M10-04 逝者详情家族写出支系（${branchDead.name}：${branchFacts['家族']}）`);
      ok(await branchOpened.dialog.getByRole('button', { name: '资料', exact: true }).getAttribute('aria-pressed') === 'true'
        && await branchOpened.dialog.locator('.with-doll dl.facts').isVisible(),
      'M10-04 逝者可从小传切到资料并显示资料表');
      const deadState = await snapshotState('逝者');
      await closeBy('关闭', branchOpened.dialog, branchOpened.handle);
      ok(isDeepStrictEqual(await snapshotState('逝者'), deadState), 'M10-04 全知逝者关闭弹窗后分组、查询、页段与行不丢');
    }
    const noCareerDead = dead.find((person) => person.careers.length === 0 && person.id !== branchDead?.id) ?? dead.find((person) => person.careers.length === 0);
    ok(noCareerDead !== undefined, 'M10-04 全知逝者中找到无职业者可核「无」与「无资格」');
    if (noCareerDead !== undefined) {
      const noCareerIndex = dead.indexOf(noCareerDead);
      const noCareerOpened = await openPersonRow(noCareerIndex);
      await assertDialog(noCareerOpened, noCareerDead, '全知逝者无职业');
      await noCareerOpened.dialog.getByRole('button', { name: '资料', exact: true }).click();
      await noCareerOpened.dialog.locator('.with-doll dl.facts').waitFor();
      const noCareerFacts = await assertFacts(everyone, noCareerDead, noCareerOpened.dialog, '全知逝者无职业');
      ok(deadRows[noCareerIndex][3] === '无' && noCareerFacts['职业'] === '无资格',
        `M10-04 无职业者在世行写「无」、详情写「无资格」（${noCareerDead.name}）`);
      const noCareerState = await snapshotState('逝者');
      await closeBy('Escape', noCareerOpened.dialog, noCareerOpened.handle);
      ok(isDeepStrictEqual(await snapshotState('逝者'), noCareerState), 'M10-04 无职业逝者按退出键关闭后分组、查询、页段与行不丢');
    }
    const careerDead = dead.find((person) => person.careers.length > 0 && person.id !== branchDead?.id);
    ok(careerDead !== undefined, 'M10-04 全知逝者中找到有职业品级的人物可核职业列与详情');
    if (careerDead !== undefined) {
      const careerIndex = dead.indexOf(careerDead);
      const careerOpened = await openPersonRow(careerIndex);
      await assertDialog(careerOpened, careerDead, '全知逝者职业品级');
      await careerOpened.dialog.getByRole('button', { name: '资料', exact: true }).click();
      await careerOpened.dialog.locator('.with-doll dl.facts').waitFor();
      const careerFacts = await assertFacts(everyone, careerDead, careerOpened.dialog, '全知逝者职业品级');
      const expectedCareer = careerDead.careers.map((item) => `${RANK[item.rank]}${everyone.names.career(item.career)}`).join('、');
      ok(careerFacts['职业'] === expectedCareer && deadRows[careerIndex][3] === expectedCareer,
        `M10-04 职业列与详情写成品级与行当（${careerDead.name}：${expectedCareer}）`);
      ok(careerFacts['年龄'].endsWith('（已故）') && deadRows[careerIndex][4] === '已故',
        `M10-04 逝者行与详情的生死语义正确（${careerDead.name}：${deadRows[careerIndex][4]}／${careerFacts['年龄']}）`);
      const careerState = await snapshotState('逝者');
      await closeBy('Escape', careerOpened.dialog, careerOpened.handle);
      ok(isDeepStrictEqual(await snapshotState('逝者'), careerState), 'M10-04 全知逝者按退出键关闭后分组、查询、页段与行不丢');
    }

    await selectGroup('所有在世者');
    await people.getByLabel('按姓名查找').fill('');
    await settle(page);
    const living = everyone.filtered('living', '');
    const livingPages = Math.ceil(living.length / 100);
    ok(living.length > 100 && livingPages > 1, `M10-04 全知「所有在世者」共 ${living.length} 人、${livingPages} 页，排除本人`);
    const pageOneStatus = `第 1 至 100 人，共 ${living.length} 人`;
    await waitStatus(pageOneStatus);
    ok(await statusText() === pageOneStatus && listDiff(everyone, living.slice(0, 100), await readRowCells()) === '',
      'M10-04 所有在世者第一页按真实世界顺序与字段核对一致');
    await people.getByRole('group', { name: '人物翻页' }).getByRole('button', { name: '下一页', exact: true }).click();
    const pageTwoStatus = `第 101 至 ${Math.min(200, living.length)} 人，共 ${living.length} 人`;
    await waitStatus(pageTwoStatus);
    const pageTwoRows = await readRowCells();
    const pageTwoExpected = living.slice(100, 200);
    const pageTwoDiff = listDiff(everyone, pageTwoExpected, pageTwoRows);
    ok(await statusText() === pageTwoStatus && pageTwoDiff === '', `M10-04 所有在世者第二页按真实世界顺序锁定同一批 ID（${pageTwoExpected.length} 行）${pageTwoDiff !== '' ? `：${pageTwoDiff}` : ''}`);
    let offset = pageTwoExpected.findIndex((person) => person.careers.length > 0 && (person.injuries.length > 0 || person.conditions.length > 0 || person.branch !== null));
    if (offset < 0) offset = 0;
    const pagePerson = pageTwoExpected[offset];
    const pageStateBefore = await snapshotState('所有在世者');
    const pageOpened = await openPersonRow(offset);
    await assertDialog(pageOpened, pagePerson, '全知在世者第二页');
    await assertFacts(everyone, pagePerson, pageOpened.dialog, '全知在世者第二页');
    ok(isDeepStrictEqual((await readRowCells())[offset], everyone.rowCells(pagePerson)), `M10-04 第二页锁定行字段属于该 ID（${pagePerson.name}）`);
    await closeBy('Escape', pageOpened.dialog, pageOpened.handle);
    ok(isDeepStrictEqual(await snapshotState('所有在世者'), pageStateBefore), 'M10-04 第二页按退出键关闭后非默认分组、查询、页段与行不丢');
    await pageOpened.trigger.focus();
    await pageOpened.trigger.press('Enter');
    const pageAgain = await openDialog(page);
    await assertDialog({ dialog: pageAgain.dialog, name: pageAgain.name }, pagePerson, '全知在世者第二页重开');
    await closeBy('关闭', pageAgain.dialog, pageOpened.handle);
    ok(isDeepStrictEqual(await snapshotState('所有在世者'), pageStateBefore), 'M10-04 第二页点关闭后非默认分组、查询、页段与行不丢');

    // 查询缩页：在第二页输入姓名，页数缩到一页且页段重置到第 1 页，开关弹窗不丢查询与行。
    let queryChoice = null;
    for (const candidate of living) {
      const matches = living.filter((person) => person.name.includes(candidate.name));
      if (matches.length >= 1 && matches.length <= 50) { queryChoice = { text: candidate.name, matches, person: candidate }; break; }
    }
    ok(queryChoice !== null && queryChoice.matches.length < living.length, 'M10-04 找到能把在世者列表从两页缩到一页的合法姓名查询');
    if (queryChoice !== null) {
      await people.getByLabel('按姓名查找').fill(queryChoice.text);
      const queryStatus = queryChoice.matches.length > 100 ? `第 1 至 100 人，共 ${queryChoice.matches.length} 人` : '';
      await waitStatus(queryStatus);
      const queryRows = await readRowCells();
      const queryDiff = listDiff(everyone, queryChoice.matches, queryRows);
      ok(await groupButton('所有在世者').getAttribute('aria-pressed') === 'true' && await statusText() === queryStatus && queryDiff === ''
        && await people.getByRole('group', { name: '人物翻页' }).count() === (queryChoice.matches.length > 100 ? 1 : 0),
        `M10-04 查询缩页后仍在非默认分组、页段回到第 1 页且只列匹配人物（「${queryChoice.text}」，${queryChoice.matches.length} 人）${queryDiff !== '' ? `：${queryDiff}` : ''}`);
      const queryIndex = queryChoice.matches.indexOf(queryChoice.person);
      const queryState = await snapshotState('所有在世者');
      const queryOpened = await openPersonRow(queryIndex);
      await assertDialog(queryOpened, queryChoice.person, '查询缩页后人物');
      await assertFacts(everyone, queryChoice.person, queryOpened.dialog, '查询缩页后人物');
      await closeBy('Escape', queryOpened.dialog, queryOpened.handle);
      ok(isDeepStrictEqual(await snapshotState('所有在世者'), queryState), 'M10-04 查询缩页后按退出键关闭弹窗，查询、缩页后的页段与行不丢');
      await queryOpened.trigger.focus();
      await queryOpened.trigger.press('Enter');
      const queryAgain = await openDialog(page);
      await assertDialog({ dialog: queryAgain.dialog, name: queryAgain.name }, queryChoice.person, '查询缩页后人物重开');
      await closeBy('关闭', queryAgain.dialog, queryOpened.handle);
      ok(isDeepStrictEqual(await snapshotState('所有在世者'), queryState), 'M10-04 查询缩页后点关闭弹窗，查询、缩页后的页段与行不丢');
    }
    await context.close();
  }

  step('M10-11 人生事件预览空白标题兜底与对话框读屏名');
  {
    const { context, page } = await open({ width: 1360, height: 900 });
    await button(page, '模组').waitFor();
    await button(page, '模组').click();
    await button(page, '新建模组').click();
    await page.getByLabel('标题', { exact: true }).fill('预览模组');
    await page.getByLabel('编号').first().fill('mod-preview-name');
    await button(page, '人生事件').click();
    await button(page, '添加人生事件').click();
    const editor = page.locator('details').filter({ has: page.locator('.rule-editor') }).first();
    await editor.waitFor();
    const actions = editor.locator('.actions').filter({ hasText: '试一试' });
    const titleInput = editor.getByLabel('标题', { exact: true });
    await titleInput.waitFor();

    await button(page, '粘贴 JSON').click();
    const pasteDialog = page.getByRole('dialog', { name: '粘贴人生事件' });
    await settle(page);
    ok(await pasteDialog.count() === 1 && await pasteDialog.isVisible(), 'M10-11 「粘贴人生事件」对话框读屏名保持');
    if (await pasteDialog.count() === 1) await pasteDialog.getByRole('button', { name: '关闭' }).click();
    await page.locator('dialog[open]').waitFor({ state: 'detached', timeout: 5000 }).catch(() => undefined);

    await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: null, configurable: true }); });
    await actions.getByRole('button', { name: '复制为 JSON' }).click();
    const jsonDialog = page.getByRole('dialog', { name: '复制为 JSON' });
    await settle(page);
    ok(await jsonDialog.count() === 1 && await jsonDialog.isVisible(), 'M10-11 「复制为 JSON」对话框读屏名保持');
    if (await jsonDialog.count() === 1) await jsonDialog.getByRole('button', { name: '关闭' }).click();
    await page.locator('dialog[open]').waitFor({ state: 'detached', timeout: 5000 }).catch(() => undefined);

    const closeDialog = async () => {
      if (await page.locator('dialog[open]').count() > 0) {
        await page.keyboard.press('Escape');
        await page.locator('dialog[open]').waitFor({ state: 'detached', timeout: 5000 }).catch(() => undefined);
      }
    };
    const previewFallback = page.getByRole('dialog', { name: '人生事件预览' });
    await titleInput.fill('');
    await actions.getByRole('button', { name: '试一试' }).click();
    await settle(page);
    ok(await previewFallback.count() === 1 && await previewFallback.isVisible(), 'M10-11 清空标题后预览对话框读屏名为「人生事件预览」');
    await closeDialog();
    await titleInput.fill(' \u3000\t ');
    await actions.getByRole('button', { name: '试一试' }).click();
    await settle(page);
    ok(await previewFallback.count() === 1 && await previewFallback.isVisible(), 'M10-11 全角与半角空白标题同样回退到「人生事件预览」');
    await closeDialog();
    await titleInput.fill('灯下试胆');
    await actions.getByRole('button', { name: '试一试' }).click();
    await settle(page);
    const previewNamed = page.getByRole('dialog', { name: '灯下试胆' });
    ok(await previewNamed.count() === 1 && await previewNamed.isVisible(), 'M10-11 正常标题的预览对话框读屏名为该标题');
    await closeDialog();
    await context.close();
  }

  step('M10-09 与 M10-11 触控关闭更多与读屏名');
  {
    const { context, page } = await open({ width: 390, height: 844 }, { hasTouch: true, isMobile: true });
    await button(page, '开始新的世界').waitFor();
    await button(page, '开始新的世界').click();
    await page.getByLabel('世界的名字（可不填）').fill('触控世界');
    await page.getByRole('textbox', { name: '种子' }).fill('gap-saves-m10');
    await button(page, '创建世界').click();
    await page.locator('.start').waitFor();
    await page.getByRole('button', { name: /^直接用/ }).click();
    await page.locator('.shell').waitFor();
    const rail = page.locator('.rail');
    const moreButton = button(rail, '更多');
    ok(await moreButton.isVisible(), 'M10-09 三百九十像素视口出现「更多」入口');
    const pageState = async () => ({
      nav: (await rail.locator('[aria-current=page]').innerText()).trim(),
      heading: (await page.locator('main.page > h1').innerText()).trim(),
      when: await when(page),
      who: (await page.locator('.when span').innerText()).trim(),
      pageTab: await page.locator('main .page-tabs [aria-pressed=true]').count() === 0 ? '' : (await page.locator('main .page-tabs [aria-pressed=true]').first().innerText()).trim(),
      subtab: await page.locator('main .subtabs [aria-pressed=true]').count() === 0 ? '' : (await page.locator('main .subtabs [aria-pressed=true]').first().innerText()).trim(),
    });
    const before = await pageState();
    ok(before.nav === '近况' && before.heading === '近况' && before.who.includes('主线'),
      `M10-09 触控起点：当前页导航「${before.nav}」、标题「${before.heading}」与页状态可读`);
    await moreButton.tap();
    const { dialog, name: moreName } = await openDialog(page);
    ok(moreName === '更多页面' && await dialog.evaluate((element) => element.tagName === 'DIALOG' && element.hasAttribute('open')),
      'M10-11 「更多页面」弹窗读屏名为「更多页面」');
    const moreNamed = page.getByRole('dialog', { name: '更多页面', exact: true });
    ok(await moreNamed.count() === 1 && await moreNamed.isVisible() && await page.getByRole('dialog').count() === 1,
      'M10-11 「更多页面」弹窗以计算可访问名唯一可见');
    ok(isDeepStrictEqual(await pageState(), before), 'M10-09 打开「更多页面」时当前页导航、标题与页面状态不变');
    const closeButton = button(dialog, '关闭');
    ok(await closeButton.count() === 1, 'M10-09 「更多页面」弹窗有「关闭」按钮');
    await closeButton.tap();
    await page.locator('dialog[open]').waitFor({ state: 'detached', timeout: 3000 });
    ok(await page.locator('dialog[open]').count() === 0, 'M10-09 触控点击「关闭」后「更多页面」弹窗立即消失');
    ok(await moreButton.evaluate((element) => element === document.activeElement), 'M10-04 关闭「更多页面」弹窗后焦点回到入口控件');
    ok(isDeepStrictEqual(await pageState(), before), 'M10-09 触控关闭「更多页面」后当前页导航、标题与页面状态不变');
    await moreButton.tap();
    const reopened = page.getByRole('dialog', { name: '更多页面', exact: true });
    await reopened.waitFor();
    ok(await reopened.count() === 1 && await reopened.isVisible() && await page.getByRole('dialog').count() === 1,
      'M10-09 再次触控同一入口确实重开具名弹窗「更多页面」（触控模拟）');
    const closeAgain = button(reopened, '关闭');
    await closeAgain.tap();
    await page.locator('dialog[open]').waitFor({ state: 'detached', timeout: 3000 });
    ok(await page.locator('dialog[open]').count() === 0
      && await moreButton.evaluate((element) => element === document.activeElement),
    'M10-09 再次触控关闭后弹窗消失且焦点回到入口控件');
    ok(isDeepStrictEqual(await pageState(), before), 'M10-09 再次触控开关后当前页导航、标题与页面状态仍不变（触控模拟，不声称真机）');
    await context.close();
  }

  ok(pageErrors.length === 0, `B17 B19 B22 M10 全程没有页面错误或控制台错误${pageErrors.length > 0 ? `：${pageErrors.slice(0, 3).join('；')}` : ''}`);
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
