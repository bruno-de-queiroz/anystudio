/* Where a camera is in the place and how a point of the place lands on the picture */
import type { Camera, Vec3 } from './types';
import { dot, normalise, sub } from './vectors';

/* The camera looks at a point this high above the floor, unless it is told another */
const DEFAULT_TARGET_HEIGHT = 0.95;
/* A camera moves up and down a little less than it moves sideways */
const PITCH_HEIGHT_FACTOR = 0.75;
/* The picture is 20.25 cm high and 36 cm wide for a lens of 1, as on a 16 by 9 frame */
const FRAME_HEIGHT_CM = 20.25;
const FRAME_WIDTH_CM = 36;
/* A ray that hits the floor further than this does not count */
const MAX_FLOOR_DISTANCE = 40;

export interface Lens {
  eye: Vec3; // where the camera is
  right: Vec3;
  up: Vec3;
  forward: Vec3;
  scale: number; // picture pixels per metre at distance 1
  toScreen(point: Vec3): Vec3; // x, y and the depth in front of the camera
  toFloor(x: number, y: number, height?: number): [number, number] | null;
}

export function lensOf(c: Camera, W: number, H: number): Lens {
  const yaw = (c.yaw * Math.PI) / 180;
  const pitch = (c.pitch * Math.PI) / 180;
  const targetHeight = c.ty ?? DEFAULT_TARGET_HEIGHT;
  const target: Vec3 = [c.tx || 0, targetHeight, c.tz || 0];
  const eye: Vec3 = [
    target[0] + c.dist * Math.cos(pitch) * Math.sin(yaw),
    targetHeight + c.dist * Math.sin(pitch) * PITCH_HEIGHT_FACTOR,
    target[2] + c.dist * Math.cos(pitch) * Math.cos(yaw),
  ];
  const forward = normalise(sub(target, eye));
  const right = normalise([-forward[2], 0, forward[0]]);
  const up: Vec3 = [
    right[1] * forward[2] - right[2] * forward[1],
    right[2] * forward[0] - right[0] * forward[2],
    right[0] * forward[1] - right[1] * forward[0],
  ];
  const scale = Math.max(H / FRAME_HEIGHT_CM, W / FRAME_WIDTH_CM) * c.lens;
  return {
    eye,
    right,
    up,
    forward,
    scale,
    toScreen(point) {
      const d = sub(point, eye);
      const depth = dot(d, forward);
      return [W / 2 + (dot(d, right) * scale) / depth, H / 2 - (dot(d, up) * scale) / depth, depth];
    },
    toFloor(x, y, height = 0) {
      const d: Vec3 = [0, 1, 2].map(
        (i) => forward[i] + (right[i] * (x - W / 2)) / scale - (up[i] * (y - H / 2)) / scale,
      ) as Vec3;
      const t = (height - eye[1]) / d[1];
      return t > 0 && t < MAX_FLOOR_DISTANCE ? [eye[0] + d[0] * t, eye[2] + d[2] * t] : null;
    },
  };
}
