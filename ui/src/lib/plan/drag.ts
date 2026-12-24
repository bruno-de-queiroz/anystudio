import type { Point } from '../rooms/geometry';
import { clamp } from '../rooms/geometry';
import {
  ARROW_STEP_M,
  MIN_DRAG_SPAN_M,
  PLAN_MAX_WIDTH_M,
  PLAN_MIN_WIDTH_M,
  TURN_SNAP_DEG,
  TURN_SNAP_RANGE_DEG,
} from './constants';
import type { PlanView } from './view';

/* Picking and dragging a floor plan on the map. The screen part (events, elements) stays with the UI. */

/** The three handles of a plan: the picture itself moves, the corners resize, the round top turns. */
export type PlanHandle = 'move' | 'size' | 'turn';

/** The plan's own numbers that a drag changes. */
export interface PlanPose {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly r: number;
}

/** A box on the screen: where the map is drawn. */
export interface ScreenBox {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** Which handle a pointer hit. Only "move" and "size" are named; any other value is the turn handle. */
export function handleOf(value: string | undefined): PlanHandle | null {
  if (!value) return null;
  if (value === 'move' || value === 'size') return value;
  return 'turn';
}

/** A screen point, in metres on the floor, through the map box and the view. */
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

/** Where the plan moves: the start point moves along with the pointer. */
function movedPose(origin: PlanPose, start: Point, now: Point): Pick<PlanPose, 'x' | 'y'> {
  return {
    x: origin.x + now[0] - start[0],
    y: origin.y + now[1] - start[1],
  };
}

/** The width after a corner drag: the distance from the centre scales the width. */
function resizedWidth(origin: PlanPose, start: Point, now: Point): number {
  const grown = Math.hypot(now[0] - origin.x, now[1] - origin.y);
  const startedAt = Math.max(MIN_DRAG_SPAN_M, Math.hypot(start[0] - origin.x, start[1] - origin.y));
  return clamp((origin.w * grown) / startedAt, PLAN_MIN_WIDTH_M, PLAN_MAX_WIDTH_M);
}

/** The turn of the plan: the angle from its centre to the pointer, snapped to right angles when near one. */
function turnedAngle(origin: PlanPose, now: Point): number {
  const degrees = (Math.atan2(now[0] - origin.x, origin.y - now[1]) * 180) / Math.PI;
  const snap = Math.round(degrees / TURN_SNAP_DEG) * TURN_SNAP_DEG;
  return Math.round(Math.abs(degrees - snap) < TURN_SNAP_RANGE_DEG ? snap : degrees);
}

/** The part of the plan that a drag changes, given the handle, the pose before, and the two points on the floor. */
export function dragPlan(handle: PlanHandle, origin: PlanPose, start: Point, now: Point): Partial<PlanPose> {
  if (handle === 'move') return movedPose(origin, start, now);
  if (handle === 'size') return { w: resizedWidth(origin, start, now) };
  return { r: turnedAngle(origin, now) };
}

/** How far an arrow key moves the plan, in metres, or null for other keys. */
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
