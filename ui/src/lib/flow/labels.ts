/* The short texts of the flow. Only the words and numbers; the screen adds the markup */
import { clipFilmSeconds, filmDuration } from './timing';
import { pluralize, roundTenth, sumSeconds } from './math';
import type { FilmData, Frame, FlowMode } from './types';

/* where the flow is shown: the whole film, one scene or one frame */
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

/* the film time of a frame when it differs from its own length, rounded to a tenth. Null when it does not differ */
export function playedChange(film: FilmData, f: Frame): number | null {
  const played = roundTenth(filmDuration(film, f));
  return played != roundTenth(+f.dur) ? played : null;
}

/* the end labels of the plot: on the pacing curve up is quick, on the speed curve up is fast */
export const curveEndLabels = (mode: FlowMode): [string, string] => (mode === 'pace' ? ['Quick', 'Long'] : ['Fast', 'Slow']);

/* a point read by screen readers: its factor, and what the height means */
export const pointValueText = (y: number, mode: FlowMode): string =>
  `${(2 ** y).toFixed(2)} times ${mode === 'pace' ? 'as quick' : 'the speed'}`;
