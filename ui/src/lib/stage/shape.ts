import { add, cross, len, sub, unit, type Vec3 } from '../poses';
import type { RoomBoxGeo } from './types';
import { laidFlat, type FlatSide } from './walls';

export interface Shape {
  w: number;
  h: number;
  P: (Vec3 | null)[];
}

export function decodeShape(rgba: Uint8ClampedArray, tileWidth: number, h: number): Shape {
  const w = tileWidth;
  const P: (Vec3 | null)[] = [];
  for (let r = 0; r < h; r++)
    for (let c = 0; c < w; c++) {
      const q = [0, 1, 2].map((k) => (r * w * 3 + c + k * w) * 4);
      P.push(rgba[q[0]! + 2]! > 127 ? (q.map((i) => (rgba[i]! * 256 + rgba[i + 1]! - 32768) / 1000) as Vec3) : null);
    }
  return { w, h, P };
}

export function distances(P: (Vec3 | null)[], eye: Vec3): number[] {
  return P.map((q) => (q ? Math.hypot(...q.map((v, i) => v - eye[i]!)) : 0));
}

export function tears(distance: number[], w: number): boolean {
  return Math.min(...distance) > 0 && Math.max(...distance) / Math.min(...distance) < 1 + (0.05 * 256) / w;
}

const INSET = 0.0004; // of the whole picture: at the very border of a side the next one shines in

/* The sides of a room in metres, two triangles each, and where they are in its panorama, 0 to 1. They turn clockwise as seen from outside, so that a wall in front of the room can be left out. */
export function roomSides(box: RoomBoxGeo): { P: Vec3[]; uv?: [number, number][]; index: number[] } {
  if (box.ball) return ballSides(box.ball);
  const { sides, whole } = laidFlat(box);
  if (box.loop?.length) return loopSides(box, sides, whole);
  return quads(Object.values(sides), whole);
}

function quads(sides: FlatSide[], whole: number[]): { P: Vec3[]; uv: [number, number][]; index: number[] } {
  const corners = sides.flatMap(({ at, size, corner, across, down }) =>
    [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => ({
      p: corner.map((c, i) => c + across[i]! * u! + down[i]! * v!) as Vec3,
      uv: [u!, v!].map((t, i) => (at[i]! + size[i]! * t) / whole[i]! + (t ? -INSET : INSET)) as [number, number],
    })),
  );
  return { P: corners.map((q) => q.p), uv: corners.map((q) => q.uv), index: corners.flatMap((_, i) => (i % 4 ? [] : [i, i + 3, i + 2, i, i + 2, i + 1])) };
}

/* three corners of a flat shape at a time, until nothing of it is left */
function cutUp(q: [number, number][]): number[] {
  const turn = (a: number, b: number, c: number) => (q[b]![0] - q[a]![0]) * (q[c]![1] - q[a]![1]) - (q[b]![1] - q[a]![1]) * (q[c]![0] - q[a]![0]);
  const left = q.map((_, i) => i);
  const out: number[] = [];
  while (left.length > 2) {
    const ear = left.findIndex((b, i) => {
      const [a, c] = [left.at(i - 1)!, left[(i + 1) % left.length]!];
      return turn(a, b, c) > 0 && !left.some((p) => p !== a && p !== b && p !== c && turn(a, b, p) >= 0 && turn(b, c, p) >= 0 && turn(c, a, p) >= 0);
    });
    const at = Math.max(ear, 0);
    out.push(left.at(at - 1)!, left[at]!, left[(at + 1) % left.length]!);
    left.splice(at, 1);
  }
  return out;
}

/* a room with any number of walls: its floor and its ceiling have the same corners */
function loopSides(box: RoomBoxGeo, { floor, ceiling, ...walls }: ReturnType<typeof laidFlat>['sides'], whole: [number, number]): { P: Vec3[]; uv: [number, number][]; index: number[] } {
  const out = quads(Object.values(walls), whole);
  const at = box.loop!.map(([x, z]): [number, number] => [(x - box.x[0]) / (box.x[1] - box.x[0]), (z - box.z[0]) / (box.z[1] - box.z[0])]);
  const cut = cutUp(at);
  for (const [side, way] of [[floor, 1], [ceiling, -1]] as const) {
    const first = out.P.length;
    for (const [u, z] of at) {
      const v = way > 0 ? z : 1 - z;
      out.P.push(side.corner.map((c, i) => c + side.across[i]! * u + side.down[i]! * v) as Vec3);
      out.uv.push([(side.at[0] + side.size[0] * u) / whole[0], (side.at[1] + side.size[1] * v) / whole[1]]);
    }
    out.index.push(...(way > 0 ? [...cut].reverse() : cut).map((i) => first + i));
  }
  return out;
}

