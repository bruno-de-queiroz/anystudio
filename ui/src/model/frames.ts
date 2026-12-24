import type { Frame, Project } from './project';

export const frameById = (p: Project, id: unknown): Frame | undefined => p.frames.find((f) => f.id === id);

export function removeFrames(p: Project, ids: ReadonlySet<number>): Project {
  if (!p.frames.some((f) => ids.has(f.id))) return p;
  const trans = { ...(p.trans as Record<number, unknown> | undefined) };
  p.frames.forEach((f, i) => {
    const next = p.frames[i + 1];
    if (ids.has(f.id) || (next && ids.has(next.id))) delete trans[f.id];
  });
  const frames = p.frames
    .filter((f) => !ids.has(f.id))
    .map((f) => {
      const like = f.like as number[] | undefined;
      if (!like?.some((x) => ids.has(x))) return f;
      const left = like.filter((x) => !ids.has(x));
      const out: Frame = { ...f, like: left };
      if (!left.length) delete out.like;
      return out;
    });
  return { ...p, frames, ...(p.trans !== undefined && { trans }) };
}

export const removeFrame = (p: Project, id: number): Project => removeFrames(p, new Set([id]));
