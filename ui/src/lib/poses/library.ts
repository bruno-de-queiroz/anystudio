/* The pose library: 14 ready poses, each with a name, the words for the picture model and the
   joints in the figure's own measures (about 1.70 m, facing +z, standing at 0, 0; the person's right is -x). */
import type { Joints, Vec3 } from './types';

/* A pose set in words is read by the picture model and back into joints; these are the names in the list */
export interface PoseDef {
  name: string;
  words: string;
  joints: Joints;
}

/* The same joints mirrored to the person's left: x changes sign */
const mirror = ([x, y, z]: Vec3): Vec3 => [-x, y, z];

/* The standing figure, from which the poses move a few joints */
const NOSE_UP: Vec3 = [0, 1.58, 0.11];
const NECK_UP: Vec3 = [0, 1.42, 0];
const SHOULDER_UP: Vec3 = [-0.19, 1.4, 0];
const HIP_UP: Vec3 = [-0.1, 0.92, 0];
const KNEE_UP: Vec3 = [-0.11, 0.5, 0.02];
const ANKLE_UP: Vec3 = [-0.11, 0.08, 0];

interface RightSide {
  nose: Vec3;
  neck: Vec3;
  rightShoulder: Vec3;
  rightElbow: Vec3;
  rightHand: Vec3;
  rightHip: Vec3;
  rightKnee: Vec3;
  rightAnkle: Vec3;
}

interface LeftOverrides {
  leftShoulder?: Vec3;
  leftElbow?: Vec3;
  leftHand?: Vec3;
  leftHip?: Vec3;
  leftKnee?: Vec3;
  leftAnkle?: Vec3;
}

/* Builds the 14 joints. The left side is the mirror of the right, unless a pose gives it */
function buildJoints(right: RightSide, left: LeftOverrides = {}): Joints {
  return [
    right.nose,
    right.neck,
    right.rightShoulder,
    right.rightElbow,
    right.rightHand,
    left.leftShoulder ?? mirror(right.rightShoulder),
    left.leftElbow ?? mirror(right.rightElbow),
    left.leftHand ?? mirror(right.rightHand),
    right.rightHip,
    right.rightKnee,
    right.rightAnkle,
    left.leftHip ?? mirror(right.rightHip),
    left.leftKnee ?? mirror(right.rightKnee),
    left.leftAnkle ?? mirror(right.rightAnkle),
  ];
}

/* The figure stays straight and the words say how somebody stands: MiniMax H3 follows an outline closely,
   and a figure with a tilted hip and wide elbows got ghost shoulders */
