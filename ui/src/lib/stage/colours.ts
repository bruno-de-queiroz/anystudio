import { SHADE_FACTOR, type ShadeName } from '../poses';

export const shade = (c: string, t: number): string =>
  '#' +
  [1, 3, 5]
    .map((i) => {
      const v = parseInt(c.substr(i, 2), 16);
      return Math.round(t > 1 ? v + (255 - v) * (t - 1) : v * t)
        .toString(16)
        .padStart(2, '0');
    })
    .join('');

export const FIGURE_COLOURS: [string, string][] = [
  ['plain grey', '#9b9ca1'],
  ['brownish grey', '#a08a78'],
  ['bluish grey', '#76889c'],
  ['greenish grey', '#7f947f'],
  ['reddish grey', '#a07c7c'],
  ['purplish grey', '#8b7f9c'],
];

export function limbColour(order: number, name: ShadeName): string {
  const base = FIGURE_COLOURS[order % FIGURE_COLOURS.length]![1];
  return name === 'base' ? base : shade(base, SHADE_FACTOR[name]);
}

export const GREY = {
  floor: '#6a6b6f',
  top: '#7c7d81',
  walls: ['#a2a3a7', '#8d8e92', '#b0b1b5', '#97989c'],
  window: '#c9d3da',
  bar: '#4a4b4f',
  door: '#55565a',
  block: '#c3bfb6',
};

export const GRIP_FILL = '#e6ff4d';
export const DARK = '#17181b';
export const PLAIN_PROP = '#9b9ca1';
export const EMPTY = '#78797d';
