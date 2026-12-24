/* Sizes of the pictures: the formats of the film, the megapixels of a model, and the seed. */
import type { Model } from './types';

/** Width and height of each format of the film, in pixels at one megapixel. */
export const FORMATS: Record<string, [number, number]> = {
  '16:9': [1344, 768],
  '1.85:1': [1376, 736],
  '2.39:1': [1568, 672],
  '4:3': [1024, 768],
  '1:1': [768, 768],
  '4:5': [768, 960],
  '9:16': [768, 1344],
};

/** The seed when the film has none. */
export const DEFAULT_SEED = 21;

export const aspectOf = (format: string): number => {
  const [w, h] = FORMATS[format]!;
  return w / h;
};

/** The megapixels a model can paint in. P-Image goes higher. */
export const megapixelChoices = (model: Model): number[] => (model === 'pimage' ? [1, 1.5, 2, 3, 4] : [1, 1.5, 2]);

/** The size of a picture at some megapixels: the same shape, sides in steps of 32. */
export function sizeAt(size: [number, number], megapixels: number): [number, number] {
  if (megapixels === 1) return size;
  const k = Math.sqrt((megapixels * 1e6) / (size[0] * size[1]));
  return [size[0], size[1]].map((x) => Math.round((x * k) / 32) * 32) as [number, number];
}

/** The megapixels of a frame's picture: the film's choice, at most what the model can do. */
export function frameMegapixels(model: Model, filmChoice: number | undefined): number {
  return Math.min(Number(filmChoice) || 2, megapixelChoices(model).at(-1)!);
}

/** The seed of a frame's picture: the film's own when it has a whole number, else the default. */
export function seedOf(filmSeed: number | undefined): number {
  return Number.isInteger(filmSeed) && filmSeed! >= 0 ? filmSeed! : DEFAULT_SEED;
}
