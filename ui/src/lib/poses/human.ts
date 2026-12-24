/* Moving the joints of a figure and keeping them possible: bone lengths stay, limbs bend only as far as a body can */
import { JOINT, type Joints, type Vec3 } from './types';
import { DEG, clamp } from '../shared';
import { add, blend, copy, cross, dot, len, midpoint, scale, sub, unit } from './vectors';


const copy2 = (J: Joints): Joints => J.map(copy);

/* Joint limits in degrees and metres. The old code uses these numbers; the names say what they are for */
const ELBOW_LIMIT_DEG = 45; // how far an elbow may turn away from where it points
const KNEE_LIMIT_DEG = 80; // how far a knee may turn away from where it points
const JOINT_MIN_HEIGHT = 0.08; // a moved joint is never lower than this above the floor
const FOOT_MIN_HEIGHT = 0.06; // a foot may be a little lower
const HEAD_TURN_MAX_DEG = 85; // the head turns this far sideways at most
const HEAD_LOOK_MIN_DEG = 0; // and it looks down or up within these degrees
const HEAD_LOOK_MAX_DEG = 80;

/* Each arm and each leg: the joints in order, and the side it bends to (-1 = person's right) */
const ARMS: [number, number, number, number][] = [
  [JOINT.rightShoulder, JOINT.rightElbow, JOINT.rightHand, -1],
  [JOINT.leftShoulder, JOINT.leftElbow, JOINT.leftHand, 1],
];
const LEGS: [number, number, number, number][] = [
  [JOINT.rightHip, JOINT.rightKnee, JOINT.rightAnkle, -1],
  [JOINT.leftHip, JOINT.leftKnee, JOINT.leftAnkle, 1],
];
const LIMBS: [number, number, number][] = [
  [JOINT.rightShoulder, JOINT.rightElbow, JOINT.rightHand],
  [JOINT.leftShoulder, JOINT.leftElbow, JOINT.leftHand],
  [JOINT.rightHip, JOINT.rightKnee, JOINT.rightAnkle],
  [JOINT.leftHip, JOINT.leftKnee, JOINT.leftAnkle],
];
/* The joints that move with the head when the hips move: the head, neck and the joints above the hips */
const HEAD_AND_NECK_JOINTS = [0, 1, 2, 3, 4, 5, 6, 7];
const LEG_JOINTS_NOT_MOVED_BY_HIP: number[] = [JOINT.rightKnee, JOINT.rightAnkle, JOINT.leftKnee, JOINT.leftAnkle];

export interface HeadAxes {
  up: Vec3; // from the hips to the neck
  forward: Vec3; // the way the chest faces
  left: Vec3; // the person's left, at a right angle to both
}

/* The head sits on the neck; these three directions say where it looks */
export function headAxes(J: Joints): HeadAxes {
  const hip = midpoint(J[JOINT.rightHip], J[JOINT.leftHip]);
  const up = unit(sub(J[JOINT.neck], hip));
  const forward = unit(cross(sub(J[JOINT.leftShoulder], J[JOINT.rightShoulder]), up));
  return { up, forward, left: unit(cross(up, forward)) };
}

/* Where the head looks: az = degrees to the person's left of where the chest points, el = degrees up (0 = straight ahead) */
export function headOf(J: Joints): { az: number; el: number } {
  const { up, forward, left } = headAxes(J);
  const v = sub(J[JOINT.nose], J[JOINT.neck]);
  const a = dot(v, left);
  const b = dot(v, forward);
  return {
    az: Math.hypot(a, b) < 0.02 ? 0 : (Math.atan2(a, b) * 180) / Math.PI,
    el: (Math.atan2(dot(v, up), Math.hypot(a, b)) * 180) / Math.PI,
  };
}

/* The head turned to az and el (same meaning as headOf). The other joints stay */
export function turnHead(J: Joints, az: number, el: number): Joints {
  const { up, forward, left } = headAxes(J);
  const n = len(sub(J[JOINT.nose], J[JOINT.neck]));
  const a = clamp(az, -HEAD_TURN_MAX_DEG, HEAD_TURN_MAX_DEG) * DEG;
  const e = clamp(el, HEAD_LOOK_MIN_DEG, HEAD_LOOK_MAX_DEG) * DEG;
  const out = copy2(J);
  out[JOINT.nose] = add(
    add(add(J[JOINT.neck], up, n * Math.sin(e)), forward, n * Math.cos(e) * Math.cos(a)),
    left,
    n * Math.cos(e) * Math.sin(a),
  );
  return out;
}

/* Shoulder a, elbow b, hand c: the elbow is turned so the hand can reach T. The bones keep their length.
   Returns the new elbow and the new hand. The elbow stays on the side where it was. */
export function bendTo(
  a: Vec3,
  b: Vec3,
  c: Vec3,
  T: Vec3,
  m = len(sub(b, a)),
  n = len(sub(c, b)),
): [Vec3, Vec3] {
  const toTarget = sub(T, a);
  const l = len(toTarget) || 1e-6;
  // the hand cannot be farther than the arm is long, nor nearer than the arm can fold
  const far = Math.min(m + n - 0.002, Math.max(Math.abs(m - n) + 0.02, l));
  const u = unit(toTarget);
  const q = (m * m + far * far - n * n) / (2 * far);
  const h = Math.sqrt(Math.max(0, m * m - q * q));
  let side = sub(b, a);
  side = add(side, u, -dot(side, u));
  // a straight arm has no side yet: the elbow then goes down, or back for a hand that is up
  if (len(side) < 0.01) side = add([0, 0, b[1] < a[1] && a[1] < 1 ? 1 : -1], u, -u[2]);
  side = unit(side);
  return [add(add(a, u, q), side, h), add(a, scale(u, far))];
}

