import { dot, lensOf, normalise, type Lens, type Vec3 } from '../poses';
import { context2d, layer } from './canvas';
import { EMPTY } from './colours';
import type { Camera, RoomBoxGeo, ScenePlace } from './types';

export const PANORAMA = { width: 1536, height: 768 };
const KEPT = 0.03; // how deep in the photo, in parts of its height, it begins to hold
const SOFT = 0.1; // how wide, in the same parts, a view fades into the panorama
const LOOSE = 0.7; // how much of the painting may change what is there already
const WIDEST = 17;
const LONGEST = 60;
const REFERENCE = 0.5; // of the size of the view
const UNKNOWN = 1 / 3; // of the view: less is painted sharper as a hole

export const closedRoom = (geo: ScenePlace['geo']): boolean => !!geo.box && !geo.box.open;

export type Picture = Pick<ImageData, 'data' | 'width' | 'height'>;

function pixels(picture: HTMLImageElement): ImageData {
  const [v, g] = layer(picture.naturalWidth, picture.naturalHeight);
  g.drawImage(picture, 0, 0);
  return g.getImageData(0, 0, v.width, v.height);
}

/* between the four pixels around x, y */
function sample({ data, width, height }: Picture, x: number, y: number, round: boolean, out: Uint8ClampedArray, at: number): void {
  const [x0, y0] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [x - x0, y - y0];
  const column = (c: number) => (round ? (c + width) % width : Math.max(0, Math.min(width - 1, c)));
  const row = (r: number) => Math.max(0, Math.min(height - 1, r)) * width;
  const [l, r, t, b] = [column(x0), column(x0 + 1), row(y0), row(y0 + 1)];
  for (let c = 0; c < 3; c++) {
    const top = data[(t + l) * 4 + c]! * (1 - fx) + data[(t + r) * 4 + c]! * fx;
    const bottom = data[(b + l) * 4 + c]! * (1 - fx) + data[(b + r) * 4 + c]! * fx;
    out[at + c] = top * (1 - fy) + bottom * fy;
  }
  out[at + 3] = 255;
}

/* what is seen from the eye of the photo. The middle of the panorama is straight ahead of it, on the horizon */
class Around {
  readonly home: Lens;
  private readonly ahead: Vec3;

  constructor(
    cam: Camera,
    private readonly photo: Picture,
    private readonly panorama?: Picture,
  ) {
    this.home = lensOf(cam, photo.width, photo.height);
    this.ahead = normalise([this.home.forward[0], 0, this.home.forward[2]]);
  }

  inPhoto(d: Vec3): [number, number] | null {
    const { home, photo } = this;
    const z = dot(d, home.forward);
    if (z < 0.05 * Math.hypot(...d)) return null;
    const x = photo.width / 2 + (dot(d, home.right) * home.scale) / z - 0.5;
    const y = photo.height / 2 - (dot(d, home.up) * home.scale) / z - 0.5;
    return x >= 1 && y >= 1 && x < photo.width - 2 && y < photo.height - 2 ? [x, y] : null;
  }

  direction(x: number, y: number, W: number, H: number): Vec3 {
    const lon = (((x + 0.5) / W) * 2 - 1) * Math.PI;
    const lat = (0.5 - (y + 0.5) / H) * Math.PI;
    const [s, c] = [Math.sin(lon) * Math.cos(lat), Math.cos(lon) * Math.cos(lat)];
    const { right } = this.home;
    return [right[0] * s + this.ahead[0] * c, Math.sin(lat), right[2] * s + this.ahead[2] * c];
  }

  /* how deep in the photo that is, from 0 at its edge to 0.5 in the middle of its height */
  depth(d: Vec3): number {
    const [x, y] = this.inPhoto(d) ?? [0, 0];
    const { width, height } = this.photo;
    return Math.min(x, y, width - x, height - y) / height;
  }

  /* false where only the panorama knows it, and there is none */
  take(d: Vec3, out: Uint8ClampedArray, at: number): boolean {
    const spot = this.inPhoto(d);
    if (spot) sample(this.photo, ...spot, false, out, at);
    else if (this.panorama) {
      const { width, height } = this.panorama;
      const lon = Math.atan2(dot(d, this.home.right), dot(d, this.ahead));
      const lat = Math.asin(Math.max(-1, Math.min(1, d[1] / Math.hypot(...d))));
      sample(this.panorama, ((lon / Math.PI + 1) / 2) * width - 0.5, (0.5 - lat / Math.PI) * height - 0.5, true, out, at);
    } else return false;
    return true;
  }
}

