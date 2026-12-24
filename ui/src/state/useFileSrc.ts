import { useCallback } from 'react';
import { fileSrc } from '../api/files';
import { useFilm } from './FilmProvider';

/** Where the browser gets a file of the open film. The same function as long as the film is the same. */
export function useFileSrc() {
  const film = useFilm((s) => s.id);
  return useCallback((path: string | undefined) => fileSrc(film ?? '', path), [film]);
}
