/** Scenes: the background a scene is set in, and taking a scene out with its frames. */
import { assetById, type Project } from './project';
import type { Holder } from './project';
import type { Id } from './types';

/** The set of a scene: the first background it links to. */
export function backgroundOf(p: Project, holder: Holder): Id | undefined {
  return holder.links.find((l) => assetById(p, l.a)?.t === 'Background')?.a;
}

/** The scene and its frames are gone. Its floor plan goes to a scene of the same set that has none. The last scene stays. */
export function removeScene(p: Project, id: number): Project {
  const gone = p.scenes.find((s) => s.id === id);
  if (!gone || p.scenes.length < 2) return p;
  const rest = p.scenes.filter((s) => s.id !== id);
  const set = backgroundOf(p, gone);
  const heir = gone.plan && set ? rest.find((s) => !s.plan && backgroundOf(p, s) === set) : undefined;
  return {
    ...p,
    scenes: heir ? rest.map((s) => (s === heir ? { ...s, plan: gone.plan } : s)) : rest,
    frames: p.frames.filter((f) => f.sc !== id),
  };
}
