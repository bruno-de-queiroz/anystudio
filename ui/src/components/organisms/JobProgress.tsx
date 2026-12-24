import { useRef } from 'react';
import { useProgress } from '../../state/JobsProvider';
import { cx, type DataProps } from '../atoms';

export interface JobProgressProps extends DataProps {
  uid: string;
  says: string;
  /** Lies over the picture or player it is about. */
  over?: boolean;
}

/** The bar of a running job. A tick only sets --p on it, so nothing draws. */
export function JobProgress({ uid, says, over = true, ...rest }: JobProgressProps) {
  const ref = useRef<HTMLSpanElement>(null);
  useProgress(uid, ref);
  return (
    <span className={cx(over ? 'tw:absolute tw:inset-0 tw:z-1 tw:grid tw:place-items-center tw:bg-shade' : 'tw:flex tw:w-full tw:justify-center')} {...rest}>
      <span ref={ref} className="tw:group tw:block tw:w-[min(72%,340px)]">
        <span className="tw:mb-8 tw:flex tw:justify-between tw:gap-12 tw:text-sm">
          <span>{says}</span>
          <span className="tw:font-mono tw:text-xs tw:[counter-reset:p_calc(var(--p,0)*100)] tw:group-[.idle]:invisible tw:after:content-[counter(p)_'%']" />
        </span>
        <span role="progressbar" aria-label={says} className="tw:block tw:h-6 tw:overflow-hidden tw:rounded-full tw:bg-track">
          <span className="tw:block tw:h-full tw:w-[calc(var(--p,0)*100%)] tw:rounded-full tw:bg-acc tw:transition-[width] tw:duration-400 tw:ease-linear tw:group-[.idle]:w-[28%] tw:group-[.idle]:animate-idle" />
        </span>
      </span>
    </span>
  );
}
