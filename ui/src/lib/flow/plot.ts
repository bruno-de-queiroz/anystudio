/* The numbers behind the curve plot and its gestures. Nothing here touches the screen */
import {
  ADD_GRACE_MS,
  ARROW_X_STEP,
  ARROW_Y_STEP,
  CLICK_MS,
  CLICK_PX,
  DRAG_PX,
  MAX_DOUBLINGS,
  MAX_SCENE_SECONDS,
  MAX_X,
  MIN_COLUMN_PX,
  MIN_FRAME_SECONDS,
  MIN_X,
  PLOT_PADDING_PX,
  PLOT_SAMPLES,
  PX_PER_FRAME,
  REMOVE_LOCK_MS,
} from './constants';
import { curveFn } from './curve';
import { clamp } from '../shared';
import { roundTenth, sumSeconds } from './math';
import type { Curve, Frame, Handle } from './types';

/* a point of the plot: x along the scene, y as log2 of the speed */
export interface PlotPoint {
  x: number;
  y: number;
}

/* the curve sampled evenly along the scene, for the line */
export function curveSamplePoints(p: Curve): PlotPoint[] {
  const v = curveFn(p);
  return Array.from({ length: PLOT_SAMPLES + 1 }, (_, k) => {
    const x = k / PLOT_SAMPLES;
    return { x, y: Math.log2(v(x)) };
  });
}

/* where each frame starts along the scene, as a fraction from 0 to 1 */
export function frameStarts(frames: readonly Frame[]): number[] {
  const total = sumSeconds(frames);
  let start = 0;
  return frames.map((f) => {
    const at = start / total;
    start += +f.dur;
    return at;
  });
}

/* the end of a handle, kept inside the plot. Null when the point has no handle on that side */
export function handleTip(q: { x: number; y: number; a?: Handle; b?: Handle }, k: 'a' | 'b'): PlotPoint | null {
  const d = q[k];
  if (!d) return null;
  return { x: clamp(q.x + d[0], 0, 1), y: clamp(q.y + d[1], -MAX_DOUBLINGS, MAX_DOUBLINGS) };
}

/* a pointer position in curve units. x runs 0..1 across the box, y is in doublings from the middle line */
export function pointerToCurve(
  clientX: number,
  clientY: number,
  box: { left: number; top: number; width: number; height: number },
): [number, number] {
  const half = box.height / 2;
  const x = (clientX - box.left) / box.width;
  const y = clamp(((half - (clientY - box.top)) / (half - PLOT_PADDING_PX)) * MAX_DOUBLINGS, -MAX_DOUBLINGS, MAX_DOUBLINGS);
  return [x, y];
}

/* a new point from a click on the line stays away from the very ends */
export const clampAddX = (x: number): number => clamp(x, MIN_X, MAX_X);

/* the keyboard steps of a point, or null for other keys */
const ARROW_STEPS: Record<string, [number, number]> = {
  ArrowUp: [0, ARROW_Y_STEP],
  ArrowDown: [0, -ARROW_Y_STEP],
  ArrowLeft: [-ARROW_X_STEP, 0],
  ArrowRight: [ARROW_X_STEP, 0],
};
export const arrowStep = (key: string): [number, number] | null => ARROW_STEPS[key] ?? null;

/* a press that moved little is a click. A slower small move also counts, because a hand is never quite still */
export const isClickPress = (movedPx: number, ms: number): boolean =>
  movedPx < CLICK_PX || (movedPx < DRAG_PX && ms < CLICK_MS);

/* a point just removed cannot be added again for a moment */
export const isAddLocked = (msSinceRemoved: number): boolean => msSinceRemoved < REMOVE_LOCK_MS;

/* a click on an inner point removes it, unless the click was the one that added it */
export const shouldRemoveOnClick = (click: boolean, adding: boolean, inner: boolean, msSinceAdd: number): boolean =>
  click && !adding && inner && msSinceAdd > ADD_GRACE_MS;

/* the share of the scene a frame has, as a percentage of its width */
export const frameSharePercent = (dur: number, total: number): number => (dur / total) * 100;

/* a scene column in the film flow: as wide as its length, and never narrower than its frames need */
export function filmColumnWidth(frames: readonly Frame[]): { flex: number; minWidth: number } {
  return {
    flex: sumSeconds(frames),
    minWidth: Math.max(MIN_COLUMN_PX, frames.length * PX_PER_FRAME),
  };
}

/* the Length field: at least half a second per frame, and at most the longest scene */
export const lengthFieldLimits = (frameCount: number): { min: number; max: number } => ({
  min: roundTenth(frameCount * MIN_FRAME_SECONDS),
  max: MAX_SCENE_SECONDS,
});
