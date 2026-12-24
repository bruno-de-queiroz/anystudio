/** The changes the model has no function for: plain fields, order, and a new picture. */
import { changeHolder, updateAsset, updateState, updateView } from '../model';
import type { AssetFields, Frame, Id, Place, Project, StateFields, View } from '../model';

/** The object with the fields set; undefined takes a field away. The same object when nothing differs. */
export function patch<T extends object>(o: T, fields: Partial<T>): T {
  const entries = Object.entries(fields);
  const had = o as Record<string, unknown>;
  if (entries.every(([k, v]) => Object.is(had[k], v))) return o;
  const out = { ...had };
  for (const [k, v] of entries)
    if (v === undefined) delete out[k];
    else out[k] = v;
  return out as T;
}

export function editHolder(p: Project, at: Place, fields: Record<string, unknown>): Project {
  let same = true;
  const next = changeHolder(p, at, (h) => {
    const out = patch(h, fields);
    same &&= out === h;
    return out;
  });
  return same ? p : next;
}

const unchanged = (o: object | undefined, fields: object) => !!o && patch(o, fields) === o;

export const editAsset = (p: Project, asset: Id, fields: AssetFields): Project =>
  unchanged(p.assets.find((a) => a.id === asset), fields) ? p : updateAsset(p, asset, fields);

const stateOf = (p: Project, asset: Id, state: Id) =>
  p.assets.find((a) => a.id === asset)?.states.find((s) => s.id === state);

export const editState = (p: Project, asset: Id, state: Id, fields: StateFields): Project =>
  unchanged(stateOf(p, asset, state), fields) ? p : updateState(p, asset, state, fields);

export const editView = (p: Project, asset: Id, state: Id, view: Id, fields: Partial<Omit<View, 'id'>>): Project =>
  unchanged(stateOf(p, asset, state)?.views.find((v) => v.id === view), fields)
    ? p
    : updateView(p, asset, state, view, fields);

/** A frame or scene to another place in its list; a frame can also change its scene. */
export function reorder(p: Project, list: 'frames' | 'scenes', id: number, to: number, scene?: number): Project {
  const items: { id: number }[] = p[list];
  const from = items.findIndex((x) => x.id === id);
  if (from < 0) return p;
  let item = items[from]!;
  const moved = scene !== undefined && (item as Frame).sc !== scene;
  if (moved) item = { ...item, sc: scene } as Frame;
  const out = items.filter((_, i) => i !== from);
  out.splice(Math.max(0, Math.min(out.length, to)), 0, item);
  return !moved && out.every((x, i) => x === items[i]) ? p : { ...p, [list]: out };
}

export interface Picture {
  file: string;
  sig?: string;
  seed?: number;
  fmt?: string;
  gk?: string;
}

/** A picture that a job made: the newest version of its frame, and up to date. As newPic in app.js. */
export function addPicture(p: Project, frame: number, pic: Picture): Project {
  const { file, sig, seed, fmt, gk } = pic;
  return {
    ...p,
    frames: p.frames.map((f) => {
      if (f.id !== frame) return f;
      const vers = [...((f.vers as string[] | undefined) ?? (f.img ? [f.img as string] : []))];
      if (!vers.includes(file)) vers.push(file);
      const add = (key: string, v: unknown) =>
        v === undefined ? {} : { [key]: { ...(f[key] as object | undefined), [file]: v } };
      return {
        ...f,
        vers,
        v: vers.indexOf(file),
        img: file,
        old: false,
        ...add('pf', fmt),
        ...add('made', sig),
        ...add('seeds', seed),
        ...(gk && { gk: { i: file, k: gk } }),
      };
    }),
  };
}
