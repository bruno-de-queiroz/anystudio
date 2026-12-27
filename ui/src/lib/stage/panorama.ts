import { dot, lensOf, normalise, type Lens, type Vec3 } from '../poses';
import { layer } from './canvas';
import { EMPTY } from './colours';
import { distances, tears, type Shape } from './shape';
import type { Camera, PlacedView, ScenePlace } from './types';
import { fromRoom, intoRoom, laidFlat, NEAREST, toWall, type FlatSide } from './walls';

export const PANORAMA = { width: 1536, height: 768 };
const KEPT = 0.03; // how deep in the photo, in parts of its height, it begins to hold
const SOFT = 0.1; // how wide, in the same parts, a view fades into the panorama
const LOOSE = 0.7; // how much of the painting may change what is there already
const STANDS = 0.1; // metres before the wall: what is nearer to it is painted on it, and from twice as much it is in its own place
const STRETCHED = 3; // times as wide as in the view: a skin between a thing and what is behind it
const WIDE = 1.6; // times as wide as it is high: a piece of a wall
const PIECE = 1.2; // metres, half of a piece of the floor
const SAMPLED = 768; // pixels wide

/** A place that is known all around: a room, or one that somebody gave a size. */
export const closedRoom = (geo: ScenePlace['geo']): boolean => !!geo.box && (!!geo.box.ball || !geo.box.open);

export type Picture = Pick<ImageData, 'data' | 'width' | 'height'>;

function pixels(picture: HTMLImageElement | HTMLCanvasElement): ImageData {
  const [v, g] = 'naturalWidth' in picture ? layer(picture.naturalWidth, picture.naturalHeight) : layer(picture.width, picture.height);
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
    else if (this.panorama) this.painted(d, out, at);
    else return false;
    return true;
  }

  painted(d: Vec3, out: Uint8ClampedArray, at: number): void {
    const { width, height } = this.panorama!;
    sample(this.panorama!, ...this.spot(d, width, height), true, out, at);
  }
}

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

/* What a thing hides in a view is not known: from its border inwards it goes on as it is around it, the top of a cupboard as wood and the wall behind a plant as wall */
function goOn(picture: Uint8ClampedArray, hidden: Uint8Array, W: number): void {
  let ring = Array.from(hidden.keys()).filter((i) => hidden[i]);
  while (ring.length) {
    const known = ring.flatMap((i) => {
      const beside = [i - 1, i + 1, i - W, i + W].filter((k) => hidden[k] === 0);
      return beside.length ? [[i, [0, 1, 2].map((c) => beside.reduce((sum, k) => sum + picture[k * 4 + c]!, 0) / beside.length)] as const] : [];
    });
    if (!known.length) return;
    for (const [i, colour] of known) {
      picture.set(colour, i * 4);
      hidden[i] = 0;
    }
    ring = ring.filter((i) => hidden[i]);
  }
}

