import { memo } from 'react';
import { viewUrl, type MadeFilm } from '../api';
import { Button, buttonClass, IconButton, Select } from '../components';
import { DEFAULT_FORMAT, FORMATS, QUALITIES } from '../model';
import { saysJob, useFilm, useFilmActions, useJobs, useOverlayActions, type FilmState } from '../state';
import { RunButton } from './RunButton';
import { tellHost, useHost } from './useHost';

/** The joined film, as Watch film and the download show it. */
export const lastFilm = (s: FilmState) => s.project.film.last as (MadeFilm & { q?: string }) | undefined;

const FORMAT_OPTIONS = Object.entries(FORMATS).map(([value, f]) => ({ value, label: `${value} ${f.name}, ${f.size[0]} x ${f.size[1]}` }));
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
    const seconds = frames.reduce((sum, f) => sum + (Number(f.dur) || 0), 0);
    return s.id === null ? '' : `${scenes.length} scenes, ${frames.length} frames, ${Math.round(seconds * 10) / 10} s`;
  });
  return (
    <span className="tw:truncate tw:text-sm tw:text-dim" data-total="">
      {text}
    </span>
  );
});

/** Only what the user has to know is said: a save that works is silent. */
const SaveState = memo(() => {
  const status = useFilm((s) => (s.status === 'retrying' || s.status === 'conflict' ? s.status : null));
  const { reload } = useFilmActions();
  const { fail } = useOverlayActions();
  return (
    <span className="tw:flex tw:items-center tw:gap-8 tw:text-sm" role="status" data-saved={status ?? ''}>
      {status === 'retrying' && 'Not saved yet. Trying again.'}
      {status === 'conflict' && (
        <>
          Changed in another window
          <Button small onClick={() => reload().catch(fail)} data-a="reload">
            Load that version
          </Button>
        </>
      )}
    </span>
  );
});

/** What is being made. */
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

const Settings = memo(() => {
  const format = useFilm((s) => String(s.project.film.format ?? DEFAULT_FORMAT));
  const q = useFilm((s) => String(s.project.film.q ?? QUALITIES[0]));
  const { editFilm } = useFilmActions();
  return (
    <>
      <Select aria-label="Format" className="tw:w-auto!" options={FORMAT_OPTIONS} value={format} onChange={(v) => editFilm({ format: v })} data-a="format" />
      <Select aria-label="Quality" className="tw:w-auto!" options={QUALITY_OPTIONS} value={q} onChange={(v) => editFilm({ q: v })} data-a="quality" />
    </>
  );
});

const Finished = memo(() => {
  const last = useFilm(lastFilm);
  const { open } = useOverlayActions();
  return (
    <>
      <Button disabled={!last} onClick={() => open('watch')} data-a="watch">
        Watch film
      </Button>
      {last ? (
        <a className={buttonClass({}, 'tw:no-underline')} href={viewUrl(last)} download data-a="download">
          Save a copy
        </a>
      ) : (
        <Button disabled data-a="download">
          Save a copy
        </Button>
      )}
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
      <UndoRedo />
      <IconButton icon="folder" label="Assets" onClick={() => open('library')} data-a="assets" />
      <Settings />
      <Finished />
      <RunButton />
      <HostButton />
    </header>
  );
});
