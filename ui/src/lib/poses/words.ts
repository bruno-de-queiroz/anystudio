/* A pose in words, and the arms of a pose in words. A picture model takes a bent grey arm for a thing when nobody says so */
import { clamp } from '../shared';
import type { JointName, Joints, Vec3 } from './types';
import { JOINT } from './types';
import { dot, len, midpoint, sub, unit } from './vectors';
import { headAxes } from './human';

/* An arm counts as straight below this angle at the elbow (degrees). An arm that points down this far is not said at all */
const STRAIGHT_ARM_DEG = 35;
const ARM_POINTS_DOWN = 0.88;

/* Heights of the hands as shares of the figure's height above the hips */
const ABOVE_HEAD = 1.45;
const FACE_LEVEL = 1.12;
const CHIN_LEVEL = 0.95;
const CHEST_LEVEL = 0.62;
const BELLY_LEVEL = 0.25;

/* Words for how the body is held: lying, sitting on the floor, kneeling, crouching, sitting, bending, standing on one leg */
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

/* Where a hand is, in words, by its height above the hips (in shares of the figure's height H) */
function heightWords(v: number, H: number): string {
  if (v > ABOVE_HEAD * H) return 'above the head';
  if (v > FACE_LEVEL * H) return 'at the height of the face';
  if (v > CHIN_LEVEL * H) return 'just below the chin';
  if (v > CHEST_LEVEL * H) return 'in front of the chest';
  if (v > BELLY_LEVEL * H) return 'in front of the belly';
  return 'at the height of the hips';
}

/* What the two arms of a pose set by hand do, in words. on(joint) gives the name of an arm by its hand */
export function armWords(J: Joints, on: (hand: JointName) => string): string {
  const { up, forward, left } = headAxes(J);
  const hipCentre = midpoint(J[JOINT.rightHip], J[JOINT.leftHip]);
  const H = dot(sub(J[JOINT.neck], hipCentre), up) || 0.5;
  const both = len(sub(J[JOINT.rightHand], J[JOINT.leftHand])) < 0.45 * H;
  const high = (v: number): string => heightWords(v, H);
  const at = (c: number): number => dot(sub(J[c], hipCentre), up);

  const arm = (a: number, b: number, c: number, s: number): string => {
    const u = unit(sub(J[b], J[a]));
    const w = unit(sub(J[c], J[b]));
    const bent = (Math.acos(clamp(dot(u, w), -1, 1)) * 180) / Math.PI;
    const d = unit(sub(J[c], J[a]));
    const out = dot(sub(J[c], hipCentre), left) * s;
    const hand = c === JOINT.rightHand ? 'rightHand' : 'leftHand';
    if (bent < STRAIGHT_ARM_DEG) {
      if (dot(d, up) < -ARM_POINTS_DOWN) return '';
      const way = dot(d, up) > 0.6 ? 'stretched up' : dot(d, forward) > 0.6 ? 'stretched to the front' : dot(d, forward) < -0.6 ? 'stretched back' : 'held a little away from the body';
      return `${on(hand)} is ${way}`;
    }
    const where = out > 0.75 * H
      ? high(at(c)).replace(/in front of the (chest|belly)/, 'beside the body, at the height of the $1')
      : dot(sub(J[c], hipCentre), forward) < -0.1 * H ? 'behind the back' : high(at(c));
    return `${on(hand)} is bent at the elbow, with the hand ${where}`;
  };

  if (both && dot(sub(J[JOINT.rightHand], hipCentre), forward) > 0.1 * H) {
    return `both arms are bent and the two hands are close together, ${high((at(JOINT.rightHand) + at(JOINT.leftHand)) / 2)}`;
  }
  return [
    arm(JOINT.rightShoulder, JOINT.rightElbow, JOINT.rightHand, -1),
    arm(JOINT.leftShoulder, JOINT.leftElbow, JOINT.leftHand, 1),
  ].filter(Boolean).join(', and ');
}

/* The joints as the person's own measures: the centre is at the hips, the figure is 1.36 m tall, and it is lifted a little */
const OWN_HEIGHT = 1.36;
const OWN_LIFT = 0.08;
const DIGIT = 3;

/* Turns the joints of a read picture into the figure's own measures, so the same figure can be used again */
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
