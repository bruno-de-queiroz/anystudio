import type { Id, RoleId } from '../model';
import { createStore } from './store';

export interface Selection {
  film: Id | null;
  scene?: number;
  frame?: number;
  asset?: Id;
  state?: Id;
  tab?: string;
  role?: RoleId;
}

export function createSelection(start: Selection = { film: null }) {
  const store = createStore<Selection>(start);
  const show = (to: Selection) =>
    store.set({ scene: undefined, frame: undefined, asset: undefined, state: undefined, tab: undefined, role: store.get().role, ...to });
  const film = () => store.get().film;
  const actions = {
    show,
    openFilm: (id: Id | null) => show({ film: id }),
    keep: (id: Id | null) => void (film() !== id && show({ film: id })),
    openScene: (scene: number) => show({ film: film(), scene }),
    openFrame: (frame: number) => show({ film: film(), frame }),
    openAsset: (asset: Id, state?: Id) => store.set({ asset, state }),
    closeAsset: () => store.set({ asset: undefined, state: undefined }),
    setTab: (tab: string) => store.set({ tab }),
    setRole: (role: RoleId) => store.set({ role }),
  };
  return { store, actions };
}
