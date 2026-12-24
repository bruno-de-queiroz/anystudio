import { Progress, ProgressIndicator, ProgressTrack } from '@ui-sdk/react/progress';
import type { Ref } from 'react';
import { cx } from './cx';
import type { DataProps } from './data';

export interface ProgressBarProps extends DataProps {
  says: string;
  /** 0 to 1; 0 means it has not started. */
  progress: number;
  /** Lies over the picture or player it is about; else it stands in the row. */
  over?: boolean;
  /** With ref, for useProgress: the bar follows --p without a draw, and progress is not used. */
  painted?: boolean;
  ref?: Ref<HTMLSpanElement>;
}

export function ProgressBar({ says, progress, over = true, painted, ref, ...rest }: ProgressBarProps) {
  const percent = Math.round(progress * 100);
  return (
    <span ref={ref} className={cx(over ? 'tw:absolute tw:inset-0 tw:grid tw:place-items-center tw:bg-shade' : 'tw:flex tw:w-full tw:justify-center', painted && 'tw:group/painted idle')} {...rest}>
      <Progress value={progress ? percent : null} aria-label={says} className="tw:block tw:w-[min(72%,340px)]">
        <span className="tw:mb-8 tw:flex tw:justify-between tw:gap-12 tw:text-sm">
          <span>{says}</span>
          <span className="tw:font-mono tw:text-xs">{progress ? `${percent}%` : ''}</span>
        </span>
        <ProgressTrack className="tw:block tw:h-6 tw:overflow-hidden tw:rounded-full tw:bg-track">
          <ProgressIndicator
            className={cx(
              'tw:block tw:h-full tw:rounded-full tw:bg-acc',
              painted
                ? 'tw:w-[calc(var(--p,0)*100%)] tw:transition-[width] tw:duration-400 tw:ease-linear tw:group-[.idle]/painted:w-[28%] tw:group-[.idle]/painted:animate-idle'
                : progress
                  ? 'tw:transition-[width] tw:duration-400 tw:ease-linear'
                  : 'tw:w-[28%] tw:animate-idle tw:motion-reduce:w-full tw:motion-reduce:animate-none tw:motion-reduce:opacity-35',
            )}
          />
        </ProgressTrack>
      </Progress>
    </span>
  );
}
