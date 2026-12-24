/** Inside Providers: makes the Make of the page and hands it to the screens, and what Run is doing to the header. */
import { createContext, useContext, useState, type ReactNode } from 'react';
import { clipGraph, joinFilm, pictureGraph } from '../api';
import { useFilm, useFilmActions, useFilmStore, useJobActions, useOverlayActions, useStoreValue } from '../state';
import { MakeProvider } from '.';
import { createMake } from './create';
import type { Prompts, Stage } from './tools';

const Context = createContext<(ReturnType<typeof createMake> & { prompts: Prompts }) | null>(null);

export function MakeRoot({ prompts, stage, children }: { prompts: Prompts; stage: Stage; children: ReactNode }) {
  const film = useFilmActions();
  const store = useFilmStore();
  const jobs = useJobActions();
  const { toast, fail, open } = useOverlayActions();
  const [made] = useState(() => ({
    ...createMake({
      film,
      store,
      jobs,
      prompts,
      stage,
      api: { pictureGraph, clipGraph, joinFilm },
      toast,
      fail,
      watch: () => void open('watch'),
    }),
    prompts,
  }));
  return (
    <Context value={made}>
      <MakeProvider value={made.make}>{children}</MakeProvider>
    </Context>
  );
}

/** What the Run button shows. */
export function useRun() {
  const made = useContext(Context);
  if (!made) throw new Error('No MakeRoot');
  const running = useStoreValue(made.running, (s) => s.says);
  const plan = useFilm((s) => {
    const p = made.prompts.plan(s.project);
    return { label: p.label, says: p.says, ready: p.join || p.pictures.length + p.previews.length + p.clips.length > 0 };
  });
  return { ...plan, running };
}
