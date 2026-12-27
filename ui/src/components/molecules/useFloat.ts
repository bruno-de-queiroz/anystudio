import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';

interface Spot {
  right?: number;
  top?: number;
  small?: boolean;
}

const STEP = 16;
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [STEP, 0], ArrowRight: [-STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] };
const keyOf = (name: string) => `anystudio-panel-${name}`;

function kept(name: string): Spot {
  try {
    return JSON.parse(localStorage.getItem(keyOf(name)) ?? '{}') as Spot;
  } catch {
    return {};
  }
}

const within = (n: number, low: number, high: number) => Math.max(low, Math.min(Math.max(low, high), n));

/** Lets something lie anywhere within the nearest [data-float-in]. It stays where its styles put it until it is moved. */
export function useFloat<T extends HTMLElement>(name: string, seen?: number) {
  const box: RefObject<T | null> = useRef<T>(null);
  const [spot, setSpot] = useState(() => kept(name));
  const held = useRef<{ x: number; y: number; right: number; top: number } | null>(null);

  const rects = () => {
    const [el, parent, area] = [box.current, box.current?.offsetParent, box.current?.closest('[data-float-in]')];
    return el && parent && area?.clientWidth ? [el, parent, area].map((x) => x.getBoundingClientRect()) : undefined;
  };
  const inside = (s: Spot): Spot => {
    const all = rects();
    if (!all || s.right === undefined || s.top === undefined) return s;
    const [me, parent, area] = all as [DOMRect, DOMRect, DOMRect];
    const right = within(s.right, parent.right - area.right, parent.right - area.left - me.width);
    const top = within(s.top, area.top - parent.top, area.bottom - parent.top - (seen ?? me.height));
    return { ...s, right, top };
  };
  const put = (next: Spot) => {
    const s = inside({ ...spot, ...next });
    setSpot(s);
    localStorage.setItem(keyOf(name), JSON.stringify(s));
  };
  const now = () => {
    const [me, parent] = rects() ?? [];
    return me && parent ? { right: parent.right - me.right, top: me.top - parent.top } : undefined;
  };

  useEffect(() => {
    const area = box.current?.closest('[data-float-in]');
    if (!area || typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(() => setSpot(inside(kept(name))));
    watch.observe(area);
    watch.observe(box.current!);
    return () => watch.disconnect();
    // the size is read when it changes, not when the panel moves
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [name]);

  const drop = () => void (held.current = null);
  const grip = {
    tabIndex: 0,
    onPointerDown: (e: PointerEvent) => {
      const at = now();
      if (e.button || !at || (e.target as Element).closest('button')) return;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      held.current = { x: e.clientX, y: e.clientY, ...at };
    },
    onPointerMove: (e: PointerEvent) => {
      const h = held.current;
      if (h) put({ right: h.right - (e.clientX - h.x), top: h.top + (e.clientY - h.y) });
    },
    onPointerUp: drop,
    onPointerCancel: drop,
    onKeyDown: (e: KeyboardEvent) => {
      const by = ARROWS[e.key];
      const at = now();
      if (!by || !at || e.target !== e.currentTarget) return;
      e.preventDefault();
      put({ right: at.right + by[0], top: at.top + by[1] });
    },
  };
  const style = spot.right === undefined ? undefined : { left: 'auto', bottom: 'auto', right: spot.right, top: spot.top };
  return { box, style, grip, small: !!spot.small, setSmall: (small: boolean) => put({ small }) };
}
