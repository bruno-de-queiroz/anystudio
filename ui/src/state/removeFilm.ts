import { useCallback } from 'react';
import type { Id } from '../model';
import { useFilmActions, useFilmStore } from './FilmProvider';
import { useJobActions } from './JobsProvider';

/**
 * Deletes a film. Its jobs are stopped first, and when it is the open one, nothing may save it again while it goes.
 * `remove` asks the server; when it fails, saving goes on.
 */
export function useRemoveFilm(remove: (id: Id) => Promise<void>): (id: Id) => Promise<void> {
  const film = useFilmActions();
  const store = useFilmStore();
  const jobs = useJobActions();
  return useCallback(
    async (id: Id) => {
      const open = store.get().id === id;
      if (open) await film.hold();
      try {
        await jobs.stopFilm(id);
        await remove(id);
      } catch (e) {
        if (open) film.release();
        throw e;
      }
      if (open) film.close();
    },
    [film, store, jobs, remove],
  );
}
