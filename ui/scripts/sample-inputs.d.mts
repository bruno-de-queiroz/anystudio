/* Types for the sample inputs, so the TypeScript tests can import them. */
export interface SamplePicture {
  readonly width: number;
  readonly height: number;
  readonly pixels: Uint8ClampedArray;
}
export function blankPicture(width: number, height: number): SamplePicture;
export function samplePlans(): Record<string, SamplePicture>;
export function hashOf(array: ArrayBufferView): string;
export function seededRandom(seed: number): () => number;
export function sampleMask(seed: number): Uint8Array;
export function sampleJoints(seed: number): number[][];
export const SAMPLE_CAMERAS: { x: number; y: number; a: number; mm: number }[];
export const SAMPLE_BOX_SETS: [number, number, number, number, number][][];
export const SAMPLE_VIEW_SIZES: number[][];
export const SAMPLE_RUBS: [number, number, number, number][][];
export const SAMPLE_PLAN_WIDTHS: (number | undefined)[];
export const SAMPLE_BOX_FILTERS: number[][];
export const SAMPLE_PLACEMENTS: {
  i: string;
  x: number;
  y: number;
  w: number;
  a: number;
  r: number;
}[];
export const SAMPLE_LOOKUP: { scenes: unknown[]; assets: unknown[] };
export const SAMPLE_LAYOUTS: {
  name: string;
  big: boolean;
  sceneId: number;
  scenes: unknown[];
  assets: unknown[];
  frames: unknown[];
}[];
export const SAMPLE_GESTURES: {
  handle: 'move' | 'size' | 'turn';
  box: { left: number; top: number; width: number; height: number };
  start: number[];
  end: number[];
}[];
export const SAMPLE_KEYS: string[];
export const SAMPLE_GESTURE_PLAN: { i: string; x: number; y: number; w: number; a: number; r: number };
