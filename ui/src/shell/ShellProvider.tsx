/** Which film the page shows: opening one at the start and from the list, and deleting one. */
import { useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { deleteFilm, filmsQuery } from '../api';
import type { Id } from '../model';
import type { AppRouter } from '../routes';
import { createStore, useFilmActions, useFilmStore, useOverlayActions, useRemoveFilm, useStoreValue } from '../state';

/** The key of the old page, so that both open the film used last. */
export const LAST_FILM = 'storyboard.film';

export interface ShellState {
  loading: boolean;
  /** Why no film could be opened. */
  error?: string;
}

function remember(id: Id | null) {
  if (id === null) localStorage.removeItem(LAST_FILM);
  else localStorage.setItem(LAST_FILM, id);
  history.replaceState(history.state, '', `${location.pathname}${id === null ? '' : `?film=${id}`}${location.hash}`);
}

function useShell(router: AppRouter) {
  const film = useFilmActions();
  const filmStore = useFilmStore();
  const overlay = useOverlayActions();
  const queries = useQueryClient();
  const removeOnServer = useRemoveFilm(deleteFilm);
  const [store] = useState(() => createStore<ShellState>({ loading: true }));

  const actions = useMemo(() => {
    const fail = (e: unknown) => {
      // with a film on screen the message is enough
      if (filmStore.get().id !== null) overlay.fail(e);
      store.set({ loading: false, error: e instanceof Error ? e.message : String(e) });
    };
    async function load(id: Id) {
      await film.open(id);
      remember(id);
      store.set({ loading: false, error: undefined });
    }
    async function start() {
      store.set({ loading: true, error: undefined });
      try {
        const films = await queries.fetchQuery({ ...filmsQuery(), staleTime: 0 });
        const want = new URLSearchParams(location.search).get('film') ?? localStorage.getItem(LAST_FILM);
        const found = films.find((f) => f.id === want) ?? films[0];
        if (found) await load(found.id);
        else {
          store.set({ loading: false });
          overlay.open('films');
        }
      } catch (e) {
        fail(e);
      }
    }
    return {
      start,
      /** Throws when it can't be opened, so that the list can say why. */
      async open(id: Id) {
        // the scene or frame on screen belongs to the other film
        await router.navigate({ to: '/' });
        await load(id);
      },
      async remove(id: Id) {
        const open = filmStore.get().id === id;
        await removeOnServer(id);
        void queries.invalidateQueries({ queryKey: filmsQuery().queryKey });
        if (!open) return;
        remember(null);
        overlay.closeAll();
        await router.navigate({ to: '/' });
        await start();
      },
    };
  }, [film, filmStore, overlay, queries, router, removeOnServer, store]);

  return { store, actions };
}

const Context = createContext<ReturnType<typeof useShell> | null>(null);


export function ShellProvider({ router, children }: { router: AppRouter; children: ReactNode }) {
  const { store, actions } = useShell(router);
  const value = useMemo(() => ({ store, actions }), [store, actions]);
  useEffect(() => void actions.start(), [actions]);
  return <Context value={value}>{children}</Context>;
}

function useShellContext() {
  const shell = useContext(Context);
  if (!shell) throw new Error('No ShellProvider');
  return shell;
}

export const useShellState = <T,>(selector: (s: ShellState) => T): T => useStoreValue(useShellContext().store, selector);
export const useShellActions = () => useShellContext().actions;
