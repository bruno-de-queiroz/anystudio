import type { PointerEvent } from 'react';
import { Button } from '../../components';
import { frameStarts, type Frame } from '../../lib/flow';
import { useGo } from '../../routes';

export interface StripFrame extends Frame {
  number: number;
  img?: string;
  played: number;
}

export function Strip({ frames, onShare }: { frames: StripFrame[]; onShare: (e: PointerEvent, i: number) => void }) {
  const go = useGo();
  const total = frames.reduce((a, f) => a + f.dur, 0) || 1;
  const starts = frameStarts(frames);
  return (
    <div className="tw:relative tw:mt-4 tw:flex tw:flex-none" data-frames="">
      {frames.map((f) => (
        <Button
          key={f.id}
          variant="bare"
          className="tw:relative tw:h-90 tw:min-w-0 tw:overflow-hidden tw:rounded-none! tw:border-r-2! tw:border-r-bg! tw:bg-field! tw:p-0!"
          style={{ width: `${(f.dur / total) * 100}%` }}
          aria-label={`Frame ${f.number}, ${f.dur} seconds`}
          title={`Frame ${f.number}`}
          onClick={() => go.frame(f.id)}
          data-pk="frame"
          data-id={f.id}
        >
          {f.img && <img className="tw:size-full tw:object-cover" src={f.img} alt="" draggable={false} />}
          <span className="tw:absolute tw:bottom-0 tw:left-0 tw:bg-[#000b] tw:px-6 tw:py-2 tw:font-mono tw:text-xs tw:whitespace-nowrap">
            <b>{f.number}</b> {f.dur} s{f.played !== Math.round(f.dur * 10) / 10 && ` → ${f.played} s`}
          </span>
        </Button>
      ))}
      {frames.slice(1).map((f, i) => (
        <i
          key={f.id}
          data-b={i}
          className="tw:absolute tw:inset-y-0 tw:-ml-6 tw:w-10 tw:cursor-ew-resize tw:touch-none"
          style={{ left: `${starts[i + 1]! * 100}%` }}
          title="Drag to share the time between these frames"
          onPointerDown={(e) => onShare(e, i)}
        />
      ))}
    </div>
  );
}
