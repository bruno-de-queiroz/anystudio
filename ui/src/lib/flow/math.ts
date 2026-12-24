import { MILLI, TENTHS_PER_SECOND } from './constants';

export const roundTenth = (x: number): number => Math.round(x * TENTHS_PER_SECOND) / TENTHS_PER_SECOND;

export const roundMilli = (x: number): number => Math.round(x * MILLI) / MILLI;

export const sumSeconds = (items: readonly { dur: number }[]): number =>
  roundMilli(items.reduce((a, f) => a + +f.dur, 0));

export const pluralize = (k: number, word: string): string => `${k} ${word}${k == 1 ? '' : 's'}`;
