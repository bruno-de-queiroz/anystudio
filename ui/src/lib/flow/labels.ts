import { clipFilmSeconds, filmDuration } from './timing';
import { pluralize, roundTenth, sumSeconds } from './math';
import type { FilmData, Frame, FlowMode } from './types';

export type ViewLevel = 'film' | 'scene' | 'frame';

/* the one line that says what a scene's flow does. With a pace curve and equal times it counts frames instead of seconds */
export function flowSaysText(film: FilmData, frames: readonly Frame[], mode: FlowMode, level: ViewLevel): string {
  const planned = roundTenth(sumSeconds(frames));
  const played = roundTenth(clipFilmSeconds(film, frames));
  if (mode === 'pace' && planned == played) {
    return level === 'film' ? `${planned} s` : pluralize(frames.length, 'frame');
  }
  if (planned == played) return `${planned} s${level === 'film' ? '' : ', normal speed'}`;
  return `${planned} s plays in ${played} s`;
}

export function playedChange(film: FilmData, f: Frame): number | null {
  const played = roundTenth(filmDuration(film, f));
  return played != roundTenth(+f.dur) ? played : null;
}

export const curveEndLabels = (mode: FlowMode): [string, string] => (mode === 'pace' ? ['Quick', 'Long'] : ['Fast', 'Slow']);

export const pointValueText = (y: number, mode: FlowMode): string =>
  `${(2 ** y).toFixed(2)} times ${mode === 'pace' ? 'as quick' : 'the speed'}`;
