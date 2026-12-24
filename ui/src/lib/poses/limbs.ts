/* The body as capsules: a round end and a radius for each bone, in the figure's own measures.
   A colour is not chosen here. Each limb names its shade, and the drawing code paints it. */
import type { Joints, Vec3 } from './types';
import { between, cross, dot, len, sub, unit } from './vectors';

/* How much lighter or darker a part is than the base colour of the figure */
export type ShadeName = 'base' | 'soft' | 'mid' | 'shaded' | 'dim' | 'bright' | 'dark';

export const SHADE_FACTOR: Record<Exclude<ShadeName, 'base'>, number> = {
  soft: 0.9,
  mid: 0.8,
  shaded: 0.72,
  dim: 0.62,
  bright: 1.6,
  dark: 0.55,
};

export interface Limb {
  from: Vec3;
  to: Vec3;
  radius: number;
  shade: ShadeName;
}

/* The head and its two sides, where the body has to be drawn with a bigger head for children */
export const HEAD_LIMB_INDEXES = [4, 5, 6];

const lim = (from: Vec3, to: Vec3, radius: number, shade: ShadeName): Limb => ({ from, to, radius, shade });

/* A round part along a bone, with a bright and a dark side. d is the side direction */
function sided(a: Vec3, b: Vec3, r: number, d: Vec3): Limb[] {
  const offset = (p: Vec3, sign: number): Vec3 => p.map((v, i) => v + sign * d[i] * r * 0.55) as Vec3;
  return [
    lim(a, b, r, 'base'),
    lim(offset(a, 1), offset(b, 1), r * 0.8, 'bright'),
    lim(offset(a, -1), offset(b, -1), r * 0.8, 'dark'),
  ];
}

/* Feet point to where the hips face, at a right angle to the leg. Legs that ended in a stump became people without feet */
function footLimbs(knee: Vec3, ankle: Vec3, [rightAnkle, leftAnkle]: [Vec3, Vec3], spine: Vec3, low: Vec3): Limb[] {
  const s = unit(sub(ankle, knee));
  // a foot close to the floor lies flat on it, also in the middle of a step: tipped feet look like floating
  const flat = Math.hypot(low[0], low[2]) > 0.3 && s[1] < -0.6 && ankle[1] - Math.min(rightAnkle[1], leftAnkle[1]) < 0.08;
  if (flat) {
    const u = unit([low[0], 0, low[2]]);
    const y = Math.min(rightAnkle[1], leftAnkle[1]) - 0.035;
    const at = (n: number): Vec3 => [ankle[0] + u[0] * n, y, ankle[2] + u[2] * n];
    return [lim(at(-0.03), at(0.12), 0.036, 'dark')];
  }
  const d = dot(low, s);
  const f = low.map((v, i) => v - s[i] * d) as Vec3;
  // kneeling: the foot lies flat behind the shin; legs stretched out: the toes point up
  let u: Vec3 = low;
  if (s[1] > -0.5 && d < -0.5) u = s;
  else if (s[1] > -0.5 && d > 0.7) u = spine;
  else if (Math.hypot(...f) > 0.2) u = unit(f);
  const at = (m: number, n: number): Vec3 => ankle.map((v, i) => v + s[i] * m + u[i] * n) as Vec3;
  return [lim(at(0.035, -0.03), at(0.035, 0.12), 0.036, 'dark')];
}

/* All the limbs of a figure in the old order. Indexes 4, 5 and 6 are the head */
export function limbs(J: Joints): Limb[] {
  const [nose, neck, rs, re, rw, ls, le, lw, rh, rk, ra, lh, lk, la] = J;
  const hip = between(rh, lh);
  // the head sits on the neck and turns there; only a little of it goes to where it looks
  const axis = unit(sub(neck, hip));
  const noseFromNeck = sub(nose, neck);
  const along = dot(noseFromNeck, axis);
  const noseLength = len(noseFromNeck);
  const head = neck.map((v, i) => v + axis[i] * (0.62 * noseLength + 0.2 * along) + (noseFromNeck[i] - axis[i] * along) * 0.35) as Vec3;
  const up = head.map((v, i) => v + (v - neck[i]) * 0.25) as Vec3;

  const spine = unit(sub(neck, hip));
  const chest = unit(cross(unit(sub(ls, rs)), spine));
  const low = unit(cross(unit(sub(lh, rh)), spine));
  const faceSide = sub(nose, between(neck, head, 0.6));
  const faceDot = dot(faceSide, spine);
  const face = unit(faceSide.map((v, i) => v - spine[i] * faceDot * 0.8) as Vec3);

  return [
    ...sided(hip, between(hip, neck, 0.82), 0.17, chest),
    lim(between(rs, ls), neck, 0.07, 'base'),
    ...sided(head, up, 0.115, face),
    lim(rs, ls, 0.09, 'base'),
    ...sided(rh, lh, 0.12, low),
    lim(rs, re, 0.07, 'soft'),
    lim(re, rw, 0.055, 'mid'),
    lim(rw, rw, 0.06, 'soft'),
    lim(ls, le, 0.07, 'soft'),
    lim(le, lw, 0.055, 'mid'),
    lim(lw, lw, 0.06, 'soft'),
    lim(rh, rk, 0.095, 'shaded'),
    lim(rk, ra, 0.07, 'dim'),
    lim(lh, lk, 0.095, 'shaded'),
    lim(lk, la, 0.07, 'dim'),
    lim(ra, ra, 0.06, 'dim'),
    lim(la, la, 0.06, 'dim'),
    ...footLimbs(rk, ra, [ra, la], spine, low),
    ...footLimbs(lk, la, [ra, la], spine, low),
  ];
}
