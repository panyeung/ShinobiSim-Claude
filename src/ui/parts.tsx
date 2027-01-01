import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Sim } from '../engine/sim';
import type { Command, GameEvent } from './model';
import { play } from './sound';
import { act, getState, problem, savePrefs, set, useGame, useStore, type Page } from './store';
import { eventText, monthText, Names, type Part, realmOf } from './text';

/** 当前世界的只读视图。Sim 只用于复用引擎的查询函数，界面从不修改它。 */
export function useWorld() {
  const game = useGame();
  const { world, content, events } = game;
  const { prefs } = useStore();
  return useMemo(() => {
    const sim = new Sim(world, content);
    const me = world.player.id === null ? null : world.people[world.player.id];
    // 往下都用收窄到这个世界的内容，别的世界才有的地方与家族不会列出来。
    const { c } = sim;
    const all = prefs.view === 'all' || me === null;
    return { game, world, content: c, events, sim, me, names: new Names(world, c, all), all };
  }, [game, prefs.view]);
}

export function Button({ children, onClick, tone, disabled, type = 'button', label, count }: { children: ComponentChildren; onClick?: () => void; tone?: 'main' | 'bad' | 'plain'; disabled?: boolean; type?: 'button' | 'submit'; label?: string; count?: number }): JSX.Element {
  return <button type={type} class={`button ${tone ?? ''}`} disabled={disabled} aria-label={label} onClick={onClick}>{children}{count !== undefined && count > 0 && <span class="count" aria-label={`${count} 件`}>{count}</span>}</button>;
}

/** 直接对应一条命令的按钮。不能执行时说明原因，而不是点了才报错。 */
export function Do({ command, children, tone, confirm, done, onDone, manual, unavailable }: { command: Command; unavailable?: string; children: ComponentChildren; tone?: 'main' | 'bad' | 'plain'; confirm?: string; done?: string; onDone?: () => void; /** 这一下打起来要不要逐回合指挥；不给就看设置。 */ manual?: boolean }): JSX.Element {
  const game = useGame();
  const { busy, prefs } = useStore();
  const id = useId();
  // 确认只对这一次操作有效。参数改过又改回来，也要重新确认。
  const action = useMemo(() => ({ reason: unavailable ?? problem(game, command), confirm }), [game, JSON.stringify(command), unavailable, confirm, manual ?? prefs.manual]);
  const [pending, ask] = useState<typeof action | null>(null);
  const { reason } = action;
  const run = (): void => void act(command, done, manual).then((ok) => {
    ask(null);
    if (ok) onDone?.();
  });
  if (pending === action && reason === null) {
    return (
      <span class="confirm" role="group" aria-label="确认">
        <span>{action.confirm}</span>
        <Button tone={tone === 'bad' ? 'bad' : 'main'} disabled={busy !== null} onClick={run}>确定</Button>
        <Button tone="plain" onClick={() => ask(null)}>算了</Button>
      </span>
    );
  }
  return (
    <span class="do">
      <button type="button" class={`button ${tone ?? ''}`} aria-disabled={reason !== null} aria-describedby={reason === null ? undefined : id} disabled={busy !== null && reason === null}
        onClick={() => { if (reason !== null) play('refuse'); else if (confirm === undefined) run(); else ask(action); }}>{children}</button>
      {reason !== null && <small id={id}>{reason}</small>}
    </span>
  );
}

export function PersonLink({ id }: { id: number }): JSX.Element {
  const { world } = useGame();
  const person = world.people[id];
  if (person === undefined) return <span>某人</span>;
  return <button type="button" class={`person${id === world.player.id ? ' self' : ''}`} onClick={() => set({ person: id })}>{person.name}</button>;
}

export const Sentence = ({ parts }: { parts: readonly Part[] }): JSX.Element => <>{parts.map((part, index) => (typeof part === 'string' ? part : <PersonLink key={index} id={part.person} />))}</>;

export function EventList({ events, empty = '还没有记录。', dated = true }: { events: readonly GameEvent[]; empty?: string; dated?: boolean }): JSX.Element {
  const { names } = useWorld();
  if (events.length === 0) return <p class="muted">{empty}</p>;
  return (
    <ol class="events">
      {events.map((event) => (
        <li key={event.id} class={`weight-${event.weight}`}>{dated && <time>{monthText(event.month)}</time>}<span><Sentence parts={eventText(names, event)} /></span></li>
      ))}
    </ol>
  );
}

/** 针脚：一针一个月。已过去的月份用实色线。 */
export function Stitches({ left, total }: { left: number; total: number }): JSX.Element {
  const shown = Math.min(total, 24);
  const done = Math.round(((total - left) / total) * shown);
  return <span class="stitches" role="img" aria-label={`共 ${total} 个月，还剩 ${left} 个月`}>{Array.from({ length: shown }, (_, index) => <i key={index} class={index < done ? 'done' : ''} />)}</span>;
}

