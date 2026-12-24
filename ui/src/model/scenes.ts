import { removeFrames } from './frames';
import type { Project } from './project';

export function removeScene(p: Project, id: number): Project {
  if (!p.scenes.some((s) => s.id === id) || p.scenes.length < 2) return p;
  return {
    ...removeFrames(p, new Set(p.frames.filter((f) => f.sc === id).map((f) => f.id))),
    scenes: p.scenes.filter((s) => s.id !== id),
  };
}
