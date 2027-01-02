import type { JSX } from 'preact';
import { clearNews } from '../news';
import { rememberPlan } from '../practice';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { PACKS } from '../../content/packs';
import type { SetRecord } from '../../store/db';
import type { ModInfo, TimelineInfo } from '../../store/service';
import { BASE } from '../../engine/content';
import { BIRTHPLACES, REALM, SIGNATURES } from '../../engine/realm';
import { BLOOD } from '../../engine/systems/blood';
import { GOODS } from '../../engine/systems/supply';
import { NATION_WAR } from '../../engine/systems/nature';
import { SCALES } from '../../engine/sim';
import { SCALE_IDS, type Scale } from '../../engine/types';
import { START_MONTHS } from '../../engine/worldgen';
import { buildContent, modKey } from '../../mods/build';
import { attempt, enter, errorText, openBranch, progress, savePrefs, say, service, set } from '../store';
import { monthText, spanText, START_NAMES } from '../text';
import { Button, Check, Field, Section, Select, TextField } from '../parts';
import { packBytes } from '../packs';
import { StitchMap } from './map';
import { Ask, dateText } from './saves';
import { Picture, useImageSource } from '../picture';
import { packOf } from '../image-spec';
import { imageUrl } from '../images';

const SCALE_NAMES: Record<Scale, string> = { small: '小', mid: '中', large: '大' };

export const readFile = async (file: File): Promise<Uint8Array> => new Uint8Array(await file.arrayBuffer());

