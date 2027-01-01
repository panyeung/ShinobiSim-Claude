import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { clearNews } from '../news';
import { rememberPlan } from '../practice';
import type { ListedBranch, PointInfo, TimelineInfo } from '../../store/service';
import { cleanName } from '../../store/names';
import { MAX_BRANCHES, MAX_SNAPSHOTS } from '../../store/limits';
import { attempt, download, enter, leave, openBranch, say, service, set, useGame } from '../store';
import { monthText } from '../text';
import { Button, Check, Explain, Section, TextField, useFocus } from '../parts';
import { PageHead } from '../page-head';
import { shareLimitText } from './saves-share';

export const dateText = (time: number): string => new Date(time).toLocaleString('zh-CN', { dateStyle: 'medium', timeStyle: 'short' });

/** 需要二次确认的本地操作按钮。 */
export function Ask({ children, question, onYes, tone }: { children: string; question: string; onYes: () => void; tone?: 'bad' }): JSX.Element {
  const [open, setOpen] = useState(false);
  if (!open) return <Button tone={tone} onClick={() => setOpen(true)}>{children}</Button>;
  return <span class="confirm" role="group" aria-label="确认"><span>{question}</span><Button tone={tone ?? 'main'} onClick={() => { setOpen(false); onYes(); }}>确定</Button><Button tone="plain" onClick={() => setOpen(false)}>算了</Button></span>;
}

function RenameBranch(): JSX.Element {
  const game = useGame();
  const [draft, setDraft] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const editing = draft !== null;
  const wasEditing = useRef(false);
  useLayoutEffect(() => {
    if (editing) form.current?.querySelector('input')?.select();
    else if (wasEditing.current) form.current?.querySelector('button')?.focus();
    wasEditing.current = editing;
  }, [editing]);
  const name = cleanName(draft ?? '', '');
  const valid = name !== '' && name !== game.branch.name;
  return (
    <form class="actions" ref={form} onKeyDown={(event) => {
      if (editing && event.key === 'Escape' && !event.isComposing) {
        event.preventDefault();
        setDraft(null);
      }
    }} onSubmit={(event) => {
      event.preventDefault();
      if (valid) void attempt('修改分支名', async () => {
        await service.rename('branch', game.branch.key, name);
        set({ game: { ...game, branch: { ...game.branch, name } } });
        setDraft(null);
        say(`分支已改名为「${name}」。`);
      });
    }}>
      {draft === null ? <Button onClick={() => setDraft(game.branch.name)}>修改分支名</Button> : <>
        <TextField label="新的分支名" value={draft} max={40} onChange={setDraft} />
        <Button type="submit" disabled={!valid}>保存名称</Button>
        <Button tone="plain" onClick={() => setDraft(null)}>取消改名</Button>
      </>}
    </form>
  );
}

