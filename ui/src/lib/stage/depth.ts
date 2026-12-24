/* The surface of a place seen from a camera, without the floor, as distances in a small grid. Pure maths */
import { lensOf, type Vec3 } from '../poses';
import { tears, type Shape } from './shape';
import type { Camera } from './types';

export interface DepthBuffer {
  w: number;
  h: number;
  Z: Float32Array;
}

const WIDTH = 160;

export function depthBuffer(shape: Shape, home: Camera, cam: Camera, W: number, H: number): DepthBuffer {
  const w = WIDTH;
  const h = Math.round((w * H) / W);
  const lens = lensOf(cam, w, h);
  const e = lensOf(home, 16, 9).eye;
  const Z = new Float32Array(w * h).fill(1e9);
  /* x, y and depth from the camera, the distance from the camera of the picture, the height */
  const Q = shape.P.map((p) => p && [...lens.toScreen(p), Math.hypot(...p.map((v, i) => v - e[i]!)), (p as Vec3)[1]]);
  for (let r = 0; r < shape.h - 1; r++)
    for (let c = 0; c < shape.w - 1; c++) {
      const i = r * shape.w + c;
      const four = [Q[i], Q[i + 1], Q[i + shape.w], Q[i + shape.w + 1]];
      if (!four.every((p): p is number[] => !!p)) continue;
      const q = four as number[][];
      if (q.some((p) => p[2]! < 0.35 || p[4]! < 0.15)) continue;
      if (!tears(q.map((p) => p[3]!), shape.w)) continue;
      const x = q.map((p) => p[0]!);
      const y = q.map((p) => p[1]!);
      const z = (q[0]![2]! + q[1]![2]! + q[2]![2]! + q[3]![2]!) / 4;
      for (let v = Math.max(0, Math.floor(Math.min(...y))); v <= Math.min(h - 1, Math.max(...y)); v++)
        for (let u = Math.max(0, Math.floor(Math.min(...x))); u <= Math.min(w - 1, Math.max(...x)); u++)
          Z[v * w + u] = Math.min(Z[v * w + u]!, z);
    }
  return { w, h, Z };
}
