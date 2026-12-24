/* What deleting a scene takes with it: its frames, joins, clip files and the floor plan it passes on */
import { MB_BYTES, MEGABYTE_DECIMALS_BELOW } from './constants';
import { clipsOf } from './film';
import type { FilmData, Frame, Joins, Scene } from './types';

export interface StoredFile {
  file: string;
  size: number;
}

/* the clip and preview files of one scene's frames, by their ids */
export function clipFileRegex(ids: readonly number[]): RegExp {
  return RegExp(`^clips/(clip|preview)-(${ids.join('|') || 'none'})(-\\d+)?\\.mp4$`);
}

/* the files that belong to a scene and nothing else. A file another frame or clip still uses is kept */
export function sceneClipFiles(
  film: FilmData,
  sceneFrames: readonly Frame[],
  files: readonly StoredFile[],
  previewOf: (f: Frame) => string | undefined,
): StoredFile[] {
  const inScene = new Set(sceneFrames);
  const clips = clipsOf(film);
  const touchesScene = (c: readonly Frame[]) => c.some((f) => inScene.has(f));
  const kept = new Set<string | undefined>([
    ...film.frames.filter((f) => !inScene.has(f)).map((f) => previewOf(f)),
    ...clips.filter((c) => !touchesScene(c)).map((c) => film.rendered(c)),
  ]);
  const own = new Set(clips.filter(touchesScene).map((c) => film.rendered(c)));
  const pattern = clipFileRegex(sceneFrames.map((f) => f.id));
  return files.filter((x) => (pattern.test(x.file) || own.has(x.file)) && !kept.has(x.file));
}

/* the size of files in megabytes, the way the dialog counts them */
export const totalMegabytes = (files: readonly StoredFile[]): number =>
  files.reduce((a, x) => a + x.size, 0) / MB_BYTES;

/* a size as the dialog shows it: one decimal under ten megabytes, whole numbers above */
export const megabyteText = (mb: number): string =>
  mb < MEGABYTE_DECIMALS_BELOW ? mb.toFixed(1) : String(Math.round(mb));

/* the film without a scene: its frames and the joins that touch them, the frame before the scene included */
export function filmWithoutScene(film: FilmData, sceneId: number): FilmData {
  const joins: Joins = { ...film.joins };
  film.frames.forEach((f, i) => {
    if (f.sc === sceneId || film.frames[i + 1]?.sc === sceneId) delete joins[f.id];
  });
  return {
    ...film,
    frames: film.frames.filter((f) => f.sc !== sceneId),
    scenes: film.scenes.filter((s) => s.id !== sceneId),
    joins,
  };
}

/* the scene that takes over a floor plan from a deleted scene. It must share the set and have no plan yet */
export function planHeirId(remaining: readonly Scene[], gone: Scene, hasPlan: (s: Scene) => boolean): number | undefined {
  if (!gone.plan) return undefined;
  const set = gone.d?.art?.set;
  const heir = remaining.find((s) => !s.plan && set && s.d?.art?.set === set);
  return heir && !hasPlan(heir) ? heir.id : undefined;
}

/* the renders that are not among the deleted files */
export function rendersWithout(renders: Record<string, string>, files: readonly string[]): Record<string, string> {
  return Object.fromEntries(Object.entries(renders).filter(([, file]) => !files.includes(file)));
}
