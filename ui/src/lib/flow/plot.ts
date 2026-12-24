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

export interface PlotPoint {
  x: number;
  y: number;
}

export function curveSamplePoints(p: Curve): PlotPoint[] {
  const v = curveFn(p);
  return Array.from({ length: PLOT_SAMPLES + 1 }, (_, k) => {
    const x = k / PLOT_SAMPLES;
    return { x, y: Math.log2(v(x)) };
  });
}

export function frameStarts(frames: readonly Frame[]): number[] {
  const total = sumSeconds(frames);
  let start = 0;
  return frames.map((f) => {
    const at = start / total;
    start += +f.dur;
    return at;
  });
}

export function handleTip(q: { x: number; y: number; a?: Handle; b?: Handle }, k: 'a' | 'b'): PlotPoint | null {
  const d = q[k];
  if (!d) return null;
  return { x: clamp(q.x + d[0], 0, 1), y: clamp(q.y + d[1], -MAX_DOUBLINGS, MAX_DOUBLINGS) };
}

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

export const clampAddX = (x: number): number => clamp(x, MIN_X, MAX_X);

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

export const isAddLocked = (msSinceRemoved: number): boolean => msSinceRemoved < REMOVE_LOCK_MS;

export const shouldRemoveOnClick = (click: boolean, adding: boolean, inner: boolean, msSinceAdd: number): boolean =>
  click && !adding && inner && msSinceAdd > ADD_GRACE_MS;

export const frameSharePercent = (dur: number, total: number): number => (dur / total) * 100;

export function filmColumnWidth(frames: readonly Frame[]): { flex: number; minWidth: number } {
  return {
    flex: sumSeconds(frames),
    minWidth: Math.max(MIN_COLUMN_PX, frames.length * PX_PER_FRAME),
  };
}

export const lengthFieldLimits = (frameCount: number): { min: number; max: number } => ({
  min: roundTenth(frameCount * MIN_FRAME_SECONDS),
  max: MAX_SCENE_SECONDS,
});