export const POSE_LIBRARY = {
  stand: {
    name: 'Stand',
    words: 'stands relaxed, the weight on one leg, the head a little tilted, the arms hanging loosely',
    joints: buildJoints({
      nose: NOSE_UP, neck: NECK_UP, rightShoulder: SHOULDER_UP,
      rightElbow: [-0.25, 1.13, -0.02], rightHand: [-0.24, 0.88, 0.06],
      rightHip: HIP_UP, rightKnee: KNEE_UP, rightAnkle: ANKLE_UP,
    }),
  },
  walk: {
    name: 'Walk',
    words: 'walks calmly, in the middle of a small step, both shoes on the floor',
    joints: buildJoints({
      nose: NOSE_UP, neck: NECK_UP, rightShoulder: SHOULDER_UP,
      rightElbow: [-0.25, 1.14, 0.1], rightHand: [-0.22, 0.95, 0.27],
      rightHip: HIP_UP, rightKnee: [-0.11, 0.5, -0.02], rightAnkle: [-0.11, 0.08, -0.17],
    }, {
      leftElbow: [0.25, 1.14, -0.13], leftHand: [0.24, 0.9, -0.12],
      leftKnee: [0.1, 0.51, 0.12], leftAnkle: [0.1, 0.08, 0.21],
    }),
  },
  run: {
    name: 'Run',
    words: 'runs, leaning forward, with one leg off the floor behind the body and bent arms',
    joints: buildJoints({
      nose: [0, 1.52, 0.3], neck: [0, 1.36, 0.16], rightShoulder: [-0.19, 1.33, 0.14],
      rightElbow: [-0.27, 1.1, 0.34], rightHand: [-0.18, 1.28, 0.52],
      rightHip: [-0.1, 0.9, 0], rightKnee: [-0.11, 0.52, -0.14], rightAnkle: [-0.11, 0.55, -0.56],
    }, {
      leftShoulder: [0.19, 1.33, 0.14], leftElbow: [0.27, 1.12, -0.12], leftHand: [0.25, 0.9, 0.06],
      leftKnee: [0.1, 0.72, 0.36], leftAnkle: [0.1, 0.3, 0.3],
    }),
  },
  work: {
    name: 'Work at a table',
    words: 'stands and works with both hands at a table or counter in front, looking down at the hands',
    joints: buildJoints({
      nose: [0, 1.52, 0.2], neck: [0, 1.39, 0.07], rightShoulder: [-0.19, 1.36, 0.07],
      rightElbow: [-0.27, 1.09, 0.12], rightHand: [-0.14, 1.05, 0.38],
      rightHip: HIP_UP, rightKnee: KNEE_UP, rightAnkle: ANKLE_UP,
    }, { leftHand: [0.1, 1.05, 0.42] }),
  },
  reach: {
    name: 'Reach up',
    words: 'stands and reaches up high with the right arm',
    joints: buildJoints({
      nose: [0, 1.6, 0.1], neck: NECK_UP, rightShoulder: SHOULDER_UP,
      rightElbow: [-0.23, 1.62, 0.12], rightHand: [-0.18, 1.9, 0.2],
      rightHip: HIP_UP, rightKnee: KNEE_UP, rightAnkle: ANKLE_UP,
    }, { leftElbow: [0.25, 1.13, -0.02], leftHand: [0.24, 0.88, 0.06] }),
  },
  hold: {
    name: 'Hold something',
    words: 'stands and holds something in both hands in front of the chest, looking at it',
    joints: buildJoints({
      nose: [0, 1.55, 0.14], neck: NECK_UP, rightShoulder: SHOULDER_UP,
      rightElbow: [-0.24, 1.13, 0.03], rightHand: [-0.08, 1.2, 0.27],
      rightHip: HIP_UP, rightKnee: KNEE_UP, rightAnkle: ANKLE_UP,
    }, { leftElbow: [0.24, 1.13, 0.03], leftHand: [0.07, 1.16, 0.28] }),
  },
  point: {
    name: 'Point',
    words: 'stands and points straight ahead with the right arm',
    joints: buildJoints({
      nose: NOSE_UP, neck: NECK_UP, rightShoulder: SHOULDER_UP,
      rightElbow: [-0.22, 1.4, 0.28], rightHand: [-0.2, 1.42, 0.54],
      rightHip: HIP_UP, rightKnee: KNEE_UP, rightAnkle: ANKLE_UP,
    }, { leftElbow: [0.25, 1.13, -0.02], leftHand: [0.24, 0.88, 0.06] }),
  },
  cheer: {
    name: 'Arms up',
    words: 'throws both arms up in the air, happy and laughing, the elbows a little bent',
    joints: buildJoints({
      nose: [0.02, 1.6, 0.1], neck: NECK_UP, rightShoulder: SHOULDER_UP,
      rightElbow: [-0.34, 1.62, 0.06], rightHand: [-0.27, 1.87, 0.11],
      rightHip: HIP_UP, rightKnee: [-0.12, 0.5, 0.02], rightAnkle: [-0.12, 0.08, -0.02],
    }, {
      leftElbow: [0.37, 1.59, 0.05], leftHand: [0.41, 1.84, 0.12],
      leftKnee: [0.12, 0.5, 0.07], leftAnkle: [0.13, 0.08, 0.1],
    }),
  },
  bend: {
    name: 'Bend down',
    words: 'bends down deeply from the hips, with the back level and the hands near the floor',
    joints: buildJoints({
      nose: [0, 0.98, 0.62], neck: [0, 1.05, 0.46], rightShoulder: [-0.19, 1.03, 0.44],
      rightElbow: [-0.2, 0.74, 0.5], rightHand: [-0.14, 0.46, 0.56],
      rightHip: [-0.1, 0.88, -0.08], rightKnee: [-0.12, 0.5, 0.02], rightAnkle: ANKLE_UP,
    }),
  },
  crouch: {
    name: 'Crouch',
    words: 'crouches low on both feet, with bent knees and the bottom close to the heels, the back and the neck upright, not standing',
    joints: buildJoints({
      nose: [0, 1, 0.19], neck: [0, 0.92, 0.05], rightShoulder: [-0.19, 0.9, 0.05],
      rightElbow: [-0.25, 0.64, 0.18], rightHand: [-0.12, 0.48, 0.4],
      rightHip: [-0.1, 0.32, -0.18], rightKnee: [-0.2, 0.5, 0.2], rightAnkle: [-0.16, 0.08, -0.05],
    }),
  },
  kneel: {
    name: 'Kneel',
    words: 'kneels on the floor on both knees, sitting back on the heels, with the hands low in front, not standing',
    joints: buildJoints({
      nose: [0, 1.12, 0.2], neck: [0, 0.98, 0.08], rightShoulder: [-0.19, 0.96, 0.08],
      rightElbow: [-0.24, 0.7, 0.16], rightHand: [-0.12, 0.5, 0.36],
      rightHip: [-0.1, 0.5, -0.02], rightKnee: [-0.13, 0.09, 0.1], rightAnkle: [-0.12, 0.08, -0.33],
    }),
  },
  sit: {
    name: 'Sit on a seat',
    words: 'sits upright on a seat, with bent knees and the feet on the floor, not standing',
    joints: buildJoints({
      nose: [0, 1.18, 0.1], neck: [0, 1.02, -0.02], rightShoulder: [-0.19, 1, -0.02],
      rightElbow: [-0.24, 0.73, 0.04], rightHand: [-0.13, 0.6, 0.28],
      rightHip: [-0.1, 0.5, -0.04], rightKnee: [-0.12, 0.52, 0.4], rightAnkle: [-0.12, 0.08, 0.4],
    }),
  },
  floor: {
    name: 'Sit on the floor',
    words: 'sits on the floor, with the legs in front, not standing',
    joints: buildJoints({
      nose: [0, 0.78, 0.16], neck: [0, 0.63, 0.02], rightShoulder: [-0.19, 0.61, 0.02],
      rightElbow: [-0.25, 0.36, 0.12], rightHand: [-0.1, 0.26, 0.38],
      rightHip: [-0.1, 0.11, -0.06], rightKnee: [-0.32, 0.16, 0.32], rightAnkle: [-0.06, 0.08, 0.46],
    }, { leftAnkle: [0.1, 0.08, 0.38] }),
  },
  lie: {
    name: 'Lie down',
    words: 'lies on the back on the floor or a bed, stretched out, not standing',
    joints: buildJoints({
      nose: [0, 0.22, -0.72], neck: [0, 0.13, -0.58], rightShoulder: [-0.19, 0.13, -0.56],
      rightElbow: [-0.27, 0.12, -0.28], rightHand: [-0.2, 0.18, -0.02],
      rightHip: [-0.1, 0.13, -0.06], rightKnee: [-0.12, 0.16, 0.38], rightAnkle: [-0.12, 0.1, 0.8],
    }),
  },
} satisfies Record<string, PoseDef>;

