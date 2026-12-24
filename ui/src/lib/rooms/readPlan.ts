import { DOOR, GLASS, STANDARD_WALL_M, WALL } from './constants';
import type { Size } from '../shared';
import { boxFilter, closeMask, openMask } from './morphology';
import type { RoomPlan } from './types';

const BLACK_INK_MAX = 70;
const DARK_INK_MAX = 130;
const OPAQUE_ALPHA_MIN = 128;
const COLOUR_SPREAD_MAX = 50;
const PAPER_LEVEL = 255;
const MIN_WALL_PX = 5;
const OUTER_BOX_SHARE = 0.55;
const FALLBACK_WIDTH_M = 10;
const SMALL_INK_M = 0.5;
const WORD_PIECE_M = 1.4;
const JOIN_BOX_M = 0.1;
const BAR_LONG_M = 0.42;
const BAR_THIN_M = 0.06;
const GAP_RUN_M = 0.38;
const GAP_THIN_M = 0.05;
const GAP_WIDTH_M = 0.23;
const WINDOW_BRIDGE_M = 2.8;
const DOOR_BRIDGE_M = 1.15;
const NEAR_WINDOW_M = 0.16;

function oddSize(pixels: number): number {
  return Math.max(3, Math.round(pixels) | 1);
}

function maskWhere(count: number, test: (index: number) => boolean): Uint8Array {
  const mask = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    mask[i] = test(i) ? 1 : 0;
  }
  return mask;
}

function greyLevels(pixels: ArrayLike<number>, count: number): Uint8Array {
  const grey = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    const red = pixels[i * 4];
    const green = pixels[i * 4 + 1];
    const blue = pixels[i * 4 + 2];
    const alpha = pixels[i * 4 + 3];
    const spread = Math.max(red, green, blue) - Math.min(red, green, blue);
    grey[i] = alpha < OPAQUE_ALPHA_MIN || spread > COLOUR_SPREAD_MAX ? PAPER_LEVEL : (red + green + blue) / 3;
  }
  return grey;
}

function typicalWallThickness(black: Uint8Array, size: Size): number {
  const { width, height } = size;
  const acrossRun = new Uint16Array(width * height);
  for (let y = 0; y < height; y++) {
    let x = 0;
    while (x < width) {
      if (!black[y * width + x]) {
        x++;
        continue;
      }
      let end = x;
      while (end < width && black[y * width + end]) end++;
      acrossRun.fill(end - x, y * width + x, y * width + end);
      x = end;
    }
  }
  const histogram = new Uint32Array(Math.max(width, height) + 1);
  for (let x = 0; x < width; x++) {
    let y = 0;
    while (y < height) {
      if (!black[y * width + x]) {
        y++;
        continue;
      }
      let end = y;
      while (end < height && black[end * width + x]) end++;
      for (let k = y; k < end; k++) {
        histogram[Math.min(acrossRun[k * width + x], end - y)]++;
      }
      y = end;
    }
  }
  let all = 0;
  histogram.forEach((count) => (all += count));
  let sum = 0;
  for (let k = histogram.length - 1; k > 0; k--) {
    sum += histogram[k];
    if (sum >= all / 2) return k;
  }
  return 0;
}

function outerBounds(outer: Uint8Array, size: Size): { left: number; right: number } {
  const { width, height } = size;
  let left = width;
  let right = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (outer[y * width + x]) {
        if (x < left) left = x;
        if (x > right) right = x;
      }
    }
  }
  if (right <= left) return { left: 0, right: width - 1 };
  return { left, right };
}

function metresPerPixel(
  plannedWidth: number | undefined,
  bounds: { left: number; right: number },
  wallPx: number,
): number {
  const span = bounds.right - bounds.left + 1;
  if (plannedWidth) return span / plannedWidth;
  if (wallPx >= MIN_WALL_PX) return wallPx / STANDARD_WALL_M;
  return span / FALLBACK_WIDTH_M;
}

interface Piece {
  count: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  held: boolean;
}

function fillPiece(
  mask: Uint8Array,
  size: Size,
  start: number,
  seen: Uint8Array,
  stack: Int32Array,
  hold: Uint8Array | undefined,
): Piece {
  const { width, height } = size;
  const piece: Piece = { count: 1, minX: width, maxX: 0, minY: height, maxY: 0, held: false };
  let next = 1;
  let read = 0;
  stack[0] = start;
  seen[start] = 1;
  while (read < next) {
    const p = stack[read++];
    const x = p % width;
    const y = (p / width) | 0;
    if (hold?.[p]) piece.held = true;
    if (x < piece.minX) piece.minX = x;
    if (x > piece.maxX) piece.maxX = x;
    if (y < piece.minY) piece.minY = y;
    if (y > piece.maxY) piece.maxY = y;
    for (let dy = -1; dy < 2; dy++) {
      for (let dx = -1; dx < 2; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        const q = ny * width + nx;
        if (nx >= 0 && ny >= 0 && nx < width && ny < height && mask[q] && !seen[q]) {
          seen[q] = 1;
          stack[next++] = q;
        }
      }
    }
  }
  piece.count = next;
  return piece;
}