/* Turns the middle joint of a limb so it can point its end at dir. The end is kept at its length */
export function swing(a: Vec3, b: Vec3, c: Vec3, p: Vec3, max: number): Vec3 {
  const u = unit(sub(c, a));
  const flat = (v: Vec3): Vec3 => add(v, u, -dot(v, u));
  const r = flat(sub(b, a));
  const q = flat(p);
  const h = len(r);
  if (h < 0.015 || len(q) < 0.08) return b;
  const e = unit(r);
  const g = unit(q);
  const w = Math.acos(clamp(dot(e, g), -1, 1));
  const m = (max * Math.PI) / 180;
  if (w <= m + 1e-4) return b;
  let n = flat(sub(e, scale(g, dot(e, g))));
  n = len(n) < 0.01 ? cross(u, g) : unit(n);
  const y = add(scale(g, Math.cos(m)), n, Math.sin(m));
  return add(add(a, u, dot(sub(b, a), u)), y, h);
}

/* A pose nobody could take, made into the nearest one that is possible. Hands and feet stay where they are whenever they can */
export function human(J: Joints): Joints {
  const o = copy2(J);
  const { up, forward, left } = headAxes(J);
  for (const [shoulder, elbow, hand, side] of ARMS) {
    const out = scale(left, side);
    const m = len(sub(J[elbow], J[shoulder]));
    const n = len(sub(J[hand], J[elbow]));
    for (let k = 0; k < 4; k++) {
      // a hand below the shoulder: the elbow points down, a little out and back. A hand above it: out and to the front
      const reach = clamp(dot(unit(sub(o[hand], o[shoulder])), up) * 1.4 + 0.3, 0, 1);
      const pole = blend([up, -(1 - reach) - 0.1], [out, 0.45 + 0.55 * reach], [forward, 0.35 * reach - 0.55 * (1 - reach)]);
      o[elbow] = swing(o[shoulder], o[elbow], o[hand], pole, ELBOW_LIMIT_DEG);
      const d = unit(sub(o[elbow], o[shoulder]));
      const t: Vec3 = [dot(d, up), Math.max(-0.45, dot(d, out)), Math.max(-0.7, dot(d, forward))];
      if (t[1] > dot(d, out) + 1e-4 || t[2] > dot(d, forward) + 1e-4) {
        o[elbow] = add(o[shoulder], unit(blend([up, t[0]], [out, t[1]], [forward, t[2]])), m);
        o[hand] = add(o[elbow], unit(sub(o[hand], o[elbow])), n);
      }
    }
  }
  for (const [hip, knee, ankle, side] of LEGS) {
    o[knee] = swing(o[hip], o[knee], o[ankle], blend([forward, 1], [left, 0.5 * side], [up, 0.45]), KNEE_LIMIT_DEG);
  }
  return o;
}

/* Moves one joint to T (in the figure's own measures). Its limb follows; bones keep their length */
export function pullJoint(J: Joints, i: number, T0: Vec3): Joints {
  const o = copy2(J);
  const hip = midpoint(J[JOINT.rightHip], J[JOINT.leftHip]);
  const floorMin = i === JOINT.rightAnkle || i === JOINT.leftAnkle ? FOOT_MIN_HEIGHT : JOINT_MIN_HEIGHT;
  const T: Vec3 = [T0[0], Math.max(floorMin, T0[1]), T0[2]];
  if (i === JOINT.neck) return turnBody(J, hip, T);
  // only the right hip moves the whole body; the left hip moves its own leg, as the old code does
  if (i === JOINT.rightHip) return moveHips(J, T);
  const limb = LIMBS.find((l) => l.includes(i));
  if (!limb) throw new Error(`joint ${i} is not part of a limb`);
  const [a, b, c] = limb;
  if (i === c) {
    [o[b], o[c]] = bendTo(J[a], J[b], J[c], T);
  } else {
    o[b] = add(J[a], unit(sub(T, J[a])), len(sub(J[b], J[a])));
    o[c] = add(J[c], sub(o[b], J[b]));
  }
  return o;
}

/* The neck is the turn of the body: the joints above the hips turn round the vertical line through the hips */
function turnBody(J: Joints, hip: Vec3, T: Vec3): Joints {
  const o = copy2(J);
  const a = unit(sub(J[JOINT.neck], hip));
  const b = unit(sub(T, hip));
  const axis = cross(a, b);
  const s = len(axis);
  const c = dot(a, b);
  if (s < 1e-4) return o;
  const k = unit(axis);
  for (const n of HEAD_AND_NECK_JOINTS) {
    const v = sub(J[n], hip);
    const kv = dot(k, v);
    const w = cross(k, v);
    const turned: Vec3 = [0, 0, 0];
    for (let m = 0; m < 3; m++) turned[m] = v[m] * c + w[m] * s + k[m] * kv * (1 - c);
    o[n] = add(hip, turned);
  }
  return o;
}

/* The hips move; the legs follow and each one bends to keep the feet where they were */
function moveHips(J: Joints, T: Vec3): Joints {
  const o = copy2(J);
  const d = sub(T, J[JOINT.rightHip]);
  for (let n = 0; n < 14; n++) if (!LEG_JOINTS_NOT_MOVED_BY_HIP.includes(n)) o[n] = add(J[n], d);
  for (const [hip, knee, ankle] of LEGS) {
    [o[knee], o[ankle]] = bendTo(o[hip], J[knee], J[ankle], J[ankle], len(sub(J[knee], J[hip])), len(sub(J[ankle], J[knee])));
  }
  return o;
}

/* Moves joint i to T and then makes the whole figure possible again */
export function moveJoint(J: Joints, i: number, T: Vec3): Joints {
  return human(pullJoint(J, i, T));
}
