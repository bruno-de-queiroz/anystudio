/* The picture that would end this frame and start the next: yours to accept, make again, or drop. */
import { useState } from 'react';
import { Button, CheckField, JobProgress, PictureStage, Thumb } from '../../components';
import { saysJob, useFileSrc, useFilm, useFilmActions, useJobActions, useJobs, useOverlayActions } from '../../state';
import { useEditFrame, useF } from './data';
import { useMore } from './more';

export function NextPanel({ id }: { id: number }) {
  const src = useFileSrc();
  const x = useF(id, (f) => f.next);
  const end = useF(id, (f) => f.end);
  const characters = useFilm((s) => s.project.assets.some((a) => a.t === 'Character'));
  const n = useFilm((s) => s.project.frames.findIndex((f) => f.id === id) + 1);
  const job = useJobs((jobs) => jobs.find((j) => j.kind === 'last' && j.f === id));
  const { stop } = useJobActions();
  const more = useMore();
  const edit = useEditFrame(id);
  const film = useFilmActions();
  const { fail, toast } = useOverlayActions();
  const [running, setRunning] = useState(false);
  if (!x) return null;
  const all = [{ i: x.raw, label: 'From the clip' }, ...x.L.map((t, k) => ({ i: t.i, label: `Try ${k + 1}` }))];
  const on = all.find((t) => t.i === x.i) ?? all[0]!;
  const run = (what: (frame: number) => Promise<void>) => {
    setRunning(true);
    what(id).catch(fail).finally(() => setRunning(false));
  };

  return (
    <div className="tw:grid tw:gap-10" data-next="">
      <b>Picture for the next frame</b>
      <small className="tw:text-xs tw:text-dim">{end ? `Frame ${n} ends on it.` : `Frame ${n} will end on it and frame ${n + 1} will start from it.`}</small>
      <PictureStage image={src(on.i)} alt={on.label} busy={job && <JobProgress uid={job.uid} says={saysJob(job)} />} />
      <div className="tw:flex tw:flex-wrap tw:gap-8">
        {all.map((t) => (
          <button key={t.i} type="button" className="tw:w-96 tw:cursor-pointer tw:rounded-md tw:border-2 tw:border-transparent tw:bg-transparent tw:p-2 tw:text-xs tw:aria-pressed:border-acc" aria-pressed={t === on} data-a="nextPick" onClick={() => edit((f) => ({ next: { ...f.next!, i: t.i } }))}>
            <Thumb image={src(t.i)} />
            {t.label}
          </button>
        ))}
      </div>
      <div className="tw:flex tw:gap-8">
        {job ? (
          <Button onClick={() => stop(job.uid).catch(fail)} data-a="stop">
            Stop
          </Button>
        ) : (
          <>
            {more.nextUse && (
              <Button variant="go" icon="ok" disabled={running} onClick={() => run(more.nextUse!)} data-a="nextOk">
                {end ? 'Use this picture' : 'Use as next frame'}
              </Button>
            )}
            <Button
              data-a="nextNo"
              onClick={() => {
                const change = edit(() => ({ next: undefined }));
                toast({ text: end ? 'Nothing changed' : 'No next frame was made', undo: () => film.undoStep(change?.step) });
              }}
            >
              Cancel
            </Button>
          </>
        )}
      </div>
      {more.nextTry && (
        <Button icon="again" disabled={!!job || running} onClick={() => run(more.nextTry!)} data-a="nextTry">
          Try again
        </Button>
      )}
      {characters && (
        <>
          <CheckField label="Send character sheets too" checked={!!x.sheet} onChange={(sheet) => edit((f) => ({ next: { ...f.next!, sheet } }))} data-nsheet="" />
          <small className="tw:text-xs tw:text-dim">Can repair a face, but the sheet may show up in the picture.</small>
        </>
      )}
    </div>
  );
}
