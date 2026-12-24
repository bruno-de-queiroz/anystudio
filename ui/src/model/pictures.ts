/* The pictures of the frames: their versions, and which files nothing uses any more. */
import type { Frame, Project } from './project';

export const versionsOf = (f: Frame): string[] => (f.vers as string[] | undefined) ?? (f.img ? [f.img as string] : []);

/** Every picture of the film: of the frames and of the assets. */
export function projectPictures(p: Project): string[] {
  const frames = p.frames.flatMap(versionsOf);
  const assets = p.assets
    .filter((a) => a.t !== 'Sound')
    .flatMap((a) => a.states.flatMap((s) => s.views.map((v) => v.i)));
  return [...new Set([...frames, ...assets].filter(Boolean))];
}

/** Takes versions out of one frame, with what was noted about them. The one in use gives way to its neighbour. */
export function removeFrameVersions(p: Project, frame: number, files: string[]): Project {
  return {
    ...p,
    frames: p.frames.map((f) => {
      if (f.id !== frame) return f;
      const all = versionsOf(f);
      const vers = all.filter((i) => !files.includes(i));
      if (!vers.length) return f;
      const at = all.indexOf(f.img as string);
      const img = files.includes(f.img as string) ? vers[Math.max(0, at - 1)]! : (f.img as string);
      const out: Record<string, unknown> = { ...f, vers, img, v: vers.indexOf(img) };
      for (const key of ['made', 'with', 'seeds', 'pf']) {
        const map = out[key] as Record<string, unknown> | undefined;
        if (map) out[key] = Object.fromEntries(Object.entries(map).filter(([i]) => !files.includes(i)));
      }
      if (files.includes((out.found as { img?: string } | undefined)?.img ?? '')) delete out.found;
      return out as Frame;
    }),
  };
}

/** Of these files, those that nothing in the film names. */
export function unusedFiles(p: Project, files: string[]): string[] {
  const rest = JSON.stringify(p, (k, v) => (k === 'with' ? undefined : v));
  return files.filter((i) => !rest.includes(JSON.stringify(i)));
}