/* how far a ray goes until it meets the walls, the floor or the ceiling. Nothing when it starts outside and leaves */
export function toWall(box: RoomBoxGeo, eye: Vec3): (d: Vec3) => number | null {
  const a = ((box.a ?? 0) * Math.PI) / 180;
  const [s, c] = [Math.sin(a), Math.cos(a)];
  const turned = (v: Vec3): Vec3 => [v[0] * c - v[2] * s, v[1], v[0] * s + v[2] * c];
  const e = turned(eye);
  const [from, to] = [[box.x[0], 0, box.z[0]], [box.x[1], box.h, box.z[1]]];
  return (d) => {
    const v = turned(d);
    let far = Infinity;
    for (let i = 0; i < 3; i++) if (v[i]) far = Math.min(far, ((v[i]! > 0 ? to : from)[i]! / 100 - e[i]!) / v[i]!);
    return far > 0 && far < Infinity ? far : null;
  };
}

const ray = (lens: Lens, x: number, y: number, W: number, H: number): Vec3 => {
  const [a, b] = [(x + 0.5 - W / 2) / lens.scale, (H / 2 - y - 0.5) / lens.scale];
  return [0, 1, 2].map((i) => lens.forward[i]! + a * lens.right[i]! + b * lens.up[i]!) as Vec3;
};

/* The photo in its place on the way to a panorama, on green. What is missing is white, and the photo gets darker towards its middle: the model may change its border
   until late, so that no line is left around it, while the middle keeps everything in its place. */
export function onGreen(place: Pick<ScenePlace, 'cam'>, photo: Picture): Record<'picture' | 'missing', Uint8ClampedArray> {
  const { width: W, height: H } = PANORAMA;
  const around = new Around(place.cam, photo);
  const [picture, missing] = [new Uint8ClampedArray(W * H * 4), new Uint8ClampedArray(W * H * 4)];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const at = (y * W + x) * 4;
      const d = around.direction(x, y, W, H);
      if (!around.take(d, picture, at)) picture.set([0, 255, 0, 255], at);
      const free = 255 * (1 - Math.max(0, around.depth(d) - KEPT) / (1 - KEPT));
      missing.set([free, free, free, 255], at);
    }
  return { picture, missing };
}

export interface Laid<P = Picture> {
  cam: Camera;
  photo: P;
}

/* The views that were made of a room in its panorama, on the walls they show, each in the light that part of the room had. The photo of the room stays on top.
   What is there may change only a little, the border of a view more. */
export function laidIn(place: Pick<ScenePlace, 'cam' | 'geo'>, photo: Picture, panorama: Picture, laid: Laid[]): Record<'picture' | 'missing', Uint8ClampedArray> {
  const { width: W, height: H } = PANORAMA;
  const around = new Around(place.cam, photo, panorama);
  const { eye } = around.home;
  const far = toWall(place.geo.box!, eye);
  const [picture, missing] = [new Uint8ClampedArray(W * H * 4), new Uint8ClampedArray(W * H * 4).fill(255 * LOOSE)];
  const every = (each: (at: number, d: Vec3) => void) => {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) each((y * W + x) * 4, around.direction(x, y, W, H));
  };
  every((at, d) => around.take(d, picture, at));
  for (const { cam, photo: made } of laid) {
    const view = new Around(cam, made);
    const seen = new Uint8ClampedArray(W * H * 4);
    const depth = new Float32Array(W * H);
    const [here, there] = [[0, 0, 0], [0, 0, 0]];
    every((at, d) => {
      const t = far(d);
      if (t === null || around.inPhoto(d)) return;
      const to = [0, 1, 2].map((i) => eye[i]! + d[i]! * t - view.home.eye[i]!) as Vec3;
      if (!view.take(to, seen, at)) return;
      depth[at / 4] = view.depth(to);
      for (let c = 0; c < 3; c++) {
        here[c]! += picture[at + c]!;
        there[c]! += seen[at + c]!;
      }
    });
    const light = here.map((sum, c) => sum / (there[c] || 1));
    depth.forEach((deep, i) => {
      if (!deep) return;
      const part = Math.min(1, deep / SOFT);
      for (let c = 0; c < 3; c++) picture[i * 4 + c] = picture[i * 4 + c]! * (1 - part) + seen[i * 4 + c]! * light[c]! * part;
      missing.fill(255 * (1 - deep), i * 4, i * 4 + 3);
    });
  }
  for (let i = 3; i < missing.length; i += 4) missing[i] = 255;
  return { picture, missing };
}

const HOLE = [1, 3, 5].map((i) => parseInt(EMPTY.slice(i, i + 2), 16)) as [number, number, number];