export function MenuPage(): JSX.Element {
  const [list, setList] = useState<TimelineInfo[] | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  // 读取失败不当作空库：保留上次已知列表并标已过期，只在重试成功时替换。
  const load = (): void => {
    void service.list().then(
      (items) => { setList(items); setFailure(null); },
      (error: unknown) => { setFailure(errorText(error)); },
    );
  };
  useEffect(load, []);
  const remove = (timeline: TimelineInfo): void => void attempt('删除', async () => {
    try {
      await service.deleteTimeline(timeline.key, timeline.deletionVersion);
      for (const branch of timeline.branches) { rememberPlan(branch.key, null); clearNews(branch.key); }
    } finally {
      load();
    }
  });
  const importFile = (file: File | undefined): void => {
    if (file === undefined) return;
    void attempt('导入', async () => {
      if (file.size > 16 * 1024 * 1024) throw new Error('文件超过 16 MiB');
      enter(await service.importWorld(await readFile(file)));
      say('世界已导入。');
    });
  };
  const [cover, onError] = useImageSource(imageUrl('cover', 'menu'));
  const [query, setQuery] = useState('');
  const search = useRef<HTMLInputElement>(null);
  const keyword = query.trim().toLowerCase();
  const matches = (name: string): boolean => name.toLowerCase().includes(keyword);
  // 删除作用于整个世界，命中任一分支时也保留同一世界的其他分支。
  const worlds = (list ?? []).filter((item) => !keyword || matches(item.name)
    || item.branches.some((branch) => matches(branch.name) || matches(branch.summary.player ?? '旁观')));
  const recent = list?.find((item) => item.branches.length > 0);
  const latest = recent?.branches.reduce((a, b) => (b.updated > a.updated ? b : a));
  return (
    <div class="menu">
      <div class={cover === null ? 'cover' : 'cover painted'}>
        {cover !== null && <img src={cover} onError={onError} alt="" />}
        <h1 aria-label="忍者编年史">{[...'忍者编年史'].map((char) => <span key={char} aria-hidden="true">{char}</span>)}</h1>
        {cover === null && <StitchMap provinces={BASE.provinces} routes={BASE.routes} />}
        <p>一个人的一生，和它之后的许多代。</p>
      </div>
      <main class="menu-main">
        {recent !== undefined && latest !== undefined ? (
          <section class="resume-world" aria-label="最近保存">
            <div>
              <small>最近保存于 {dateText(latest.updated)}</small>
              <h2>{latest.summary.player ?? '旁观'}，{monthText(latest.summary.month)}</h2>
              <p>{latest.name}，在世 {latest.summary.living} 人{latest.summary.sandboxed && '，沙盒'}</p>
            </div>
            <Button tone="main" onClick={() => void openBranch(latest.key)}>继续「{recent.name}」</Button>
          </section>
        ) : list?.length === 0 && (
          <div class="menu-intro">
            <h2>写下第一年</h2>
            <p>先创建世界，再决定从谁的一生开始。推进结束时，进度会自动保存在本机。</p>
          </div>
        )}
        <div class="actions big">
          <Button tone={latest === undefined ? 'main' : undefined} onClick={() => set({ screen: 'new' })}>开始新的世界</Button>
          <label class="button file">导入世界文件<input type="file" accept=".shinobi,application/gzip" onChange={(event) => { importFile(event.currentTarget.files?.[0]); event.currentTarget.value = ''; }} /></label>
          <Button onClick={() => set({ screen: 'mods' })}>模组</Button>
        </div>
        <Section title="已有的世界">
          {failure !== null && (
            <div class="stale-read">
              <p class="error" role="alert">读取世界列表失败：{failure}。列表可能不是最新{list !== null ? '，上次读取的列表已过期' : ''}。</p>
              <Button onClick={load}>重试读取</Button>
            </div>
          )}
          {list === null ? (failure === null && <p class="muted">正在读取…</p>) : list.length === 0 ? <p class="muted">还没有世界。从一个种子开始，看它长成什么样。</p> : <>
            <div class="row">
              <Field label="查找世界、分支或主角">
                <input ref={search} type="search" value={query} onInput={(event) => setQuery(event.currentTarget.value)} />
              </Field>
              {query && <Button tone="plain" onClick={() => { setQuery(''); search.current?.focus(); }}>清空搜索</Button>}
            </div>
            <div role="status" class="muted">
              {keyword && (worlds.length === 0 ? '没找到相符的世界，试试更短的名字。' : `找到 ${worlds.length} 个世界，列出各自的全部分支。`)}
            </div>
            {worlds.map((timeline) => (
              <div key={timeline.key} class="block">
                <h3>{timeline.name}<Ask key={timeline.deletionVersion} question={`永久删除创建于 ${dateText(timeline.created)} 的「${timeline.name}」及全部 ${timeline.branches.length} 条分支（${timeline.branches.map((item) => item.name).join('、')}）和存档点？`} tone="bad" onYes={() => remove(timeline)}>删除</Ask></h3>
                <ul class="rows">{timeline.branches.map((branch) => (
                  <li key={branch.key}><span><strong>{branch.name}</strong><small>{monthText(branch.summary.month)}，{branch.summary.player ?? '旁观'}，在世 {branch.summary.living} 人{branch.summary.sandboxed && '，沙盒'}{branch.summary.mods.length > 0 && `，模组：${branch.summary.mods.join('、')}`}</small><small>{dateText(branch.updated)}</small></span><Button onClick={() => void openBranch(branch.key)}>打开</Button></li>
                ))}</ul>
              </div>
            ))}
          </>}
        </Section>
      </main>
    </div>
  );
}

const randomSeed = (): string => Array.from(crypto.getRandomValues(new Uint8Array(6)), (value) => value.toString(36).padStart(2, '0')).join('');

