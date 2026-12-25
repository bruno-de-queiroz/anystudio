import { useRef } from 'react';
import { useProgress } from '../../state/JobsProvider';
import { ProgressBar, type DataProps } from '../atoms';

export interface JobProgressProps extends DataProps {
  uid?: string;
  says: string;
  over?: boolean;
  small?: boolean;
}

export function JobProgress({ uid, ...rest }: JobProgressProps) {
  const ref = useRef<HTMLSpanElement>(null);
  useProgress(uid, ref);
  return <ProgressBar ref={ref} painted progress={0} {...rest} />;
}
