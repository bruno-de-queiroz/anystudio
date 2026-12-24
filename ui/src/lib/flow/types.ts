export type Handle = readonly [number, number];

export interface CurvePoint {
  x: number;
  y: number;
  a?: Handle;
  b?: Handle;
}

export type Curve = CurvePoint[];

export type FlowMode = 'pace' | 'speed';

export interface Frame {
  id: number;
  sc: number;
  dur: number;
}

export interface Transition {
  k: string;
  len: number;
}

export interface JoinTo {
  text: string;
  len: number;
}

export type Joins = Record<number, JoinTo | undefined>;

export interface Scene {
  id: number;
  out?: Transition;
  pace?: Curve;
  speed?: Curve;
  plan?: unknown;
  d?: { art?: { set?: string } };
}

export interface FilmData {
  frames: readonly Frame[];
  scenes: readonly Scene[];
  joins: Joins;
  rendered: (clip: readonly Frame[]) => string | undefined;
}

export interface SceneFlow {
  frames: readonly Frame[];
  pace?: Curve;
  speed?: Curve;
}
