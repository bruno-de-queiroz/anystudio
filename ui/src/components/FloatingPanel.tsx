import type { ReactNode } from 'react';

/** The controls that float over the empty side of a camera view; below it on a narrow window. */
export function FloatingPanel({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="knobs" role="group" aria-label={label}>
      {children}
    </div>
  );
}
