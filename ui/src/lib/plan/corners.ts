import type { Point } from '../rooms/geometry';
import type { PlacedPlan } from './types';

/* The four corners of a floor plan picture on the map, turned and moved as it is set. */

/** Corners in the order: top left, top right, bottom right, bottom left (before turning). */
const UNIT_CORNERS: readonly Point[] = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
];

export function planCorners(plan: PlacedPlan): Point[] {
  const angle = (plan.r * Math.PI) / 180;
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  return UNIT_CORNERS.map(([u, v]): Point => {
    const halfX = (u * plan.w) / 2;
    const halfY = (v * plan.w * plan.a) / 2;
    return [plan.x + halfX * cos - halfY * sin, plan.y + halfX * sin + halfY * cos];
  });
}
