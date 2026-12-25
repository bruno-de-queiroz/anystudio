import { Progress, ProgressIndicator, ProgressTrack } from '@ui-sdk/react/progress';
import type { Ref } from 'react';
import { cx } from './cx';
import type { DataProps } from './data';

export interface ProgressBarProps extends DataProps {
  says: string;
  progress: number;
  over?: boolean;
  small?: boolean; // over a thumbnail: the bar without its words
  painted?: boolean;
  ref?: Ref<HTMLSpanElement>;
}

export function ProgressBar({ says, progress, over = true, small, painted, ref, ...rest }: ProgressBarProps) {
  const percent = Math.round(progress * 100);
  return (
    <span ref={ref} className={cx(small ? 'tw:pointer-events-none tw:absolute tw:inset-x-0 tw:top-0 tw:z-1 tw:grid tw:aspect-16/10 tw:place-items-center tw:rounded-md tw:bg-shade' : over ? 'tw:absolute tw:inset-0 tw:z-1 tw:grid tw:place-items-center tw:bg-shade' : 'tw:flex tw:w-full tw:justify-center', painted && 'tw:group/painted idle')} {...rest}>
      <Progress value={progress ? percent : null} aria-label={says} className="tw:block tw:w-[min(72%,340px)]">
        <span className={cx('tw:mb-8 tw:flex tw:justify-between tw:gap-12 tw:text-sm', small && 'tw:hidden')}>
          <span>{says}</span>
          {painted ? (
            <span className="tw:font-mono tw:text-xs tw:[counter-reset:p_calc(var(--p,0)*100)] tw:group-[.idle]/painted:invisible tw:after:content-[counter(p)_'%']" />
          ) : (
            <span className="tw:font-mono tw:text-xs">{progress ? `${percent}%` : ''}</span>
          )}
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
