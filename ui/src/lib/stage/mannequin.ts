import { axes, limbs, jointsOf, placeFigure, JOINT, type Axes, type Joints, type Vec3 } from '../poses';
import { add, cross, len, midpoint, scale, sub, unit } from '../poses/vectors';
import type { StageFigure } from './types';

/* The body of a character as body.py makes it: points in a neutral pose, and which three of the 13 parts each one follows */
export interface Mannequin {
  points: Int16Array; // tenths of a millimetre
  index: Uint16Array;
  parts: Uint8Array;
  weights: Uint8Array;
}

const UNIT = 1e-4;
const LEFT: Vec3 = [1, 0, 0];
const AHEAD: Vec3 = [0, 0.16, 0.11]; // from the neck to the nose when a pose looks straight ahead

export function readMannequin(file: ArrayBuffer): Mannequin {
  const [n, faces] = new Uint32Array(file, 0, 2) as unknown as [number, number];
  const at = 8 + n * 6 + faces * 6;
  return {
    points: new Int16Array(file, 8, n * 3),
    index: new Uint16Array(file, 8 + n * 6, faces * 3),
    parts: new Uint8Array(file, at, n * 3),
    weights: new Uint8Array(file, at + n * 3, n * 3),
  };
}

interface Part {
  from: Vec3;
  axes: Axes;
}

/* elbows and knees bend one way: a straight limb takes its axis from the trunk */
function hinge(a: Vec3, b: Vec3, c: Vec3, straight: Vec3): Vec3 {
  return add(cross(unit(sub(b, a)), unit(sub(c, b))), straight, 0.12);
}

function partsOf(J: Joints): Part[] {
  const [nose, neck, rs, re, rw, ls, le, lw, rh, rk, ra, lh, lk, la] = J as [Vec3, Vec3, Vec3, Vec3, Vec3, Vec3, Vec3, Vec3, Vec3, Vec3, Vec3, Vec3, Vec3, Vec3];
  const hips = midpoint(rh, lh);
  const spine = sub(neck, hips);
  const pelvis = axes(spine, sub(lh, rh));
  const chest = axes(spine, sub(ls, rs));
  const look = sub(nose, neck);
  const aside = cross(chest[1], look);
  const feet = limbs(J).slice(-2).map((l) => sub(l.to, l.from));
  const arm = (a: Vec3, b: Vec3, c: Vec3): Part[] => {
    const bend = hinge(a, b, c, scale(chest[0], -1));
    return [{ from: a, axes: axes(sub(b, a), bend) }, { from: b, axes: axes(sub(c, b), bend) }];
  };
  const leg = (a: Vec3, b: Vec3, c: Vec3, foot: Vec3): Part[] => {
    const bend = hinge(a, b, c, pelvis[0]);
    return [{ from: a, axes: axes(sub(b, a), bend) }, { from: b, axes: axes(sub(c, b), bend) }, { from: c, axes: axes(foot, cross(sub(b, c), foot)) }];
  };
  return [
    { from: hips, axes: pelvis },
    { from: neck, axes: chest },
    { from: neck, axes: axes(look, len(aside) > 0.02 ? aside : chest[0]) },
    ...arm(rs, re, rw),
    ...arm(ls, le, lw),
    ...leg(rh, rk, ra, feet[0]!),
    ...leg(lh, lk, la, feet[1]!),
  ];
}

/* the points of the mannequin in the pose of the figure, in the room */
export function poseMannequin(m: Mannequin, p: StageFigure): Float32Array {
  const place = placeFigure(p);
  const rest = partsOf(p.b!.map((v, i) => (i === JOINT.nose ? add(p.b![JOINT.neck], AHEAD) : v)));
  const now = partsOf(jointsOf(p));
  const moves = rest.map((r, i) => {
    const to = now[i]!;
    const turn = (v: Vec3): Vec3 => r.axes.reduce<Vec3>((sum, a, k) => add(sum, to.axes[k]!, a[0] * v[0] + a[1] * v[1] + a[2] * v[2]), [0, 0, 0]);
    const zero = place(add(to.from, turn(r.from), -1));
    const axis = (v: Vec3) => sub(place(add(to.from, turn(sub(v, r.from)))), zero);
    return [axis(LEFT), axis([0, 1, 0]), axis([0, 0, 1]), zero].flat();
  });
  const out = new Float32Array(m.points.length);
  for (let i = 0; i < out.length; i += 3) {
    const [x, y, z] = [m.points[i]! * UNIT, m.points[i + 1]! * UNIT, m.points[i + 2]! * UNIT];
    for (let k = i; k < i + 3; k++) {
      const w = m.weights[k]! / 255;
      if (!w) continue;
      const t = moves[m.parts[k]!]!;
      for (let c = 0; c < 3; c++) out[i + c]! += w * (t[c]! * x + t[3 + c]! * y + t[6 + c]! * z + t[9 + c]!);
    }
  }
  return out;
}

/* how bright each point is, from 0 to 1: light from above, behind the camera's left shoulder */
export function clayOf(points: Float32Array, index: Uint16Array, right: Vec3, up: Vec3, forward: Vec3): Float32Array {
  const normals = new Float32Array(points.length);
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i]! * 3, index[i + 1]! * 3, index[i + 2]! * 3];
    const at = (k: number): Vec3 => [points[k]! - points[a]!, points[k + 1]! - points[a + 1]!, points[k + 2]! - points[a + 2]!];
    const n = cross(at(b), at(c));
    for (const k of [a, b, c]) for (let q = 0; q < 3; q++) normals[k + q]! += n[q]!;
  }
  const light = unit(add(add(scale(forward, -1), up, 0.6), right, -0.4));
  const out = new Float32Array(points.length / 3);
  for (let i = 0; i < out.length; i++) {
    const n = unit([normals[i * 3]!, normals[i * 3 + 1]!, normals[i * 3 + 2]!]);
    out[i] = 0.2 + 0.75 * Math.max(0, n[0] * light[0] + n[1] * light[1] + n[2] * light[2]);
  }
  return out;
}
