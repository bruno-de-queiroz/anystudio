import { memo, useRef } from 'react';
import { cx } from '../../components';
import { saysJob, useFilm, useFrameJob, useProgress, type Job } from '../../state';
import { clipStart, statusOf } from './status';

const DOT = "tw:min-w-0 tw:truncate tw:before:mr-6 tw:before:inline-block tw:before:size-8 tw:before:rounded-full tw:before:border-[1.5px] tw:before:content-['']";
const TONES: Record<string, string> = { ok: 'tw:before:border-ok tw:before:bg-ok', old: 'tw:before:border-old tw:before:bg-old' };

function Busy({ job }: { job: Job }) {
  const ref = useRef<HTMLSpanElement>(null);
  useProgress(job.uid, ref);
  return (
    <span ref={ref} className={cx(DOT, TONES.old, 'tw:relative tw:pb-3 tw:after:absolute tw:after:bottom-0 tw:after:left-0 tw:after:h-2 tw:after:w-[calc(var(--p,0)*100%)] tw:after:bg-acc')}>
      {saysJob(job)}
    </span>
  );
}

export const FrameStatus = memo(function FrameStatus({ id }: { id: number }) {
  const [tone, word] = useFilm((s) => statusOf(s.project, id)).split('|') as [string, string];
  // a clip of several frames is made as one, and shows on all of them
  const start = useFilm((s) => clipStart(s.project, id));
  const job = useFrameJob(id, undefined, start);
  if (job) return <Busy job={job} />;
  return (
    <span className={cx(DOT, 'tw:before:border-dim', TONES[tone])} data-status={tone}>
      {word}
    </span>
  );
});
