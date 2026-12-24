import { OVERLAP_FX_KINDS } from './constants';
import { clipsOf } from './film';
import { roundTenth, sumSeconds } from './math';
import { clipSpeedSamples, filmDuration } from './timing';
import { filmEffectAfter, filmEffectSeconds } from './transitions';
import type { FilmData, Frame, Transition } from './types';

/* one clip as the film sees it: its length, its speed samples and the film effect it ends with */
export interface ClipSummary {
  seconds: number;
  speed?: number[];
  next?: Transition;
}

export function clipSummaries(film: FilmData): ClipSummary[] {
  return clipsOf(film).map((c) => {
    const speed = clipSpeedSamples(film, c);
    const next = filmEffectAfter(film, c[c.length - 1]);
    return {
      seconds: sumSeconds(c),
      ...(speed && { speed }),
      ...(next && { next }),
    };
  });
}

/* the text that identifies the film's speeds. Null when nothing is slowed or sped up, so the clips keep their key */
export function flowKeyPayload(film: FilmData): string | null {
  const clips = clipSummaries(film);
  return clips.some((x) => x.speed || x.next) ? JSON.stringify(clips) : null;
}

/* the key of the film's speeds: a bar and the hash of the payload. The hash function is given by the caller */
export function flowKey(film: FilmData, hash: (text: string) => string | number): string {
  const payload = flowKeyPayload(film);
  return payload === null ? '' : `|${hash(payload)}`;
}

/* where one frame lies in the film. a is its start and b its end. A dissolve or wipe lets the next frame start over its last part */
export interface FrameSpan {
  f: Frame;
  a: number;
  b: number;
  x: Transition | null;
  n: number;
}

export function frameSpans(film: FilmData): FrameSpan[] {
  let start = 0;
  return film.frames.map((f) => {
    const end = start + filmDuration(film, f);
    const x = filmEffectAfter(film, f);
    const n = x ? filmEffectSeconds(film, f) : 0;
    const span: FrameSpan = { f, a: start, b: end, x, n };
    const overlaps = !!x && (OVERLAP_FX_KINDS as readonly string[]).includes(x.k);
    start = end - (overlaps ? n : 0);
    return span;
  });
}

/* the length of the whole film in seconds */
export const filmLength = (film: FilmData): number => frameSpans(film).at(-1)?.b || 0;

/* the film's length as the header says it: the frames' own time, and how long it plays when the speed changes it */
export function filmSaysText(film: FilmData): string {
  const a = roundTenth(sumSeconds(film.frames));
  const b = roundTenth(filmLength(film));
  return a == b ? `${a} s` : `${a} s plays in ${b} s`;
}
