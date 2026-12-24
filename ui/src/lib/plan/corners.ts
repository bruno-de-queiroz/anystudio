import type { Point } from '../shared';
import type { PlacedPlan } from './types';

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
