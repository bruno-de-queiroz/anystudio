import { useCallback } from 'react';
import type { Camera } from '../../lib/poses';
import type { Drawing, Frame, Project, RoleId } from '../../model';
import { useFilm, useFilmActions, useFilmStore, type Equal } from '../../state';

export interface Standing {
  x: number;
  z: number;
  y?: number;
  t: number;
  h: number;
  ps?: string;
  j?: unknown;
  say?: string;
  hand?: number;
}

export interface Stage {
  who: Record<string, Standing>;
  out?: Record<string, number>;
  sel?: string;
  n?: string;
  mine?: unknown;
}

export interface FoundItem {
  t: string;
  n: string;
  s?: string;
  keep?: boolean;
  b: [number, number, number, number];
}

export interface Next {
  raw: string;
  i: string;
  L: { i: string; pm?: string }[];
  sheet?: boolean;
}

export type FrameData = Frame & {
  img?: string;
  script?: string;
  action?: string;
  dur?: number;
  d?: Partial<Record<RoleId, Record<string, string | undefined>>>;
  cam?: Camera;
  v?: number;
  old?: boolean;
  like?: number[];
  moods?: Record<string, string>; // the look on the face of each character
  strong?: Record<string, number>; // and how strong it is
  stage?: Stage;
  geo?: unknown;
  pf?: Record<string, string>;
  used?: Record<string, { i: string; n: string }[]>;
  dws?: Drawing[];
  dk?: string;
  found?: { img: string; busy?: string; items: FoundItem[] };
  next?: Next;
  end?: { i: string; to?: number };
};

export const frameOf = (p: Project, id: number) => p.frames.find((f) => f.id === id) as FrameData | undefined;

export const useF = <T,>(id: number, pick: (f: FrameData) => T, equal?: Equal<T>): T | undefined =>
  useFilm((s) => {
    const f = frameOf(s.project, id);
    return f && pick(f);
  }, equal as Equal<T | undefined>);

export function useEditFrame(id: number) {
  const film = useFilmActions();
  const store = useFilmStore();
  return useCallback(
    (fields: (f: FrameData) => Partial<FrameData>, merge?: string) => {
      const f = frameOf(store.get().project, id);
      return f ? film.editFrame(id, fields(f) as Record<string, unknown>, merge ? { merge: `${merge}:${id}` } : {}) : undefined;
    },
    [film, store, id],
  );
}
