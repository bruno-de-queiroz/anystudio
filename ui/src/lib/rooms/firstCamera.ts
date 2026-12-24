import type { RoomCamera, RoomPlan } from './types';

const SPOT_GRID_PX = 30;
const FIRST_ROW_PX = 20;
const RAY_STEP_PX = 6;
const SPOT_RAY_COUNT = 16;
const LOOK_DIRECTIONS_DEG = [0, 90, 180, 270];
const FIRST_LENS_MM = 20;
const NO_SPOT_YET = -1;
const UNBOUNDED = 1e9;

function freeDistance(plan: RoomPlan, x: number, y: number, angle: number): number {
  const { width, height, left, right, labels } = plan;
  let t = 0;
  for (; t < width; t += RAY_STEP_PX) {
    const X = (x + t * Math.cos(angle)) | 0;
    const Y = (y + t * Math.sin(angle)) | 0;
    if (X < left || X > right || Y < 0 || Y >= height) return 0;
    if (labels[Y * width + X]) break;
  }
  return t >= width ? 0 : t;
}

function freeSpace(plan: RoomPlan, x: number, y: number): number {
  let shortest = UNBOUNDED;
  for (let k = 0; k < SPOT_RAY_COUNT; k++) {
    const distance = freeDistance(plan, x, y, (k * Math.PI) / 8);
    if (distance === 0) return 0;
    shortest = Math.min(shortest, distance);
  }
  return shortest;
}

function viewReach(plan: RoomPlan, x: number, y: number, degrees: number): number {
  const { width, height, labels } = plan;
  const angle = (degrees * Math.PI) / 180;
  let t = 0;
  for (;;) {
    const rowFloat = y + t * Math.sin(angle);
    const X = (x + t * Math.cos(angle)) | 0;
    const Y = rowFloat | 0;
    const stillOpen = t < width && !labels[Y * width + X] && rowFloat < height && rowFloat > 0;
    if (!stillOpen) return t;
    t += RAY_STEP_PX;
  }
}

function bestSpot(plan: RoomPlan): [number, number, number] {
  const { width, height, left, right, labels } = plan;
  let best: [number, number, number] = [NO_SPOT_YET, width / 2, height / 2];
  for (let y = FIRST_ROW_PX; y < height; y += SPOT_GRID_PX) {
    for (let x = left; x < right; x += SPOT_GRID_PX) {
      const space = labels[y * width + x] ? 0 : freeSpace(plan, x, y);
      if (space > best[0]) best = [space, x, y];
    }
  }
  return best;
}

export function firstCamera(plan: RoomPlan): RoomCamera {
  const [, x, y] = bestSpot(plan);
  const [facing] = [...LOOK_DIRECTIONS_DEG].sort(
    (p, q) => viewReach(plan, x, y, q) - viewReach(plan, x, y, p),
  );
  return { x: Math.round(x), y: Math.round(y), a: facing, mm: FIRST_LENS_MM };
}