export const isHole = (d: Uint8ClampedArray, i: number): boolean =>
  Math.abs(d[i]! - HOLE[0]) + Math.abs(d[i + 1]! - HOLE[1]) + Math.abs(d[i + 2]! - HOLE[2]) < 8;

/* What the photo has never seen is laid on the walls from the panorama, when it is much of the view. What something in the photo hides stays a hole. */
export function fillHoles(place: ScenePlace, photo: Picture, panorama: Picture, cam: Camera, view: Picture): void {
  const { width: W, height: H, data } = view;
  const around = new Around(place.cam, photo, panorama);
  const lens = lensOf(cam, W, H);
  const far = toWall(place.geo.box!, lens.eye);
  const { eye } = around.home;
  const unseen: [number, Vec3][] = [];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const at = (y * W + x) * 4;
      if (!isHole(data, at)) continue;
      const d = ray(lens, x, y, W, H);
      const t = far(d);
      if (t === null) continue;
      const seen: Vec3 = [lens.eye[0] + d[0] * t - eye[0], lens.eye[1] + d[1] * t - eye[1], lens.eye[2] + d[2] * t - eye[2]];
      if (!around.inPhoto(seen)) unseen.push([at, seen]);
    }
  if (unseen.length > W * H * UNKNOWN) for (const [at, seen] of unseen) around.take(seen, data, at);
}

/* the camera that looks from the eye of the photo at what another camera looks at, as large as there */
export function sameSpot(place: ScenePlace, cam: Camera): { eye: Vec3; forward: Vec3; lens: number } {
  const [home, away] = [lensOf(place.cam, 16, 9), lensOf(cam, 16, 9)];
  const t = toWall(place.geo.box!, away.eye)(away.forward) ?? cam.dist;
  const d = [0, 1, 2].map((i) => away.eye[i]! + away.forward[i]! * t - home.eye[i]!) as Vec3;
  return { eye: home.eye, forward: normalise(d), lens: Math.max(WIDEST, Math.min(LONGEST, (cam.lens * Math.hypot(...d)) / t)) };
}

export function lookFromHome(place: ScenePlace, photo: Picture, panorama: Picture, cam: Camera, W: number, H: number): Uint8ClampedArray {
  const around = new Around(place.cam, photo, panorama);
  const { forward: f, lens } = sameSpot(place, cam);
  const right = normalise([-f[2], 0, f[0]]);
  const up: Vec3 = [-right[2] * f[1], right[2] * f[0] - right[0] * f[2], right[0] * f[1]];
  const at = { ...around.home, forward: f, right, up, scale: lensOf({ ...cam, lens }, W, H).scale };
  const out = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) around.take(ray(at, x, y, W, H), out, (y * W + x) * 4);
  return out;
}

const drawn = (data: Uint8ClampedArray, width: number, height: number): HTMLCanvasElement => {
  const [v, g] = layer(width, height);
  const all = g.createImageData(width, height);
  all.data.set(data);
  g.putImageData(all, 0, 0);
  return v;
};

/* the photo on green, and white where the green is */
export function greenPanorama(place: ScenePlace, photo: HTMLImageElement): [HTMLCanvasElement, HTMLCanvasElement] {
  const { width, height } = PANORAMA;
  const { picture, missing } = onGreen(place, pixels(photo));
  return [drawn(picture, width, height), drawn(missing, width, height)];
}

export function viewsInPanorama(place: ScenePlace, photo: HTMLImageElement, panorama: HTMLImageElement, laid: Laid<HTMLImageElement>[]): [HTMLCanvasElement, HTMLCanvasElement] {
  const { width, height } = PANORAMA;
  const views = laid.map((v) => ({ cam: v.cam, photo: pixels(v.photo) }));
  const { picture, missing } = laidIn(place, pixels(photo), pixels(panorama), views);
  return [drawn(picture, width, height), drawn(missing, width, height)];
}

/* the view with its holes filled, and the panorama seen towards the same spot */
export function withPanorama(place: ScenePlace, photo: HTMLImageElement, panorama: HTMLImageElement, cam: Camera, view: HTMLCanvasElement): HTMLCanvasElement {
  const [near, all] = [pixels(photo), pixels(panorama)];
  const g = context2d(view);
  const seen = g.getImageData(0, 0, view.width, view.height);
  fillHoles(place, near, all, cam, seen);
  g.putImageData(seen, 0, 0);
  const [W, H] = [view.width, view.height].map((n) => Math.round(n * REFERENCE)) as [number, number];
  return drawn(lookFromHome(place, near, all, cam, W, H), W, H);
}
