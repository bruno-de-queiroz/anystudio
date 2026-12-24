/* The skeleton of each person as points and lines, for the picture model that reads a pose from a drawn figure.
   The maths is here; drawing goes to a canvas context that the caller passes in. */
import { placeFigure, jointsOf, headScale } from './figure';
import { lensOf, type Lens } from './camera';
import { POSE_LIBRARY } from './library';
import { JOINT, type Camera, type Figure, type Vec3 } from './types';
import { sub, unit } from './vectors';

/* The skeleton has 18 points: the 14 joints and four points of the face */
export const SKELETON_POINT = {
  ...JOINT,
  rightEye: 14,
  leftEye: 15,
  rightEar: 16,
  leftEar: 17,
} as const;
export type SkeletonPoint = (typeof SKELETON_POINT)[keyof typeof SKELETON_POINT];

/* Each line of the skeleton: from one point to the next */
export const SKELETON_BONES: [SkeletonPoint, SkeletonPoint][] = [
  [JOINT.neck, JOINT.rightShoulder],
  [JOINT.neck, JOINT.leftShoulder],
  [JOINT.rightShoulder, JOINT.rightElbow],
  [JOINT.rightElbow, JOINT.rightHand],
  [JOINT.leftShoulder, JOINT.leftElbow],
  [JOINT.leftElbow, JOINT.leftHand],
  [JOINT.neck, JOINT.rightHip],
  [JOINT.rightHip, JOINT.rightKnee],
  [JOINT.rightKnee, JOINT.rightAnkle],
  [JOINT.neck, JOINT.leftHip],
  [JOINT.leftHip, JOINT.leftKnee],
  [JOINT.leftKnee, JOINT.leftAnkle],
  [JOINT.neck, JOINT.nose],
  [JOINT.nose, SKELETON_POINT.rightEye],
  [SKELETON_POINT.rightEye, SKELETON_POINT.rightEar],
  [JOINT.nose, SKELETON_POINT.leftEye],
  [SKELETON_POINT.leftEye, SKELETON_POINT.leftEar],
];

/* One colour for each line and each point; the lines are drawn darker than the points */
export const SKELETON_COLOURS: [number, number, number][] = [
  [255, 0, 0], [255, 85, 0], [255, 170, 0], [255, 255, 0], [170, 255, 0], [85, 255, 0],
  [0, 255, 0], [0, 255, 85], [0, 255, 170], [0, 255, 255], [0, 170, 255], [0, 85, 255],
  [0, 0, 255], [85, 0, 255], [170, 0, 255], [255, 0, 255], [255, 0, 170], [255, 0, 85],
];
const LINE_SHADE = 0.6;
/* A point is drawn as a circle that ends at this angle (radians) */
const FULL_CIRCLE_END = 7;
/* A person whose face is turned this far (degrees) away from the camera hides its far eye and ear */
const SIDE_VIEW_DEG = 55;
const BACK_VIEW_DEG = 115;
const NEAR_EDGE_DEG = 25;
/* A point closer to the camera than this is not hidden (metres) */
const MIN_DEPTH = 0.15;
/* The 2D points keep one decimal, which is what the picture model reads */
const DIGITS = 1;

export interface SkeletonFigure {
  to: [number, number][]; // the points as they are now, on the picture
  from: [number, number][]; // the points of the standing pose, to animate from
  hide: number[]; // the points and lines that are not drawn, sorted
}

export interface SkeletonInput {
  p: Figure;
  z: number; // depth of the person for the order of drawing
}

/* Shape of the points that are not part of the 14 joints: the face points, placed from the nose */
const FACE_OFFSETS: [number, number, number][] = [
  [0.033, 0.035, -0.01], // right eye
  [-0.033, 0.035, -0.01], // left eye
  [0.075, 0.015, -0.1], // right ear
  [-0.075, 0.015, -0.1], // left ear
];

/* The points and lines of every person, the far ones first. hiddenFor says what is behind something else in the picture */
export function skeletonOf(
  cam: Camera,
  people: SkeletonInput[],
  W: number,
  H: number,
  hiddenFor: (input: SkeletonInput) => Set<number>,
): SkeletonFigure[] {
  const lens = lensOf(cam, W, H);
  return [...people].sort((a, b) => b.z - a.z).map((input) => skeletonFigure(lens, input, hiddenFor(input)));
}

