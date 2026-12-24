import { clamp, type Size } from '../shared';

/* Shape steps on a 0/1 mask. A box slides over each line of pixels: grow keeps a pixel when the box
   touches any 1, shrink keeps it only when the box is all 1. Pixels past the edge repeat the edge. */

function slideLine(
  source: Uint8Array,
  out: Uint8Array,
  first: number,
  step: number,
  length: number,
  before: number,
  size: number,
  grow: boolean,
): void {
  let sum = 0;
  for (let p = -before; p < size - before; p++) {
    sum += source[first + step * clamp(p, 0, length - 1)];
  }
  for (let p = 0; p < length; p++) {
    const keep = grow ? sum > 0 : sum === size;
    out[first + step * p] = keep ? 1 : 0;
    sum += source[first + step * clamp(p + size - before, 0, length - 1)];
    sum -= source[first + step * clamp(p - before, 0, length - 1)];
  }
}

export function boxFilter(
  mask: Uint8Array,
  size: Size,
  boxWidth: number,
  boxHeight: number,
  grow: boolean,
): Uint8Array {
  const { width, height } = size;
  const across = new Uint8Array(width * height);
  const leftReach = boxWidth >> 1;
  const upReach = boxHeight >> 1;
  for (let y = 0; y < height; y++) {
    slideLine(mask, across, y * width, 1, width, leftReach, boxWidth, grow);
  }
  const out = new Uint8Array(width * height);
  for (let x = 0; x < width; x++) {
    slideLine(across, out, x, width, height, upReach, boxHeight, grow);
  }
  return out;
}

export function openMask(mask: Uint8Array, size: Size, boxWidth: number, boxHeight: number): Uint8Array {
  const shrunk = boxFilter(mask, size, boxWidth, boxHeight, false);
  return boxFilter(shrunk, size, boxWidth, boxHeight, true);
}

export function closeMask(mask: Uint8Array, size: Size, boxWidth: number, boxHeight: number): Uint8Array {
  const grown = boxFilter(mask, size, boxWidth, boxHeight, true);
  return boxFilter(grown, size, boxWidth, boxHeight, false);
}
