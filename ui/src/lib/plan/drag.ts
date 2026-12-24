import { clamp, type Point } from '../shared';
import {
  ARROW_STEP_M,
  MIN_DRAG_SPAN_M,
  PLAN_MAX_WIDTH_M,
  PLAN_MIN_WIDTH_M,
  TURN_SNAP_DEG,
  TURN_SNAP_RANGE_DEG,
} from './constants';
import type { PlanView } from './view';

export type PlanHandle = 'move' | 'size' | 'turn';

export interface PlanPose {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly r: number;
}

export interface ScreenBox {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export function handleOf(value: string | undefined): PlanHandle | null {
  if (!value) return null;
  if (value === 'move' || value === 'size') return value;
  return 'turn';
}

export function screenToMetres(
  clientX: number,
  clientY: number,
  box: ScreenBox,
  mapSize: { readonly width: number; readonly height: number },
  view: PlanView,
): Point {
  return view.toMetres(
    ((clientX - box.left) / box.width) * mapSize.width,
    ((clientY - box.top) / box.height) * mapSize.height,
  );
}

function movedPose(origin: PlanPose, start: Point, now: Point): Pick<PlanPose, 'x' | 'y'> {
  return {
    x: origin.x + now[0] - start[0],
    y: origin.y + now[1] - start[1],
  };
}

function resizedWidth(origin: PlanPose, start: Point, now: Point): number {
  const grown = Math.hypot(now[0] - origin.x, now[1] - origin.y);
  const startedAt = Math.max(MIN_DRAG_SPAN_M, Math.hypot(start[0] - origin.x, start[1] - origin.y));
  return clamp((origin.w * grown) / startedAt, PLAN_MIN_WIDTH_M, PLAN_MAX_WIDTH_M);
}

function turnedAngle(origin: PlanPose, now: Point): number {
  const degrees = (Math.atan2(now[0] - origin.x, origin.y - now[1]) * 180) / Math.PI;
  const snap = Math.round(degrees / TURN_SNAP_DEG) * TURN_SNAP_DEG;
  return Math.round(Math.abs(degrees - snap) < TURN_SNAP_RANGE_DEG ? snap : degrees);
}

export function dragPlan(handle: PlanHandle, origin: PlanPose, start: Point, now: Point): Partial<PlanPose> {
  if (handle === 'move') return movedPose(origin, start, now);
  if (handle === 'size') return { w: resizedWidth(origin, start, now) };
  return { r: turnedAngle(origin, now) };
}

export function arrowStep(key: string): Point | null {
  switch (key) {
    case 'ArrowLeft':
      return [-ARROW_STEP_M, 0];
    case 'ArrowRight':
      return [ARROW_STEP_M, 0];
    case 'ArrowUp':
      return [0, -ARROW_STEP_M];
    case 'ArrowDown':
      return [0, ARROW_STEP_M];
    default:
      return null;
  }
}
