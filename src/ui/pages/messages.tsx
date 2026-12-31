import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { cuesFor } from '../cues';
import { momentOf } from '../image-spec';
import { imageUrl } from '../images';
import { Picture } from '../picture';
import { Button, EventList, Section, Select, useWorld } from '../parts';
import { LEVELS, batches, currentReport, pauseSources, type Batch, type Entry } from '../news';
import { trainingTotals } from '../training';
import { monthText, spanText } from '../text';
import { savePrefs, set, useStore } from '../store';

const FILTERS = ['全部', '未读', ...LEVELS] as const;
const PAGE = 12;

export function handleDecision(jump: string): void {
  savePrefs({ homeTab: 'todo' });
  if (jump === 'branch' || jump.startsWith('clan-')) {
    set({ page: 'family', focus: jump + ':decision' });
    return;
  }
  set({ page: 'home', focus: jump });
}

function Report({ locate, items }: { locate: (key: string) => void; items: Entry[] }): JSX.Element | null {
  const { world, me } = useWorld();
  const report = currentReport(useStore().report, world);
  if (report === null) return null;
  const stops = pauseSources(report);
  const moment = momentOf(cuesFor(report.events, me?.id ?? null), world.month, (id) => imageUrl('moments', id) !== null);
  return (
    <Section title={`过去的 ${spanText(report.months)}`} aside={<Button tone="plain" onClick={() => set({ report: null })}>收起</Button>}>
      {moment !== null && moment !== momentOf([], world.month, (id) => imageUrl('moments', id) !== null) && <Picture kind="moments" id={moment} />}
      {stops.length > 0 && <div class="banner actions" data-pauses={stops.map(item => item.key).join(' ')}>
        <strong>当时停下的缘由</strong>
        {stops.map(({ key, text, reason }) => items.some(item => item.key === key)
          ? <Button tone="plain" key={reason} onClick={() => locate(key)}>{text}</Button>
          : <span key={reason}>{text}</span>)}
      </div>}
      {report.cancelled && <p class="banner">你中止了推进，已经过去的月份都保留了下来。</p>}
    </Section>
  );
}

function Message({ batch, read, mark }: { batch: Batch; read: ReadonlySet<string>; mark: (entries: Entry[]) => void }): JSX.Element {
  const { me } = useWorld();
  const { entries, level } = batch;
  const first = entries[0];
  const last = entries.at(-1)!;
  const fresh = entries.some(entry => !read.has(entry.key));
  const events = entries.flatMap(row => row.event ?? []);
  const totals = me && level === '日常' ? trainingTotals(events, me.id) : null;
  const date = monthText(last.month) + (last.month === first.month ? '' : '至' + monthText(first.month));
  return <li class={'dispatch' + (fresh ? ' unread' : '')} data-notice={first.key} data-level={level} id={'news-' + first.key} tabIndex={-1}>
    <div class="dispatch-head">
      <strong>{level}</strong>
      <time>{date}</time>
      {fresh ? <Button tone="plain" onClick={() => mark(entries)}>标为已读</Button> : <small>已读</small>}
    </div>
    {first.title && <h3>{first.title}</h3>}
    {level === '日常' ? <details>
      <summary>{events.length} 条日常记录{totals && totals.months > 0 ? '，修习 ' + totals.months + ' 个月，经验 +' + totals.xp : ''}</summary>
      <EventList events={events} />
    </details> : events.length > 0 && <EventList events={events} dated={false} />}
    <div class="actions">
      {first.jump && <Button onClick={() => { mark(entries); handleDecision(first.jump!); }}>去处理</Button>}
      {!first.jump && (level === '突破' || (totals?.months ?? 0) > 0) && me && <Button onClick={() => { mark(entries); set({ page: 'skills', focus: first.pauses.includes('qualification') ? 'careers' : 'train' }); }}>查看修行</Button>}
      {level === '风险' && me && first.event?.who.includes(me.id) && <Button onClick={() => { mark(entries); handleDecision('my-condition'); }}>查看自身状况</Button>}
      {first.pauses.includes('contract') && <Button onClick={() => { mark(entries); set({ page: 'contracts', focus: 'contracts' }); }}>查看合约</Button>}
    </div>
  </li>;
}

export function Messages({ items, read, mark }: { items: Entry[]; read: ReadonlySet<string>; mark: (entries: Entry[]) => void }): JSX.Element {
  const [kind, filter] = useState<typeof FILTERS[number]>('全部');
  const [limit, more] = useState(PAGE);
  const groups = batches(items, read, kind);
  const shown = groups.slice(0, limit);
  const fresh = items.filter(item => !read.has(item.key)).length;
  const locate = (key: string) => {
    const all = batches(items, read, '全部');
    const index = all.findIndex(group => group.entries.some(item => item.key === key));
    if (index < 0) return;
    filter('全部');
    more(Math.max(index + 1, limit));
    requestAnimationFrame(() => {
      const entry = document.getElementById('news-' + all[index].entries[0].key);
      entry?.querySelector('details')?.setAttribute('open', '');
      entry?.focus({ preventScroll: true });
      entry?.scrollIntoView({ block: 'nearest' });
    });
  };
  return <><Report locate={locate} items={items} />
  <Section title="消息中心" id="messages" aside={<Button tone="plain" onClick={() => set({ page: 'chronicle' })}>翻开编年史</Button>}>
    <div class="row">
      <Select label="筛选消息" value={kind} options={FILTERS.map(value => [value, value] as const)} onChange={value => { filter(value); more(PAGE); }} />
      <Button disabled={!shown.some(group => group.entries.some(item => !read.has(item.key)))} onClick={() => mark(shown.flatMap(group => group.entries))}>这页全读</Button>
    </div>
    <p class="muted" aria-live="polite">{fresh ? '还有 ' + fresh + ' 条未读。' : '消息都看过了。'}已读仍需亲自处理待办。</p>
    {shown.length ? <ul class="dispatches">{shown.map(batch => <Message key={batch.entries[0].key} batch={batch} read={read} mark={mark} />)}</ul>
      : <p class="calm">暂无这类消息</p>}
    {groups.length > limit && <Button onClick={() => more(limit + PAGE)}>更早的消息</Button>}
    <small>收录眼前的待办和最近两百条记载。更早的事可以在编年史中查找。</small>
  </Section></>;
}
