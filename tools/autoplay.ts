/**
 * 自动试玩报告：npm run autoplay -- [每种性情的局数] [月数] [--map five|legacy] [--jobs 进程数] [--seed 首个种子] [--out 文件]
 * 几种性情的模拟玩家各玩几十局，列出从没用到的功能、从没出现的内容，以及玩家空等多久。开发工具，不改引擎与存档。
 */
import { fork } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { availableParallelism, freemem } from 'node:os';
import { fileURLToPath } from 'node:url';
import { ERRANDS } from '../src/engine/errand';
import { LIFE } from '../src/engine/life';
import { createContent, type Content } from '../src/engine/registry';
import { STORIES } from '../src/engine/story';
import { FESTIVALS } from '../src/engine/systems/festival';
import { LORE_DATA } from '../src/content/lore';
import { ADDED } from './autoplay-commands';
import { MAKERS, PERSONAS, playGame, SETUP_COMMANDS, type AutoplayMap, type Game } from './autoplay-bot';

const COMMANDS: Record<string, string> = {
  ...Object.fromEntries(Object.entries(ADDED).map(([type, entry]) => [type, entry[0]])),
  train: '训练', rest: '休养', travel: '出行', teach: '授课', requestLesson: '求教', cancelActivity: '中止手上的事', spendTime: '往来相处', proposePartner: '结为伴侣', giveGift: '送礼', trainTogether: '结伴练功', matchmake: '托人说媒', endPartner: '分开', setWilling: '是否愿意应邀',
  acceptContract: '接合约', pursueContract: '履约', abandonContract: '放弃合约', createContract: '发布合约', seekOffice: '自荐主事', seekKage: '争某影', declareIndependence: '带地自立', transfer: '调拨存量', delegate: '委任', revoke: '收回委任', resign: '辞去职务', takeRole: '在制度里任职',
  fight: '交手', escape: '逃脱', release: '释放俘虏', ransom: '索赎或赎人', persuade: '劝降', barter: '以艺换身', buyFreedom: '赎身', surrender: '低头认输', treat: '治疗', qualify: '考取职业', foundVillage: '建村', foundInstitution: '创办制度', research: '研究学问', declareWar: '宣战', proposePeace: '议和',
  explore: '探遗迹', confront: '对付异兽', offerPact: '立契约', breakPact: '毁约', studyScroll: '研读禁卷', study: '钻研学问', dropStudy: '放下钻研', setRenew: '关掉自动续约', offering: '私下供奉', giveArtifact: '赠送文物', enterRealm: '进秘境', leaveRealm: '离开秘境', ruleChoice: '模组抉择', lifeChoice: '人生抉择',
  proposeAlliance: '结盟', decreeCustom: '改规矩', petitionCustom: '进言改规矩', breakAlliance: '撕毁盟约', foundBranch: '分家立支', inviteBranch: '邀人入支', dissolveBranch: '归宗', rehearse: '合练组合忍术', claimClan: '答复入主宗家', council: '族议表态', warDuty: '应对军令',
  answerChallenge: '应对挑战', storyChoice: '故事抉择', storyAttempt: '故事考验', storyDrop: '放下故事', festival: '参加节庆', retire: '退隐', setHeir: '指定继承人', setWill: '立遗愿',
};
const GOALS: Record<string, string> = { courier: '送信', deliver: '运货', patrol: '巡逻', escort: '护送', search: '寻人', mediate: '调解', capture: '追捕', infiltrate: '潜入', errand: '差事' };

const source = (dir: string): string => readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((name) => name.endsWith('.ts'))
  .map((name) => readFileSync(`${dir}/${name}`, 'utf8')).join('\n');
const root = fileURLToPath(new URL('..', import.meta.url));

/** 只有开局设置、沙盒、剧本或模组里才会出现的事件，这里的局里本来就没有。 */
const ELSEWHERE: readonly string[] = ['protagonist', 'sandbox', 'objective_done', 'rule_offered', 'rule_fired', 'rule_expired'];

