import { MILLI, TENTHS_PER_SECOND } from './constants';

/* round to a tenth of a second, as the labels show */
export const roundTenth = (x: number): number => Math.round(x * TENTHS_PER_SECOND) / TENTHS_PER_SECOND;

/* round to a thousandth, so sums do not show float noise */
export const roundMilli = (x: number): number => Math.round(x * MILLI) / MILLI;

export const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/* the length of some frames, rounded to a thousandth */
export const sumSeconds = (items: readonly { dur: number }[]): number =>
  roundMilli(items.reduce((a, f) => a + +f.dur, 0));

/* "1 frame", "2 frames" */
export const pluralize = (k: number, word: string): string => `${k} ${word}${k == 1 ? '' : 's'}`;
