import { JOINT, type Joints, type Vec3 } from './types';
import { add, cross, dot, len, midpoint, sub, unit } from './vectors';

const ANKLE = 0.08; // how high the ankles of the poses are when a foot is on the floor

export type Axes = [side: Vec3, up: Vec3, front: Vec3];

/* up is kept, the side comes as near as it can */
export function axes(up: Vec3, side: Vec3): Axes {
  const u = unit(up);
  const s = unit(add(side, u, -dot(side, u)));
  return [s, u, cross(s, u)];
}

const LIMBS: [number, number][] = [[2, 3], [3, 4], [5, 6], [6, 7], [8, 9], [9, 10], [11, 12], [12, 13]];

/* the same pose for a body with other proportions: every bone keeps its direction and gets the length of the body's own */
export function fitJoints(J: Joints, body: Joints): Joints {
  const hips = midpoint(J[JOINT.rightHip], J[JOINT.leftHip]);
  const spine = sub(J[JOINT.neck], hips);
  const own = midpoint(body[JOINT.rightHip], body[JOINT.leftHip]);
  const at = ([side, up, front]: Axes, from: Vec3, v: Vec3): Vec3 => add(add(add(from, side, v[0]), up, v[1]), front, v[2]);
  const shoulders = axes(spine, sub(J[JOINT.leftShoulder], J[JOINT.rightShoulder]));
  const o: Joints = [];
  o[JOINT.neck] = add(hips, unit(spine), len(sub(body[JOINT.neck], own)));
  o[JOINT.nose] = add(o[JOINT.neck], unit(sub(J[JOINT.nose], J[JOINT.neck])), len(sub(body[JOINT.nose], body[JOINT.neck])));
  for (const i of [JOINT.rightShoulder, JOINT.leftShoulder]) o[i] = at(shoulders, o[JOINT.neck], sub(body[i], body[JOINT.neck]));
  for (const i of [JOINT.rightHip, JOINT.leftHip]) o[i] = add(hips, unit(sub(J[i], hips)), len(sub(body[i], own)));
  for (const [a, b] of LIMBS) o[b] = add(o[a], unit(sub(J[b], J[a])), len(sub(body[b], body[a])));
  const low = (j: Joints) => Math.min(...j.map((v) => v[1]));
  const feet = Math.min(J[JOINT.rightAnkle][1], J[JOINT.leftAnkle][1]) === low(J) ? body[JOINT.rightAnkle][1] - ANKLE : 0;
  const lift = low(J) - low(o) + feet;
  return o.map(([x, y, z]) => [x, y + lift, z]);
}