export function Meter({ label, value, max, warn = false }: { label: string; value: number; max: number; warn?: boolean }): JSX.Element {
  return (
    <div class="meter">
      <span>{label}</span>
      <span class="track" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}><i class={warn ? 'warn' : ''} style={{ width: `${Math.min(100, (value / Math.max(1, max)) * 100)}%` }} /></span>
      <b>{value}</b>
    </div>
  );
}

/** 一项技能的境界名和到下一境的进度，不写经验数字。 */
export function Realm({ skill, xp }: { skill: string; xp: number }): JSX.Element {
  const { name, progress } = realmOf(xp);
  return (
    <span class="realm"><span>{name}</span>
      <span class="track" role="meter" aria-label={`${skill}到下一境的进度`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} aria-valuetext={progress === 100 ? '已到化境' : `${name}，走了百分之 ${progress}`}><i style={{ width: `${progress}%` }} /></span>
    </span>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ComponentChildren }): JSX.Element {
  return <label class="field"><span>{label}</span>{children}{hint !== undefined && <small>{hint}</small>}</label>;
}

export function Select<T extends string | number>({ label, value, options, onChange, hint }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (value: T) => void; hint?: string }): JSX.Element {
  const known = options.some(([key]) => key === value);
  return (
    <Field label={label} hint={hint}>
      <select value={known ? String(options.findIndex(([key]) => key === value)) : ''} onChange={(event) => onChange(options[Number(event.currentTarget.value)][0])}>
        {!known && <option value="" disabled>请选择</option>}
        {options.map(([key, text], index) => <option key={String(key)} value={String(index)}>{text}</option>)}
      </select>
    </Field>
  );
}

export function NumberField({ label, value, min, max, step = 1, onChange, hint }: { label: string; value: number; min: number; max: number; step?: number; onChange: (value: number) => void; hint?: string }): JSX.Element {
  const [text, setText] = useState(String(value));
  useLayoutEffect(() => setText(String(value)), [value]);
  const commit = (raw: string): void => {
    const parsed = Math.round(Number(raw));
    const next = raw.trim() === '' || !Number.isFinite(parsed) ? value : Math.min(max, Math.max(min, parsed));
    setText(String(next));
    if (next !== value) onChange(next);
  };
  return (
    <Field label={label} hint={hint ?? `${min} 到 ${max}`}>
      <input type="number" inputMode="numeric" min={min} max={max} step={step} value={text} onInput={(event) => {
        const raw = event.currentTarget.value;
        setText(raw);
        const parsed = Number(raw);
        if (raw !== '' && Number.isInteger(parsed) && parsed >= min && parsed <= max) onChange(parsed);
      }} onBlur={(event) => commit(event.currentTarget.value)} />
    </Field>
  );
}

export function TextField({ label, value, max, onChange, hint, long = false }: { label: string; value: string; max: number; onChange: (value: string) => void; hint?: string; long?: boolean }): JSX.Element {
  return (
    <Field label={label} hint={hint}>
      {long ? <textarea rows={3} maxLength={max} value={value} onInput={(event) => onChange(event.currentTarget.value)} /> : <input type="text" maxLength={max} value={value} onInput={(event) => onChange(event.currentTarget.value)} />}
    </Field>
  );
}

export function Check({ label, value, onChange, hint, disabled = false }: { label: string; value: boolean; onChange: (value: boolean) => void; hint?: string; disabled?: boolean }): JSX.Element {
  return <label class="check"><input type="checkbox" checked={value} disabled={disabled} onChange={(event) => onChange(event.currentTarget.checked)} /><span>{label}{hint !== undefined && <small>{hint}</small>}</span></label>;
}

/** 原生模态窗口会将背后的页面移出键盘焦点顺序。 */
export function Modal({ title, className, onCancel, onBackdrop, children }: {
  title: string;
  className?: string;
  onCancel?: () => void;
  onBackdrop?: () => void;
  children: ComponentChildren;
}): JSX.Element {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} class={className} aria-label={title} onCancel={(event) => { event.preventDefault(); onCancel?.(); }} onClick={(event) => { if (event.target === event.currentTarget) onBackdrop?.(); }}>
      {children}
    </dialog>
  );
}

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ComponentChildren }): JSX.Element {
  return (
    <Modal title={title} onCancel={onClose} onBackdrop={onClose}>
      <div class="dialog-body">
        <header><h2>{title}</h2><Button tone="plain" onClick={onClose}>关闭</Button></header>
        {children}
      </div>
    </Modal>
  );
}

/** 从别处带来的目标；取走后清空，下次打开这一页不受影响。 */
export function useFocus(prefix?: string): string | undefined {
  const [focus] = useState(() => getState().focus ?? undefined);
  useEffect(() => { if (getState().focus !== null) set({ focus: null }); }, []);
  return prefix === undefined ? focus : focus?.startsWith(`${prefix}:`) ? focus.slice(prefix.length + 1) : undefined;
}

export interface PageGroup<T extends string> {
  id: T;
  label: string;
  /** 这个组里的区块编号。focus 以其中任意一个开头时，切到这一组。 */
  sections: readonly string[];
}

