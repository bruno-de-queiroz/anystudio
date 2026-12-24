import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { cx, IconButton, type DataProps } from '../atoms';

export interface FloatingPanelProps extends DataProps {
  label: string;
  children: ReactNode;
}

interface Spot {
  right: number;
  top: number;
  small?: boolean;
}

const START: Spot = { right: 8, top: 8 };
const STEP = 16;
const HEADER = 40;
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [STEP, 0], ArrowRight: [-STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] };
const keyOf = (label: string) => `anystudio-panel-${label}`;

function kept(label: string): Spot {
  try {
    return { ...START, ...(JSON.parse(localStorage.getItem(keyOf(label)) ?? '{}') as Partial<Spot>) };
  } catch {
    return START;
  }
}

const within = (n: number, low: number, high: number) => Math.max(low, Math.min(Math.max(low, high), n));

/** Lies over its positioned parent and moves within the nearest [data-float-in]. */
export function FloatingPanel({ label, children, ...rest }: FloatingPanelProps) {
  const box = useRef<HTMLDivElement>(null);
  const [spot, setSpot] = useState(() => kept(label));
  const held = useRef<{ x: number; y: number; from: Spot } | null>(null);

  const inside = (s: Spot): Spot => {
    const parent = box.current?.offsetParent?.getBoundingClientRect();
    const area = box.current?.closest('[data-float-in]')?.getBoundingClientRect();
    if (!parent || !area?.width) return s;
    const right = within(s.right, parent.right - area.right, parent.right - area.left - box.current!.offsetWidth);
    const top = within(s.top, area.top - parent.top, area.bottom - parent.top - HEADER);
    return right === s.right && top === s.top ? s : { ...s, right, top };
  };
  const put = (next: Spot) => {
    const s = inside(next);
    setSpot(s);
    localStorage.setItem(keyOf(label), JSON.stringify(s));
  };

  useEffect(() => {
    const area = box.current?.closest('[data-float-in]');
    if (!area || typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(() => setSpot(() => inside(kept(label))));
    watch.observe(area);
    return () => watch.disconnect();
  }, [label]);

  const grab = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button || (e.target as Element).closest('button')) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    held.current = { x: e.clientX, y: e.clientY, from: spot };
  };
  const move = (e: PointerEvent) => {
    const h = held.current;
    if (h) put({ ...h.from, right: h.from.right - (e.clientX - h.x), top: h.from.top + (e.clientY - h.y) });
  };
  const drop = () => void (held.current = null);
  const keys = (e: KeyboardEvent) => {
    const by = ARROWS[e.key];
    if (!by || e.target !== e.currentTarget) return;
    e.preventDefault();
    put({ ...spot, right: spot.right + by[0], top: spot.top + by[1] });
  };

  return (
    <div
      ref={box}
      className={cx('tw:absolute tw:z-3 tw:rounded-lg tw:border tw:border-line tw:bg-bg tw:shadow-panel', spot.small ? 'tw:w-120' : 'tw:w-[min(252px,100%)]')}
      style={{ right: spot.right, top: spot.top }}
      role="group"
      aria-label={label}
      {...rest}
    >
      <div
        className="tw:flex tw:h-36 tw:cursor-grab tw:touch-none tw:items-center tw:rounded-lg tw:pr-4 tw:pl-12 tw:text-sm tw:text-dim tw:select-none tw:active:cursor-grabbing"
        tabIndex={0}
        role="group"
        aria-label={`Move ${label} with the arrow keys`}
        onPointerDown={grab}
        onPointerMove={move}
        onPointerUp={drop}
        onPointerCancel={drop}
        onKeyDown={keys}
        data-grip=""
      >
        <span className="tw:flex-1">{label}</span>
        <IconButton
          icon={spot.small ? 'plus' : 'minus'}
          label={spot.small ? 'Show the tools' : 'Minimize'}
          aria-expanded={!spot.small}
          onClick={() => put({ ...spot, small: !spot.small })}
          className="tw:p-5!"
          data-a="panelMin"
        />
      </div>
      {!spot.small && <div className="tw:grid tw:max-h-[max(180px,calc(100cqh_-_110px))] tw:grid-cols-[minmax(0,1fr)] tw:gap-14 tw:overflow-auto tw:p-12 tw:pt-2">{children}</div>}
    </div>
  );
}
