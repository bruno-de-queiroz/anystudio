export type Vec3 = [number, number, number];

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

export type Joints = Vec3[];

export interface Figure {
  x: number;
  y?: number;
  z: number;
  t?: number;
  h: number;
  ps?: string;
  j?: Joints;
  say?: string;
  b?: Joints; // the character's own body in the neutral pose, never saved with the figure
}

export interface Camera {
  yaw: number;
  pitch: number;
  dist: number;
  lens: number;
  tx?: number;
  ty?: number;
  tz?: number;
}
