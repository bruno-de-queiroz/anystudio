import { memo } from 'react';
import { Button } from '../components';
import { useMake } from '../make';
import { useRun } from '../make/MakeRoot';

/** Run or Stop, and the line that says what there is to do. */
export const RunButton = memo(() => {
  const make = useMake();
  const { label, says, ready, running } = useRun();
  const busy = running !== undefined;
  return (
    <>
      <span className="tw:text-sm tw:text-dim" role="status" data-will="">
        {busy ? running : says}
      </span>
      {busy ? (
        <Button onClick={() => void make.stop()} data-a="stop">
          Stop
        </Button>
      ) : (
        <Button variant="go" disabled={!ready} onClick={() => void make.run()} data-a="run">
          {label}
        </Button>
      )}
    </>
  );
});
