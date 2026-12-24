import { MB_BYTES, MEGABYTE_DECIMALS_BELOW } from './constants';
import { clipsOf } from './film';
import type { FilmData, Frame } from './types';

export interface StoredFile {
  file: string;
  size: number;
}

export function clipFileRegex(ids: readonly number[]): RegExp {
  return RegExp(`^clips/(clip|preview)-(${ids.join('|') || 'none'})(-\\d+)?\\.mp4$`);
}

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

export const totalMegabytes = (files: readonly StoredFile[]): number =>
  files.reduce((a, x) => a + x.size, 0) / MB_BYTES;

export const megabyteText = (mb: number): string =>
  mb < MEGABYTE_DECIMALS_BELOW ? mb.toFixed(1) : String(Math.round(mb));

export function rendersWithout(renders: Record<string, string>, files: readonly string[]): Record<string, string> {
  return Object.fromEntries(Object.entries(renders).filter(([, file]) => !files.includes(file)));
}
