/** The changes the model has no function for: plain fields, order, and a new picture. */
import { move } from '../lib/shared';
import { changeHolder, formatSize, updateAsset, updateState, updateView } from '../model';
import type { AssetFields, Frame, Id, Place, Project, Scene, StateFields, View } from '../model';
import { tidyFlow, type Curve } from '../lib/flow';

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

// a new format crops the same pictures: the points of a drawing move so it stays on the same spot of the picture
function cropped(frames: Frame[], from: unknown, to: string): Frame[] {
  const shown = (format: unknown) => {
    const [w, h] = formatSize(format);
    const a = w / h / (16 / 9);
    return [Math.min(1, a), Math.min(1, 1 / a)] as const;
  };
  const [was, now] = [shown(from), shown(to)];
  const at = (t: number, i: 0 | 1) => 0.5 + ((t - 0.5) * was[i]) / now[i];
  return frames.map((f) => {
    const dws = f.dws as { marks: { s: [number, number][][] }[] }[] | undefined;
    if (!dws?.some((d) => d.marks.length)) return f;
    const marks = (m: { s: [number, number][][] }) => ({ ...m, s: m.s.map((q) => q.map(([x, y]) => [at(x, 0), at(y, 1)])) });
    return { ...f, dws: dws.map((d) => ({ ...d, marks: d.marks.map(marks) })) };
  });
}

export function editHolder(p: Project, at: Place, fields: Record<string, unknown>): Project {
  let same = true;
  const from = at.level === 'film' && typeof fields.format === 'string' ? p.film.format : undefined;
  const base = from !== undefined && from !== fields.format ? { ...p, frames: cropped(p.frames, from, fields.format as string) } : p;
  const next = changeHolder(base, at, (h) => {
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
  const item = items[from]!;
  const moved = scene !== undefined && (item as Frame).sc !== scene;
  const out = move(moved ? items.map((x) => (x === item ? { ...x, sc: scene } : x)) : items, from, to);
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

/** The fields that belong to one picture: a copy of a frame has none of them. */
const PICTURE_FIELDS = ['img', 'vers', 'v', 'old', 'made', 'pf', 'seeds', 'gk', 'clip', 'takes', 'pv'];

/** A new frame in a scene, before index `at` of the film. Given a frame, it is a copy without its pictures. */
export function addFrame(p: Project, sc: number, at: number, from?: Frame): { project: Project; id: number } {
  const id = p.nextId;
  const base: Record<string, unknown> = from
    ? { ...from }
    : { links: [], ask: '', dur: 3 };
  for (const k of PICTURE_FIELDS) delete base[k];
  const frames = [...p.frames];
  frames.splice(at, 0, { ...base, id, sc } as Frame);
  return { project: { ...p, frames, nextId: id + 1 }, id };
}

export function removeFrame(p: Project, id: number): Project {
  return p.frames.some((f) => f.id === id) ? { ...p, frames: p.frames.filter((f) => f.id !== id) } : p;
}

/** A new scene before index `at`. Its frames come after it; a film keeps at least one scene. */
export function addScene(p: Project, at: number): { project: Project; id: number } {
  const id = p.nextId;
  const scenes = [...p.scenes];
  scenes.splice(at, 0, { id, links: [] } as Scene);
  return { project: { ...p, scenes, nextId: id + 1 }, id };
}

/** A scene and all its frames. */
export function removeScene(p: Project, id: number): Project {
  if (p.scenes.length < 2) return p;
  return { ...p, scenes: p.scenes.filter((s) => s.id !== id), frames: p.frames.filter((f) => f.sc !== id) };
}

/**
 * A scene's pacing and speed curves, and the lengths of its frames in order. A flat curve of two points is
 * dropped, as the old flow did. Lengths are given only when the pacing changed them.
 */
export function editFlow(
  p: Project,
  sc: number,
  curves: { pace?: Curve; speed?: Curve },
  lengths?: number[],
): Project {
  const tidy = tidyFlow({ frames: [], ...curves });
  let i = 0;
  return {
    ...p,
    scenes: p.scenes.map((s) => (s.id === sc ? (patch(s, { pace: tidy.pace, speed: tidy.speed }) as Scene) : s)),
    frames: lengths
      ? p.frames.map((f) => (f.sc === sc ? { ...f, dur: lengths[i++] ?? f.dur } : f))
      : p.frames,
  };
}
