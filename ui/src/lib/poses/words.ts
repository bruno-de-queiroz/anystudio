import { clamp } from '../shared';
import type { Lens } from './camera';
import { jointsOf, placeFigure } from './figure';
import type { Figure, Joints, Vec3 } from './types';
import { JOINT } from './types';
import { cross, dot, len, midpoint, scale, sub, unit } from './vectors';

const STRAIGHT_ARM_DEG = 35;
const ARM_POINTS_DOWN = 0.88;

const ABOVE_HEAD = 1.45;
const FACE_LEVEL = 1.12;
const CHIN_LEVEL = 0.95;
const CHEST_LEVEL = 0.62;
const BELLY_LEVEL = 0.25;

export function poseWords(J: Joints): string {
  const hipY = (J[JOINT.rightHip][1] + J[JOINT.leftHip][1]) / 2;
  const kneeY = (J[JOINT.rightKnee][1] + J[JOINT.leftKnee][1]) / 2;
  const footY = (J[JOINT.rightAnkle][1] + J[JOINT.leftAnkle][1]) / 2;
  const hipCentre = midpoint(J[JOINT.rightHip], J[JOINT.leftHip]);
  const lean = (J[JOINT.neck][1] - hipY) / (len(sub(J[JOINT.neck], hipCentre)) || 1);
  const raised = (
    [[JOINT.rightHand, 'right'], [JOINT.leftHand, 'left']] as const
  ).filter(([i]) => J[i][1] > J[JOINT.neck][1] + 0.12).map(([, side]) => side);
  const body = describeBody(J, hipY, kneeY, footY, lean);
  if (raised.length === 0) return body;
  return `${body}, with ${raised.length > 1 ? 'both arms' : `the ${raised[0]} arm`} raised`;
}

function describeBody(J: Joints, hipY: number, kneeY: number, footY: number, lean: number): string {
  if (hipY < 0.4 && lean < 0.4) return 'lies stretched out, not standing';
  if (hipY < 0.25) return 'sits on the floor, not standing';
  if (hipY < 0.68) {
    if (kneeY < 0.2) return 'kneels on the floor, not standing';
    const heelDistance = len([J[JOINT.rightAnkle][0] - J[JOINT.rightHip][0], 0, J[JOINT.rightAnkle][2] - J[JOINT.rightHip][2]]);
    if (hipY < kneeY + 0.06 && footY < kneeY - 0.2 && heelDistance < 0.3) return 'crouches low with bent knees, not standing';
    return 'sits with bent knees, not standing';
  }
  if (lean < 0.7) return 'bends down from the hips';
  if (Math.abs(J[JOINT.rightAnkle][1] - J[JOINT.leftAnkle][1]) > 0.2) return 'stands on one leg';
  return 'stands';
}

function heightWords(v: number, H: number): string {
  if (v > ABOVE_HEAD * H) return 'above the head';
  if (v > FACE_LEVEL * H) return 'at the height of the face';
  if (v > CHIN_LEVEL * H) return 'at the chin';
  if (v > CHEST_LEVEL * H) return 'in front of the chest';
  if (v > BELLY_LEVEL * H) return 'in front of the belly';
  return 'at the height of the hips';
}

const RUNS = 0.5; // metres between the feet
const WALKS = 0.4;
const REACHES = 0.85; // of the length of the arm
const OUT = 0.75; // of the length of the back
const HAND = 0.35; // from the wrist to the fingers, of the length of the lower arm
const TOUCHES = 0.16;

const from = (p: Vec3, a: Vec3, b: Vec3): number => {
  const [along, there] = [sub(b, a), sub(p, a)];
  return len(sub(there, scale(along, clamp(dot(there, along) / dot(along, along), 0, 1))));
};

/* where somebody who looks at the picture sees it go */
function wayWords(d: Vec3, { right, forward }: Pick<Lens, 'right' | 'forward'>): string {
  const [side, away] = [dot(d, right), dot(d, forward)];
  if (Math.abs(away) > 0.75) return away > 0 ? 'away from the camera' : 'towards the camera';
  const ways = [d[1] > 0.4 ? 'up' : d[1] < -0.4 ? 'down' : '', side > 0.4 ? 'to the right of the picture' : side < -0.4 ? 'to the left of the picture' : ''];
  return ways.filter(Boolean).join(' and ') || 'away from the body';
}

