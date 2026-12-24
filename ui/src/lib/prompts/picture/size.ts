/* Sizes of the pictures: the formats of the film, the megapixels of a model, and the seed. */
import { formatSize } from '../../../model/formats';
import { megapixels, sizeAt } from '../../../model/sizes';
import type { Model } from './types';

/** The seed when the film has none. */
export const DEFAULT_SEED = 21;

export const aspectOf = (format: string): number => {
  const [w, h] = formatSize(format);
  return w / h;
};
/** The megapixels of a frame's picture: the film's choice, at most what the model can do. */
export function frameMegapixels(model: Model, filmChoice: number | undefined): number {
  return Math.min(Number(filmChoice) || 2, megapixels(model).at(-1)!);
}

export { sizeAt };

/** The seed of a frame's picture: the film's own when it has a whole number, else the default. */
export function seedOf(filmSeed: number | undefined): number {
  return Number.isInteger(filmSeed) && filmSeed! >= 0 ? filmSeed! : DEFAULT_SEED;
}
