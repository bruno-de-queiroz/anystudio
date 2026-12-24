/** Inside FilmProvider and OverlayProvider: jobs belong to the open film and report their errors as toasts. */
import { createContext, useContext, useEffect, useState, type ReactNode, type RefObject } from 'react';
import type { Id, Project } from '../model';
import type { Backend, HistoryEntry } from './backend';
import type { Equal } from './equal';
import type { FilmActions } from './film';
import { useFilmActions, useFilmStore } from './FilmProvider';
import { jobOf, sameShown, type Job } from './job';
import { createJobs, type JobActions, type Storage } from './jobs';
import type { Toast } from './overlay';
import { useOverlayActions } from './OverlayProvider';
import { paintProgress } from './progress';
import { useStoreValue } from './store';

/** What a finished job works with. The film is the one the job was started in. */
export interface FinishContext {
  id: Id;
  film: FilmActions;
  project: () => Project;
  toast: (toast: Omit<Toast, 'id'>) => void;
  jobs: JobActions;
}

/** What a finished job does with the film. What it gives back is what `start` resolves to. */
export type Finish = (job: Job, entry: HistoryEntry, context: FinishContext) => unknown;

const Context = createContext<ReturnType<typeof createJobs> | null>(null);

function useJobsContext() {
  const jobs = useContext(Context);
  if (!jobs) throw new Error('No JobsProvider');
  return jobs;
}

/** A result that arrives after another film was opened must not land in it. */
function only(film: FilmActions, id: string | null, now: () => string | null): FilmActions {
  return {
    ...film,
    result: (edit) => void (now() === id && film.result(edit)),
    addPicture: (frame, picture) => void (now() === id && film.addPicture(frame, picture)),
  };
}

interface Props {
  backend: Backend;
  storage?: Storage;
  /** Taken once, when the page starts. */
  finish: Finish;
  children: ReactNode;
}

export function JobsProvider({ backend, storage, finish, children }: Props) {
  const film = useFilmActions();
  const filmStore = useFilmStore();
  const { fail, toast } = useOverlayActions();
  const [jobs] = useState(() => {
    const made: ReturnType<typeof createJobs> = createJobs({
      backend,
      storage,
      failed: fail,
      finish: (job, entry) => {
        const id = filmStore.get().id!;
        const project = () => filmStore.get().project;
        const mine = only(film, id, () => filmStore.get().id);
        return finish(job, entry, { id, film: mine, project, toast, jobs: made.actions });
      },
    });
    return made;
  });
  useEffect(() => {
    const open = () => jobs.openFilm(filmStore.get().id);
    const unheard = jobs.listen();
    const unwatched = filmStore.subscribe(open);
    open();
    return () => {
      unheard();
      unwatched();
      jobs.close();
    };
  }, [jobs, filmStore]);
  return <Context value={jobs}>{children}</Context>;
}

export const useJobs = <T,>(selector: (jobs: Job[]) => T, equal?: Equal<T>): T =>
  useStoreValue(useJobsContext().store, (s) => selector(s.jobs), equal);

export const useFrameJob = (frame: number, clip?: 'pv' | 'film', clipStart?: number): Job | undefined =>
  useJobs((jobs) => jobOf(jobs, frame, clip, clipStart), sameShown);

export const useJobActions = () => useJobsContext().actions;

/** Moves a progress bar without drawing: React never sees the value. */
export function useProgress(uid: string | undefined, ref: RefObject<HTMLElement | null>) {
  const { progress } = useJobsContext();
  useEffect(() => {
    const el = ref.current;
    if (!el || uid === undefined) return;
    paintProgress(el, progress.get(uid));
    return progress.subscribe(uid, (p) => paintProgress(el, p));
  }, [progress, uid, ref]);
}
