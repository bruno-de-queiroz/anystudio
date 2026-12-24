import { jointsOf, placeFigure } from './figure';
import { midpoint } from './vectors';
import { lensOf } from './camera';
import { JOINT, type Camera, type Figure, type JointIndex } from './types';

const MIN_DEPTH = 0.15;

export interface GripDef {
  index: JointIndex;
  label: string;
}

export const HIPS_INDEX: JointIndex = JOINT.rightHip;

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
