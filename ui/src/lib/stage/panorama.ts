import { dot, lensOf, normalise, type Lens, type Vec3 } from '../poses';
import { context2d, layer } from './canvas';
import { EMPTY } from './colours';
import { distances, tears, type Shape } from './shape';
import type { Camera, PlacedView, ScenePlace } from './types';
import { fromGuess, fromRoom, intoRoom, toWall } from './walls';

export const PANORAMA = { width: 1536, height: 768 };
const KEPT = 0.03; // how deep in the photo, in parts of its height, it begins to hold
const SOFT = 0.1; // how wide, in the same parts, a view fades into the panorama
const LOOSE = 0.7; // how much of the painting may change what is there already
const STANDS = 0.1; // metres before the wall: what is nearer to it is painted on it, and from twice as much it is in its own place
const STRETCHED = 3; // times as wide as in the view: a skin between a thing and what is behind it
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

  spot(d: Vec3, W: number, H: number): [number, number] {
    const lon = Math.atan2(dot(d, this.home.right), dot(d, this.ahead));
    const lat = Math.asin(Math.max(-1, Math.min(1, d[1] / Math.hypot(...d))));
    return [((lon / Math.PI + 1) / 2) * W - 0.5, (0.5 - lat / Math.PI) * H - 0.5];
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
      sample(this.panorama, ...this.spot(d, width, height), true, out, at);
    } else return false;
    return true;
  }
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

export type Laid<P = Picture> = Pick<PlacedView, 'cam' | 'walls'> & { photo: P; shape?: Shape };

/* What stands in the room before its walls, in a view: its points in the room, and which of them it is */
function standing(box: NonNullable<ScenePlace['geo']['box']>, { shape, ...view }: Laid, eye: Vec3): { P: (Vec3 | null)[]; on: boolean[] } {
  const inside = intoRoom(box, view);
  const far = toWall(box, eye);
  const P = (shape?.P ?? []).map((p) => p && inside(p));
  const on = P.map((p, i) => {
    if (!p) return false;
    const d = p.map((v, k) => v - eye[k]!) as Vec3;
    const more = (far(d) ?? 1) - 1;
    const off = more * Math.hypot(...d);
    const t = more * Math.max(0, Math.min(1, 2 - off / STANDS));
    P[i] = p.map((v, k) => v + d[k]! * t) as Vec3;
    return off > STANDS;
  });
  return { P, on };
}

/* The views that were made of a room in its panorama, corner on corner, each in the light that part of the room had: its walls on the walls, and what stands before them in its own shape. The photo of the room stays on top.
   What is there may change only a little, the border of a view more. */
