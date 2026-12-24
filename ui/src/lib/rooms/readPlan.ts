import { DOOR, GLASS, STANDARD_WALL_M, WALL } from './constants';
import type { Size } from './geometry';
import { boxFilter, closeMask, openMask } from './morphology';
import type { RoomPlan } from './types';

/* Reading a floor plan picture: which pixels are walls, windows and doors. Sizes in the code are
   in metres and become pixels with the scale found from the walls. */

/* Ink levels: a grey below this is black ink, below the second one is dark ink. */
const BLACK_INK_MAX = 70;
const DARK_INK_MAX = 130;
/* A pixel that is see-through, or coloured by more than this, is a note on the plan, not a wall. */
const OPAQUE_ALPHA_MIN = 128;
const COLOUR_SPREAD_MAX = 50;
const PAPER_LEVEL = 255;
/* Walls at least this many pixels thick are the outer walls; below it the plan has no walls we trust. */
const MIN_WALL_PX = 5;
/* The outer walls are what is left after opening with a box of this share of the wall thickness. */
const OUTER_BOX_SHARE = 0.55;
/* With no wall to scale from and no width given, the building is taken as this many metres wide. */
const FALLBACK_WIDTH_M = 10;
/* Pieces of ink smaller than these (in metres) are letters or symbols, not parts of the plan. */
const SMALL_INK_M = 0.5;
const WORD_PIECE_M = 1.4;
/* Closing box that joins the letters of one wall. */
const JOIN_BOX_M = 0.1;
/* The bars that find straight walls: a long box along the wall, a thin box across it. */
const BAR_LONG_M = 0.42;
const BAR_THIN_M = 0.06;
/* Gaps between two pieces of one wall: the run of wall kept, the thin line, the width of the gap. */
const GAP_RUN_M = 0.38;
const GAP_THIN_M = 0.05;
const GAP_WIDTH_M = 0.23;
/* How far a gap may be bridged along the wall: a window is wide, a door is narrower. */
const WINDOW_BRIDGE_M = 2.8;
const DOOR_BRIDGE_M = 1.15;
/* Lines drawn across a window, or just beside it, are not walls: this box around the glass finds them. */
const NEAR_WINDOW_M = 0.16;

/** Make a box side an odd pixel count, at least 3, so it has a middle. */
function oddSize(pixels: number): number {
  return Math.max(3, Math.round(pixels) | 1);
}

/** A mask of the pixels where the test is true. */
function maskWhere(count: number, test: (index: number) => boolean): Uint8Array {
  const mask = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    mask[i] = test(i) ? 1 : 0;
  }
  return mask;
}

/** Grey level of each pixel; coloured, see-through and white pixels all become paper. */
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

/** Thickness, in pixels, of the usual black run: the half of all runs that are at least this thick. */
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
  /* Count the runs going down; each pixel of a run counts with its own sideways run, capped by the run down. */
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

/** Left and right columns of the outer walls. With none, the whole picture counts. */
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

/** Pixels per metre, from a width given by the user, from the wall, or from the fallback width. */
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

/** Flood fill of the 8-connected piece of mask that starts at `start`. Its pixels are left in `stack`. */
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

/** Removes small pieces of ink from the mask (in place), unless the hold mask marks them. */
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

/** Finds the gaps in walls: places where a straight run of wall stops, with a bridge across. */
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

/** Turns a plan picture into its walls, windows and doors. Pixels are labelled with WALL, GLASS or DOOR. */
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
  /* Letters whose strokes touch form a bar too; they are small and away from the outer walls. */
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
  /* Nothing outside the building counts. */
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
