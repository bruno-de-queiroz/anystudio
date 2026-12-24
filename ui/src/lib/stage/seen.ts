/* From which side the camera sees somebody. Plain facts, no words */
import { jointsOf, lensOf, headOf, placeFigure, sub, JOINT, type Vec3 } from '../poses';
import type { Camera, StageFigure } from './types';

/* degrees from where a figure faces to where the eye is, -180 to 180. Positive: the eye is to its left */
export function seenFrom(eye: Vec3, p: StageFigure): number {
  const d = ((Math.atan2(eye[0] - p.x, eye[2] - p.z) * 180) / Math.PI - (p.t || 0)) % 360;
  return ((d + 540) % 360) - 180;
}

export interface Seen {
  view: 'front' | 'side' | 'back';
  left: boolean;
  angle: number; // degrees away from facing the camera
}

/* a figure that was set by hand may turn its shoulders without turning as a whole */
export function seenAs(cam: Camera, p: StageFigure): Seen {
  const j = jointsOf(p);
  const rs = j[JOINT.rightShoulder]!;
  const ls = j[JOINT.leftShoulder]!;
  const own = p.j ? (Math.atan2(rs[2] - ls[2], ls[0] - rs[0]) * 180) / Math.PI : 0;
  const e = lensOf(cam, 16, 9).eye;
  const d = ((((Math.atan2(e[0] - p.x, e[2] - p.z) * 180) / Math.PI - (p.t || 0) - own) % 360) + 900) % 360 - 180;
  const n = Math.abs(d);
  return { view: n < 55 ? 'front' : n < 115 ? 'side' : 'back', left: d > 0, angle: n };
}

export interface HeadSeen {
  turned: number; // degrees the head is turned against the body
  up: number; // degrees the eyes look up (positive) or down
  toCamera: number; // degrees from where the head looks to the camera, -180 to 180
}

export function headSeen(cam: Camera, p: StageFigure): HeadSeen {
  const J = jointsOf(p);
  const h = headOf(J);
  const d = placeFigure({ ...p, x: 0, y: 0, z: 0 })(sub(J[JOINT.nose]!, J[JOINT.neck]!));
  const e = lensOf(cam, 16, 9).eye;
  const a = ((((Math.atan2(e[0] - p.x, e[2] - p.z) - Math.atan2(d[0], d[2])) * 180) / Math.PI) % 360 + 540) % 360 - 180;
  return { turned: h.az, up: h.el, toCamera: a };
}