export function SavesPage(): JSX.Element {
  const game = useGame();
  const focus = useFocus();
  const [points, setPoints] = useState<PointInfo[]>([]);
  const [timeline, setTimeline] = useState<TimelineInfo | null>(null);
  const [name, setName] = useState('');
  const [embed, setEmbed] = useState(true);
  useEffect(() => {
    if (focus === undefined) return undefined;
    const anchor = focus.includes(':') ? focus.slice(0, focus.indexOf(':')) : focus;
    const timer = setTimeout(() => document.getElementById(anchor)?.scrollIntoView(), 50);
    return () => clearTimeout(timer);
  }, []);
  const load = async (): Promise<void> => {
    setPoints(await service.points());
    setTimeline((await service.list()).find((item) => item.key === game.branch.timeline) ?? null);
  };
  useEffect(() => void load().catch(() => undefined), [game.branch.key, game.world, game.branch.name]);
  const removeBranch = (item: ListedBranch): void => void attempt('删除分支', async () => {
    try {
      await service.deleteBranch(item.key, item.deletionVersion);
      rememberPlan(item.key, null);
      clearNews(item.key);
    } finally {
      await load();
    }
  });
  const branch = (point: string | null): void => void attempt('建立分支', async () => {
    const opened = await service.branch(point, name);
    setName('');
    enter(opened, 'saves');
    say(`已建立并打开分支「${opened.branch.name}」。`);
  });
  const rewind = (key: string, later: string[]): void => void attempt('回到过去', async () => {
    const opened = await service.rewind(key, later).catch(async error => {
      await load().catch(() => undefined);
      throw error;
    });
    rememberPlan(opened.branch.key, null);
    clearNews(opened.branch.key);
    enter(opened, 'saves');
  });
  const share = (): void => void attempt('导出', async () => {
    const bytes = await service.exportWorld(embed);
    // 两段名称都可能含多字节字符，给月份和扩展名留出空间。
    const part = (value: string): string => [...value.replace(/[\\/:*?"<>|\s]+/gu, '-')].slice(0, 28).join('');
    const file = `${part(timeline?.name ?? game.world.seed)}-${part(game.branch.name)}-${game.world.month}.shinobi`;
    download(file, bytes as BlobPart, 'application/gzip');
    say(`已导出「${file}」。`);
  });
  const current = points.filter((item) => item.branch === game.branch.key);
  const snapshots = current.filter((item) => item.kind === 'snapshot');
  const recoveries = current.filter((item) => item.kind === 'recovery');
  const row = (point: PointInfo): JSX.Element => {
    const target = `${point.kind === 'snapshot' ? '快照' : '自动恢复点'}「${point.name}」（${monthText(point.month)}）`;
    // 与存储层回退规则一致，同一个月也可能留下多个进度不同的存档点。
    const later = current.filter((item) => item.events > point.events).map((item) => item.key);
    const confirmation = JSON.stringify([game.world.revision, game.events.length, later]);
    return (
      <li key={point.key}><span><strong>{point.name}</strong><small>{monthText(point.month)}，保存于 {dateText(point.created)}</small></span>
        <span class="actions"><Button onClick={() => branch(point.key)}>由此另开分支</Button>
          <Ask key={confirmation} question={`回到${target}？将抹去之后的历史${later.length > 0 ? `和 ${later.length} 个存档点` : ''}。`} onYes={() => rewind(point.key, later)} tone="bad">回到此刻</Ask>
          <Ask question={`删除${target}？`} tone="bad" onYes={() => void attempt('删除', async () => setPoints(await service.deletePoint(point.key)))}>删除</Ask></span></li>
    );
  };
  return (
    <>
      <PageHead page="saves" />
      <Section title="存档" id="saves" aside={<>
        <Explain title="存档">
          <p>每次行动和推进都会自动保存在这台设备的浏览器里。清除浏览器数据会一并清掉存档，重要的世界请导出一份。</p>
        </Explain>
        <Button onClick={leave}>回到主菜单</Button>
      </>}>
        <TextField label="给新的快照或分支起名（可不填）" value={name} max={40} onChange={setName} />
        <div class="actions">
          <Button tone="main" disabled={snapshots.length >= MAX_SNAPSHOTS} onClick={() => void attempt('保存快照', async () => { setPoints(await service.snapshot(name)); setName(''); say('快照已保存。'); })}>保存快照</Button>
          <Button disabled={(timeline?.branches.length ?? 0) >= MAX_BRANCHES} onClick={() => branch(null)}>从现在另开分支</Button>
          <span class="muted">快照 {snapshots.length}/{MAX_SNAPSHOTS}，分支 {timeline?.branches.length ?? 1}/{MAX_BRANCHES}</span>
        </div>
      </Section>
      <Section title="快照" id="snapshots" aside={<Explain title="快照">
        <p>每条分支最多存 {MAX_SNAPSHOTS} 个快照，可以给新的快照起名。由此另开分支、回到此刻或删除都记在这里。</p>
      </Explain>}>
        {snapshots.length === 0 ? <p class="muted">还没有快照。做重大决定之前，不妨存一个。</p> : <ul class="rows">{snapshots.map(row)}</ul>}
      </Section>
      <Section title="自动恢复点" id="recoveries" aside={<Explain title="自动恢复点">
        <p>每次推进前会自动留下一个，最多三个，免得走错了退不回来。</p>
      </Explain>}>
        {recoveries.length === 0 ? <p class="muted">还没有自动恢复点。</p> : <ul class="rows">{recoveries.map(row)}</ul>}
      </Section>
      <Section title="这条时间线的分支" id="branches">
        <ul class="rows">{timeline?.branches.map((item) => (
          <li key={item.key}><span><strong>{item.key === game.branch.key ? game.branch.name : item.name}</strong>{item.key === game.branch.key && '（正在进行）'}<small>{monthText(item.summary.month)}，{item.summary.player ?? '旁观'}{item.from !== null && `，自${monthText(item.from.month)}分出`}</small></span>
            {item.key === game.branch.key ? <RenameBranch /> : <span class="actions">
              <Button onClick={() => void openBranch(item.key)}>切换到此</Button>
              <Ask key={item.deletionVersion} question={`永久删除分支「${item.name}」（${monthText(item.summary.month)}，${item.summary.player ?? '旁观'}）及其 ${item.pointCount} 个存档点？`} tone="bad" onYes={() => removeBranch(item)}>删除</Ask>
            </span>}</li>
        ))}</ul>
      </Section>
      <Section title="分享" id="share" aside={<Explain title="分享">
        <p>导出当前分支「{game.branch.name}」的世界和历史，不含其他分支、快照和自动恢复点。导入后会新建一个世界，保留分支名。分享前请检查自取的名字。</p>
      </Explain>}>
        <p class="muted">{shareLimitText}</p>
        {game.mods.length > 0 && <Check label="附带所用模组" hint="分享前请确认模组许可允许再分发。不附带时，对方须先自行安装。" value={embed} onChange={setEmbed} />}
        <Button onClick={share}>导出世界文件</Button>
      </Section>
    </>
  );
}
