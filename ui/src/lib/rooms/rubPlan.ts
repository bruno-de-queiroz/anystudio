import type { RoomPlan } from './types';

/** A rubbed-out area, [x0, y0, x1, y1] in plan pixels. The end values are cut to whole pixels as the old code did. */
export type Rub = readonly [number, number, number, number];

/** A copy of the plan with the rubbed areas cleared to open floor. With no rubs the same plan is returned. */
export function rubPlan(plan: RoomPlan, rubs: readonly Rub[]): RoomPlan {
  if (!rubs.length) return plan;
  const labels = plan.labels.slice();
  for (const [x0, y0, x1, y1] of rubs) {
    const firstRow = Math.max(0, y0 | 0);
    const lastRow = Math.min(plan.height, y1);
    const firstColumn = Math.max(0, x0 | 0);
    const endColumn = Math.min(plan.width, Math.ceil(x1));
    for (let y = firstRow; y < lastRow; y++) {
      labels.fill(0, y * plan.width + firstColumn, y * plan.width + endColumn);
    }
  }
  return { ...plan, labels };
}
