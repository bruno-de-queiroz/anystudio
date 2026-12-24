import { JobProgress } from '../../components';
import type { Id } from '../../model';
import { saysJob, useJobs, type Job, type NewView } from '../../state';

export function makes(j: Job, asset?: Id, state?: Id): boolean {
  const put = j.put as NewView | undefined;
  return j.kind === 'sheet' && (!asset || put?.asset === asset) && (!state || put?.state === state);
}

export function Making({ says, asset }: { says: string; asset?: Id }) {
  const job = useJobs((jobs) => jobs.find((j) => makes(j, asset)));
  return <JobProgress uid={job?.uid} says={job ? saysJob(job) : `${says}, waiting`} />;
}
