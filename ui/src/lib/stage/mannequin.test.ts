import { describe, expect, it } from 'vitest';
import { fitJoints, jointsOf, placeFigure, POSE_LIBRARY, JOINT, type Joints, type Vec3 } from '../poses';
import { len, midpoint, sub } from '../poses/vectors';
import { poseMannequin, type Mannequin } from './mannequin';
import { StageState } from './state';
import type { StageScene } from './types';

const LIMBS = [[2, 3], [3, 4], [5, 6], [6, 7], [8, 9], [9, 10], [11, 12], [12, 13]] as const;
/* short legs, long arms, a big head */
const BODY: Joints = [
  [0, 1.55, 0.17], [0, 1.35, 0.01],
  [-0.2, 1.3, -0.04], [-0.38, 1.05, -0.01], [-0.58, 0.9, 0.12], [0.2, 1.3, -0.04], [0.38, 1.05, -0.01], [0.58, 0.9, 0.12],
  [-0.08, 0.7, 0], [-0.12, 0.38, -0.02], [-0.16, 0.08, -0.05], [0.08, 0.7, 0], [0.12, 0.38, -0.02], [0.16, 0.08, -0.05],
];
const bone = (J: Joints, a: number, b: number) => len(sub(J[a]!, J[b]!));

/* one point at each joint of the body, held by one part */
const at = (points: [joint: number, part: number][]): Mannequin => ({
  points: new Int16Array(points.flatMap(([i]) => BODY[i]!.map((v) => Math.round(v * 1e4)))),
  index: new Uint16Array(),
  parts: new Uint8Array(points.flatMap(([, part]) => [part, 0, 0])),
  weights: new Uint8Array(points.flatMap(() => [255, 0, 0])),
});

describe('a character with its own body', () => {
  it.each(Object.keys(POSE_LIBRARY))('keeps its own proportions in the pose %s', (ps) => {
    const J = jointsOf({ x: 0, z: 0, h: 1.7, ps, b: BODY });
    for (const [a, b] of LIMBS) expect(bone(J, a, b)).toBeCloseTo(bone(BODY, a, b), 5);
    expect(bone(J, JOINT.nose, JOINT.neck)).toBeCloseTo(bone(BODY, JOINT.nose, JOINT.neck), 5);
    const again = fitJoints(J, BODY);
    J.forEach((v, i) => expect(len(sub(v, again[i]!))).toBeLessThan(0.03));
  });

  it.each(Object.keys(POSE_LIBRARY))('moves the mannequin to the joints of the pose %s', (ps) => {
    const p = { x: 1, z: -2, t: 40, h: 1.5, ps, b: BODY };
    const ends: [number, number][] = [[3, 3], [4, 4], [6, 5], [7, 6], [9, 7], [10, 8], [12, 10], [13, 11]];
    const moved = poseMannequin(at(ends), p);
    const J = jointsOf(p).map(placeFigure(p));
    ends.forEach(([i], k) => expect(len(sub([...moved.slice(k * 3, k * 3 + 3)] as Vec3, J[i]!))).toBeLessThan(0.002));
  });

  it('stands with its feet on the floor', () => {
    const J = jointsOf({ x: 0, z: 0, h: 1.7, ps: 'stand', b: BODY });
    expect(Math.min(J[JOINT.rightAnkle]![1], J[JOINT.leftAnkle]![1])).toBeCloseTo(0.08, 3);
    expect(midpoint(J[JOINT.rightHip]!, J[JOINT.leftHip]!)[1]).toBeLessThan(0.75);
  });

  it('is not saved with the figure', () => {
    let saved: unknown;
    const state = new StageState(() => ({ onFigures: (who) => void (saved = who) }));
    state.setScene({ who: { mara: { x: 0, z: 0, h: 1.7, b: BODY } } } as unknown as StageScene);
    state.commit();
    expect(saved).toEqual({ mara: { x: 0, z: 0, h: 1.7 } });
  });
});
