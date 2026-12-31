import type { JSX, TargetedPointerEvent } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Button } from '../parts';
import { CARD, type familyLayout, type Link, type TreeNode } from '../family-tree';

interface Point { x: number; y: number }
const scale = (value: number): number => Math.max(0.45, Math.min(1.6, value));
const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);
const middle = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

// 各人单独连到子女。只有在册的伴侣才画横双线。
function path(a: TreeNode, b: TreeNode, kind: Link['kind'], joint: boolean): string {
  if (kind === 'partner') return `M${a.x} -3h${b.x - a.x}M${a.x} 3h${b.x - a.x}`;
  if (a.y === b.y) return `M${a.x} 0v-64H${b.x}V0`;
  const dy = b.y - a.y;
  const offset = kind === 'guardian' ? 26 : 0;
  if (joint) {
    const mid = dy / 2;
    return `M${a.x} 0V${mid - 20}C${a.x} ${mid + 10} ${b.x} ${mid - 10} ${b.x} ${mid + 20}V${dy}`;
  }
  const y = dy / 2;
  return `M${a.x + offset} 0C${a.x + offset} ${y * 1.8} ${b.x + offset} ${y * 0.2} ${b.x + offset} ${dy}`;
}

export function TreeCanvas({ layout, chosen, select, home, card, fold, folded, blood }: {
  layout: ReturnType<typeof familyLayout>;
  chosen: number;
  select: (id: number) => void;
  home: () => void;
  card: (node: TreeNode) => JSX.Element;
  fold?: () => void;
  folded: boolean;
  blood: boolean;
}): JSX.Element {
  const { positions, strands } = layout;
  const nodes = [...positions.values()];
  const panel = useRef<HTMLDivElement>(null);
  const selected = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);
  const points = useRef(new Map<number, Point>()).current;
  const dragged = useRef(false);
  const [camera, move] = useState({ x: 0, y: 0, zoom: 1 });
  const [narrow, setNarrow] = useState(false);
  const center = (): void => {
    const first = positions.get(chosen)!;
    const top = Math.min(...nodes.map((node) => node.y)) - CARD.height / 2;
    const bottom = Math.max(...nodes.map((node) => node.y)) + CARD.height / 2;
    const room = (panel.current!.clientHeight - CARD.height) / 2 - 20;
    const shift = Math.max(-room, Math.min(room, -(top + bottom) / 2));
    const width = panel.current!.clientWidth;
    move(({ zoom }) => {
      const margin = Math.max(0, width / 2 - CARD.width * zoom / 2 - 12);
      const x = -first.x * zoom;
      return { x: x - Math.max(-margin, Math.min(margin, x)), y: shift * Math.min(1, zoom), zoom };
    });
  };
  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => {
      setNarrow((panel.current?.clientWidth ?? 0) < CARD.step * 2);
    });
    observer.observe(panel.current!);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    if (narrow) move((camera) => ({ ...camera, zoom: 0.92 }));
  }, [narrow]);
  useLayoutEffect(() => {
    center();
    if (refocus.current) selected.current?.focus({ preventScroll: true });
    refocus.current = false;
  }, [layout, narrow]);
  const zoomBy = (amount: number): void => move(({ x, y, zoom }) => {
    const next = scale(zoom + amount);
    return { x: x * next / zoom, y: y * next / zoom, zoom: next };
  });
  const press = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const here = positions.get(chosen)!;
    const dx = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    const dy = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (dx || dy) {
      if (event.shiftKey) move(({ x, y, zoom }) => ({ x: x - dx * 72, y: y - dy * 72, zoom }));
      else {
        const next = nodes.filter((node) => dx ? node.y === here.y && dx * (node.x - here.x) > 0 : node.generation === dy)
          .sort((a, b) => Math.abs(a.x - here.x) - Math.abs(b.x - here.x))[0];
        if (next) { refocus.current = true; select(next.id); }
      }
    } else if (event.key === '+' || event.key === '=') zoomBy(0.15);
    else if (event.key === '-') zoomBy(-0.15);
    else if (event.key === 'Home') { refocus.current = true; home(); center(); }
    else if (event.key === '0') center();
    else return;
    event.preventDefault();
  };
  const down = (event: TargetedPointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return;
    if (points.size === 0) dragged.current = false;
    else dragged.current = true;
    points.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const target = (event.target as Element).closest('button') ?? event.currentTarget;
    target.setPointerCapture(event.pointerId);
  };
  const pan = (event: TargetedPointerEvent<HTMLDivElement>): void => {
    const last = points.get(event.pointerId);
    if (!last) return;
    const now = { x: event.clientX, y: event.clientY };
    if (!dragged.current && distance(last, now) < 5) return;
    dragged.current = true;
    points.set(event.pointerId, now);
    const other = [...points.values()].find((point) => point !== now);
    const rect = event.currentTarget.getBoundingClientRect();
    const before = other ? middle(last, other) : last;
    const after = other ? middle(now, other) : now;
    move(({ x, y, zoom }) => {
      const next = other ? scale(zoom * distance(now, other) / Math.max(1, distance(last, other))) : zoom;
      // 双指中心下的人保持在指间。
      const dx = before.x - rect.left - rect.width / 2 - x;
      const dy = before.y - rect.top - rect.height / 2 - y;
      return { x: x + after.x - before.x + dx * (1 - next / zoom), y: y + after.y - before.y + dy * (1 - next / zoom), zoom: next };
    });
  };
  const up = (event: PointerEvent): void => { points.delete(event.pointerId); };
  return <div class="tree-map">
    <div class="tree-viewport" ref={panel} role="group" aria-label="族谱画布" aria-describedby="tree-keys"
      onPointerDown={down} onPointerMove={pan} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} onKeyDown={press}>
      <div class="tree-plane" style={{ transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.zoom})` }}>
        <svg width="1" height="1" aria-hidden="true">
          {strands.map(({ from, to, kind, joint }) => {
            const a = positions.get(from)!;
            const b = positions.get(to)!;
            return <path key={`${kind}-${from}-${to}`} class={kind} transform={`translate(0,${a.y})`} d={path(joint !== null ? { ...a, x: joint } : a, b, kind, joint !== null)} />;
          })}
        </svg>
        {nodes.map((node) => <button type="button" class="tree-node" key={node.id}
          aria-pressed={node.id === chosen} tabIndex={node.id === chosen ? 0 : -1} ref={node.id === chosen ? selected : undefined}
          style={{ left: `${node.x - CARD.width / 2}px`, top: `${node.y - CARD.height / 2}px`, width: `${CARD.width}px`, height: `${CARD.height}px` }}
          onClick={(event) => {
            if (event.detail > 0 && dragged.current) return;
            if (node.id === chosen) center();
            else { refocus.current = true; select(node.id); }
          }}>{card(node)}</button>)}
      </div>
    </div>
    <div class="tree-tools">
      <Button label="缩小族谱" disabled={camera.zoom <= 0.45} onClick={() => zoomBy(-0.15)}>缩小</Button>
      <output aria-label="族谱比例">{Math.round(camera.zoom * 100)}%</output>
      <Button label="放大族谱" disabled={camera.zoom >= 1.6} onClick={() => zoomBy(0.15)}>放大</Button>
      <Button onClick={center}>居中</Button>
      {fold && <button type="button" class="button" aria-expanded={!folded} onClick={fold}>{folded ? '展开后代' : '折叠后代'}</button>}
    </div>
    <div class="tree-key">
      <span>亲子</span>{!blood && <><span>监护</span><span>伴侣</span></>}
      <small>图中 {nodes.length} 人</small>
    </div>
  </div>;
}