function skeletonFigure(lens: Lens, input: SkeletonInput, behind: Set<number>): SkeletonFigure {
  const p = input.p;
  const J = jointsOf(p);
  const place = placeFigure(p);
  const big = headScale(p.h);
  const shoulderAxis = sub(J[JOINT.rightShoulder], J[JOINT.leftShoulder]);
  const noseAxis = sub(J[JOINT.nose], J[JOINT.neck]);
  const faceAside = Math.hypot(noseAxis[0], noseAxis[2]) > 0.04;
  const forward = unit(faceAside ? [noseAxis[0], 0, noseAxis[2]] : [shoulderAxis[2], 0, -shoulderAxis[0]]);
  const side: Vec3 = [-forward[2], 0, forward[0]];
  const facePoint = (sideways: number, up: number, ahead: number): Vec3 =>
    J[JOINT.nose].map((v, i) => v + big * (side[i] * sideways + (i === 1 ? up : 0) + forward[i] * ahead)) as Vec3;
  const all: Vec3[] = [...J, ...FACE_OFFSETS.map(([a, u, b]) => facePoint(a, u, b))];

  // the points start from the standing pose, when the person is down on the floor
  const low = J[JOINT.rightHip][1] < 0.7;
  const rest = POSE_LIBRARY.stand.joints;
  const start = all.map((v, i) => {
    if (i < 2 || i > 13) return v;
    if (low) return i === JOINT.rightHand || i === JOINT.leftHand ? ([v[0], v[1] - 0.07, v[2]] as Vec3) : v;
    return v.map((x, k) => x + 0.45 * (rest[i][k] - x)) as Vec3;
  });

  // the face turns away from the camera: the far eye and ear are hidden
  const eye = lens.eye;
  const nose = place(J[JOINT.nose]);
  const facing = placeFigure({ ...p, x: 0, y: 0, z: 0 })(forward);
  const turn = ((((Math.atan2(eye[0] - nose[0], eye[2] - nose[2]) - Math.atan2(facing[0], facing[2])) * 180) / Math.PI % 360) + 900) % 360 - 180;
  const away = Math.abs(turn);
  const hide = new Set<number>(hiddenByTurn(away, turn));
  behind.forEach((i) => hide.add(i));

  const projected = (points: Vec3[]): [number, number][] =>
    points.map((v, i) => {
      const screen = lens.toScreen(place(v));
      if (screen[2] < MIN_DEPTH) hide.add(i);
      return [round(screen[0]), round(screen[1])];
    });
  const to = projected(all);
  const from = projected(start);
  return { to, from, hide: [...hide].sort((a, b) => a - b) };
}

/* Which points are hidden by the turn of the face: from the side, the far eye and ear; from the back, the face */
function hiddenByTurn(away: number, turn: number): SkeletonPoint[] {
  if (away > BACK_VIEW_DEG) return [JOINT.nose, SKELETON_POINT.rightEye, SKELETON_POINT.leftEye];
  if (away > SIDE_VIEW_DEG) return turn > 0 ? [SKELETON_POINT.rightEye, SKELETON_POINT.rightEar] : [SKELETON_POINT.leftEye, SKELETON_POINT.leftEar];
  if (away > NEAR_EDGE_DEG) return [turn > 0 ? SKELETON_POINT.rightEar : SKELETON_POINT.leftEar];
  return [];
}

function round(v: number): number {
  return +v.toFixed(DIGITS);
}

/* The minimal drawing surface the skeleton needs. A CanvasRenderingContext2D has all of these */
export interface SkeletonCanvas {
  fillStyle: string;
  beginPath(): void;
  ellipse(x: number, y: number, radiusX: number, radiusY: number, rotation: number, start: number, end: number): void;
  arc(x: number, y: number, radius: number, start: number, end: number): void;
  fill(): void;
}

/* Draws the lines and then the points of each person. thickness is the radius of the points */
export function drawSkeleton(ctx: SkeletonCanvas, figures: SkeletonFigure[], thickness: number): void {
  for (const figure of figures) {
    SKELETON_BONES.forEach(([a, b], i) => {
      if (figure.hide.includes(a) || figure.hide.includes(b)) return;
      const [p, q] = [figure.to[a], figure.to[b]];
      const x = q[0] - p[0];
      const y = q[1] - p[1];
      ctx.fillStyle = `rgb(${SKELETON_COLOURS[i].map((n) => Math.trunc(n * LINE_SHADE)).join(',')})`;
      ctx.beginPath();
      ctx.ellipse((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, Math.hypot(x, y) / 2, thickness, Math.atan2(y, x), 0, FULL_CIRCLE_END);
      ctx.fill();
    });
    SKELETON_COLOURS.forEach((colour, i) => {
      if (figure.hide.includes(i)) return;
      ctx.fillStyle = `rgb(${colour})`;
      ctx.beginPath();
      ctx.arc(figure.to[i][0], figure.to[i][1], thickness, 0, FULL_CIRCLE_END);
      ctx.fill();
    });
  }
}