/** 页内分组：记住上次打开的组；从别处带来的 focus 会先切到它所在的组再滚过去。 */
export function usePageGroup<T extends string>(page: Page, groups: readonly PageGroup<T>[], fallback: T, aliases: Readonly<Record<string, string>> = {}): { group: T; select: (id: T) => void } {
  const { prefs, focus } = useStore();
  const match = (value: string | null): { group: T; anchor: string } | null => {
    if (value === null) return null;
    const key = value.includes(':') ? value.slice(0, value.indexOf(':')) : value;
    const found = groups.find((item) => item.id === key || item.sections.some((section) => key === section || key.startsWith(`${section}-`)));
    return found === undefined ? null : { group: found.id, anchor: aliases[key] ?? key };
  };
  const initial = match(getState().focus);
  const stored = prefs.groups[page];
  const [group, setGroup] = useState<T>(() => initial?.group ?? (groups.some((item) => item.id === stored) ? stored as T : fallback));
  const [anchor, setAnchor] = useState<string | null>(initial?.anchor ?? null);
  // 同一页里再次带到 focus 时也切组。
  useLayoutEffect(() => {
    const pending = getState().focus;
    if (pending === null) return;
    const hit = match(pending);
    if (hit !== null) { setGroup(hit.group); setAnchor(hit.anchor); }
    set({ focus: null });
  }, [focus]);
  // 在这次布局中定位。延迟抢焦点会把下一次回车送回旧页面。
  useLayoutEffect(() => {
    if (anchor === null) return;
    const target = document.getElementById(anchor);
    if (target) {
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
      target.scrollIntoView();
    }
    setAnchor(null);
  }, [anchor, group]);
  useEffect(() => {
    if (getState().prefs.groups[page] !== group) savePrefs({ groups: { ...getState().prefs.groups, [page]: group } });
  }, [group, page]);
  return { group, select: setGroup };
}

export function Tabs<T extends string>({ label, value, options, onChange, counts }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (value: T) => void; counts?: Partial<Record<T, number>> }): JSX.Element {
  return (
    <div class="tabs" role="group" aria-label={label}>
      {options.map(([key, text]) => {
        const count = counts?.[key] ?? 0;
        return <button key={key} type="button" aria-pressed={key === value} onClick={() => onChange(key)}>{text}{count > 0 && <span class="count" aria-label={`${count} 件`}>{count}</span>}</button>;
      })}
    </div>
  );
}

export const Section = ({ title, children, aside, id }: { title: string; children: ComponentChildren; aside?: ComponentChildren; id?: string }): JSX.Element => (
  <section class="section" id={id}><header><h2>{title}</h2>{aside}</header>{children}</section>
);

/** 长页面顶上的跳转。没出现在页面上的段落不列。 */
export function Jumps({ items }: { items: readonly (readonly [string, string])[] }): JSX.Element {
  const [shown, setShown] = useState('');
  useEffect(() => {
    const next = items.filter(([id]) => document.getElementById(id) !== null).map(([id]) => id).join();
    if (next !== shown) setShown(next);
  });
  const ids = shown.split(',');
  return (
    <nav class="jumps" aria-label="本页内容">
      {items.filter(([id]) => ids.includes(id)).map(([id, label]) => <Button key={id} tone="plain" onClick={() => document.getElementById(id)?.scrollIntoView()}>{label}</Button>)}
    </nav>
  );
}

/** 默认收起的长内容。展开与否记在本机偏好里；里面有现在能做的事时，数目写在标题上。 */
export function Fold({ id, title, ready = 0, children }: { id: string; title: string; ready?: number; children: ComponentChildren }): JSX.Element {
  const { prefs } = useStore();
  const open = prefs.open.includes(id);
  const toggle = (event: Event): void => {
    // 由自己改状态，不让浏览器先展开，免得两边对不上。
    event.preventDefault();
    savePrefs({ open: open ? prefs.open.filter((item) => item !== id) : [...prefs.open, id] });
  };
  return (
    <details class="fold" open={open}>
      <summary onClick={toggle}>{title}{ready > 0 && <span class="ready">可做 {ready} 项</span>}</summary>
      {open && <div>{children}</div>}
    </details>
  );
}

/** 规则说明收在小按钮里，要看时再展开。放在一块内容的标题旁。 */
export function Explain({ title, children }: { title: string; children: ComponentChildren }): JSX.Element {
  const [open, setOpen] = useState(false);
  const id = useId();
  return <>
    <button type="button" class="explain" aria-expanded={open} aria-controls={open ? id : undefined} aria-label={`${title}说明`} onClick={() => setOpen(!open)}>说明</button>
    {open && <div id={id} class="explanation">{children}</div>}
  </>;
}

export function Facts({ items }: { items: readonly (readonly [string, ComponentChildren])[] }): JSX.Element {
  return <dl class="facts">{items.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>;
}

export const Observer = (): JSX.Element => <p class="muted">你现在是旁观者，没有可以操控的角色。可以继续推进，看这个世界如何延续；也可以在存档页回到较早的恢复点。</p>;
