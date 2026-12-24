/** A point in two numbers: x then y on a picture, or x then z on the plan in metres. */
export type Point = readonly [number, number];

/** A width and a height in pixels. */
export interface Size {
  readonly width: number;
  readonly height: number;
}

/** Full width of the film in millimetres. A lens of this many mm to the width gives a normal view. */
export const FILM_WIDTH_MM = 36;

/** Keep a value between low and high. */
export function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value));
}
