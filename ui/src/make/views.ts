/** Where a made view goes. */
import { keepVersion, type Id, type Project, type State, type View } from '../model';

/**
 * The view added to its state, or put in place of the one with its id. What was there before stays as a version,
 * unless `keep` is false: a run over all views keeps one version before its first.
 * `n` is the number its new id was taken from, so that no id is given out twice.
 */
export function putView(p: Project, asset: Id, state: Id, view: View, n: number, keep = true): Project {
  const change = (s: State): State => {
    if (!s.views.some((v) => v.id === view.id)) return { ...s, views: [...s.views, view] };
    const before = { look: s.look, wear: s.wear, views: s.views };
    return { ...s, views: s.views.map((v) => (v.id === view.id ? view : v)), vers: keep ? [...(s.vers ?? []), before] : s.vers };
  };
  const added = !p.assets.some((a) => a.id === asset && a.states.some((s) => s.views.some((v) => v.id === view.id)));
  return {
    ...p,
    nextId: added ? Math.max(p.nextId, n + 1) : p.nextId,
    assets: p.assets.map((a) => (a.id !== asset ? a : { ...a, states: a.states.map((s) => (s.id === state ? change(s) : s)) })),
  };
}

/** The state as it is, kept as a version, unless the screen that asked has done so already. */
export function keepBefore(p: Project, asset: Id, state: Id): Project {
  const now = p.assets.find((a) => a.id === asset)?.states.find((s) => s.id === state);
  if (!now || now.vers?.some((v) => v.views[0]?.i === now.views[0]?.i)) return p;
  return keepVersion(p, asset, state);
}
