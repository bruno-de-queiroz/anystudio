import { jointsOf, lensOf, placeFigure, JOINT, type Vec3 } from '../poses';
import { Cache } from './cache';
import { context2d, newCanvas } from './canvas';
import { drawBody } from './figures';
import type { Resources } from './resources';
import { depthBuffer, type DepthBuffer } from './depth';
import { spotsOf, type Spot } from './spots';
import type { StageFigure, StageScene } from './types';

export interface Cast {
  S: Spot[]; // everybody in the picture, far to near
  P: Spot[]; // people
  big: Spot[]; // things that are seen well enough to be drawn
  small: Spot[];
  front: Spot[]; // things nearer than a person they are seen over
}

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
  const P = S.filter((q) => q.body);
  const over = (q: Spot, p: Spot) => q.z < p.z && q.x < p.x + p.w && p.x < q.x + q.w && q.y < p.y + p.h && p.y < q.y + q.h;
  return { S, P, front: things.filter((q) => P.some((p) => over(q, p))), big: things.filter((q) => !tiny(q)), small: things.filter(tiny) };
}

const depths = new Cache<DepthBuffer>(4);

export function depthOf(scene: StageScene, res: Resources, W: number, H: number): DepthBuffer | null {
  const place = scene.place;
  const shape = place && res.shape(place.shapeUrl);
  if (!place || !shape) return null;
  const key = place.shapeUrl + JSON.stringify([scene.camera, W, H]);
  return depths.get(key) ?? depths.set(key, depthBuffer(shape, place.cam, scene.camera, W, H));
}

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

export const inOrder = (P: Spot[]): Spot[] => [...P].sort((a, b) => a.x + a.w / 2 - b.x - b.w / 2);