/* The views that were made of a room in its panorama, corner on corner, each in the light that part of the room had: its walls on the walls, and what stands before them in its own shape. Where the photo is, the panorama stays, whose border goes on without a line.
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
  const two = new Uint8ClampedArray(8); // so that the new edges are smooth
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      around.painted(around.direction(x - 0.25, y - 0.25, W, H), two, 0);
      around.painted(around.direction(x + 0.25, y + 0.25, W, H), two, 4);
      for (let c = 0; c < 4; c++) picture[(y * W + x) * 4 + c] = (two[c]! + two[c + 4]!) / 2;
    }
  for (const from of laid) {
    const { photo: made, shape } = from;
    const view = new Around(from.cam, made);
    const things = standing(place.geo.box!, from, view.home.eye);
    const w = shape?.w ?? 0;
    const before = things.on.map((_, i) => [-w, 0, w].some((row) => [-1, 0, 1].some((c) => things.on[i + row + c]))); // with its edge, which has its colour
    const back = fromRoom(place.geo.box!, from);
    const seen = new Uint8ClampedArray(W * H * 4);
    const depth = new Float32Array(W * H);
    const hidden = new Uint8Array(W * H);
    const [here, there] = [[0, 0, 0], [0, 0, 0]];
    every((at, d) => {
      const t = far(d);
      if (t === null || around.inPhoto(d)) return;
      const to = back([eye[0] + d[0] * t, eye[1] + d[1] * t, eye[2] + d[2] * t]).map((v, i) => v - view.home.eye[i]!) as Vec3;
      const spot = view.inPhoto(to);
      if (!spot) return;
      if (shape && before[Math.round((spot[1] / made.height) * (shape.h - 1)) * shape.w + Math.round((spot[0] / made.width) * (shape.w - 1))]) return void (hidden[at / 4] = 1);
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
      /* the corners in a panorama that goes on over its border, and how far they are from each other */
      const square = (at: [number, number][]): [xy: [number, number][], wide: number] => {
        const [x0, y0] = at[0]!;
        const xy = at.map(([x, y]): [number, number] => [x - W * Math.round((x - x0) / W), y]);
        return [xy, Math.max(...xy.map(([x, y]) => Math.max(Math.abs(x - x0), Math.abs(y - y0))))];
      };
      const cell = ((made.width / view.home.scale / shape.w) * W) / (2 * Math.PI);
      for (let i = 0; i < Q.length - shape.w; i++) {
        const corners = [i, i + 1, i + shape.w, i + shape.w + 1];
        if (i % shape.w === shape.w - 1 || !corners.some((k) => things.on[k]) || corners.some((k) => !D[k])) continue;
        let [xy, wide] = square(corners.map((k) => spots[k]!));
        let aways = corners.map((k) => range[k]!);
        if (!tears(corners.map((k) => D[k]!), shape.w) || wide > (STRETCHED * cell * D[i]!) / range[i]!) {
          /* the edge of a thing, or a leaf: all of it is as near as its nearest point */
          const near = corners.reduce((a, b) => (D[b]! < D[a]! ? b : a));
          if (!things.on[near]) continue;
          const flat = corners.map((k) => things.P[k]!.map((v, c) => view.home.eye[c]! + ((v - view.home.eye[c]!) * D[near]!) / D[k]! - eye[c]!) as Vec3);
          [xy, wide] = square(flat.map((q) => around.spot(q, W, H)));
          aways = flat.map((q) => Math.hypot(...q));
        }
        const n = Math.ceil(2 * wide) + 1;
        const mix = (v: number[], a: number, b: number) => (v[0]! * (1 - a) + v[1]! * a) * (1 - b) + (v[2]! * (1 - a) + v[3]! * a) * b;
        for (let r = 0; r < n; r++)
          for (let c = 0; c < n; c++) {
            const [a, b] = [c / n, r / n];
            const [x, y] = [0, 1].map((k) => Math.round(mix(xy.map((p) => p[k]!), a, b))) as [number, number];
            const to = Math.max(0, Math.min(H - 1, y)) * W + ((x + W) % W);
            const away = mix(aways, a, b);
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
      hidden[i] = 0;
      const part = Math.min(1, deep / SOFT);
      for (let c = 0; c < 3; c++) picture[i * 4 + c] = picture[i * 4 + c]! * (1 - part) + seen[i * 4 + c]! * light[c]! * part;
      missing.fill(255 * (1 - deep), i * 4, i * 4 + 3);
    });
    hidden.forEach((is, i) => is && missing.fill(255, i * 4, i * 4 + 3));
    goOn(picture, hidden, W);
  }
  for (let i = 3; i < missing.length; i += 4) missing[i] = 255;
  return { picture, missing };
}

const HOLE = [1, 3, 5].map((i) => parseInt(EMPTY.slice(i, i + 2), 16)) as [number, number, number];

export const isHole = (d: Uint8ClampedArray, i: number): boolean =>
  Math.abs(d[i]! - HOLE[0]) + Math.abs(d[i + 1]! - HOLE[1]) + Math.abs(d[i + 2]! - HOLE[2]) < 8;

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

/** How far the walls, the floor and the ceiling are, all around the eye of the photo, near is white. */
export function depthAround(place: Pick<ScenePlace, 'cam' | 'geo'>): Uint8ClampedArray {
  const { width: W, height: H } = PANORAMA;
  const around = new Around(place.cam, { data: new Uint8ClampedArray(), width: 16, height: 9 });
  const far = toWall(place.geo.box!, around.home.eye);
  const reach = Array.from({ length: W * H }, (_, i) => far(around.direction(i % W, Math.floor(i / W), W, H)) ?? 0);
  const [near, most] = reach.reduce(([a, b], t) => [Math.min(a, t), Math.max(b, t)], [Infinity, NEAREST]);
  const from = Math.max(NEAREST, near);
  return Uint8ClampedArray.from({ length: W * H * 4 }, (_, i) => (i % 4 === 3 ? 255 : (255 * (most - reach[i >> 2]!)) / (most - from)));
}

export const depthPanorama = (place: ScenePlace): HTMLCanvasElement => drawn(depthAround(place), PANORAMA.width, PANORAMA.height);

