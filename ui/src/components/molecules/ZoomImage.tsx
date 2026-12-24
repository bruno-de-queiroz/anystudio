import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { Button, cx, IconButton, type DataProps } from '../atoms';

export interface ZoomImageProps extends DataProps {
  src?: string;
  alt: string;
  empty?: string;
  busy?: ReactNode;
  className?: string;
}

const MOST = 8;

export function ZoomImage({ src, alt, empty, busy, className, ...rest }: ZoomImageProps) {
  const box = useRef<HTMLDivElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const [ratio, setRatio] = useState<number>();
  const view = useRef({ s: 1, x: 0, y: 0 });
  const paint = () => {
    const { s, x, y } = view.current;
    if (img.current) img.current.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
  };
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
    <div className={cx('tw:relative tw:min-h-180 tw:[container-type:size]', className ?? 'tw:flex-1')} {...rest}>
      <div
        ref={box}
        className="tw:absolute tw:inset-0 tw:grid tw:touch-none tw:place-items-center tw:overflow-hidden tw:rounded-md tw:bg-picture"
        tabIndex={0}
        role="group"
        aria-label={`${alt}. Scroll to zoom, drag to move.`}
        onPointerDown={(e) => e.currentTarget.setPointerCapture?.(e.pointerId)}
        onPointerMove={drag}
        onDoubleClick={() => (view.current.s > 1 ? fit() : zoom(2.5))}
        onKeyDown={keys}
      >
        {src ? (
          <img
            ref={img}
            className="tw:absolute tw:inset-0 tw:size-full tw:object-contain tw:select-none"
            src={src}
            alt={alt}
            draggable={false}
            onLoad={(e) => setRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight || undefined)}
          />
        ) : (
          <span className="tw:p-20 tw:text-center tw:text-dim">{empty}</span>
        )}
        {busy}
      </div>
      {src && !busy && (
        <div className="tw:pointer-events-none tw:absolute tw:inset-0 tw:m-auto tw:flex tw:items-end tw:justify-end tw:gap-6 tw:p-8" style={ratio ? { width: `min(100cqw, 100cqh * ${ratio})`, height: `min(100cqh, 100cqw / ${ratio})` } : undefined}>
          <IconButton icon="minus" look="over" className="tw:pointer-events-auto" label="Zoom out" onClick={() => zoom(0.8)} data-z="out" />
          <IconButton icon="plus" look="over" className="tw:pointer-events-auto" label="Zoom in" onClick={() => zoom(1.25)} data-z="in" />
          <Button variant="over" className="tw:pointer-events-auto tw:text-sm tw:leading-[18px]!" title="Show the whole picture" onClick={fit} data-z="fit">
            Fit
          </Button>
        </div>
      )}
    </div>
  );
}
