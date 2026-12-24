/** The real FrameMore: what the frame screen can have done beyond Make. */
import type { extractGraph, fileUrl, pictureGraph, upload } from '../api';
import type { AssetMore, FilmActions, FilmState, JobActions, ReadStore, Toast } from '../state';
import type { FrameMore } from '../screens/frame/more';
import { clipInfo } from './clips';
import { createFound } from './found';
import type { Media } from './media';
import { createNext } from './next';
import type { Stage } from './tools';

/** The props of open('choose', ...), see shell/Choose.tsx. */
export interface Choose {
  type: string;
  /** Only a new asset, no list of those there are. */
  fresh?: boolean;
  done: (asset: string, state?: string) => void;
}

export interface MoreDeps {
  film: FilmActions;
  store: ReadStore<FilmState>;
  jobs: JobActions;
  api: { pictureGraph: typeof pictureGraph; extractGraph: typeof extractGraph; upload: typeof upload; fileUrl: typeof fileUrl };
  media: Media;
  stage: Stage;
  toast: (toast: Omit<Toast, 'id'>) => void;
  open: (kind: string, props: Choose) => void;
  /** Shows the frame `to`, when the frame `from` is on screen. */
  go: (to: number, from: number) => void;
}

export function createMore(deps: MoreDeps): FrameMore & AssetMore {
  return {
    clipInfo,
    ...createFound(deps),
    ...createNext(deps),
    newAsset: (type, done) => deps.open('choose', { type, fresh: true, done }),
    library: (type, done) => deps.open('choose', { type, done }),
  };
}
