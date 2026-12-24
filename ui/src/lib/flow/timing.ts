import { SAMPLES_PER_SECOND } from './constants';
import { curveFn, isFlat } from './curve';
import { roundMilli, sumSeconds } from './math';
import { sceneOf, sceneFrames } from './film';
import type { FilmData, Frame } from './types';

export type FrameSpeed = (t: number) => number;

export function frameSpeed(film: FilmData, f: Frame): FrameSpeed | null {
  const scene = sceneOf(film, f.sc);
  if (!scene || isFlat(scene.speed)) return null;
  const frames = sceneFrames(film, scene);
  const total = sumSeconds(frames);
  const before = sumSeconds(frames.slice(0, frames.indexOf(f)));
  const v = curveFn(scene.speed);
  return (t: number) => v((before + t) / total);
}

export function playedSeconds(speed: FrameSpeed | null, dur: number): number {
  if (!speed) return dur;
  const n = Math.max(1, Math.round(dur * SAMPLES_PER_SECOND));
  let s = 0;
  for (let k = 0; k < n; k++) {
    s += ((1 / speed((k / n) * dur) + 1 / speed(((k + 1) / n) * dur)) / 2) * dur / n;
  }
  return s;
}

export const filmDuration = (film: FilmData, f: Frame): number => playedSeconds(frameSpeed(film, f), +f.dur);

export const clipFilmSeconds = (film: FilmData, clip: readonly Frame[]): number =>
  clip.reduce((a, f) => a + filmDuration(film, f), 0);

export function clipSpeedSamples(film: FilmData, clip: readonly Frame[]): number[] | null {
  const speeds = clip.map((f) => frameSpeed(film, f));
  if (!speeds.some(Boolean)) return null;
  const total = sumSeconds(clip);
  const n = Math.max(2, Math.round(total * SAMPLES_PER_SECOND) + 1);
  return Array.from({ length: n }, (_, k) => {
    let t = ((k / (n - 1)) * total);
    let i = 0;
    while (i < clip.length - 1 && t >= +clip[i].dur) t -= +clip[i++].dur;
    const v = speeds[i]?.(Math.min(t, +clip[i].dur)) ?? 1;
    return roundMilli(v);
  });
}
