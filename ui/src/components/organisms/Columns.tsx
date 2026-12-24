import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { cx, type DataProps } from '../atoms';

export interface ColumnsProps extends DataProps {
  main: ReactNode;
  middle: ReactNode;
  side: ReactNode;
}

type Shares = [number, number, number];

const KEPT = 'anystudio-columns';
const USUAL: Shares = [2, 0.95, 1];
const LEAST = 200;
const STEP = 24;

const COLUMN = 'tw:row-start-1 tw:min-w-0 tw:overflow-auto tw:px-16 tw:py-14 tw:max-[900px]:overflow-visible';
const LATER = 'tw:border-l tw:border-line';
const DIVIDER =
  "tw:relative tw:z-1 tw:row-start-1 tw:-ml-5 tw:w-11 tw:cursor-col-resize tw:touch-none tw:justify-self-start tw:outline-none tw:max-[900px]:hidden tw:before:absolute tw:before:inset-y-0 tw:before:left-4 tw:before:w-3 tw:before:content-[''] tw:hover:before:bg-edge tw:focus-visible:before:bg-acc tw:active:before:bg-acc";

function kept(): Shares {
  try {
    const got: unknown = JSON.parse(localStorage.getItem(KEPT) ?? 'null');
    if (Array.isArray(got) && got.length === 3 && got.every((x) => x > 0)) return got as Shares;
  } catch {
    return USUAL;
  }
  return USUAL;
}

const template = (shares: Shares) => shares.map((x) => `minmax(0,${x}fr)`).join(' ');

/** Moves the divider after column `at` by some pixels. Only its two neighbours change. */
export function moved(widths: Shares, at: 0 | 1, by: number): Shares {
  const out: Shares = [...widths];
  const both = widths[at] + widths[at + 1]!;
  const least = Math.min(LEAST, both / 2);
  out[at] = Math.max(least, Math.min(both - least, widths[at] + by));
  out[at + 1] = both - out[at];
  return out;
}

export function Columns({ main, middle, side, ...rest }: ColumnsProps) {
  const grid = useRef<HTMLDivElement>(null);
  const [start] = useState(() => ({ gridTemplateColumns: template(kept()) }));

  const widths = () => [...grid.current!.children].slice(0, 3).map((c) => c.getBoundingClientRect().width) as Shares;
  const show = (shares: Shares) => void (grid.current!.style.gridTemplateColumns = template(shares));
  const keep = (shares: Shares) => {
    show(shares);
    localStorage.setItem(KEPT, JSON.stringify(shares));
  };

  function drag(e: PointerEvent<HTMLDivElement>, at: 0 | 1) {
    const handle = e.currentTarget;
    const from = e.clientX;
    const before = widths();
    let now = before;
    handle.setPointerCapture(e.pointerId);
    const move = (to: globalThis.PointerEvent) => show((now = moved(before, at, to.clientX - from)));
    handle.addEventListener('pointermove', move);
    handle.addEventListener(
      'lostpointercapture',
      () => {
        handle.removeEventListener('pointermove', move);
        if (now !== before) keep(now);
      },
      { once: true },
    );
  }

  function press(e: KeyboardEvent, at: 0 | 1) {
    const by = { ArrowLeft: -STEP, ArrowRight: STEP }[e.key];
    if (!by) return;
    e.preventDefault();
    keep(moved(widths(), at, by));
  }

  const divider = (at: 0 | 1, label: string) => (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      title="Drag to resize, double-click for the usual size"
      tabIndex={0}
      className={cx(DIVIDER, at ? 'tw:col-start-3' : 'tw:col-start-2')}
      onPointerDown={(e) => drag(e, at)}
      onKeyDown={(e) => press(e, at)}
      onDoubleClick={() => keep(USUAL)}
      data-divider={at}
    />
  );

  return (
    <div
      ref={grid}
      style={start}
      className="tw:grid tw:h-full tw:min-h-0 tw:grid-rows-[minmax(0,1fr)] tw:max-[900px]:block tw:max-[900px]:overflow-auto"
      {...rest}
    >
      <div className={cx(COLUMN, 'tw:col-start-1 tw:flex tw:flex-col tw:min-[901px]:[container-type:size]')}>{main}</div>
      <div className={cx(COLUMN, LATER, 'tw:col-start-2')}>{middle}</div>
      <div className={cx(COLUMN, LATER, 'tw:col-start-3')}>{side}</div>
      {divider(0, 'Resize the first and second column')}
      {divider(1, 'Resize the second and third column')}
    </div>
  );
}
