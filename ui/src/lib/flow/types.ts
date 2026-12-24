/* The shapes the flow reads. Only the fields the flow uses; the rest of a scene or frame is left alone. */

/* handle reach: how far along the scene (x) and how many doublings (y) */
export type Handle = readonly [number, number];

/* one point of a curve. x runs 0..1 along the scene, y is in doublings */
export interface CurvePoint {
  x: number;
  y: number;
  /* the handle to the left and to the right */
  a?: Handle;
  b?: Handle;
}

export type Curve = CurvePoint[];

/* the two curves a scene can have */
export type FlowMode = 'pace' | 'speed';

export interface Frame {
  id: number;
  sc: number;
  dur: number;
}

/* a film effect that leaves a scene: its kind and its length in seconds */
export interface Transition {
  k: string;
  len: number;
}

/* a join made by H3: the words it is made from and its length */
export interface JoinTo {
  text: string;
  len: number;
}

/* joins by frame id. A missing frame has no join */
export type Joins = Record<number, JoinTo | undefined>;

export interface Scene {
  id: number;
  out?: Transition;
  pace?: Curve;
  speed?: Curve;
  plan?: unknown;
  d?: { art?: { set?: string } };
}

/* the whole film as the flow reads it. rendered gives the file of a clip, if it is rendered */
export interface FilmData {
  frames: readonly Frame[];
  scenes: readonly Scene[];
  joins: Joins;
  rendered: (clip: readonly Frame[]) => string | undefined;
}

/* one scene's frames with its two curves */
export interface SceneFlow {
  frames: readonly Frame[];
  pace?: Curve;
  speed?: Curve;
}
