/** Where a made view goes. */
import type { Id, Project, State, View } from '../model';

/**
 * The view added to its state, or put in place of the one with its id. What was there before stays as a version.
 * `n` is the number its new id was taken from, so that no id is given out twice.
 */
export function putView(p: Project, asset: Id, state: Id, view: View, n: number): Project {
  const change = (s: State): State => {
    if (!s.views.some((v) => v.id === view.id)) return { ...s, views: [...s.views, view] };
    const before = { look: s.look, wear: s.wear, views: s.views };
    return { ...s, views: s.views.map((v) => (v.id === view.id ? view : v)), vers: [...(s.vers ?? []), before] };
  };
  const added = !p.assets.some((a) => a.id === asset && a.states.some((s) => s.views.some((v) => v.id === view.id)));
  return {
    ...p,
    nextId: added ? Math.max(p.nextId, n + 1) : p.nextId,
    assets: p.assets.map((a) => (a.id !== asset ? a : { ...a, states: a.states.map((s) => (s.id === state ? change(s) : s)) })),
  };
}
