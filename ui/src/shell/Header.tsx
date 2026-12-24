import { memo, useEffect, useState } from 'react';
import type { MadeFilm } from '../api';
import { Player } from '../screens/flow';
import { Button, flowData, IconButton, Select } from '../components';
import { filmLength, roundTenth, sumSeconds } from '../lib/flow';
import { QUALITIES } from '../model';
import { saysJob, useFilm, useFilmActions, useJobs, useOverlayActions, type FilmState } from '../state';
import { RunButton, Will } from './RunButton';
import { tellHost, useHost } from './useHost';

export const lastFilm = (s: FilmState) => s.project.film.last as (MadeFilm & { q?: string; key?: string }) | undefined;

const QUALITY_OPTIONS = QUALITIES.map((q) => ({ value: q, label: q }));

const FilmName = memo(() => {
  const name = useFilm((s) => s.project.name);
  const { open } = useOverlayActions();
  return (
    <Button variant="bare" title="Films" className="tw:max-w-260 tw:truncate tw:font-bold tw:text-ink!" onClick={() => open('films')} data-a="films">
      {name || 'AnyStudio'}
    </Button>
  );
});

const Totals = memo(() => {
  const text = useFilm((s) => {
    const { scenes, frames } = s.project;
    if (s.id === null) return '';
    const film = flowData(s.project);
    const own = roundTenth(sumSeconds(film.frames));
    const played = roundTenth(filmLength(film));
    return `${scenes.length} scenes, ${frames.length} frames, ${own === played ? `${own} s` : `${own} s (${played} s in the film)`}`;
  });
  return (
    <span className="tw:truncate tw:text-sm tw:text-dim" data-total="">
      {text}
    </span>
  );
});

const SaveState = memo(() => {
  const status = useFilm((s) => (s.status === 'retrying' || s.status === 'conflict' ? s.status : null));
  const { reload, keepMine } = useFilmActions();
  const { fail, open } = useOverlayActions();
  useEffect(() => {
    if (!status) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [status]);
  useEffect(() => {
    if (status !== 'conflict') return;
    open('confirm', {
      title: 'Your changes are not being saved',
      action: 'Keep my version',
      cancel: 'Decide later',
      lines: [
        'This film was also changed in another window. Nothing you do here is saved until you choose a version.',
        'Keep my version saves this window over the other one. To take the other one, choose Load that version at the top.',
      ],
      run: keepMine,
    });
  }, [status, open, keepMine]);
  return (
    <span className="tw:flex tw:items-center tw:gap-8 tw:text-sm tw:text-bad" role="status" data-saved={status ?? ''}>
      {status === 'retrying' && 'Not saved yet. Trying again.'}
      {status === 'conflict' && (
        <>
          Not saved: changed in another window
          <Button small variant="go" onClick={() => keepMine().catch(fail)} data-a="keepMine">
            Keep my version
          </Button>
          <Button small onClick={() => reload().catch(fail)} data-a="reload">
            Load that version
          </Button>
        </>
      )}
    </span>
  );
});

const Now = memo(() => {
  const job = useJobs((jobs) => jobs.find((j) => j.on) ?? jobs[0]);
  const more = useJobs((jobs) => jobs.length - 1);
  const n = useFilm((s) => s.project.frames.findIndex((f) => f.id === job?.f) + 1);
  const text = job ? (n ? `Frame ${n}: ` : '') + saysJob(job) + (more > 0 ? `, ${more} more` : '') : '';
  return (
    <span className="tw:truncate tw:text-sm tw:text-old" role="status" data-now="">
      {text}
    </span>
  );
});

const UndoRedo = memo(() => {
  const back = useFilm((s) => s.undo);
  const forth = useFilm((s) => s.redo);
  const { undo, redo } = useFilmActions();
  return (
    <span className="tw:flex">
      <IconButton icon="undo" label="Undo" tip={back ? `Undo: ${back}` : 'Undo'} disabled={!back} onClick={undo} data-a="undo" />
      <IconButton icon="redo" label="Redo" tip={forth ? `Redo: ${forth}` : 'Redo'} disabled={!forth} onClick={redo} data-a="redo" />
    </span>
  );
});

const Watch = memo(() => {
  const made = useFilm((s) => !!lastFilm(s));
  const any = useFilm((s) => s.project.frames.length > 0);
  const q = useFilm((s) => String(s.project.film.q ?? QUALITIES[0]));
  const { editFilm } = useFilmActions();
  const { open } = useOverlayActions();
  const [playing, setPlaying] = useState(false);
  return (
    <>
      <IconButton icon="play" label="Play all pictures" disabled={!any} onClick={() => setPlaying(true)} data-a="play" />
      <Button disabled={!made} onClick={() => open('watch')} data-a="watch">
        Watch film
      </Button>
      <Select aria-label="Quality" className="tw:w-auto!" options={QUALITY_OPTIONS} value={q} onChange={(v) => editFilm({ q: v })} data-a="quality" />
      {playing && <Player onClose={() => setPlaying(false)} />}
    </>
  );
});

const HostButton = memo(() => {
  const host = useHost();
  if (!host) return null;
  return host === 'large' ? (
    <IconButton icon="max" label="Open large" onClick={() => tellHost({ storyboard: 'large' })} data-a="goBig" />
  ) : (
    <IconButton icon="x" label="Close storyboard" onClick={() => tellHost({ storyboard: 'close' })} data-a="unbig" />
  );
});

export const Header = memo(() => {
  const { open } = useOverlayActions();
  return (
    <header className="tw:flex tw:flex-wrap tw:items-center tw:gap-10 tw:border-b tw:border-line tw:px-16 tw:py-10">
      <img src="logo.svg" alt="AnyStudio" title="AnyStudio" className="tw:size-28" />
      <FilmName />
      <Totals />
      <SaveState />
      <span className="tw:flex-1" />
      <Now />
      <Will />
      <UndoRedo />
      <IconButton icon="folder" label="Assets" onClick={() => open('library')} data-a="assets" />
      <Watch />
      <RunButton />
      <HostButton />
    </header>
  );
});
