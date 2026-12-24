import { FLAT_TOLERANCE, MAX_DOUBLINGS, SEGMENT_STEPS } from './constants';
import { clamp } from '../shared';
import type { Curve, Handle } from './types';

/* how far the handles of a steady curve reach: a third of the scene */
const STEADY_HANDLE = 0.33;

/* a curve that keeps the speed the same all the way through */
export const steadyCurve = (): Curve => [
  { x: 0, y: 0, b: [STEADY_HANDLE, 0] },
  { x: 1, y: 0, a: [-STEADY_HANDLE, 0] },
];

/* a flat curve, or none at all, changes nothing */
export const isFlat = (p?: Curve): boolean =>
  !p ||
  p.every(
    (q) =>
      Math.abs(q.y) < FLAT_TOLERANCE &&
      Math.abs(q.a?.[1] || 0) < FLAT_TOLERANCE &&
      Math.abs(q.b?.[1] || 0) < FLAT_TOLERANCE,
  );

export const cloneCurve = (p: Curve): Curve =>
  p.map((q) => ({
    ...q,
    ...(q.a && { a: [q.a[0], q.a[1]] as const }),
    ...(q.b && { b: [q.b[0], q.b[1]] as const }),
  }));

/* a segment needs both of its handles. A point without one is a broken curve */
export function handleOf(h: Handle | undefined): Handle {
  if (!h) throw new Error('Curve point has no handle');
  return h;
}

/* a handle's reach, shortened so it never passes the next point, and its height scaled to match */
function fitHandle(h: Handle, width: number, sign: number): [number, number] {
  const d = clamp(h[0] * sign, 0, width) * sign;
  const k = h[0] ? d / h[0] : 1;
  return [d, h[1] * k];
}

/* a bezier point of one segment, from its four control values */
const bezier = (u: number, t: number, A: number, B: number, C: number, D: number): number =>
  u * u * u * A + 3 * u * u * t * B + 3 * u * t * t * C + t * t * t * D;

/* the sampled segments of a curve, as [x, y] pairs. Later segments skip their first sample, the one before already has it */
function sampleSegments(p: Curve): [number, number][] {
  const samples: [number, number][] = [];
  p.slice(1).forEach((q, i) => {
    const o = p[i];
    const w = q.x - o.x;
    const b = fitHandle(handleOf(o.b), w, 1);
    const a = fitHandle(handleOf(q.a), w, -1);
    for (let k = i ? 1 : 0; k <= SEGMENT_STEPS; k++) {
      const t = k / SEGMENT_STEPS;
      const u = 1 - t;
      const x = bezier(u, t, o.x, o.x + b[0], q.x + a[0], q.x);
      const y = bezier(u, t, o.y, o.y + b[1], q.y + a[1], q.y);
      samples.push([x, clamp(y, -MAX_DOUBLINGS, MAX_DOUBLINGS)]);
    }
  });
  return samples;
}

/* the speed factor at x along the scene. A flat curve is always 1 */
export function curveFn(p: Curve | undefined): (x: number) => number {
  if (isFlat(p)) return () => 1;
  const samples = sampleSegments(p as Curve);
  return (x: number) => {
    let i = 1;
    while (i < samples.length - 1 && samples[i][0] < x) i++;
    const [p0, p1] = [samples[i - 1], samples[i]];
    const w = p1[0] - p0[0];
    /* interpolate in doublings, so halfway between 2x and 1x is about 1.41x */
    const at = w > 1e-9 ? clamp((x - p0[0]) / w, 0, 1) : 1;
    return 2 ** (p0[1] + (p1[1] - p0[1]) * at);
  };
}
