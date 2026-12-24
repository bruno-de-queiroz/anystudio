/* Shared types of the figure maths. Points are in metres, in the figure's own measures
   (see library.ts) or in the place once they have been moved there. */

export type Vec3 = [number, number, number];

/* The 14 joints of a figure, in the order the old code uses. Names are the only way to read
   a joint; the numbers are only here. */
export const JOINT = {
  nose: 0,
  neck: 1,
  rightShoulder: 2,
  rightElbow: 3,
  rightHand: 4,
  leftShoulder: 5,
  leftElbow: 6,
  leftHand: 7,
  rightHip: 8,
  rightKnee: 9,
  rightAnkle: 10,
  leftHip: 11,
  leftKnee: 12,
  leftAnkle: 13,
} as const;

export type JointName = keyof typeof JOINT;
export type JointIndex = (typeof JOINT)[JointName];

/* Joints of one figure: 14 points, see JOINT */
export type Joints = Vec3[];

/* A person in the place. x, z and y in metres, t = degrees it faces, h = height in metres */
export interface Figure {
  x: number;
  y?: number;
  z: number;
  t?: number;
  h: number;
  ps?: string;
  j?: Joints;
  say?: string;
}

/* The camera that looks at the place: where it is and how it looks */
export interface Camera {
  yaw: number;
  pitch: number;
  dist: number;
  lens: number;
  tx?: number;
  ty?: number;
  tz?: number;
}
