/* Edits of a curve. Each one returns a new curve and leaves the input as it was */
import {
  DERIVATIVE_STEP,
  MAX_DOUBLINGS,
  MIN_FRAME_SECONDS,
  MIN_HANDLE_REACH,
  MIN_POINT_GAP,
  NEW_HANDLE_SHARE,
  SLOPE_WINDOW,
  SNAP_TO_FLAT,
} from './constants';
import { cloneCurve, curveFn } from './curve';
import { clamp } from '../shared';
import { roundTenth } from './math';
import type { Curve, Handle } from './types';

/* the first and the last point stay at the ends of the scene. Only the points between can move along it */
export const isInnerPoint = (p: Curve, i: number): boolean => i > 0 && i < p.length - 1;

/* a point is kept between its neighbours. A value close to the middle line snaps onto it */
export function movePoint(p: Curve, i: number, x: number, y: number): Curve {
  const next = cloneCurve(p);
  const q = next[i];
  if (isInnerPoint(p, i)) q.x = clamp(x, p[i - 1].x + MIN_POINT_GAP, p[i + 1].x - MIN_POINT_GAP);
  q.y = Math.abs(y) < SNAP_TO_FLAT ? 0 : y;
  return next;
}

/* a keyboard step: the same limits as a drag */
export function nudgePoint(p: Curve, i: number, dx: number, dy: number): Curve {
  const next = cloneCurve(p);
  const q = next[i];
  if (isInnerPoint(p, i)) q.x = clamp(q.x + dx, p[i - 1].x + MIN_POINT_GAP, p[i + 1].x - MIN_POINT_GAP);
  q.y = clamp(q.y + dy, -MAX_DOUBLINGS, MAX_DOUBLINGS);
  return next;
}

/* the ends of a curve cannot be removed. Removing any other point returns the curve without it */
export function removePoint(p: Curve, i: number): Curve {
  const next = cloneCurve(p);
  if (isInnerPoint(p, i)) next.splice(i, 1);
  return next;
}

/* a point at x on the curve's own height, with handles along its slope. Null when there is no room for handles */
export function addPoint(p: Curve, x: number): { curve: Curve; index: number } | null {
  const v = curveFn(p);
  const y = Math.log2(v(x));
  const i = p.findIndex((q) => q.x > x);
  const l = p[i - 1];
  const r = p[i];
  const w = Math.min(x - l.x, r.x - x) * NEW_HANDLE_SHARE;
  const slope =
    (Math.log2(v(Math.min(1, x + DERIVATIVE_STEP))) - Math.log2(v(Math.max(0, x - DERIVATIVE_STEP)))) / SLOPE_WINDOW;
  if (w < MIN_HANDLE_REACH) return null;
  const curve = cloneCurve(p);
  curve.splice(i, 0, { x, y, a: [-w, -w * slope], b: [w, w * slope] });
  return { curve, index: i };
}

/* a new point halfway between point i and the one after it. The last point uses the pair before it */
export function addPointBetween(p: Curve, i: number): { curve: Curve; index: number } | null {
  const j = Math.min(i, p.length - 2);
  return addPoint(p, (p[j].x + p[j + 1].x) / 2);
}

/* a handle follows the pointer. With mirror on, the handle on the other side turns to stay on the same line */
export function moveHandle(p: Curve, i: number, k: 'a' | 'b', x: number, y: number, mirror: boolean): Curve {
  const next = cloneCurve(p);
  const q = next[i];
  const other: 'a' | 'b' = k === 'a' ? 'b' : 'a';
  /* the b handle points right, the a handle points left, and neither can be flat */
  const dx = k === 'b' ? clamp(x - q.x, MIN_HANDLE_REACH, 1) : clamp(x - q.x, -1, -MIN_HANDLE_REACH);
  const dy = y - q.y;
  q[k] = [dx, dy];
  const o: Handle | undefined = q[other];
  if (o && mirror) q[other] = [o[0], clamp(q.y + (o[0] * dy) / dx, -MAX_DOUBLINGS, MAX_DOUBLINGS) - q.y];
  return next;
}

/* dragging the line between two frames moves the time between them. Both durations come back rounded to a tenth */
export function moveBoundary(
  startA: number,
  startB: number,
  dxPx: number,
  widthPx: number,
  lenSeconds: number,
): [number, number] {
  const all = startA + startB;
  const a = roundTenth(clamp(startA + (dxPx / widthPx) * lenSeconds, MIN_FRAME_SECONDS, all - MIN_FRAME_SECONDS));
  return [a, roundTenth(all - a)];
}
