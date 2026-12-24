import { useEffect, useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { Button, cx, IconButton, type DataProps } from '../atoms';

export interface ZoomImageProps extends DataProps {
  src?: string;
  alt: string;
  /** What shows when there is no picture. */
  empty?: string;
  /** A ProgressBar over it. */
  busy?: ReactNode;
  className?: string;
}

const MOST = 8;

/**
 * A large picture: wheel zooms at the pointer, drag moves, double-click and 0 fit, + and - zoom.
 * The view is written to the element's style, so looking closer draws nothing.
 */
export function ZoomImage({ src, alt, empty, busy, className, ...rest }: ZoomImageProps) {
  const box = useRef<HTMLDivElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const view = useRef({ s: 1, x: 0, y: 0 });
  const paint = () => {
    const { s, x, y } = view.current;
    if (img.current) img.current.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
  };
  /** Zoom around a point, measured from the middle. */
  const zoom = (by: number, cx0 = 0, cy0 = 0) => {
    const v = view.current;
    const s = Math.min(MOST, Math.max(1, v.s * by));
    const k = s / v.s;
    view.current = s === 1 ? { s, x: 0, y: 0 } : { s, x: cx0 - (cx0 - v.x) * k, y: cy0 - (cy0 - v.y) * k };
    paint();
  };
  const fit = () => zoom(0);

  useEffect(() => {
    view.current = { s: 1, x: 0, y: 0 };
    paint();
    const el = box.current!;
    // not through React: the page must not scroll with it
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const b = el.getBoundingClientRect();
      zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX - b.left - b.width / 2, e.clientY - b.top - b.height / 2);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [src]);

  const drag = (e: PointerEvent) => {
    if (e.buttons !== 1 || view.current.s === 1) return;
    view.current.x += e.movementX;
    view.current.y += e.movementY;
    paint();
  };
  const keys = (e: KeyboardEvent) => {
    if (e.key === '+' || e.key === '=') zoom(1.25);
    else if (e.key === '-') zoom(0.8);
    else if (e.key === '0') fit();
  };

  return (
    <div className={cx('tw:flex tw:min-h-180 tw:flex-col', className ?? 'tw:flex-1')} {...rest}>
      <div
        ref={box}
        className="tw:relative tw:grid tw:min-h-0 tw:flex-1 tw:touch-none tw:place-items-center tw:overflow-hidden tw:rounded-md tw:bg-picture"
        tabIndex={0}
        role="group"
        aria-label={`${alt}. Scroll to zoom, drag to move.`}
        onPointerDown={(e) => e.currentTarget.setPointerCapture?.(e.pointerId)}
        onPointerMove={drag}
        onDoubleClick={() => (view.current.s > 1 ? fit() : zoom(2.5))}
        onKeyDown={keys}
      >
        {src ? (
          <img ref={img} className="tw:absolute tw:inset-0 tw:size-full tw:object-contain tw:select-none" src={src} alt={alt} draggable={false} />
        ) : (
          <span className="tw:p-20 tw:text-center tw:text-dim">{empty}</span>
        )}
        {busy}
      </div>
      {src && (
        <div className="tw:mt-6 tw:flex tw:items-center tw:gap-6">
          <small className="tw:text-xs tw:text-dim">Scroll to zoom, drag to move</small>
          <span className="tw:flex-1" />
          <IconButton icon="minus" label="Zoom out" onClick={() => zoom(0.8)} data-z="out" />
          <IconButton icon="plus" label="Zoom in" onClick={() => zoom(1.25)} data-z="in" />
          <Button small onClick={fit} data-z="fit">
            Fit
          </Button>
        </div>
      )}
    </div>
  );
}
