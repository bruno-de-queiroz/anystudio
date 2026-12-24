import { isKept, keepVersion, newId, type Id, type Project, type State, type View } from '../model';
import { markOutdated } from './outdated';

/** Where a picture of an asset goes when it is made. It is kept with the job, so that a page that was refreshed knows it too. */
export interface NewView {
  asset: Id;
  state: Id;
  view: Omit<View, 'id' | 'i'> & { id?: Id };
  keep: boolean;
}

export function takeView(p: Project, { asset, state, view, keep }: NewView, i: string): Project {
  const id = view.id ?? newId(p, 'v')[0];
  return markOutdated(p, putView(p, asset, state, { ...view, id, i }, p.nextId, keep)).project;
}

/**
 * The view added to its state, or put in place of the one with its id. What was there before stays as a version,
 * unless `keep` is false: a run over all views keeps one version before its first.
 * `n` is the number its new id was taken from, so that no id is given out twice.
 */
export function putView(p: Project, asset: Id, state: Id, view: View, n: number, keep = true): Project {
  const change = (s: State): State => {
    if (!s.views.some((v) => v.id === view.id)) return { ...s, views: [...s.views, view] };
    return { ...s, views: s.views.map((v) => (v.id === view.id ? view : v)) };
  };
  const added = !p.assets.some((a) => a.id === asset && a.states.some((s) => s.views.some((v) => v.id === view.id)));
  const from = keep && !added ? keepBefore(p, asset, state) : p;
  return {
    ...from,
    nextId: added ? Math.max(p.nextId, n + 1) : p.nextId,
    assets: from.assets.map((a) => (a.id !== asset ? a : { ...a, states: a.states.map((s) => (s.id === state ? change(s) : s)) })),
  };
}

export function keepBefore(p: Project, asset: Id, state: Id): Project {
  const now = p.assets.find((a) => a.id === asset)?.states.find((s) => s.id === state);
  if (!now || isKept(now)) return p;
  return keepVersion(p, asset, state);
}
