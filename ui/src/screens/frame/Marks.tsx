import { memo } from 'react';
import type { Mark } from './data';
import { INK, path } from './ink';

/** The lines of a drawing over its picture. */
export const Marks = memo(function Marks({ marks, on, aspect }: { marks: Mark[]; on?: string; aspect: number }) {
  const h = Math.sqrt(14400 / aspect);
  const w = h * aspect;
  const line = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  return (
    <svg className="tw:absolute tw:inset-0 tw:size-full" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
      {marks.flatMap((m) =>
        m.s.map((q, i) => {
          const d = path(q.map(([x, y]) => [+(x * w).toFixed(1), +(y * h).toFixed(1)]));
          return (
            <g key={`${m.id}:${i}`} data-mark={m.id}>
              {m.id === on && <path d={d} {...line} stroke="#fff" strokeOpacity=".45" strokeWidth="4.4" />}
              <path d={d} {...line} stroke={INK[m.c]} strokeWidth="1.5" />
            </g>
          );
        }),
      )}
    </svg>
  );
});
