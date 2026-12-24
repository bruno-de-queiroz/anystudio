import { expect, test } from 'vitest';
import { megapixels, sizeAt } from './sizes';

test('sizes are the same as in app.js', () => {
  expect(sizeAt([1344, 768], 1)).toEqual([1344, 768]);
  expect(sizeAt([1344, 768], 2)).toEqual([1856, 1056]);
  expect(megapixels('qwen')).toEqual([1, 1.5, 2]);
  expect(megapixels('pimage').at(-1)).toBe(4);
});
