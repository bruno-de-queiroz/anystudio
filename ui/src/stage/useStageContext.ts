/* The stage context of the open film, the same object as long as the film is */
import { useMemo } from 'react';
import { useFilm, useFilmActions, useFilmStore, useJobActions } from '../state';
import { serverApi, stageResources, type StageApi, type StageContext } from './context';

export function useStageContext(api: StageApi = serverApi): StageContext {
  const id = useFilm((s) => s.id)!;
  const store = useFilmStore();
  const film = useFilmActions();
  const jobs = useJobActions();
  return useMemo(() => ({ id, project: () => store.get().project, film, jobs, api, resources: stageResources() }), [id, store, film, jobs, api]);
}
