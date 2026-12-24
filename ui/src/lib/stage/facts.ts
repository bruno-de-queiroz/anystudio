/* What can be measured about a scene: who is in the picture, who hides whom, who stands on the floor.
   Plain data: whoever writes words about it does so elsewhere */
import { jointsOf, lensOf, placeFigure, JOINT, type Vec3 } from '../poses';
import { Cache } from './cache';
import { context2d, newCanvas } from './canvas';
import { drawBody } from './figures';
import type { Resources } from './resources';
import { headSeen, seenAs, type HeadSeen, type Seen } from './seen';
import { depthBuffer, type DepthBuffer } from './depth';
import { spotsOf, type Spot } from './spots';
import type { StageFigure, StageScene } from './types';

export interface Cast {
  S: Spot[]; // everybody in the picture, far to near
  P: Spot[]; // people
  big: Spot[]; // things that are seen well enough to be drawn
  small: Spot[];
}

/* who is in a picture of W x H, and how much of each person the others leave to be seen */
function crowd(scene: StageScene, res: Resources, W: number, H: number): { S: Spot[]; seen: Map<Spot, number> } {
  const S = spotsOf(scene, res, W, H).filter((q) => q.x + q.w > W * 0.01 && q.x < W * 0.99 && q.y < H && q.y + q.h > 0);
  const w = Math.round(W / 8);
  const h = Math.round(H / 8);
  const lens = lensOf(scene.camera, W, H);
  const bodies = new Map<Spot, HTMLCanvasElement>();
  for (const q of S)
    if (q.body) {
      const v = newCanvas(w, h);
      drawBody(context2d(v), lens, q.body, W, H, w, h);
      bodies.set(q, v);
    }
  const full = (v: HTMLCanvasElement) => {
    const d = context2d(v).getImageData(0, 0, w, h).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) n += Number(d[i]! > 127);
    return n;
  };
  const seen = new Map<Spot, number>();
  const kept = S.filter((q) => {
    if (!q.body) return true;
    const v = newCanvas(w, h);
    const g = context2d(v);
    g.drawImage(bodies.get(q)!, 0, 0);
    const all = full(v);
    g.globalCompositeOperation = 'destination-out';
    for (const [n, b] of bodies) if (n.z < q.z) g.drawImage(b, 0, 0);
    const c = lens.toScreen(placeFigure(q.p)(jointsOf(q.p)[JOINT.nose]!));
    const x = Math.round(c[0] / 8);
    const y = Math.round(c[1] / 8);
    const gone = x >= 0 && y >= 0 && x < w && y < h && g.getImageData(x, y, 1, 1).data[3]! < 128;
    const left = full(v);
    seen.set(q, all ? left / all : 0);
    return left > (gone ? 0.6 : 0.25) * all;
  });
  return { S: kept, seen };
}

/* who is covered by somebody nearer is not asked for: models give a pair of legs a whole new person somewhere else */
export function castOf(scene: StageScene, res: Resources, W: number, H: number): Cast {
  const { S } = crowd(scene, res, W, H);
  const things = S.filter((q) => !q.body);
  const tiny = (q: Spot) => !!q.cut && Math.max(q.w, q.h) < W * 0.045;
  return { S, P: S.filter((q) => q.body), big: things.filter((q) => !tiny(q)), small: things.filter(tiny) };
}

/* how far away the nearest thing of the place is, in a picture of 160 dots width */
const depths = new Cache<DepthBuffer>(4);

export function depthOf(scene: StageScene, res: Resources, W: number, H: number): DepthBuffer | null {
  const place = scene.place;
  const shape = place && res.shape(place.shapeUrl);
  if (!place || !shape) return null;
  const key = place.shapeUrl + JSON.stringify([scene.camera, W, H]);
  return depths.get(key) ?? depths.set(key, depthBuffer(shape, place.cam, scene.camera, W, H));
}

/* the joints from the shoulders down that something of the place hides: lines alone do not tell what is in front */
export function hiddenBy(scene: StageScene, res: Resources, p: StageFigure, W: number, H: number): Set<number> {
  const depth = depthOf(scene, res, W, H);
  const out = new Set<number>();
  if (!depth) return out;
  const { w, h, Z } = depth;
  const lens = lensOf(scene.camera, w, h);
  const place = placeFigure(p);
  jointsOf(p).forEach((v: Vec3, i: number) => {
    if (i < 2) return;
    const [x, y, z] = lens.toScreen(place(v)).map((n, k) => (k < 2 ? Math.floor(n) : n)) as Vec3;
    if (x < 1 || y < 1 || x > w - 2 || y > h - 2) return;
    let n = 0;
    for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) n += Number(Z[(y + b) * w + x + a]! < z - 0.2);
    if (n > 5) out.add(i);
  });
  return out;
}

const LEGS = [JOINT.rightKnee, JOINT.rightAnkle, JOINT.leftKnee, JOINT.leftAnkle];
export const legsHidden = (hidden: Set<number>): boolean => LEGS.filter((i) => hidden.has(i)).length > 2;

export function onFloor(scene: StageScene, res: Resources, p: StageFigure, W: number, H: number): boolean {
  const place = placeFigure(p);
  const J = jointsOf(p);
  const feet = Math.min(...[JOINT.rightAnkle, JOINT.leftAnkle].map((k) => place(J[k]!)[1]));
  return !legsHidden(hiddenBy(scene, res, p, W, H)) && feet < 0.2;
}

/** People from left to right, as they are in the picture. */
export const inOrder = (P: Spot[]): Spot[] => [...P].sort((a, b) => a.x + a.w / 2 - b.x - b.w / 2);

export interface PersonFacts {
  name: string;
  kind: 'Character' | 'Prop';
  order: number; // in the cast that is placed
  box: { x: number; y: number; w: number; h: number }; // in the picture
  depth: number;
  height: number; // metres
  at: Vec3; // where the feet are in the place
  /** Only for people. */
  person?: {
    seen: Seen;
    head: HeadSeen;
    joints: Vec3[]; // on the picture: x, y, depth
    hidden: number[]; // joints behind something of the place
    legsHidden: boolean;
    onFloor: boolean;
    visible: number; // share of the body that nearer people leave to be seen
  };
}

/** Everybody and everything in the picture, from left to right. */
export function sceneFacts(scene: StageScene, res: Resources, W: number, H: number): PersonFacts[] {
  const { S, seen } = crowd(scene, res, W, H);
  const lens = lensOf(scene.camera, W, H);
  return inOrder(S).map((q) => {
    const facts: PersonFacts = {
      name: q.a.name,
      kind: q.a.kind,
      order: q.order,
      box: { x: q.x, y: q.y, w: q.w, h: q.h },
      depth: q.z,
      height: q.p.h,
      at: [q.p.x, q.p.y || 0, q.p.z],
    };
    if (!q.body) return facts;
    const hidden = hiddenBy(scene, res, q.p, W, H);
    const place = placeFigure(q.p);
    facts.person = {
      seen: seenAs(scene.camera, q.p),
      head: headSeen(scene.camera, q.p),
      joints: jointsOf(q.p).map((v) => lens.toScreen(place(v))),
      hidden: [...hidden].sort((a, b) => a - b),
      legsHidden: legsHidden(hidden),
      onFloor: onFloor(scene, res, q.p, W, H),
      visible: seen.get(q) ?? 1,
    };
    return facts;
  });
}
