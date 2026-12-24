/** The whole film, format 2: who holds links, and the ids. types.ts has the assets themselves. */
import type { z } from 'zod';
import type { filmSchema, frameSchema, holderSchema, projectSchema, sceneSchema } from './schema';
import type { Asset, Id, Level } from './types';

/** The film, a scene and a frame all link to states. */
export type Holder = z.infer<typeof holderSchema>;
export type Film = z.infer<typeof filmSchema>;
export type Scene = z.infer<typeof sceneSchema>;
export type Frame = z.infer<typeof frameSchema>;
export type Project = z.infer<typeof projectSchema>;

/** Where a link is made: the film, a scene or a frame. */
export type Place = { level: 'film' } | { level: 'scene' | 'frame'; id: number };

export const assetById = (p: Project, id: Id): Asset | undefined => p.assets.find((a) => a.id === id);

/** The holder at a place, and those it inherits from, nearest first. */
export function chain(p: Project, at: Place): [Level, Holder][] {
  const film: [Level, Holder] = ['film', p.film];
  if (at.level === 'film') return [film];
  const frame = at.level === 'frame' ? p.frames.find((f) => f.id === at.id) : undefined;
  if (at.level === 'frame' && !frame) throw new Error(`No frame ${at.id}`);
  const sceneId = frame ? frame.sc : (at as { id: number }).id;
  const scene = p.scenes.find((s) => s.id === sceneId);
  if (!scene && !frame) throw new Error(`No scene ${sceneId}`);
  const out: [Level, Holder][] = scene ? [['scene', scene], film] : [film];
  return frame ? [['frame', frame], ...out] : out;
}

/** The same project with one holder changed. */
export function changeHolder(p: Project, at: Place, change: (h: Holder) => Holder): Project {
  if (at.level === 'film') return { ...p, film: change(p.film) as Film };
  const key = at.level === 'scene' ? 'scenes' : 'frames';
  return { ...p, [key]: p[key].map((h) => (h.id === at.id ? change(h) : h)) };
}

/** The same project with every holder changed. */
export function changeHolders(p: Project, change: (h: Holder) => Holder): Project {
  return {
    ...p,
    film: change(p.film) as Film,
    scenes: p.scenes.map((s) => change(s) as Scene),
    frames: p.frames.map((f) => change(f) as Frame),
  };
}

/** A new id and the project that has counted it. */
export function newId(p: Project, prefix: 'a' | 's' | 'v'): [Id, Project] {
  return [`${prefix}${p.nextId}`, { ...p, nextId: p.nextId + 1 }];
}
