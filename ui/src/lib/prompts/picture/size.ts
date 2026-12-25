import { formatSize } from '../../../model/formats';
import { megapixels, sizeAt } from '../../../model/sizes';
import type { Model } from './types';

export const aspectOf = (format: string): number => {
  const [w, h] = formatSize(format);
  return w / h;
};
export function frameMegapixels(model: Model, filmChoice: number | undefined): number {
  return Math.min(Number(filmChoice) || 2, megapixels(model).at(-1)!);
}

export { sizeAt };
