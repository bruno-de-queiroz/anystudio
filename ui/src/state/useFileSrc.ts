import { useCallback } from 'react';
import { fileSrc } from '../api/files';
import { useFilm } from './FilmProvider';

export function useFileSrc() {
  const film = useFilm((s) => s.id);
  return useCallback((path: string | undefined) => fileSrc(film ?? '', path), [film]);
}
