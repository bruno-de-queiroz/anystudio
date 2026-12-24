import { removeFrames } from './frames';
import { assetById, type Holder, type Project } from './project';
import type { Id } from './types';

export function backgroundOf(p: Project, holder: Holder): Id | undefined {
  return holder.links.find((l) => assetById(p, l.a)?.t === 'Background')?.a;
}

export function removeScene(p: Project, id: number): Project {
  const gone = p.scenes.find((s) => s.id === id);
  if (!gone || p.scenes.length < 2) return p;
  const rest = p.scenes.filter((s) => s.id !== id);
  const set = backgroundOf(p, gone);
  const heir = gone.plan && set ? rest.find((s) => !s.plan && backgroundOf(p, s) === set) : undefined;
  return {
    ...removeFrames(p, new Set(p.frames.filter((f) => f.sc === id).map((f) => f.id))),
    scenes: heir ? rest.map((s) => (s === heir ? { ...s, plan: gone.plan } : s)) : rest,
  };
}
