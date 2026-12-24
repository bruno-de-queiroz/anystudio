import { removeFrames } from './frames';
import { resolve } from './links';
import type { Project } from './project';
import type { Id } from './types';

export function backgroundOf(p: Project, scene: number): Id | undefined {
  return resolve(p, { level: 'scene', id: scene }).find((r) => r.asset.t === 'Background')?.asset.id;
}

export function removeScene(p: Project, id: number): Project {
  const gone = p.scenes.find((s) => s.id === id);
  if (!gone || p.scenes.length < 2) return p;
  const rest = p.scenes.filter((s) => s.id !== id);
  const set = backgroundOf(p, id);
  const heir = gone.plan && set ? rest.find((s) => !s.plan && backgroundOf(p, s.id) === set) : undefined;
  return {
    ...removeFrames(p, new Set(p.frames.filter((f) => f.sc === id).map((f) => f.id))),
    scenes: heir ? rest.map((s) => (s === heir ? { ...s, plan: gone.plan } : s)) : rest,
  };
}
