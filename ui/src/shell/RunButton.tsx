import { memo } from 'react';
import { Button } from '../components';
import { useMake } from '../make';
import { useRun } from '../make/MakeRoot';

export const Will = memo(() => {
  const { says, running } = useRun();
  return (
    <span className="tw:text-sm tw:text-dim" role="status" data-will="">
      {running ?? says}
    </span>
  );
});

export const RunButton = memo(() => {
  const make = useMake();
  const { label, ready, running } = useRun();
  return running !== undefined ? (
    <Button onClick={() => void make.stop()} data-a="stop">
      Stop
    </Button>
  ) : (
    <Button variant="go" disabled={!ready} onClick={() => void make.run()} data-a="run">
      {label}
    </Button>
  );
});
