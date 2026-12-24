import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Asset, Frame, Id, Place, Resolved } from '../model';
import type { Backend } from './backend';
import type { Equal } from './equal';
import { createFilm, type FilmActions, type FilmState } from './film';
import { resolvedAt, sameResolved } from './selectors';
import { useStoreValue } from './store';

const Context = createContext<ReturnType<typeof createFilm> | null>(null);

function useFilmContext() {
  const film = useContext(Context);
  if (!film) throw new Error('No FilmProvider');
  return film;
}

export function FilmProvider({ backend, children }: { backend: Backend; children: ReactNode }) {
  const [film] = useState(() => createFilm(backend));
  useEffect(() => {
    const hide = () => void film.actions.flush();
    addEventListener('pagehide', hide);
    return () => removeEventListener('pagehide', hide);
  }, [film]);
  return <Context value={film}>{children}</Context>;
}

export const useFilm = <T,>(selector: (s: FilmState) => T, equal?: Equal<T>): T =>
  useStoreValue(useFilmContext().store, selector, equal);

export const useFilmActions = (): FilmActions => useFilmContext().actions;
export const useFilmStore = () => useFilmContext().store;

export const useFrame = (id: number): Frame | undefined => useFilm((s) => s.project.frames.find((f) => f.id === id));
export const useAsset = (id: Id): Asset | undefined => useFilm((s) => s.project.assets.find((a) => a.id === id));
/** The ids in order, for a list whose rows read their own frame. */
export const useFrameIds = (scene?: number): number[] =>
  useFilm((s) => s.project.frames.filter((f) => scene === undefined || f.sc === scene).map((f) => f.id));
export const useResolved = (at: Place): Resolved[] => useFilm((s) => resolvedAt(s.project, at), sameResolved);
