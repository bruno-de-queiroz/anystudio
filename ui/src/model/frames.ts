import type { Frame, Project } from './project';

/** A frame goes with its joins (its own and the one into it) and the references other frames had to it. */
export function removeFrame(p: Project, id: number): Project {
  const at = p.frames.findIndex((f) => f.id === id);
  if (at < 0) return p;
  const trans = { ...(p.trans as Record<number, unknown> | undefined) };
  delete trans[id];
  if (at > 0) delete trans[p.frames[at - 1]!.id];
  const frames = p.frames
    .filter((f) => f.id !== id)
    .map((f) => {
      const like = f.like as number[] | undefined;
      if (!like?.includes(id)) return f;
      const left = like.filter((x) => x !== id);
      const out: Frame = { ...f, like: left };
      if (!left.length) delete out.like;
      return out;
    });
  return { ...p, frames, ...(p.trans !== undefined && { trans }) };
}
