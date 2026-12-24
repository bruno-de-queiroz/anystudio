import { DOOR, DOOR_HEIGHT_M, EYE_HEIGHT_M, GLASS, WALL, WALL_HEIGHT_M } from './constants';
import { clamp, FILM_WIDTH_MM } from '../shared';
import type { BoxSeen, RoomBox, RoomCamera, RoomPlan } from './types';

const HIT_BOX_ENTERED = 5;
const HIT_BOX_LEFT = 6;
const RAY_START_PX = 2;

const SKY_RGB: readonly number[] = [226, 226, 224];
const FLOOR_RGB: readonly number[] = [172, 160, 144];
const WALL_SHADE_DARK = 180;
const WALL_SHADE_LIGHT = 204;
const GLASS_FRAME_RGB: readonly number[] = [70, 72, 76];
const GLASS_PANE_RGB: readonly number[] = [250, 252, 255];
const BOX_BASE_RGB = [128, 126, 124];
const BOX_NEAR_EDGE_SHADE = 0.92;
const BOX_FAR_EDGE_SHADE = 0.8;
const BOX_TOP_SHADE = 1.06;
const MULLION_SPACING_M = 0.9;
const MULLION_WIDTH_M = 0.06;
const GLASS_EDGE_M = 0.06;
const GLASS_EDGE_MIN_PX = 2;
const BOX_TOP_MARGIN_PX = 1;
const FACE_LOOK_PX = 3;

export interface RoomViewResult {
  readonly pixels: Uint8ClampedArray;
  readonly seen: readonly BoxSeen[];
}

interface Canvas {
  readonly width: number;
  readonly height: number;
  readonly pixels: Uint8ClampedArray;
  readonly owner: Uint8Array;
}

interface ViewSetup {
  readonly canvas: Canvas;
  readonly plan: RoomPlan;
  readonly camera: RoomCamera;
  readonly boxes: readonly RoomBox[];
  readonly focal: number;
}

interface RayHit {
  readonly kind: number;
  readonly distance: number;
  readonly box: number;
  readonly x: number;
  readonly y: number;
}

interface Column {
  readonly x: number;
  readonly dx: number;
  readonly dy: number;
}

function paint(canvas: Canvas, x: number, y: number, rgb: readonly number[], owner: number): void {
  const at = y * canvas.width + x;
  const i = at * 4;
  canvas.pixels[i] = rgb[0];
  canvas.pixels[i + 1] = rgb[1];
  canvas.pixels[i + 2] = rgb[2];
  canvas.pixels[i + 3] = 255;
  canvas.owner[at] = owner;
}

function boxRgb(shade: number): readonly number[] {
  return [BOX_BASE_RGB[0] * shade, BOX_BASE_RGB[1] * shade, BOX_BASE_RGB[2] * shade];
}

function rowOf(view: ViewSetup, heightM: number, distance: number): number {
  const { height } = view.canvas;
  const { metresPerPixel } = view.plan;
  const raw = height / 2 - (heightM - EYE_HEIGHT_M) * metresPerPixel * view.focal / distance;
  return clamp(Math.round(raw), 0, height);
}

function boxAt(boxes: readonly RoomBox[], x: number, y: number): number {
  for (let k = 0; k < boxes.length; k++) {
    const b = boxes[k];
    if (x >= b[0] && x < b[2] && y >= b[1] && y < b[3]) return k;
  }
  return -1;
}

function glassRunsDown(plan: RoomPlan, x: number, y: number): boolean {
  const { width, labels, metresPerPixel } = plan;
  let across = 1;
  let down = 1;
  while (across < metresPerPixel && labels[y * width + x + across] === GLASS) across++;
  while (down < metresPerPixel && labels[(y + down) * width + x] === GLASS) down++;
  return down > across;
}

function castRay(plan: RoomPlan, camera: RoomCamera, column: Column, boxes: readonly RoomBox[], step: number): RayHit[] {
  const { width, height, labels } = plan;
  const far = Math.hypot(width, height);
  const hits: RayHit[] = [];
  let inDoor = false;
  let box = -1;
  for (let t = RAY_START_PX; t < far; t += step) {
    const x = (camera.x + t * column.dx) | 0;
    const y = (camera.y + t * column.dy) | 0;
    if (x < 0 || y < 0 || x >= width || y >= height) break;
    const k = boxAt(boxes, x, y);
    if (k !== box) {
      hits.push({ kind: k < 0 ? HIT_BOX_LEFT : HIT_BOX_ENTERED, distance: t, box: k < 0 ? box : k, x, y });
      box = k;
    }
    const label = labels[y * width + x];
    if (label === DOOR) {
      if (!inDoor) hits.push({ kind: DOOR, distance: t, box: 0, x, y });
      inDoor = true;
    } else {
      inDoor = false;
    }
    if (label === WALL || label === GLASS) {
      hits.push({ kind: label, distance: t, box: 0, x, y });
      break;
    }
  }
  return hits;
}

function wallShade(plan: RoomPlan, x: number, y: number, column: Column): number {
  const { width, labels } = plan;
  const lookRight = labels[y * width + Math.min(width - 1, x + FACE_LOOK_PX)];
  const lookLeft = labels[y * width + Math.max(0, x - FACE_LOOK_PX)];
  const side = Math.abs(lookRight === lookLeft ? column.dy : column.dx);
  return side === Math.abs(column.dy) ? WALL_SHADE_DARK : WALL_SHADE_LIGHT;
}

