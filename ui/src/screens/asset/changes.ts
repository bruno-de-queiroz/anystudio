/** Changes of a film that the asset page needs beside the model's own. */
import { filesIn, framesUsing, type Asset, type Id, type Project } from '../../model';

/** An asset as it was before the last save of its fields, kept in the file beside the model's own fields. */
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

/** Back to what was kept. States that came later stay, because frames may use them. */
export function undoLast(p: Project, id: Id): Project {
  return changeAsset(p, id, (a) => {
    if (!a.before) return a;
    const added = a.states.filter((s) => !a.before!.states.some((x) => x.id === s.id));
    return { ...a.before, states: [...a.before.states, ...added] };
  });
}

/** Their pictures show what the asset was, for changes that are not marked by themselves. */
export function outdate(p: Project, asset: Id, state?: Id): Project {
  const used = new Set(framesUsing(p, asset, state).map((f) => f.id));
  return { ...p, frames: p.frames.map((f) => (used.has(f.id) && f.img ? { ...f, old: true } : f)) };
}

/** The last change can't come back when one of its files is gone. */
export const forgetFile = (p: Project, id: Id, files: string[]): Project =>
  changeAsset(p, id, (a) => {
    if (!a.before || !filesIn(a.before).some((f) => files.includes(f))) return a;
    const { before: _, ...rest } = a;
    return rest;
  });

export const BUSY = 'Something is still being made. Wait or stop it, then delete.';
export const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
