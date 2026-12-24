import type { CSSProperties } from 'react';

/** The bar over a picture or a player. progress is 0 to 1; 0 means it has not started. */
export function ProgressBar({ says, progress }: { says: string; progress: number }) {
  const percent = Math.round(progress * 100);
  return (
    <span className="busy">
      <span className={progress ? 'pw' : 'pw idle'} style={{ '--p': progress } as CSSProperties}>
        <span className="pt">
          <span>{says}</span>
          <span className="num">{progress ? `${percent}%` : ''}</span>
        </span>
        <span
          className="pb"
          role="progressbar"
          aria-label={says}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress ? percent : undefined}
        >
          <i />
        </span>
      </span>
    </span>
  );
}
