import { filesIn, framesUsing, type Asset, type Id, type Project } from '../../model';

export type Kept = Asset & { before?: Asset; team?: boolean };

export const changeAsset = (p: Project, id: Id, change: (a: Kept) => Kept): Project => ({
  ...p,
  assets: p.assets.map((a) => (a.id === id ? change(a) : a)),
});

export function remember(p: Project, id: Id): Project {
  return changeAsset(p, id, (a) => {
    const { before: _, ...now } = a;
    return { ...now, before: structuredClone(now) };
  });
}

/** Back to what was kept. States and views that came later stay. */
export function undoLast(p: Project, id: Id): Project {
  return changeAsset(p, id, (a) => {
    if (!a.before) return a;
    const added = a.states.filter((s) => !a.before!.states.some((x) => x.id === s.id));
    const states = a.before.states.map((s) => {
      const late = a.states.find((x) => x.id === s.id)?.views.filter((v) => !s.views.some((x) => x.id === v.id)) ?? [];
      return { ...s, views: [...s.views, ...late] };
    });
    return { ...a.before, states: [...states, ...added] };
  });
}

export function outdate(p: Project, asset: Id, state?: Id): Project {
  const used = new Set(framesUsing(p, asset, state).map((f) => f.id));
  return { ...p, frames: p.frames.map((f) => (used.has(f.id) && f.img ? { ...f, old: true } : f)) };
}

export const forgetFile = (p: Project, id: Id, files: string[]): Project =>
  changeAsset(p, id, (a) => {
    if (!a.before || !filesIn(a.before).some((f) => files.includes(f))) return a;
    const { before: _, ...rest } = a;
    return rest;
  });

export const BUSY = 'Something is still being made. Wait or stop it, then delete.';
export const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