/** On some seeds the model leaves a part of the green as it is. */
export function staysGreen({ data }: Picture): boolean {
  let green = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i]! < 80 && data[i + 1]! > 180 && data[i + 2]! < 80) green++;
  return green > data.length / 4 / 500;
}

export const greenLeft = (panorama: HTMLImageElement): boolean => staysGreen(pixels(panorama));

export function viewsInPanorama(place: ScenePlace, photo: HTMLImageElement, panorama: HTMLImageElement, laid: Laid<HTMLImageElement>[]): [HTMLCanvasElement, HTMLCanvasElement] {
  const { width, height } = PANORAMA;
  const views = laid.map((v) => ({ ...v, photo: pixels(v.photo) }));
  const { picture, missing } = laidIn(place, pixels(photo), pixels(panorama), views);
  return [drawn(picture, width, height), drawn(missing, width, height)];
}

/* the part of its walls on which the least hangs, and where it begins */
function barest(panorama: Picture, walls: FlatSide[], scale: number): { side: FlatSide; from: number; wide: number } {
  const parts = walls.flatMap((side) => {
    const [w, h] = side.size;
    const wide = Math.min(w, h * WIDE);
    const at = (u: number, v: number) => (Math.floor((side.at[1] + v * h) * scale) * panorama.width + Math.floor((side.at[0] + u) * scale)) * 4;
    const grid = (from: number, to: number) => Array.from({ length: 24 * 12 }, (_, i) => at(from + ((to - from) * ((i % 24) + 0.5)) / 24, 0.2 + (0.6 * Math.floor(i / 24)) / 12));
    const usual = [0, 1, 2].map((c) => grid(0, w).map((i) => panorama.data[i + c]!).sort((a, b) => a - b)[144]!);
    return Array.from({ length: 9 }, (_, k) => {
      const from = ((w - wide) * k) / 8;
      return { side, from, wide, other: grid(from, from + wide).reduce((sum, i) => sum + usual.reduce((off, v, c) => off + Math.abs(v - panorama.data[i + c]!), 0), 0) };
    });
  });
  return parts.reduce((a, b) => (b.other < a.other ? b : a));
}

/** What a room is made of, for a camera in it, cut out of its open box: the barest part of a wall, and a piece of the floor, turned so that what is far from the camera is on top. */
export function flatParts({ cam: home, geo }: Pick<ScenePlace, 'cam' | 'geo'>, panorama: Picture, cam: Camera): { wall: Picture; floor: Picture } {
  const { sides, whole } = laidFlat(geo.box!);
  const { floor, ceiling: _, ...walls } = sides;
  const scale = panorama.width / whole[0];
  const cutOut = (width: number, height: number, spot: (u: number, v: number) => number[]): Picture => {
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const [a, b] = spot((x + 0.5) / width, (y + 0.5) / height) as [number, number];
        sample(panorama, a * scale - 0.5, b * scale - 0.5, false, data, (y * width + x) * 4);
      }
    return { data, width, height };
  };
  const { side, from, wide } = barest(panorama, Object.values(walls), scale);
  const onFloor = (v: Vec3) => [floor.across, floor.down].map((way, i) => dot(v, way) / floor.size[i]!);
  const half = Math.min(PIECE, ...floor.size.map((v) => v / 2 / Math.SQRT2));
  const middle = onFloor(lensOf(home, 16, 9).eye.map((v, i) => v - floor.corner[i]!) as Vec3).map((v, i) => Math.max(half * Math.SQRT2, Math.min(floor.size[i]! - half * Math.SQRT2, v)));
  const { right } = lensOf(cam, 16, 9);
  const [r, f] = [onFloor(right), onFloor([right[2], 0, -right[0]])];
  return {
    wall: cutOut(SAMPLED, Math.round((SAMPLED * side.size[1]) / wide), (u, v) => [side.at[0] + from + wide * u, side.at[1] + side.size[1] * v]),
    floor: cutOut(SAMPLED, SAMPLED, (u, v) => floor.at.map((at, i) => at + middle[i]! + half * (r[i]! * (2 * u - 1) + f[i]! * (1 - 2 * v)))),
  };
}

export function flatSides(place: ScenePlace, panorama: HTMLImageElement, cam: Camera): { wall: HTMLCanvasElement; floor: HTMLCanvasElement } {
  const { wall, floor } = flatParts(place, pixels(panorama), cam);
  return { wall: drawn(wall.data, wall.width, wall.height), floor: drawn(floor.data, floor.width, floor.height) };
}
