import { memo, useContext, useRef, useState } from 'react';
import { Button } from '../components';
import { useFilm, useFilmActions, useFilmStore, useJobActions, useOverlayActions } from '../state';
import { RunnerContext } from './runner';

/** Run or Stop, and the line that says what there is to do. */
export const RunButton = memo(() => {
  const runner = useContext(RunnerContext);
  const plan = useFilm((s) => runner.plan(s.project));
  const film = useFilmActions();
  const store = useFilmStore();
  const jobs = useJobActions();
  const { fail } = useOverlayActions();
  const [running, setRunning] = useState<string>();
  const current = useRef<{ stopped: boolean }>(null);

  async function run() {
    const mine = (current.current = { stopped: false });
    const id = store.get().id!;
    const stopped = () => mine.stopped || store.get().id !== id;
    setRunning('');
    try {
      const says = (text: string) => void (current.current === mine && setRunning(text));
      await runner.run({ id, film, jobs, project: () => store.get().project, stopped, says });
    } catch (e) {
      fail(e);
    }
    if (current.current === mine) setRunning(undefined);
  }

  function stop() {
    if (current.current) current.current.stopped = true;
    current.current = null;
    setRunning(undefined);
    jobs.stopAll().catch(fail);
  }

  const busy = running !== undefined;
  return (
    <>
      <span className="tw:text-sm tw:text-dim" role="status" data-will="">
        {busy ? running : plan.says}
      </span>
      {busy ? (
        <Button onClick={stop} data-a="stop">
          Stop
        </Button>
      ) : (
        <Button variant="go" disabled={!plan.ready} onClick={run} data-a="run">
          {plan.label}
        </Button>
      )}
    </>
  );
});
