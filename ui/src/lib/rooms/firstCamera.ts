import type { RoomCamera, RoomPlan } from './types';

/* The first camera of a new plan: stands in the freest spot, and looks along the longer way out. */

/* Candidate spots lie on a grid this far apart, in plan pixels. The first row is this far down. */
const SPOT_GRID_PX = 30;
const FIRST_ROW_PX = 20;
/* Rays step this many plan pixels when measuring how far they go. */
const RAY_STEP_PX = 6;
/* Directions tried when measuring the free space around a spot. */
const SPOT_RAY_COUNT = 16;
/* The camera looks along one of these four directions, in degrees. */
const LOOK_DIRECTIONS_DEG = [0, 90, 180, 270];
/* Lens of the first camera, in mm. */
const FIRST_LENS_MM = 20;
/* Starting value of the best spot, so that the first spot always wins. */
const NO_SPOT_YET = -1;
/* A big number that every free distance is smaller than. */
const UNBOUNDED = 1e9;

/** Distance a ray can go from (x, y) before it meets a wall, glass or door. 0 when it leaves the building. */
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

/** The shortest free distance over all directions: how much room a spot has around it. */
function freeSpace(plan: RoomPlan, x: number, y: number): number {
  let shortest = UNBOUNDED;
  for (let k = 0; k < SPOT_RAY_COUNT; k++) {
    const distance = freeDistance(plan, x, y, (k * Math.PI) / 8);
    if (distance === 0) return 0;
    shortest = Math.min(shortest, distance);
  }
  return shortest;
}

/** How far a camera at (x, y) can see in a direction given in degrees. */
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

/** The spot with the most free space, as [space, x, y]. A spot inside a wall never wins. */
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

/** The first camera: at the freest spot, turned to the direction with the longest view. */
export function firstCamera(plan: RoomPlan): RoomCamera {
  const [, x, y] = bestSpot(plan);
  const [facing] = [...LOOK_DIRECTIONS_DEG].sort(
    (p, q) => viewReach(plan, x, y, q) - viewReach(plan, x, y, p),
  );
  return { x: Math.round(x), y: Math.round(y), a: facing, mm: FIRST_LENS_MM };
}