export function NewPage(): JSX.Element {
  const [name, setName] = useState('');
  const [seed, setSeed] = useState(randomSeed);
  const [start, setStart] = useState<number>(0);
  const [scale, setScale] = useState<Scale>('mid');
  const [birth, setBirth] = useState('');
  const [mods, setMods] = useState<ModInfo[]>([]);
  const [sets, setSets] = useState<SetRecord[]>([]);
  const [chosen, setChosen] = useState<string[]>([]);
  const [scenario, setScenario] = useState('');
  useEffect(() => {
    void service.listMods().then(setMods).catch((error: unknown) => say(errorText(error), 'bad'));
    void service.listSets().then(setSets).catch((error: unknown) => say(errorText(error), 'bad'));
  }, []);
  // 自带的包不必先安装，创建时再装；已经装过的不重复列出。
  const extra = useMemo(() => PACKS.map((mod) => ({ key: modKey(mod), mod })).filter((item) => !mods.some((other) => other.key === item.key)), [mods]);
  const listed = [...mods, ...extra];
  const firstScenario = (key: string): string => {
    const mod = listed.find((item) => item.key === key)?.mod;
    const first = mod?.definitions.find((item) => item.type === 'scenario');
    return mod && first ? `${mod.manifest.id}:${first.id}` : '';
  };
  const chooseSet = (keys: string[]): void => {
    setChosen(keys);
    setScenario(keys.map(firstScenario).find(Boolean) ?? '');
  };
  const choose = (key: string, on: boolean): void => {
    setChosen(on ? [...chosen, key] : chosen.filter((item) => item !== key));
    const mod = listed.find((item) => item.key === key)!.mod;
    if (on && scenario === '') setScenario(firstScenario(key));
    if (!on && scenario.startsWith(`${mod.manifest.id}:`)) setScenario('');
  };
  const built = useMemo(() => {
    try {
      const { content, changes } = buildContent([...mods, ...extra].filter((item) => chosen.includes(item.key)).map((item) => item.mod));
      return { content, changes, error: null };
    } catch (error) {
      return { content: null, changes: [], error: errorText(error) };
    }
  }, [mods, extra, chosen]);
  const story = built.content?.scenarios.find((item) => item.id === scenario);
  // 剧本只覆盖本次开局参数，保留玩家原来的选择。
  const fixedSeed = story?.seed != null;
  const effectiveSeed = story?.seed ?? seed;
  const effectiveStart = story?.start ?? start;
  const startHint = effectiveStart === 0 ? '从第一个月开始。' : `先由世界自行演变 ${spanText(effectiveStart)}，再由你接手。`;
  // 总转换不带五大国版图；剧本指定了家族时出身由剧本定。
  const five = built.content !== null && built.content.settlements.some((item) => item.id === BIRTHPLACES.at(-1)!.town);
  const pickBirth = five && (story === undefined || story.clan === null);
  const home = BIRTHPLACES.find((item) => item.town === birth);
  const own = SIGNATURES.find((item) => item.town === birth);
  const signature = own === undefined ? '' : `招牌是血继${BLOOD[own.blood].name}、秘术「${REALM.techniques.find((item) => item.id === own.art)!.name}」、特产${GOODS[own.good].name}和${own.system.name}。`;
  const create = (): void => void attempt('世界正在成形', async (signal) => {
    for (const item of extra) {
      if (!chosen.includes(item.key)) continue;
      await service.installMod(packBytes(item.mod));
      if (signal.aborted) return say('已取消创建。');
    }
    if (chosen.length > 0) {
      await service.checkSet(chosen);
      if (signal.aborted) return say('已取消创建。');
    }
    const opened = await service.create({ name, seed: effectiveSeed, start: effectiveStart, scenario: story?.id ?? null, mods: chosen, scale, ...(five ? { map: 'five' as const } : {}), ...(pickBirth && birth !== '' ? { birth } : {}) }, progress);
    if (opened === null) return say('已取消创建。');
    // 剧本自带主角，创建成功后不再经过选人页。继续存档仍沿用原页签。
    if (opened.world.scenario !== null && opened.world.player.id !== null) savePrefs({ homeTab: 'todo' });
    enter(opened);
  }, true);
  return (
    <main class="page narrow">
      <Section title="开始新的世界" aside={<Button tone="plain" onClick={() => set({ screen: 'menu' })}>返回</Button>}>
        <TextField label="世界的名字（可不填）" value={name} max={40} onChange={setName} />
        <div class="row">
          <Field label="种子" hint={fixedSeed ? '种子由剧本指定。' : '同一颗种子总会长出同一个世界'}><input type="text" maxLength={128} readOnly={fixedSeed} value={effectiveSeed} onInput={(event) => setSeed(event.currentTarget.value)} /></Field>
          <Button disabled={fixedSeed} onClick={() => setSeed(randomSeed())}>换一颗</Button>
        </div>
        {story === undefined
          ? <Select label="从何时开始" value={start} options={START_MONTHS.map((month, index) => [month, START_NAMES[index]] as const)} onChange={setStart} hint={startHint} />
          : <Field label="从何时开始" hint={`由剧本指定。${startHint}`}><input type="text" readOnly value={START_NAMES[START_MONTHS.findIndex((month) => month === effectiveStart)]} /></Field>}
        <Select label="世界规模" value={scale} options={SCALE_IDS.map((id) => [id, `${SCALE_NAMES[id]}：开局约 ${SCALES[id].start} 人，最多 ${SCALES[id].cap} 人`] as const)} onChange={setScale} hint={scale === 'large' ? '人很多，过一个月要多等一会儿，手机上更明显。' : undefined} />
        {pickBirth && <Select label="出生国" value={birth} options={[['', '随机'] as const, ...BIRTHPLACES.map((item) => [item.town, `${item.name}（${item.great ? '大国' : '小国'}）`] as const)]} onChange={setBirth}
          hint={home === undefined ? '五个大国，三个小国。' : `${home.note}打仗时${NATION_WAR[home.nature].good}，${NATION_WAR[home.nature].bad}。${signature}`} />}
        {sets.length > 0 && (
          <fieldset>
            <legend>已保存的组合</legend>
            <p class="muted">选用组合会替换下方勾选。之后可以逐项调整，不会改动保存的组合。</p>
            <div class="actions">
              {sets.map((item) => {
                const missing = item.mods.filter((key) => !listed.some((entry) => entry.key === key));
                const reason = item.mods.length === 0 ? '组合已空' : missing.length > 0 ? `缺少 ${missing.map((key) => key.split('#')[0]).join('、')}` : null;
                return <Button key={item.key} disabled={reason !== null} onClick={() => chooseSet(item.mods)}>{item.name}（{reason ?? `${item.mods.length} 个模组`}）</Button>;
              })}
              <Button tone="plain" disabled={chosen.length === 0} onClick={() => chooseSet([])}>清空勾选</Button>
            </div>
          </fieldset>
        )}
        {listed.length > 0 && (
          <fieldset><legend>模组与剧本包</legend>{listed.map((item) => <Check key={item.key} label={`${item.mod.manifest.title} ${item.mod.manifest.version}`} hint={item.mod.manifest.summary} value={chosen.includes(item.key)} onChange={(on) => choose(item.key, on)} />)}
            {built.error !== null ? <p class="error" role="alert">{built.error}</p> : chosen.length > 0 && <p class="muted">共改动 {built.changes.length} 处内容，新增 {built.content!.modRules.length} 条规则、{built.content!.life.length} 件人生事件。</p>}</fieldset>
        )}
        {built.content !== null && built.content.scenarios.length > 0 && <Select label="剧本" value={scenario} options={[['', '不使用剧本'] as const, ...built.content.scenarios.map((item) => [item.id, item.title] as const)]} onChange={setScenario} hint={story?.intro} />}
        {story !== undefined && <Picture kind="packs" id={packOf(story.id)} />}
        <div class="opening-summary">
          <p role="status">{built.error !== null ? '请先核对模组。' : effectiveSeed.trim() === '' ? '请填入种子，或换一颗。' : (
            <><strong>{story?.title ?? '自由开局'}</strong>，{monthText(effectiveStart)}，{SCALE_NAMES[scale]}规模世界。{story === undefined ? '创建后选择主角。' : '按剧本进入故事。'}</>
          )}</p>
          <Button tone="main" disabled={built.error !== null || effectiveSeed.trim() === ''} onClick={create}>创建世界</Button>
        </div>
      </Section>
    </main>
  );
}
