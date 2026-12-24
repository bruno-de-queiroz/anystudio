/** What comes from the server, ready for react-query. */
import { queryOptions } from '@tanstack/react-query';
import { history, queuedIds } from './comfy';
import { filmContents, listFilms, loadFilm } from './films';
import { listLoras, listModels } from './models';

export const filmsQuery = () => queryOptions({ queryKey: ['films'], queryFn: listFilms });

/** The open film belongs to the app's store: it is read once and not again behind its back. */
export const filmQuery = (id: string) =>
  queryOptions({ queryKey: ['film', id], queryFn: () => loadFilm(id), staleTime: Infinity, gcTime: 0, refetchOnWindowFocus: false });

export const filmContentsQuery = (id: string) => queryOptions({ queryKey: ['film', id, 'contents'], queryFn: () => filmContents(id), gcTime: 0 });

export const modelsQuery = () => queryOptions({ queryKey: ['models'], queryFn: listModels, staleTime: Infinity });

/** Asked once a second until the job is there, as the app does today. */
export const historyQuery = (id: string) =>
  queryOptions({ queryKey: ['history', id], queryFn: () => history(id), refetchInterval: (q) => (q.state.data ? false : 1000) });

export const queueQuery = () => queryOptions({ queryKey: ['queue'], queryFn: queuedIds });

export const lorasQuery = () => queryOptions({ queryKey: ['loras'], queryFn: listLoras, staleTime: Infinity });