const ROUND = 64;
const RINGS = 16;

/* half a ball and its floor, turned the same way */
function ballSides({ x, z, r }: NonNullable<RoomBoxGeo['ball']>): { P: Vec3[]; index: number[] } {
  const at = (ring: number, k: number): Vec3 => {
    const [up, turn] = [(ring / RINGS) * (Math.PI / 2), (k / ROUND) * 2 * Math.PI];
    return [(x + r * Math.cos(up) * Math.cos(turn)) / 100, (r * Math.sin(up)) / 100, (z + r * Math.cos(up) * Math.sin(turn)) / 100];
  };
  const P = Array.from({ length: (RINGS + 1) * ROUND }, (_, i) => at(Math.floor(i / ROUND), i % ROUND));
  const index: number[] = [];
  for (let ring = 0; ring < RINGS; ring++)
    for (let k = 0; k < ROUND; k++) {
      const [i, j] = [ring * ROUND + k, ring * ROUND + ((k + 1) % ROUND)];
      index.push(i, j + ROUND, i + ROUND, i, j, j + ROUND);
      if (!ring) index.push(P.length, j, i);
    }
  return { P: [...P, [x / 100, 0, z / 100]], index };
}

/* The squares that hold together, as their first point, and two triangles for each */
export function triangles({ w, h }: Shape, D: number[]): { cells: number[]; index: number[] } {
  const cells: number[] = [];
  const index: number[] = [];
  for (let r = 0; r < h - 1; r++)
    for (let c = 0; c < w - 1; c++) {
      const i = r * w + c;
      if (tears([D[i]!, D[i + 1]!, D[i + w]!, D[i + w + 1]!], w)) {
        cells.push(i);
        index.push(i, i + 1, i + w, i + w + 1, i + w, i + 1);
      }
    }
  return { cells, index };
}

export function clayLight({ w, h, P }: Shape, D: number[], cells: number[]): number[] {
  let N: Vec3[] = P.map(() => [0, 0, 0]);
  for (const i of cells) {
    const n = cross(sub(P[i + w]!, P[i + 1]!), sub(P[i + w + 1]!, P[i]!));
    const l = len(n) || 1;
    for (const k of [i, i + 1, i + w, i + w + 1]) N[k] = add(N[k]!, n, 1 / l);
  }
  const near = (i: number, R: number, go: (k: number) => void) => {
    const x = i % w;
    const y = (i / w) | 0;
    for (let b = Math.max(0, y - R); b <= Math.min(h - 1, y + R); b++)
      for (let a = Math.max(0, x - R); a <= Math.min(w - 1, x + R); a++) if (P[b * w + a]) go(b * w + a);
  };
  N = N.map((_, i) => {
    const o: Vec3 = [0, 0, 0];
    if (P[i])
      near(i, 1, (k) => {
        if (Math.abs(D[k]! / D[i]! - 1) < 0.05) for (let q = 0; q < 3; q++) o[q]! += N[k]![q]!;
      });
    return unit(o);
  });
  return P.map((q, i) => {
    if (!q) return 0;
    let s = 0;
    let n = 0;
    near(i, 4, (k) => {
      s += Math.max(-0.06, Math.min(0.06, D[k]! / D[i]! - 1));
      n++;
    });
    const L = N[i]!;
    const e = s / n;
    return Math.max(0.02, Math.min(0.98, 0.5 + 0.26 * L[1] + 0.13 * L[0] + 0.09 * L[2] + (e < 0 ? 5 * e : 2 * e)));
  });
}

export function vertices({ w, h, P }: Shape, light: number[] | null): number[] {
  const V: number[] = [];
  for (let i = 0; i < w * h; i++)
    V.push(...(P[i] || [0, 0, 0]), light ? light[i]! : (i % w) / (w - 1), light ? 0.5 : Math.floor(i / w) / (h - 1));
  return V;
}
