import { createContext, useContext, useState, type ReactNode } from 'react';
import { clipGraph, extractGraph, fileUrl, joinFilm, pictureGraph, upload } from '../api';
import { FrameMoreProvider } from '../screens/frame/more';
import { AssetMoreProvider, settled, useFilmActions, useFilmStore, useJobActions, useOverlayActions, useStoreValue, type FilmState, type ReadStore } from '../state';
import { MakeProvider } from '.';
import { createMake } from './create';
import { browserMedia } from './media';
import { createMore } from './more';
import { assetFilm } from '../lib/prompts/asset-form';
import { isDrawn } from '../lib/prompts/picture';
import type { Prompts, Stage } from './tools';

const PLAN_AFTER_MS = 250;

type Made = ReturnType<typeof createMake> & { prompts: Prompts; calm: ReadStore<FilmState> };
const Context = createContext<Made | null>(null);

interface Props {
  prompts: Prompts;
  stage: Stage;
  go: (to: number, from: number) => void;
  children: ReactNode;
}

export function MakeRoot({ prompts, stage, go, children }: Props) {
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
    calm: settled(store, PLAN_AFTER_MS),
  }));
  const [more] = useState(() =>
    createMore({
      film,
      store,
      jobs,
      api: { pictureGraph, extractGraph, upload, fileUrl },
      media: browserMedia,
      stage,
      sheet: (asset, state) => {
        const { project } = store.get();
        const [draft] = prompts.views(project, asset, state);
        const { style } = assetFilm(project, asset);
        if (draft) void made.make.view(asset, state, { ...draft, remake: false, knobs: { ...draft.knobs, mp: 2, lifelike: !isDrawn(style, false) } });
      },
      toast,
      open,
      go,
    }),
  );
  return (
    <Context value={made}>
      <MakeProvider value={made.make}>
        <FrameMoreProvider value={more}>
          <AssetMoreProvider value={more}>{children}</AssetMoreProvider>
        </FrameMoreProvider>
      </MakeProvider>
    </Context>
  );
}

export function useRun() {
  const made = useContext(Context);
  if (!made) throw new Error('No MakeRoot');
  const running = useStoreValue(made.running, (s) => s.says);
  const plan = useStoreValue(made.calm, (s) => {
    const p = made.prompts.plan(s.project);
    return { label: p.label, says: p.says, ready: p.join || p.pictures.length + p.previews.length + p.clips.length > 0 };
  });
  return { ...plan, running };
}