function paintWallHit(view: ViewSetup, column: Column, hit: RayHit): void {
  const { canvas, plan, focal } = view;
  const { metresPerPixel } = plan;
  const shade = wallShade(plan, hit.x, hit.y, column);
  const rgb = [shade, shade, shade];
  const top = rowOf(view, WALL_HEIGHT_M, hit.distance);
  const bottom = rowOf(view, 0, hit.distance);
  const doorTop = rowOf(view, DOOR_HEIGHT_M, hit.distance);
  if (hit.kind === WALL) {
    for (let y = top; y < bottom; y++) paint(canvas, column.x, y, rgb, 0);
  } else if (hit.kind === DOOR) {
    for (let y = top; y < doorTop; y++) paint(canvas, column.x, y, rgb, 0);
  } else {
    for (let y = top; y < doorTop; y++) paint(canvas, column.x, y, rgb, 0);
    const mullion =
      (glassRunsDown(plan, hit.x, hit.y) ? hit.y : hit.x) % (MULLION_SPACING_M * metresPerPixel) <
      MULLION_WIDTH_M * metresPerPixel;
    const edgePx = Math.max(GLASS_EDGE_MIN_PX, GLASS_EDGE_M * metresPerPixel * focal / hit.distance);
    for (let y = doorTop; y < bottom; y++) {
      const onFrame = mullion || y < doorTop + edgePx || y >= bottom - edgePx;
      paint(canvas, column.x, y, onFrame ? GLASS_FRAME_RGB : GLASS_PANE_RGB, 0);
    }
  }
}

function paintBoxFace(view: ViewSetup, column: Column, hit: RayHit, bottom: number): void {
  const { canvas, boxes } = view;
  const box = boxes[hit.box];
  const top = rowOf(view, box[4], hit.distance);
  const nearX = Math.min(Math.abs(hit.x - box[0]), Math.abs(hit.x - box[2]));
  const nearY = Math.min(Math.abs(hit.y - box[1]), Math.abs(hit.y - box[3]));
  const rgb = boxRgb(nearX < nearY ? BOX_NEAR_EDGE_SHADE : BOX_FAR_EDGE_SHADE);
  for (let y = top; y < bottom; y++) paint(canvas, column.x, y, rgb, hit.box + 1);
}

function paintBoxTop(view: ViewSetup, column: Column, hit: RayHit): void {
  const { canvas, camera, boxes, plan, focal } = view;
  const box = boxes[hit.box];
  const { metresPerPixel } = plan;
  const height = canvas.height;
  const top = rowOf(view, box[4], hit.distance);
  const rgb = boxRgb(BOX_TOP_SHADE);
  for (let y = top; y < height; y++) {
    const rayT = (EYE_HEIGHT_M - box[4]) * metresPerPixel * focal / (y - height / 2 + 0.5);
    const ax = camera.x + rayT * column.dx;
    const ay = camera.y + rayT * column.dy;
    const outside =
      ax < box[0] - BOX_TOP_MARGIN_PX ||
      ax > box[2] + BOX_TOP_MARGIN_PX ||
      ay < box[1] - BOX_TOP_MARGIN_PX ||
      ay > box[3] + BOX_TOP_MARGIN_PX;
    if (outside) break;
    paint(canvas, column.x, y, rgb, hit.box + 1);
  }
}

function paintHit(view: ViewSetup, column: Column, hit: RayHit): void {
  if (hit.kind === HIT_BOX_ENTERED) {
    paintBoxFace(view, column, hit, rowOf(view, 0, hit.distance));
  } else if (hit.kind === HIT_BOX_LEFT) {
    if (view.boxes[hit.box][4] < EYE_HEIGHT_M) paintBoxTop(view, column, hit);
  } else {
    paintWallHit(view, column, hit);
  }
}

function measureBoxes(canvas: Canvas, boxCount: number): BoxSeen[] {
  const pixelsCount = canvas.width * canvas.height;
  const counts = new Uint32Array(boxCount);
  const sumsOfX = new Float64Array(boxCount);
  for (let p = 0; p < pixelsCount; p++) {
    const owner = canvas.owner[p];
    if (owner >= 1) {
      counts[owner - 1]++;
      sumsOfX[owner - 1] += p % canvas.width;
    }
  }
  const seen: BoxSeen[] = [];
  for (let n = 0; n < boxCount; n++) {
    const count = counts[n];
    seen.push({
      share: count / pixelsCount,
      x: count ? sumsOfX[n] / count / canvas.width : 0,
    });
  }
  return seen;
}

export function drawRoomView(
  plan: RoomPlan,
  camera: RoomCamera,
  boxes: readonly RoomBox[],
  width: number,
  height: number,
): RoomViewResult {
  const canvas: Canvas = {
    width,
    height,
    pixels: new Uint8ClampedArray(width * height * 4),
    owner: new Uint8Array(width * height),
  };
  const view: ViewSetup = {
    canvas,
    plan,
    camera,
    boxes,
    focal: (width * camera.mm) / FILM_WIDTH_MM,
  };
  const angle = (camera.a * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  for (let x = 0; x < width; x++) {
    const u = (x - width / 2 + 0.5) / view.focal;
    const column: Column = { x, dx: cos - sin * u, dy: sin + cos * u };
    const step = 1 / Math.hypot(1, u);
    for (let y = 0; y < height; y++) {
      const rgb = y < height / 2 ? SKY_RGB : FLOOR_RGB;
      paint(canvas, x, y, rgb, 0);
    }
    const hits = castRay(plan, camera, column, boxes, step);
    for (let h = hits.length - 1; h >= 0; h--) {
      paintHit(view, column, hits[h]);
    }
  }
  return { pixels: canvas.pixels, seen: measureBoxes(canvas, boxes.length) };
}
