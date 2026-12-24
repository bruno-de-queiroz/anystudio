/** The progress bar of the picture that is being made. */
import { useRef } from 'react';
import { ProgressBar } from '../../components';
import { saysJob, useJobs, useProgress } from '../../state';

export function Making({ says }: { says: string }) {
  const job = useJobs((jobs) => jobs.find((j) => j.kind === 'sheet'));
  const ref = useRef<HTMLSpanElement>(null);
  useProgress(job?.uid, ref);
  return <ProgressBar ref={ref} painted says={job ? saysJob(job) : `${says}, waiting`} progress={0} />;
}
