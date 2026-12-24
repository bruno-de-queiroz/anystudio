import { JobProgress } from '../../components';
import { saysJob, useJobs } from '../../state';

export function Making({ says }: { says: string }) {
  const job = useJobs((jobs) => jobs.find((j) => j.kind === 'sheet'));
  return <JobProgress uid={job?.uid} says={job ? saysJob(job) : `${says}, waiting`} />;
}
