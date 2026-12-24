import type { Point, Size } from '../rooms/geometry';
import { MAP_MARGIN_M, MARKER_HALF_M } from './constants';

/* Scale between the map and the scene: metres on the floor and map units on the screen. */

export interface PlanView {
  /** Map units per metre. */
  readonly scale: number;
  /** A metre point on the floor, to a point on the map. */
  toMap(x: number, z: number): Point;
  /** A point on the map, back to metres on the floor. */
  toMetres(a: number, b: number): Point;
}

/** The four corners of a small square around each marker point. */
function markerCorners(markers: readonly Point[]): Point[] {
  return markers.flatMap(([x, z]): Point[] => [
    [x - MARKER_HALF_M, z - MARKER_HALF_M],
    [x + MARKER_HALF_M, z + MARKER_HALF_M],
  ]);
}

/** Fit the fixed area and the markers, with a margin, into the map size. Everything stays visible. */
export function fitPlanView(fixed: readonly Point[], markers: readonly Point[], size: Size): PlanView {
  const points = [...fixed, ...markerCorners(markers)];
  const xs = points.map((p) => p[0]);
  const zs = points.map((p) => p[1]);
  const x0 = Math.min(...xs) - MAP_MARGIN_M;
  const x1 = Math.max(...xs) + MAP_MARGIN_M;
  const z0 = Math.min(...zs) - MAP_MARGIN_M;
  const z1 = Math.max(...zs) + MAP_MARGIN_M;
  const scale = Math.min(size.width / (x1 - x0), size.height / (z1 - z0));
  const offsetX = (size.width - scale * (x1 - x0)) / 2 - x0 * scale;
  const offsetZ = (size.height - scale * (z1 - z0)) / 2 - z0 * scale;
  return {
    scale,
    toMap: (x, z) => [offsetX + x * scale, offsetZ + z * scale],
    toMetres: (a, b) => [(a - offsetX) / scale, (b - offsetZ) / scale],
  };
}
