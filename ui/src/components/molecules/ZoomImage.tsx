import { useCallback, useRef } from 'react';
import { Button, IconButton, type DataProps } from '../atoms';

export interface ZoomImageProps extends DataProps {
  src: string;
  alt?: string;
}

const MAX = 8;

/** A picture to look into: scroll to zoom, drag to move. Moving it draws nothing. */
export function ZoomImage({ src, alt = '', ...rest }: ZoomImageProps) {
  const img = useRef<HTMLImageElement>(null);
  const at = useRef({ z: 1, x: 0, y: 0 });
  const put = useCallback((z: number, x: number, y: number) => {
    const k = Math.min(MAX, Math.max(1, z));
    at.current = k === 1 ? { z: 1, x: 0, y: 0 } : { z: k, x, y };
    const v = at.current;
    if (img.current) img.current.style.transform = `translate(${v.x}px,${v.y}px) scale(${v.z})`;
  }, []);
  const zoom = (by: number) => put(at.current.z * by, at.current.x * by, at.current.y * by);
  return (
    <div className="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col tw:gap-8" {...rest}>
      <div
        className="tw:grid tw:min-h-0 tw:flex-1 tw:cursor-grab tw:touch-none tw:place-items-center tw:overflow-hidden tw:rounded-md tw:bg-picture"
        role="group"
        tabIndex={0}
        aria-label="Scroll to zoom, drag to move."
        onWheel={(e) => zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2)}
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={(e) => {
          if (e.buttons) put(at.current.z, at.current.x + e.movementX, at.current.y + e.movementY);
        }}
      >
        <img key={src} ref={img} src={src} alt={alt} draggable={false} className="tw:max-h-full tw:max-w-full" onLoad={() => put(1, 0, 0)} />
      </div>
      <div className="tw:flex tw:items-center tw:gap-8">
        <small className="tw:flex-1 tw:text-xs tw:text-dim">Scroll to zoom, drag to move</small>
        <IconButton icon="minus" label="Zoom out" onClick={() => zoom(1 / 1.4)} />
        <Button small onClick={() => put(1, 0, 0)}>Fit</Button>
        <IconButton icon="plus" label="Zoom in" onClick={() => zoom(1.4)} />
      </div>
    </div>
  );
}
