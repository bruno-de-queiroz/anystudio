/* Plain 3D vector maths. Each function returns a new vector and never changes its input.
   The order of the operations is kept from the old code, so the results are the same bit by bit. */
import type { Vec3 } from './types';

export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/* a + b * t: t is 1 when left out */
export const add = (a: Vec3, b: Vec3, t = 1): Vec3 => [a[0] + b[0] * t, a[1] + b[1] * t, a[2] + b[2] * t];

export const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];

export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export const len = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);

/* Length 1; a zero vector stays zero */
export const unit = (a: Vec3): Vec3 => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/* Same as unit, but without the guard for zero: the camera code never has a zero vector */
export const normalise = (a: Vec3): Vec3 => {
  const l = len(a);
  return [a[0] / l, a[1] / l, a[2] / l];
};

export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/* Halfway between a and b */
export const midpoint = (a: Vec3, b: Vec3): Vec3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];

/* Part of the way from a to b: t = 0 is a, t = 1 is b */
export const between = (a: Vec3, b: Vec3, t = 0.5): Vec3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

/* Sum of vectors, each one multiplied by its weight */
export const blend = (...parts: [Vec3, number][]): Vec3 =>
  parts.reduce<Vec3>((sum, [v, t]) => add(sum, v, t), [0, 0, 0]);

export const copy = (a: Vec3): Vec3 => [a[0], a[1], a[2]];

export const clamp = (v: number, low: number, high: number): number => Math.max(low, Math.min(high, v));
