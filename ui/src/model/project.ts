import type { z } from 'zod';
import type { filmSchema, frameSchema, holderSchema, projectSchema, sceneSchema } from './schema';
import type { Asset, Id, Level, State } from './types';

export type Holder = z.infer<typeof holderSchema>;
export type Film = z.infer<typeof filmSchema>;
export type Scene = z.infer<typeof sceneSchema>;
export type Frame = z.infer<typeof frameSchema>;
export type Project = z.infer<typeof projectSchema>;

export type FramePlace = { level: 'frame'; id: number };
export type Place = { level: 'film' } | { level: 'scene'; id: number } | FramePlace;

export const assetById = (p: Project, id: Id): Asset | undefined => p.assets.find((a) => a.id === id);

export function stateById(p: Project, assetId: Id, stateId?: Id): { asset: Asset; state: State } {
  const asset = assetById(p, assetId);
  const state = asset?.states.find((s) => s.id === (stateId ?? asset.states[0]!.id));
  if (!asset || !state) throw new Error(`No state ${stateId} of asset ${assetId}`);
  return { asset, state };
}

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

export function changeHolder(p: Project, at: Place, change: (h: Holder) => Holder): Project {
  if (at.level === 'film') return { ...p, film: change(p.film) as Film };
  const key = at.level === 'scene' ? 'scenes' : 'frames';
  return { ...p, [key]: p[key].map((h) => (h.id === at.id ? change(h) : h)) };
}

export function changeHolders(p: Project, change: (h: Holder) => Holder): Project {
  return {
    ...p,
    film: change(p.film) as Film,
    scenes: p.scenes.map((s) => change(s) as Scene),
    frames: p.frames.map((f) => change(f) as Frame),
  };
}

export function newId(p: Project, prefix: 'a' | 's' | 'v'): [Id, Project] {
  return [`${prefix}${p.nextId}`, { ...p, nextId: p.nextId + 1 }];
}