export function laidIn(place: Pick<ScenePlace, 'cam' | 'geo' | 'guess'>, photo: Picture, panorama: Picture, laid: Laid[]): Record<'picture' | 'missing', Uint8ClampedArray> {
  const { width: W, height: H } = PANORAMA;
  const around = new Around(place.cam, photo, panorama);
  const { eye } = around.home;
  const far = toWall(place.geo.box!, eye);
  const [picture, missing] = [new Uint8ClampedArray(W * H * 4), new Uint8ClampedArray(W * H * 4).fill(255 * LOOSE)];
  const every = (each: (at: number, d: Vec3) => void) => {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) each((y * W + x) * 4, around.direction(x, y, W, H));
  };
  const old = place.guess && fromGuess(place.geo.box!, place.guess, place.cam);
  every((at, d) => {
    const t = old && !around.inPhoto(d) ? far(d) : null;
    around.take(t === null ? d : (old!([eye[0] + d[0] * t, eye[1] + d[1] * t, eye[2] + d[2] * t]).map((v, i) => v - eye[i]!) as Vec3), picture, at);
  });
  for (const from of laid) {
    const { photo: made, shape } = from;
    const view = new Around(from.cam, made);
    const things = standing(place.geo.box!, from, view.home.eye);
    const back = fromRoom(place.geo.box!, from);
    const seen = new Uint8ClampedArray(W * H * 4);
    const depth = new Float32Array(W * H);
    const [here, there] = [[0, 0, 0], [0, 0, 0]];
    every((at, d) => {
      const t = far(d);
      if (t === null || around.inPhoto(d)) return;
      const to = back([eye[0] + d[0] * t, eye[1] + d[1] * t, eye[2] + d[2] * t]).map((v, i) => v - view.home.eye[i]!) as Vec3;
      const spot = view.inPhoto(to);
      if (!spot || (shape && things.on[Math.round((spot[1] / made.height) * (shape.h - 1)) * shape.w + Math.round((spot[0] / made.width) * (shape.w - 1))])) return;
      view.take(to, seen, at);
      depth[at / 4] = view.depth(to);
      for (let c = 0; c < 3; c++) {
        here[c]! += picture[at + c]!;
        there[c]! += seen[at + c]!;
      }
    });
    const light = here.map((sum, c) => sum / (there[c] || 1));
    if (shape) {
      const nearest = new Float32Array(W * H).fill(Infinity);
      const D = distances(things.P, view.home.eye);
      const Q = things.P.map((p) => p && (p.map((v, i) => v - eye[i]!) as Vec3));
      const spots = Q.map((q) => q && around.spot(q, W, H));
      const range = Q.map((q) => (q ? Math.hypot(...q) : 0));
      const cell = ((made.width / view.home.scale / shape.w) * W) / (2 * Math.PI);
      for (let i = 0; i < Q.length - shape.w; i++) {
        const corners = [i, i + 1, i + shape.w, i + shape.w + 1];
        if (i % shape.w === shape.w - 1 || !corners.some((k) => things.on[k]) || !tears(corners.map((k) => D[k]!), shape.w)) continue;
        const [x0, y0] = spots[i]!;
        const xy = corners.map((k) => [spots[k]![0] - W * Math.round((spots[k]![0] - x0) / W), spots[k]![1]] as const);
        const wide = Math.max(...xy.map(([x, y]) => Math.max(Math.abs(x - x0), Math.abs(y - y0))));
        if (wide > (STRETCHED * cell * D[i]!) / range[i]!) continue;
        const n = Math.ceil(2 * wide) + 1;
        const mix = (v: number[], a: number, b: number) => (v[0]! * (1 - a) + v[1]! * a) * (1 - b) + (v[2]! * (1 - a) + v[3]! * a) * b;
        for (let r = 0; r < n; r++)
          for (let c = 0; c < n; c++) {
            const [a, b] = [c / n, r / n];
            const [x, y] = [0, 1].map((k) => Math.round(mix(xy.map((p) => p[k]!), a, b))) as [number, number];
            const to = Math.max(0, Math.min(H - 1, y)) * W + ((x + W) % W);
            const away = mix(corners.map((k) => range[k]!), a, b);
            if (away >= nearest[to]! || around.inPhoto(around.direction(to % W, Math.floor(to / W), W, H))) continue;
            nearest[to] = away;
            const [u, v] = [(((i % shape.w) + a) / (shape.w - 1)) * (made.width - 1), ((Math.floor(i / shape.w) + b) / (shape.h - 1)) * (made.height - 1)];
            sample(made, u, v, false, seen, to * 4);
            depth[to] = Math.min(u, v, made.width - u, made.height - v) / made.height;
          }
      }
    }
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

/* What the photo has never seen is laid on the walls from the panorama, when it is much of the view. What something in the photo hides stays a hole,
   but not for a camera that looks back: there it is the floor and the walls that the photo saw at a low angle. */
export function fillHoles(place: ScenePlace, photo: Picture, panorama: Picture, cam: Camera, view: Picture): void {
  const { width: W, height: H, data } = view;
  const around = new Around(place.cam, photo, panorama);
  const lens = lensOf(cam, W, H);
  const far = toWall(place.geo.box!, lens.eye);
  const { eye } = around.home;
  const back = dot(lens.forward, around.home.forward) < 0;
  const holes: [number, Vec3][] = [];
  let unseen = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const at = (y * W + x) * 4;
      if (!isHole(data, at)) continue;
      const d = ray(lens, x, y, W, H);
      const t = far(d);
      if (t === null) continue;
      const seen: Vec3 = [lens.eye[0] + d[0] * t - eye[0], lens.eye[1] + d[1] * t - eye[1], lens.eye[2] + d[2] * t - eye[2]];
      const missed = !around.inPhoto(seen);
      if (missed) unseen++;
      if (missed || back) holes.push([at, seen]);
    }
  if (unseen > W * H * UNKNOWN) for (const [at, seen] of holes) around.take(seen, data, at);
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
  const views = laid.map((v) => ({ ...v, photo: pixels(v.photo) }));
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
