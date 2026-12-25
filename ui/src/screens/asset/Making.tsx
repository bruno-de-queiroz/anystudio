import { JobProgress } from '../../components';
import type { Id } from '../../model';
import { makes, saysJob, useJobs } from '../../state';

export function Making({ says, asset }: { says: string; asset?: Id }) {
  const job = useJobs((jobs) => jobs.find((j) => makes(j, asset)));
  return <JobProgress uid={job?.uid} says={job ? saysJob(job) : `${says}, waiting`} />;
}
