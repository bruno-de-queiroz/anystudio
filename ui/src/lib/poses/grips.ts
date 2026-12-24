/* Where the user can take hold of a figure in the picture: the points that can be dragged */
import { jointsOf, placeFigure } from './figure';
import { midpoint } from './vectors';
import { lensOf } from './camera';
import { JOINT, type Camera, type Figure, type JointIndex } from './types';

/* A point is only taken when it is in front of the camera by more than this (metres) */
const MIN_DEPTH = 0.15;

export interface GripDef {
  index: JointIndex;
  label: string;
}

/* The hips are not a joint: they are the middle of the two hip joints. They reuse the index of the right hip */
export const HIPS_INDEX: JointIndex = JOINT.rightHip;

/* The points that can be taken, with the names the interface shows. The hips reuse index 8 */
export const GRIPS: GripDef[] = [
  { index: JOINT.nose, label: 'Head' },
  { index: JOINT.neck, label: 'Chest' },
  { index: JOINT.rightHand, label: 'Right hand' },
  { index: JOINT.leftHand, label: 'Left hand' },
  { index: JOINT.rightElbow, label: 'Right elbow' },
  { index: JOINT.leftElbow, label: 'Left elbow' },
  { index: HIPS_INDEX, label: 'Hips' },
  { index: JOINT.rightAnkle, label: 'Right foot' },
  { index: JOINT.leftAnkle, label: 'Left foot' },
  { index: JOINT.rightKnee, label: 'Right knee' },
  { index: JOINT.leftKnee, label: 'Left knee' },
];

export interface Grip {
  index: number;
  label: string;
  world: [number, number, number];
  x: number;
  y: number;
  depth: number;
}

/* The grips of the chosen figure in the view. Only a character can be moved by hand */
export function gripsOf(
  person: Figure | undefined,
  selectedIsCharacter: boolean,
  cam: Camera,
  W: number,
  H: number,
): Grip[] {
  if (!person || !selectedIsCharacter) return [];
  const lens = lensOf(cam, W, H);
  const place = placeFigure(person);
  const J = jointsOf(person);
  const grips: Grip[] = [];
  for (const grip of GRIPS) {
    const point = grip.index === HIPS_INDEX ? midpoint(J[JOINT.rightHip], J[JOINT.leftHip]) : J[grip.index];
    const world = place(point);
    const [x, y, depth] = lens.toScreen(world);
    if (depth > MIN_DEPTH) grips.push({ index: grip.index, label: grip.label, world, x, y, depth });
  }
  return grips;
}
