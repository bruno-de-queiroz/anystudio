import { jointsOf, lensOf, placeFigure, type Figure } from '../poses';
import type { Camera, ScenePlace, Stander, StageScene, Who } from './types';

export function facing(cam: Camera, x: number, z: number): number {
  const e = lensOf(cam, 16, 9).eye;
  return Math.round(((Math.atan2(e[0] - x, e[2] - z) * 180) / Math.PI + 360) % 360);
}

const SIDE_BY_SIDE = 0.45;

/** How far apart two spots look for a camera at this eye: 0 when one is right behind the other. */
function aside(eye: number[], a: [number, number], b: [number, number]): number {
  const [ax, az, bx, bz] = [a[0] - eye[0]!, a[1] - eye[2]!, b[0] - eye[0]!, b[1] - eye[2]!];
  return Math.abs(ax * bz - az * bx) / Math.max(Math.hypot(ax, az), Math.hypot(bx, bz));
}

/** seenBy: the camera for which nobody may stand right behind or in front of somebody else. */
export function floorNear(place: ScenePlace, u: number, v: number, taken: [number, number][] = [], seenBy?: Camera): [number, number] | null {
  const G = place.geo;
  const w = G.w + 1;
  const h = G.h + 1;
  const e = lensOf(place.cam, 16, 9).eye;
  const eye = seenBy && lensOf(seenBy, 16, 9).eye;
  const flat = (q: number[] | null | undefined): q is number[] => !!q && Math.abs(q[1]!) < 9;
  let best = 9;
  let at: [number, number] | null = null;
  for (let r = 2; r < h - 1; r++)
    for (let c = 2; c < w - 2; c++) {
      const q = G.p[r * w + c];
      if (!flat(q)) continue;
      const x = q[0]! / 100;
      const z = q[2]! / 100;
      if (Math.hypot(e[0] - x, e[2] - z) < 1.5 || taken.some((t) => Math.hypot(t[0] - x, t[1] - z) < 0.55)) continue;
      if (eye && taken.some((t) => aside(eye, t, [x, z]) < SIDE_BY_SIDE)) continue;
      let all = true;
      for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [-2, 0], [2, 0]] as const) if (!flat(G.p[(r + j) * w + c + i])) all = false;
      const d = Math.hypot(1.6 * (c / (w - 1) - u), r / (h - 1) - v) + (all ? 0 : 0.12);
      if (d < best) {
        best = d;
        at = [+x.toFixed(2), +z.toFixed(2)];
      }
    }
  return at;
}

export function freeSpot(place: ScenePlace | null, who: Who, k: number, seenBy?: Camera): [number, number] {
  const taken = Object.values(who).map((p): [number, number] => [p.x, p.z]);
  const near = (from?: Camera) => place && floorNear(place, 0.5 + [0, -0.17, 0.17, -0.3, 0.3, -0.08][k % 6]!, 0.8 - 0.04 * (k % 3), taken, from);
  const spot = near(seenBy) || near();
  return spot || [((k % 3) - 1) * 0.7, 0];
}

export function putOn(scene: Pick<StageScene, 'place' | 'camera' | 'who'>, name: string, height: number): Who {
  const [x, z] = freeSpot(scene.place, scene.who, Object.keys(scene.who).length, scene.camera);
  const figure = { x: +x.toFixed(2), z: +z.toFixed(2), y: 0, t: facing(scene.camera, x, z), h: height };
  return { ...scene.who, [name]: figure };
}

/* characters come by themselves; a prop only when it is put there, since most are held or worn */
export function putAll(
  scene: Pick<StageScene, 'place' | 'camera' | 'who' | 'cast'>,
  out: Record<string, number>,
  heightOf: (a: Stander) => number,
): Who {
  let who = scene.who;
  for (const a of scene.cast) {
    if (a.kind === 'Character' && !who[a.name] && !out[a.name]) who = putOn({ ...scene, who }, a.name, heightOf(a));
  }
  return who;
}

export function turnFigure(who: Who, name: string, degrees: number): Who {
  const p = who[name];
  return p ? { ...who, [name]: { ...p, t: ((p.t || 0) + degrees + 360) % 360, hand: 1 } } : who;
}

export function takeOut(who: Who, out: Record<string, number>, name: string): { who: Who; out: Record<string, number> } {
  const rest = { ...who };
  delete rest[name];
  return { who: rest, out: { ...out, [name]: 1 } };
}

export function flatFigures(who: Who): { n: string; k: number; j: number[][] }[] {
  return Object.entries(who).map(([n, p]) => ({
    n,
    k: +(p.h / 1.7).toFixed(3),
    j: jointsOf(p as Figure)
      .map(placeFigure(p))
      .map((q) => q.map((v) => +v.toFixed(3))),
  }));
}
