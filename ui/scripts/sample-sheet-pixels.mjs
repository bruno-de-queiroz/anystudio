/* Sheets as plain pixels, for the parts that run without a browser */
import { SHEETS } from './sample-stage.mjs';

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

export function sampleSheetPixels(name) {
  const width = 600;
  const height = 400;
  const data = new Uint8ClampedArray(width * height * 4).fill(233);
  /* six views in two rows, or the pieces of a sheet at half the size */
  const pieces =
    name === 'six'
      ? [0, 1, 2, 3, 4, 5].map((k) => [80 + (k % 3) * 360, 60 + Math.floor(k / 3) * 380, 200 + k * 10, 300, ['#702020', '#207020', '#202070', '#707020', '#702070', '#207070'][k]])
      : SHEETS[name];
  for (const [x, y, w, h, colour] of pieces) {
    const c = rgb(colour);
    for (let j = y >> 1; j < (y + h) >> 1; j++)
      for (let i = x >> 1; i < (x + w) >> 1; i++) data.set([...c, 255], (j * width + i) * 4);
  }
  for (let i = 3; i < data.length; i += 4) data[i] = 255;
  return { width, height, data };
}