export type PoseKey = keyof typeof POSE_LIBRARY;

export const POSE_KEYS = Object.keys(POSE_LIBRARY) as PoseKey[];

/* The pose of a figure that has none, or an unknown one, is the standing pose */
export const DEFAULT_POSE: PoseKey = 'stand';

export function poseOf(key: string | undefined): PoseDef {
  return isPoseKey(key) ? POSE_LIBRARY[key] : POSE_LIBRARY[DEFAULT_POSE];
}

export function isPoseKey(key: string | undefined): key is PoseKey {
  return key !== undefined && Object.prototype.hasOwnProperty.call(POSE_LIBRARY, key);
}

/* The default figure of the room drawing, before any pose is set: the joints of 1.70 m, not the library */
export const DEFAULT_FIGURE_JOINTS: Joints = [
  [0.02, 1.37, 0.27], [0.02, 1.17, 0.12], [-0.22, 1.05, 0.1], [-0.27, 0.62, 0.2], [-0.2, 0.1, 0.32],
  [0.22, 1.05, 0.1], [0.52, 0.97, 0.05], [0.41, 1.3, 0.24], [-0.12, 0.48, -0.1], [-0.33, 0.12, 0.22],
  [-0.3, 0.1, -0.35], [0.12, 0.48, -0.1], [0.4, 0.6, 0.36], [0.4, 0.1, 0.3],
];
