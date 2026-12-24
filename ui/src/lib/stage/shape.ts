/* The fine surface of a place: points in metres, how light each one is as plain clay, and its triangles. Pure maths */
import { add, cross, len, sub, unit, type Vec3 } from '../poses';

export interface Shape {
  w: number;
  h: number;
  P: (Vec3 | null)[];
}

/* The server writes three tiles side by side: x, y and z. Each number is two bytes; blue says that there is a point */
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

/* How far each point is from a camera; 0 where there is none */
export function distances(P: (Vec3 | null)[], eye: Vec3): number[] {
  return P.map((q) => (q ? Math.hypot(...q.map((v, i) => v - eye[i]!)) : 0));
}

/* where the depth jumps, the surface is torn open, so nothing is smeared over what the picture did not see */
export function tears(distance: number[], w: number): boolean {
  return Math.min(...distance) > 0 && Math.max(...distance) / Math.min(...distance) < 1 + (0.05 * 256) / w;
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

/* light from above and the side, darker in corners and behind edges, so things stand out from each other without any colour */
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

/** Five numbers for each point: x, y, z and where it is on the texture. With light, the texture is a grey ramp */
export function vertices({ w, h, P }: Shape, light: number[] | null): number[] {
  const V: number[] = [];
  for (let i = 0; i < w * h; i++)
    V.push(...(P[i] || [0, 0, 0]), light ? light[i]! : (i % w) / (w - 1), light ? 0.5 : Math.floor(i / w) / (h - 1));
  return V;
}
