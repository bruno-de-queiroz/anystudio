/* What a pull on a grip or on the floor does to a figure. Pure: a new figure for each move */
import {
  headAxes,
  headOf,
  jointsOf,
  moveJoint,
  placeFigure,
  turnHead,
  JOINT,
  HIPS_INDEX,
  dot,
  type Grip,
  type Joints,
  type Lens,
  type Vec3,
} from '../poses';
import type { StageFigure } from './types';

const round3 = (j: Joints): Joints => j.map((q) => q.map((c) => +c.toFixed(3)) as Vec3);

/* a pose set by hand is no longer the one that was described */
function posed(p: StageFigure, j: Joints): StageFigure {
  const out: StageFigure = { ...p, j: round3(j), ph: 1 };
  delete out.say;
  return out;
}

/** Where the pull starts: the figure, the grip and the lens at that moment. */
export interface Pull {
  figure: StageFigure;
  grip: Grip;
  lens: Lens;
}

/* a handle of the chosen person. dx, dy: how far the pointer is from where the grip was taken, in view pixels */
export function pullGrip({ figure: p, grip, lens: L }: Pull, dx: number, dy: number): StageFigure {
  const J = jointsOf(p);
  const k = p.h / 1.7;
  if (grip.index === JOINT.nose) {
    /* the head turns on its neck: sideways to look left or right, up and down to look up or down */
    const h = headOf(J);
    const A = headAxes(J);
    const turn = placeFigure({ ...p, x: 0, y: 0, z: 0 });
    const r = (h.az * Math.PI) / 180;
    const to = turn(A.left.map((v, i) => v * Math.cos(r) - A.forward[i]! * Math.sin(r)) as Vec3);
    const side = dot(to, L.right) < 0 ? -1 : 1;
    const m = (grip.depth / L.scale / k / 0.13) * 57.3;
    return posed(p, turnHead(J, h.az + side * dx * m, h.el - dy * m));
  }
  /* the joint moves in the plane of the picture */
  const a = (-(p.t || 0) * Math.PI) / 180;
  const s = Math.sin(a);
  const o = Math.cos(a);
  const m = [0, 1, 2].map((i) => ((L.right[i]! * dx - L.up[i]! * dy) * grip.depth) / L.scale / k);
  const d = [m[0]! * o + m[2]! * s, m[1]!, m[2]! * o - m[0]! * s];
  const from = grip.index === HIPS_INDEX ? J[JOINT.rightHip]! : J[grip.index]!;
  return posed(p, moveJoint(J, grip.index, from.map((q, i) => q + d[i]!) as Vec3));
}

/* further than this from the middle of the place, nobody is dragged */
const REACH = 14;

/** Somebody dragged over the floor to the point x, y of the view. null: that is no floor. */
export function dragOnFloor(p: StageFigure, lens: Lens, x: number, y: number): StageFigure | null {
  const q = lens.toFloor(x, y, p.y || 0);
  if (!q || Math.hypot(q[0], q[1]) > REACH) return null;
  return { ...p, hand: 1, x: +q[0].toFixed(2), z: +q[1].toFixed(2) };
}