/** What a figure does, with one sentence for each arm: without them, a picture model gives a stretched arm another one that hangs down. */
export function figureWords(p: Figure, lens: Pick<Lens, 'right' | 'forward'>): string {
  const J = jointsOf(p);
  const there = J.map(placeFigure(p));
  const hips = midpoint(J[JOINT.rightHip], J[JOINT.leftHip]);
  const back = sub(J[JOINT.neck], hips);
  const [up, H] = [unit(back), len(back) || 0.5];
  const forward = unit(cross(sub(J[JOINT.leftShoulder], J[JOINT.rightShoulder]), up));
  const step = Math.hypot(J[JOINT.rightAnkle][0] - J[JOINT.leftAnkle][0], J[JOINT.rightAnkle][2] - J[JOINT.leftAnkle][2]);
  const stands = poseWords(jointsOf({ ...p, b: undefined })).replace(/, with .*/, '');
  const does = stands === 'stands on one leg' && step > RUNS ? 'runs' : stands === 'stands' && step > WALKS ? 'walks' : stands;
  const arm = (side: 'right' | 'left'): string => {
    const [a, b, c] = [JOINT[`${side}Shoulder`], JOINT[`${side}Elbow`], JOINT[`${side}Hand`]];
    const bent = (Math.acos(clamp(dot(unit(sub(J[b], J[a])), unit(sub(J[c], J[b]))), -1, 1)) * 180) / Math.PI;
    const d = unit(sub(there[c], there[a]));
    const reach = len(sub(J[c], J[a])) / (len(sub(J[b], J[a])) + len(sub(J[c], J[b])));
    if (bent < STRAIGHT_ARM_DEG) return d[1] < -ARM_POINTS_DOWN ? 'hangs straight down' : `is stretched out straight ${wayWords(d, lens)}`;
    const thigh = (['right', 'left'] as const).find((s) => from(J[c], J[JOINT[`${s}Hip`]], J[JOINT[`${s}Knee`]]) < TOUCHES);
    if (thigh) return `is bent, with the hand on the ${thigh} thigh`;
    if (reach > REACHES && d[1] > -ARM_POINTS_DOWN) return `is stretched out ${wayWords(d, lens)}`;
    const fingers = sub(J[c], scale(sub(J[b], J[c]), HAND));
    const [high, ahead] = [dot(sub(fingers, hips), up), dot(sub(J[c], hips), forward)];
    const aside = dot(sub(there[c], there[a]), lens.right);
    if (Math.abs(dot(sub(J[c], hips), unit(sub(J[JOINT.leftShoulder], J[JOINT.rightShoulder])))) > OUT * H) return `is bent at the elbow and held out ${aside > 0 ? 'to the right' : 'to the left'} of the picture, with the hand ${high > CHEST_LEVEL * H ? 'up beside the head' : high > BELLY_LEVEL * H ? 'beside the chest' : 'beside the hip'}, away from the body`;
    const where = ahead < -0.1 * H ? (high > BELLY_LEVEL * H ? 'behind the back' : 'behind the hip') : heightWords(high, H);
    return `is bent, with the hand ${where}${Math.abs(aside) > 0.25 ? `, to the ${aside > 0 ? 'right' : 'left'} of the picture` : ''}`;
  };
  return `The person ${does}. The right arm ${arm('right')}. The left arm ${arm('left')}.`;
}

const OWN_HEIGHT = 1.36;
const OWN_LIFT = 0.08;
const DIGIT = 3;

export function ownJoints(j: Joints): Joints {
  const turn = Math.atan2(j[JOINT.rightShoulder][2] - j[JOINT.leftShoulder][2], j[JOINT.leftShoulder][0] - j[JOINT.rightShoulder][0]);
  const s = Math.sin(-turn);
  const o = Math.cos(-turn);
  const hipCentre = midpoint(j[JOINT.rightHip], j[JOINT.leftHip]);
  const centre: Vec3 = [hipCentre[0], Math.min(...j.map((q) => q[1])), hipCentre[2]];
  const bone = (a: number, b: number): number => len(sub(j[a], j[b]));
  const legLength = bone(JOINT.neck, JOINT.rightHip) + (bone(JOINT.rightHip, JOINT.rightKnee) + bone(JOINT.rightKnee, JOINT.rightAnkle) + bone(JOINT.leftHip, JOINT.leftKnee) + bone(JOINT.leftKnee, JOINT.leftAnkle)) / 2;
  const k = OWN_HEIGHT / (legLength || OWN_HEIGHT);
  return j.map((q) => {
    const x = q[0] - centre[0];
    const z = q[2] - centre[2];
    return [(x * o + z * s) * k, (q[1] - centre[1]) * k + OWN_LIFT, (z * o - x * s) * k].map((v) => +v.toFixed(DIGIT)) as Vec3;
  });
}
