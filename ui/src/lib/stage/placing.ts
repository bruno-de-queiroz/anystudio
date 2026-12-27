import { homeCam } from './camera';
import { jointsOf, lensOf, placeFigure, type Figure } from '../poses';
import type { Camera, ScenePlace, Stander, StageScene, Vec3, Who } from './types';

export function facing(cam: Camera, x: number, z: number): number {
  const e = lensOf(cam, 16, 9).eye;
  return Math.round(((Math.atan2(e[0] - x, e[2] - z) * 180) / Math.PI + 360) % 360);
}

/** Puts a thing where a picture shows it. Its box, in fractions of the picture, says where and how large; how far away it is comes from its real
 * height, or else from the floor under it, or from the measured distance when it hangs or stands on something. */
export function standAt(cam: Camera, W: number, H: number, box: number[], { tall, far }: { tall?: number; far?: number }): { x: number; y: number; z: number; h: number } | null {
  const lens = lensOf(cam, W, H);
  const { eye, forward, right, up, scale } = lens;
  const [bx, by, bw, bh] = box as [number, number, number, number];
  const x = (bx + bw / 2) * W;
  const bottom = (by + bh) * H;
  const ray = [0, 1, 2].map((i) => forward[i]! + (right[i]! * (x - W / 2)) / scale - (up[i]! * (bottom - H / 2)) / scale) as Vec3;
  const k = (H / 2 - by * H) / scale;
  const top = (k * (ray[0] * forward[0] + ray[2] * forward[2]) - ray[0] * up[0] - ray[2] * up[2]) / (up[1] - k * forward[1]);
  const high = top - ray[1]; // for each metre of distance
  const floor = ray[1] < 0 ? -eye[1] / ray[1] : Infinity;
  const away = tall ? Math.min(tall / high, floor) : far && far < floor / 1.4 ? far : floor;
  if (!(high > 0) || !(away < 50)) return null;
  const at = (i: number) => +(eye[i]! + ray[i]! * away).toFixed(3);
  return { x: at(0), y: at(1), z: at(2), h: tall || +(high * away).toFixed(3) };
}

const SIDE_BY_SIDE = 0.45;

/** How far apart two spots look for a camera at this eye: 0 when one is right behind the other. */
function aside(eye: number[], a: [number, number], b: [number, number]): number {
  const [ax, az, bx, bz] = [a[0] - eye[0]!, a[1] - eye[2]!, b[0] - eye[0]!, b[1] - eye[2]!];
  return Math.abs(ax * bz - az * bx) / Math.max(Math.hypot(ax, az), Math.hypot(bx, bz));
}

/** u, v: where in the picture, 0..1. seenBy: the camera of that picture, for which nobody may stand right behind or in front of somebody else, or as near to that as apart says. */
export function floorNear(place: ScenePlace, u: number, v: number, taken: [number, number][] = [], seenBy?: Camera, apart = SIDE_BY_SIDE): [number, number] | null {
  const G = place.geo;
  const w = G.w + 1;
  const h = G.h + 1;
  const lens = lensOf(seenBy ?? place.cam, 16, 9);
  const e = lens.eye;
  const elsewhere = !!seenBy && !homeCam(seenBy, place.cam);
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
      if (seenBy && taken.some((t) => aside(e, t, [x, z]) < apart)) continue;
      let [across, down] = [c / (w - 1), r / (h - 1)];
      if (elsewhere) {
        const [sx, sy, far] = lens.toScreen([x, 0, z]);
        [across, down] = [sx / 16, sy / 9];
        if (far < 1 || across < 0.05 || across > 0.95 || down < 0 || down > 0.95) continue;
      }
      let all = true;
      for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [-2, 0], [2, 0]] as const) if (!flat(G.p[(r + j) * w + c + i])) all = false;
      const d = Math.hypot(1.6 * (across - u), down - v) + (all ? 0 : 0.12);
      if (d < best) {
        best = d;
        at = [+x.toFixed(2), +z.toFixed(2)];
      }
    }
  return at;
}

export function freeSpot(place: ScenePlace | null, who: Who, k: number, seenBy?: Camera): [number, number] {
  const taken = Object.values(who).map((p): [number, number] => [p.x, p.z]);
  const near = (from?: Camera, apart?: number) => place && floorNear(place, 0.5 + [0, -0.17, 0.17, -0.3, 0.3, -0.08][k % 6]!, 0.8 - 0.04 * (k % 3), taken, from, apart);
  const spot = near(seenBy) || near(seenBy, 0) || near();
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