function dropSmallPieces(
  mask: Uint8Array,
  size: Size,
  metres: number,
  limitM: number,
  hold?: Uint8Array,
): Uint8Array {
  const count = size.width * size.height;
  const seen = new Uint8Array(count);
  const stack = new Int32Array(count);
  for (let i = 0; i < count; i++) {
    if (!mask[i] || seen[i]) continue;
    const piece = fillPiece(mask, size, i, seen, stack, hold);
    const span = Math.max(piece.maxX - piece.minX, piece.maxY - piece.minY);
    if (!piece.held && span < limitM * metres) {
      for (let k = 0; k < piece.count; k++) mask[stack[k]] = 0;
    }
  }
  return mask;
}

function findOpenings(
  mask: Uint8Array,
  size: Size,
  metres: number,
  bridgeM: number,
  exclude?: Uint8Array,
): Uint8Array {
  const count = size.width * size.height;
  const found = new Uint8Array(count);
  const runPx = oddSize(GAP_RUN_M * metres);
  const thinPx = oddSize(GAP_THIN_M * metres);
  const gapPx = oddSize(GAP_WIDTH_M * metres);
  const bridgePx = oddSize(bridgeM * metres);
  for (const alongX of [true, false]) {
    const kept = alongX
      ? openMask(mask, size, runPx, thinPx)
      : openMask(mask, size, thinPx, runPx);
    const bridged = alongX
      ? closeMask(kept, size, bridgePx, 1)
      : closeMask(kept, size, 1, bridgePx);
    const gap = maskWhere(
      count,
      (i) => bridged[i] === 1 && kept[i] === 0 && mask[i] === 0 && !exclude?.[i],
    );
    const narrow = alongX ? openMask(gap, size, gapPx, thinPx) : openMask(gap, size, thinPx, gapPx);
    for (let i = 0; i < count; i++) {
      if (narrow[i]) found[i] = 1;
    }
  }
  return found;
}

export function readPlan(
  pixels: ArrayLike<number>,
  width: number,
  height: number,
  plannedWidth?: number,
): RoomPlan {
  const size: Size = { width, height };
  const count = width * height;
  const grey = greyLevels(pixels, count);
  const black = maskWhere(count, (i) => grey[i] < BLACK_INK_MAX);
  const wallPx = typicalWallThickness(black, size);
  const outerPx = oddSize(wallPx * OUTER_BOX_SHARE);
  const outer =
    wallPx >= MIN_WALL_PX ? openMask(black, size, outerPx, outerPx) : new Uint8Array(count);
  const bounds = outerBounds(outer, size);
  const metres = metresPerPixel(plannedWidth, bounds, wallPx);

  const dark = dropSmallPieces(
    maskWhere(count, (i) => grey[i] < DARK_INK_MAX),
    size,
    metres,
    SMALL_INK_M,
  );
  const joinPx = oddSize(JOIN_BOX_M * metres);
  const joined = closeMask(dark, size, joinPx, joinPx);
  const barLongPx = oddSize(BAR_LONG_M * metres);
  const barThinPx = oddSize(BAR_THIN_M * metres);
  const horizontal = openMask(joined, size, barLongPx, barThinPx);
  const vertical = openMask(joined, size, barThinPx, barLongPx);
  const wall = dropSmallPieces(
    maskWhere(count, (i) => horizontal[i] === 1 || vertical[i] === 1 || outer[i] === 1),
    size,
    metres,
    WORD_PIECE_M,
    outer,
  );

  const glass = findOpenings(outer, size, metres, WINDOW_BRIDGE_M);
  const door = findOpenings(wall, size, metres, DOOR_BRIDGE_M, glass);
  const nearPx = oddSize(NEAR_WINDOW_M * metres);
  const nearGlass = boxFilter(glass, size, nearPx, nearPx, true);

  const labels = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    if (outer[i]) labels[i] = WALL;
    else if (glass[i]) labels[i] = GLASS;
    else if (wall[i] && !nearGlass[i]) labels[i] = WALL;
    else if (door[i]) labels[i] = DOOR;
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (x < bounds.left || x > bounds.right) labels[y * width + x] = 0;
    }
  }
  return {
    width,
    height,
    grey,
    labels,
    metresPerPixel: metres,
    left: bounds.left,
    right: bounds.right,
    wallsFound: wallPx >= MIN_WALL_PX,
  };
}