/** 引擎里写着的全部命令与事件类型，从源码里读，别处新添的不用在这里登记也会列出来。 */
export function inSource(): { commands: string[]; events: string[] } {
  const engine = source(`${root}src/engine`);
  const union = /export type Command =([\s\S]*?);\n\nexport type Protagonist/.exec(engine)?.[1] ?? '';
  return {
    commands: [...union.matchAll(/type: '(\w+)'/g)].map((match) => match[1]),
    events: [...new Set([...engine.matchAll(/(?:emit\(|note\(sim, )'([a-z_]+)'/g)].map((match) => match[1]))].sort(),
  };
}

interface Category { title: string; key: string; items: [id: string, name: string][]; played: boolean }

function categories(content: Content): Category[] {
  const named = (items: readonly { id: string; name?: string; title?: string }[]): [string, string][] => items.map((item) => [item.id, item.name ?? item.title ?? item.id]);
  const stories = [...STORIES, ...content.stories];
  return [
    { title: '人生事件', key: 'life', items: named([...LIFE, ...content.life]), played: true },
    { title: '连环故事', key: 'story', items: named(stories), played: true },
    { title: '故事结局', key: 'ending', items: stories.flatMap((story) => Object.entries(story.steps).filter(([, step]) => step.kind === 'end').map(([id]): [string, string] => [`${story.id}.${id}`, `${story.title}（${id}）`])), played: true },
    { title: '合约种类（办成）', key: 'completed', items: Object.entries(GOALS), played: true },
    { title: '差事', key: 'errand', items: named([...ERRANDS, ...content.errands]), played: true },
    { title: '招式', key: 'technique', items: named(content.techniques), played: true },
    { title: '异兽', key: 'creature', items: named(content.creatures), played: true },
    { title: '遗迹', key: 'ruin', items: named(content.ruins), played: true },
    { title: '秘境', key: 'realm', items: named(content.realms), played: true },
    { title: '文物', key: 'artifact', items: named(content.artifacts), played: true },
    { title: '制度', key: 'blueprint', items: named(content.blueprints), played: false },
    { title: '学问', key: 'knowledge', items: named(content.knowledge), played: false },
    { title: '契约', key: 'pact', items: named(content.pacts), played: true },
    { title: '觉醒之路', key: 'path', items: named(content.paths), played: true },
    { title: '风物志篇目', key: 'lore', items: named(LORE_DATA), played: false },
    { title: '风物志段落（玩家见识到）', key: 'lorePart', items: LORE_DATA.flatMap((entry) => entry.parts.map((_, i): [string, string] => [`${entry.id}.${i}`, `${entry.title}第 ${i + 1} 段`])), played: true },
    { title: '事件类型', key: 'event', items: inSource().events.filter((type) => !ELSEWHERE.includes(type)).map((type) => [type, type]), played: false },
  ];
}

const percent = (part: number, whole: number): string => `${whole === 0 ? 0 : Math.round((part / whole) * 100)}%`;
const median = (values: number[]): number => (values.length === 0 ? NaN : [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]);
const sum = (values: number[]): number => values.reduce((a, b) => a + b, 0);

type Stored = Omit<Game, 'world' | 'player'> & { world: string[]; player: string[] };

export function report(games: readonly Stored[], content: Content, months: number, map: AutoplayMap = 'five'): string {
  const out: string[] = [];
  const names = [...new Set(games.map((game) => game.persona))];
  out.push('# 自动试玩报告', '', `${names.length} 种玩家，共 ${games.length} 局，每局最多 ${months} 个月（${months / 12} 年）。`, '',
    map === 'five' ? '五大国版图，中等规模。' : '两国旧版图，原有开局规模。', '');
  for (const persona of PERSONAS) if (names.includes(persona.name)) out.push(`- ${persona.name}：${persona.about}`);

  out.push('', '## 空等', '', '「空月」指手上没有合约，也没有可接的合约、待定的抉择、可参加的节庆、能去探的地方或能办的大事，只剩练功、休养和与人相处。同样没事可做、但人在赶路或在教人、受教的月份分开记，不算空月，也会打断连续空月。', '',
    '| 玩家 | 空月比例 | 赶路无事 | 教学无事 | 最长连续空月（中位） | 最长（最差一局） | 连续空满 5 年的局 | 前十年接不到事的月数（中位，满 120） | 头一次接合约（中位月） | 从没接过合约 | 传了几代（中位） | 绝嗣 |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const name of [...names, '合计']) {
    const own = name === '合计' ? games : games.filter((game) => game.persona === name);
    const first = own.map((game) => game.firstContract).filter((month): month is number => month !== null);
    out.push(`| ${name} | ${percent(sum(own.map((g) => g.emptyMonths)), sum(own.map((g) => g.months)))} | ${percent(sum(own.map((g) => g.travelMonths)), sum(own.map((g) => g.months)))} | ${percent(sum(own.map((g) => g.lessonMonths)), sum(own.map((g) => g.months)))} | ${median(own.map((g) => g.longestEmpty))} | ${Math.max(...own.map((g) => g.longestEmpty))} | ${percent(own.filter((g) => g.longestEmpty >= 60).length, own.length)} | ${median(own.map((g) => g.earlyEmpty))} | ${first.length === 0 ? '无' : median(first)} | ${percent(own.length - first.length, own.length)} | ${median(own.map((g) => g.generations))} | ${percent(own.filter((g) => g.over).length, own.length)} |`);
  }

  out.push('', '| 玩家 | 当上过主事的局 | 头一次当上（中位月） |', '|---|---|---|');
  for (const name of [...names, '合计']) {
    const own = name === '合计' ? games : games.filter((game) => game.persona === name);
    const got = own.map((game) => game.firstOffice).filter((month): month is number => month !== null);
    out.push(`| ${name} | ${percent(got.length, own.length)} | ${got.length === 0 ? '无' : median(got)} |`);
  }

  const choiceMonths = sum(games.map((game) => game.choiceMonths));
  out.push('', `眼前摆着人生或故事抉择的月份里，有 ${percent(sum(games.map((game) => game.brokeMonths)), choiceMonths)} 至少一个选项因为没钱选不了（共 ${choiceMonths} 个月）。`);

  const all = (key: string): number => sum(games.map((game) => game.tally[key] ?? 0));
  const share = (key: string): string => percent(games.filter((game) => (game.tally[key] ?? 0) > 0).length, games.length);
  const lived = sum(games.map((game) => game.months));
  const longest = games.map((game) => game.tally['months:longestWar'] ?? 0);
  out.push('', '## 战争', '',
    `- 每个世界每十年宣战 ${((all('world:war_declared') / lived) * 120).toFixed(1)} 次，打下镇子 ${((all('world:settlement_taken') / lived) * 120).toFixed(1)} 处。`,
    `- 世上有仗在打的月份占 ${percent(all('months:anyWar'), lived)}；玩家所在的国家在打仗的月份占 ${percent(all('months:playerWar'), lived)}。`,
    `- 玩家所在国打过仗的局占 ${share('months:playerWar')}；一局里最长连打 ${median(longest)} 个月（中位），最差 ${Math.max(...longest)} 个月。`,
    `- 编年史里的大事有 ${percent(all('headline:war'), all('headline:war') + all('headline:other'))} 是战争与盟约。`);
  out.push('', '## 新功能', '', '「身边」指玩家本人在场，或牵涉玩家所在的国家。', '', '| 事情 | 世界里发生过的局 | 落到身边的局 | 玩家本人的局 | 身边总次数 |', '|---|---|---|---|---|');
  for (const [type, label] of [['alliance_formed', '结成盟约'], ['alliance_ended', '盟约结束'], ['alliance_aid', '盟国出援'], ['war_passage', '借道远征'], ['custom_changed', '改规矩'], ['branch_founded', '分家'], ['branch_joined', '有人入支'], ['branch_head', '换家督'], ['branch_mark', '支系家业'], ['branch_offer', '受邀入主宗家'], ['branch_council', '族议'], ['war_summons', '军令'], ['war_duty', '应对军令'], ['war_return', '上阵归来'], ['work_offered', '有人找上门']]) {
    out.push(`| ${label} | ${share(`world:${type}`)} | ${share(`near:${type}`)} | ${share(`mine:${type}`)} | ${all(`near:${type}`)} |`);
  }
  out.push('', `拜师：指名求教用过的局占 ${share('named:requestLesson')}（${all('named:requestLesson')} 次），指名传授占 ${share('named:teach')}（${all('named:teach')} 次）。玩家学到要人教的高级招式：靠师父的局占 ${share('high:taught')}（${all('high:taught')} 招），靠自悟的局占 ${share('high:insight')}（${all('high:insight')} 招）。`);

  out.push('', '## 节庆', '', '可参加的月份按当月行动前的状态统计。', '', '| 节庆 | 可参加的月份 | 实际参加次数 |', '|---|---|---|');
  for (const { name } of FESTIVALS) out.push(`| ${name} | ${all(`festival:available:${name}`)} | ${all(`festival:joined:${name}`)} |`);

  const { commands } = inSource();
  // 模组抉择只在装了模组时有。
  const tested = commands.filter((type) => !SETUP_COMMANDS.includes(type) && type !== 'ruleChoice');
  const missing = tested.filter((type) => !(type in MAKERS));
  const total = sum(games.map((game) => game.months));
  out.push('', '## 功能', '', '「做得成」是那个月至少有一种写法能通过检查，与玩家想不想做无关。用过的局很少而做得成的月份很多，多半是玩家性情所致；做得成的月份很少，才是游戏里够不着。', '',
    '| 功能 | 用过的局 | 总次数 | 做得成的月份 | 做不成时最常见的原因 |', '|---|---|---|---|---|');
  const rows = tested.filter((type) => type in MAKERS).map((type) => {
    const used = games.filter((game) => (game.used[type] ?? 0) > 0).length;
    const available = sum(games.map((game) => game.available[type] ?? 0));
    const codes = new Map<string, number>();
    for (const game of games) for (const [code, n] of Object.entries(game.refused[type] ?? {})) codes.set(code, (codes.get(code) ?? 0) + n);
    const refusals = sum([...codes.values()]);
    const top = [...codes].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([code, n]) => `${code} ${percent(n, refusals)}`).join('，');
    return { type, used, available, count: sum(games.map((game) => game.used[type] ?? 0)), top: top === '' ? '没有可试的对象' : top };
  }).sort((a, b) => a.available - b.available || a.used - b.used);
  for (const row of rows) out.push(`| ${COMMANDS[row.type] ?? row.type} | ${percent(row.used, games.length)} | ${row.count} | ${row.available === 0 ? '从来没有' : total === 0 ? '0' : `${((row.available / total) * 100).toFixed(row.available / total < 0.01 ? 2 : 0)}%`} | ${row.top} |`);
  if (missing.length > 0) out.push('', `引擎里有、试玩工具还不会用的命令：${missing.join('、')}。`);

  out.push('', '## 内容', '', '「玩家碰到」只算自己扮演的人参与的事。每个世界只抽一部分地方、异兽、制度等，局数少时会有抽不到的。', '',
    '| 种类 | 总数 | 世界里出现过 | 玩家碰到过 | 只在不到一成的局里碰到 |', '|---|---|---|---|---|');
  const details: string[] = [];
  for (const category of categories(content)) {
    const count = (field: 'world' | 'player', id: string): number => games.filter((game) => game[field].includes(`${category.key}:${id}`)).length;
    const rows = category.items.map(([id, name]) => ({ name, world: count('world', id), player: count('player', id) }));
    const side: 'world' | 'player' = category.played ? 'player' : 'world';
    const never = rows.filter((row) => row[side] === 0);
    const rare = rows.filter((row) => row[side] > 0 && row[side] < games.length / 10);
    out.push(`| ${category.title} | ${rows.length} | ${category.key === 'lorePart' ? '—' : rows.filter((row) => row.world > 0).length} | ${category.played ? rows.filter((row) => row.player > 0).length : '—'} | ${rare.length} |`);
    const list = (title: string, items: typeof rows): void => {
      if (items.length === 0) return;
      const shown = items.slice(0, 30).map((row) => (row[side] === 0 ? row.name : `${row.name} ${percent(row[side], games.length)}`)).join('、');
      details.push(`- ${category.title}${title}（${items.length}）：${shown}${items.length > 30 ? '……' : ''}`);
    };
    list(category.played ? '里玩家从没碰到的' : '里从没出现的', never);
    list('里少见的', rare);
  }
  out.push('', ...details);

  const broken = games.filter((game) => game.error !== null);
  out.push('', '## 出错', '', ...(broken.length === 0 ? ['没有一局出错。'] : broken.slice(0, 20).map((game) => `- ${game.persona}，种子 ${game.seed}：${game.error}`)));
  return `${out.join('\n')}\n`;
}

interface Job { persona: number; seed: string }
interface Trial extends Job { months: number; map: AutoplayMap }
const stored = (game: Game): Stored => ({ ...game, world: [...game.world], player: [...game.player] });

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const option = (name: string): string | undefined => {
    const at = args.indexOf(`--${name}`);
    return at < 0 ? undefined : args.splice(at, 2)[1];
  };
  const out = option('out');
  const map = option('map') ?? 'five';
  if (map !== 'five' && map !== 'legacy') throw new Error('版图只可选 five 或 legacy');
  const first = Number(option('seed') ?? 1);
  // 一个子进程约占半 GB。内存不够还按核数开，会换页，反而更慢。
  const jobsWanted = Number(option('jobs') ?? Math.max(1, Math.min(availableParallelism(), Math.floor(freemem() / 5e8))));
  const each = Number(args[0] ?? 30);
  const months = Number(args[1] ?? 480);
  if (![each, months, first, jobsWanted].every((value) => Number.isInteger(value) && value >= 1)) throw new Error('局数、月数、种子和进程数都要是正整数');
  const queue: Job[] = PERSONAS.flatMap((_, persona) => Array.from({ length: each }, (_item, i) => ({ persona, seed: `autoplay-${first + i}` })));
  const results: Stored[] = new Array<Stored>(queue.length);
  let next = 0;
  let done = 0;
  const began = Date.now();
  await Promise.all(Array.from({ length: Math.min(jobsWanted, queue.length) }, () => new Promise<void>((resolve, reject) => {
    const child = fork(fileURLToPath(import.meta.url), ['--child']);
    let index = -1;
    const give = (): void => {
      if (next >= queue.length) { child.disconnect(); return; }
      index = next;
      next += 1;
      const trial: Trial = { ...queue[index], months, map };
      child.send(trial);
    };
    child.on('message', (game: Stored) => {
      results[index] = game;
      done += 1;
      if (done % 10 === 0 || done === queue.length) process.stderr.write(`已玩 ${done}/${queue.length} 局，${Math.round((Date.now() - began) / 1000)} 秒\n`);
      give();
    });
    child.on('error', reject);
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`子进程退出码 ${code}`))));
    give();
  })));
  const text = report(results, createContent(), months, map);
  if (out === undefined) process.stdout.write(text);
  else writeFileSync(out, text);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === '--child') {
    const content = createContent();
    process.on('message', (job: Trial) => process.send!(stored(playGame(content, PERSONAS[job.persona], job.seed, job.months, job.map))));
  } else await main();
}
