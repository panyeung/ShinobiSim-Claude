import type { JSX } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { NAV, PAGES, type Page, getState, set, useStore } from './store';
import { Button, Dialog } from './parts';

const compact = window.matchMedia('(max-width: 900px)');
export function useCompactRail(): boolean {
  const [small, update] = useState(compact.matches);
  useLayoutEffect(() => {
    const size = () => update(compact.matches);
    compact.addEventListener('change', size);
    return () => compact.removeEventListener('change', size);
  }, []);
  return small;
}

/** 手机把家族单独列出来，更多里直接选页。原来的大类、页签和记忆仍在。 */
export function Rail({ small, todo }: { small: boolean; todo: number }): JSX.Element {
  const { page, prefs } = useStore();
  const [more, open] = useState(false);
  const current = NAV.find(item => item.pages.includes(page))!;
  const others = NAV.filter(group => !group.pages.some(id => id === 'home' || id === 'skills' || id === 'map'));
  const tab = (name: string, active: boolean, go: () => void) => {
    const count = name === '近况' && todo > 0;
    return <button type="button" key={name} aria-current={active ? 'page' : undefined} aria-describedby={count ? 'todo' : undefined}
      aria-haspopup={name === '更多' ? 'dialog' : undefined} onClick={go}>
      {name}{count && <span class="count" aria-hidden="true">{todo}</span>}
    </button>;
  };
  const groupTab = (group: typeof current) => tab(group.name, current === group, () => set({ page: prefs.tabs[group.name] ?? group.pages[0] }));
  useLayoutEffect(() => { if (!small) open(false); }, [small]);
  return <>
    <nav class="rail" aria-label="页面">
      <span class="brand">忍者编年史</span>
      {todo > 0 && <span id="todo" class="hidden">有 {todo} 件事等你决定</span>}
      {small ? <>
        {groupTab(NAV[0])}
        {tab('角色', current.pages.includes('skills') && page !== 'family', () => set({ page: 'skills' }))}
        {tab('家族', page === 'family', () => set({ page: 'family', focus: 'tree' }))}
        {groupTab(NAV.find(item => item.pages.includes('map'))!)}
        {tab('更多', others.includes(current), () => open(true))}
      </> : NAV.map(groupTab)}
    </nav>
    {more && <Dialog title="更多页面" onClose={() => open(false)}>
      {others.map(group => <div class="more-group" key={group.name}>
        <h3>{group.name}</h3>
        {group.pages.map(id => <Button key={id} tone={page === id ? 'main' : undefined} onClick={() => { open(false); set({ page: id }); }}>{PAGES[id]}</Button>)}
      </div>)}
    </Dialog>}
  </>;
}

interface Place { y: number; index: number; label: string }
const controls = (main: HTMLElement) => [...main.querySelectorAll<HTMLElement>('button, summary, input, select, a')];
/** 只在本次会话保留位置。显式的待办、词汇和修行跳转优先。 */
export function usePagePosition(page: Page, context: string) {
  const main = useRef<HTMLElement>(null);
  const top = useRef<HTMLElement>(null);
  const saved = useRef(new Map<Page, Place>()).current;
  const last = useRef<Place>({ y: 0, index: -1, label: '' });
  useLayoutEffect(() => {
    const header = top.current!;
    const root = document.documentElement.style;
    const observer = new ResizeObserver(() => root.setProperty('--header-height', header.offsetHeight + 'px'));
    observer.observe(header);
    return () => { observer.disconnect(); root.removeProperty('--header-height'); };
  }, []);
  useLayoutEffect(() => { saved.clear(); }, [context]);
  // 子页可能先在布局阶段取走目标。保留本次渲染的目标，避免旧的位置覆盖这次跳转。
  const anchor = getState().focus;
  useLayoutEffect(() => {
    const back = anchor ? undefined : saved.get(page);
    const area = main.current!;
    const remember = () => { last.current.y = window.scrollY; };
    const track = (event: Event) => {
      const el = event.target as HTMLElement;
      last.current = { y: window.scrollY, index: controls(area).indexOf(el), label: el.textContent ?? '' };
    };
    last.current = back ?? { y: 0, index: -1, label: '' };
    // 首页和分组页已经按显式目标定位，此时不再抢回滚动位置。
    if (!anchor) window.scrollTo(0, last.current.y);
    if (back && back.index >= 0) {
      const all = controls(area);
      const el = all[back.index];
      if (el && el.textContent === back.label) el.focus({ preventScroll: true });
      else if (back.label) {
        // 初次提示消失或待办数量变化，原按钮的位置可能已经移动。
        const matches = all.filter(item => item.textContent === back.label);
        if (matches.length === 1) matches[0].focus();
      }
    }
    window.addEventListener('scroll', remember, { passive: true });
    area.addEventListener('focusin', track);
    return () => {
      area.removeEventListener('focusin', track);
      window.removeEventListener('scroll', remember);
      saved.set(page, last.current);
    };
  }, [page, context]);
  return { main, top };
}
