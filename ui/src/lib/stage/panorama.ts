import { dot, lensOf, normalise, type Lens, type Vec3 } from '../poses';
import { context2d, layer } from './canvas';
import { EMPTY } from './colours';
import { distances, tears, type Shape } from './shape';
import type { Camera, PlacedView, ScenePlace } from './types';
import { fromGuess, fromRoom, intoRoom, NEAREST, onWall, reachOf, toWall } from './walls';

export const PANORAMA = { width: 1536, height: 768 };
const KEPT = 0.03; // how deep in the photo, in parts of its height, it begins to hold
const SOFT = 0.1; // how wide, in the same parts, a view fades into the panorama
const LOOSE = 0.7; // how much of the painting may change what is there already
const STANDS = 0.1; // metres before the wall: what is nearer to it is painted on it, and from twice as much it is in its own place
const NEXT = 12; // pixels of a panorama
const NARROW = 0.01; // of the width of a panorama
const OTHER = 0.03; // how far the tint of a wall may be from the usual one
const MARGIN = 0.006; // of the width of a panorama, around a thing that is taken out of it: its thin parts and its shadow go with it
const EVEN = 0.5; // metres of a floor that have one colour in a draft
const STRETCHED = 3; // times as wide as in the view: a skin between a thing and what is behind it
const WIDEST = 17;
const LONGEST = 60;
const REFERENCE = 0.5; // of the size of the view
const UNKNOWN = 1 / 3; // of the view: less is painted sharper as a hole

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

const HIDDEN = 1;
const APART = 2; // seen, but not what goes on

/* What a thing hides in a view is not known: from its border inwards it goes on as it is around it, the top of a cupboard as wood and the wall behind a plant as wall */
function goOn(picture: Uint8ClampedArray, hidden: Uint8Array, W: number, side?: Uint8Array, far = Infinity): void {
  let ring = Array.from(hidden.keys()).filter((i) => hidden[i] === HIDDEN);
  for (let n = 0; ring.length && n < far; n++) {
    const known = ring.flatMap((i) => {
      const beside = [i - 1, i + 1, i - W, i + W].filter((k) => hidden[k] === 0 && side?.[k] === side?.[i]);
      return beside.length ? [[i, [0, 1, 2].map((c) => beside.reduce((sum, k) => sum + picture[k * 4 + c]!, 0) / beside.length)] as const] : [];
    });
    if (!known.length) return;
    for (const [i, colour] of known) {
      picture.set(colour, i * 4);
      hidden[i] = 0;
    }
    ring = ring.filter((i) => hidden[i] === HIDDEN);
  }
}

/* The views that were made of a room in its panorama, corner on corner, each in the light that part of the room had: its walls on the walls, and what stands before them in its own shape. Where the photo is, the panorama stays, whose border goes on without a line.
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
  const { forward, scale } = around.home;
  const corner = scale / Math.hypot(scale, photo.width / 2, photo.height / 2);
  const moved = (d: Vec3): Vec3 => {
    const t = old && !around.inPhoto(d) ? far(d) : null;
    if (t === null) return d;
    const p = d.map((v, i) => eye[i]! + v * t) as Vec3;
    const part = Math.max(0, Math.min(1, 1 - dot(d, forward) / corner)); // at the photo it goes on from the photo
    return old!(p).map((v, i) => p[i]! + (v - p[i]!) * part - eye[i]!) as Vec3;
  };
  const two = new Uint8ClampedArray(8); // so that the new edges are smooth
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      around.painted(moved(around.direction(x - 0.25, y - 0.25, W, H)), two, 0);
      around.painted(moved(around.direction(x + 0.25, y + 0.25, W, H)), two, 4);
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

/* the floor, the walls or the ceiling */
const sideOf = (box: NonNullable<ScenePlace['geo']['box']>, y: number): number => (y < 0.01 ? 0 : !box.ball && y > box.h / 100 - 0.01 ? 2 : 1);

/* a window, a picture or a dark shadow on a wall is not what the wall behind a thing looks like */
function apartOf(data: Uint8ClampedArray, hidden: Uint8Array, side: Uint8Array): void {
  const tint = (i: number) => {
    const [r, g, b] = [data[i * 4]!, data[i * 4 + 1]!, data[i * 4 + 2]!];
    return [r / (r + g + b + 1), b / (r + g + b + 1), r + g + b];
  };
  const wall = Array.from(hidden.keys()).filter((i) => !hidden[i] && side[i] === 1);
  const seen = wall.filter((_, k) => k % 97 === 0).map(tint);
  const [red, blue, light] = [0, 1, 2].map((c) => seen.map((t) => t[c]!).sort((a, b) => a - b)[seen.length >> 1] ?? 0) as [number, number, number];
  for (const i of wall) {
    const t = tint(i);
    if (Math.hypot(t[0]! - red, t[1]! - blue) > OTHER || t[2]! > light * 3 || t[2]! < light / 2) hidden[i] = APART;
  }
}

/* from one border of a filled part to the other, without a line where they meet, nor beside what is apart: a hard edge there is painted as one */
function even(data: Uint8ClampedArray, filled: number[], goes: (i: number, k: number, far: number) => boolean, W: number): void {
  for (let far = W / 8; far >= 1; far /= 2)
    for (let n = 0; n < 4; n++)
      for (const i of filled) {
        const beside = [i - far, i + far, i - far * W, i + far * W].filter((k) => goes(i, k, far));
        if (beside.length) for (let c = 0; c < 3; c++) data[i * 4 + c] = beside.reduce((sum, k) => sum + data[k * 4 + c]!, 0) / beside.length;
      }
}

/** The panorama of a room without what stands before its walls: from another camera that would be a flat stain on them. Behind it each side goes on as it is, not as the floor beside it. */
export function clearedWalls(place: Pick<ScenePlace, 'cam' | 'geo'>, panorama: Picture, seen: Omit<Laid, 'photo'>[]): Uint8ClampedArray {
  const { width: W, height: H } = panorama;
  const around = new Around(place.cam, panorama);
  const { eye } = around.home;
  const hidden = new Uint8Array(W * H);
  for (const from of seen) {
    if (!from.shape) continue;
    const { eye: own, scale } = lensOf(from.cam, from.shape.w, from.shape.h);
    const { P, on } = standing(place.geo.box!, from as Laid, own);
    P.forEach((p, i) => {
      if (!p || !on[i] || onWall(place.geo.box!, p)) return;
      const d = p.map((v, k) => v - eye[k]!) as Vec3;
      const cell = Math.hypot(...p.map((v, k) => v - own[k]!)) / scale / Math.hypot(...d);
      const [r, [x, y]] = [Math.ceil((cell * W) / (2 * Math.PI)) + Math.round(W * MARGIN), around.spot(d, W, H).map(Math.round) as [number, number]];
      for (let b = Math.max(0, y - r); b <= Math.min(H - 1, y + r); b++) for (let a = x - r; a <= x + r; a++) hidden[b * W + ((a + W) % W)] = 1;
    });
  }
  const far = toWall(place.geo.box!, eye);
  const side = Uint8Array.from(hidden, (_, i) => {
    const d = around.direction(i % W, Math.floor(i / W), W, H);
    return sideOf(place.geo.box!, eye[1] + d[1] * (far(d) ?? 0));
  });
  const data = panorama.data.slice();
  goOn(data, hidden, W, side, Math.round(W * NARROW)); // the frame of a window stands out from its wall too
  apartOf(data, hidden, side);
  const filled = Array.from(hidden.keys()).filter((i) => hidden[i] === HIDDEN);
  goOn(data, hidden, W, side);
  even(data, filled, (i, k, far) => side[k] === side[i] && (hidden[k] === 0 || (hidden[k] === APART && far <= NEXT)), W);
  hidden.forEach((h, i) => (hidden[i] = h === APART ? 0 : h));
  goOn(data, hidden, W, side);
  return data;
}

/** The floor and the ceiling of a small picture of a room, each spot in the colour of what is around it in the room: what is near is stretched into streaks. depth: near is white, as reachOf says. */
export function evenFloor(picture: Picture, depth: Picture, box: NonNullable<ScenePlace['geo']['box']>, cam: Camera): Uint8ClampedArray {
  const { width: W, height: H, data } = picture;
  const lens = lensOf(cam, W, H);
  const far = toWall(box, lens.eye);
  const [near, most] = reachOf(box, cam, W / H);
  const spots: { i: number; at: Vec3 }[] = [];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const [a, b] = [(x + 0.5 - W / 2) / lens.scale, (H / 2 - y - 0.5) / lens.scale];
      const d = lens.forward.map((v, i) => v + lens.right[i]! * a + lens.up[i]! * b) as Vec3;
      const t = far(d);
      const at = t && (d.map((v, i) => lens.eye[i]! + v * t) as Vec3);
      const i = (y * W + x) * 4;
      if (at && sideOf(box, at[1]) !== 1 && Math.abs(most - (depth.data[i]! / 255) * (most - near) - Math.max(near, t)) < STANDS) spots.push({ i, at });
    }
  const out = data.slice();
  for (const { i, at } of spots) {
    const around = spots.filter((other) => Math.hypot(other.at[0] - at[0], other.at[1] - at[1], other.at[2] - at[2]) <= EVEN);
    for (let c = 0; c < 3; c++) out[i + c] = around.reduce((sum, other) => sum + data[other.i + c]!, 0) / around.length;
  }
  return out;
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

export function clearedPanorama(place: ScenePlace, panorama: HTMLImageElement, seen: Omit<Laid, 'photo'>[]): HTMLCanvasElement {
  return drawn(clearedWalls(place, pixels(panorama), seen), panorama.naturalWidth, panorama.naturalHeight);
}

/* the view with its holes filled, and the panorama seen towards the same spot */
export function withPanorama(place: ScenePlace, photo: HTMLImageElement | HTMLCanvasElement, panorama: HTMLImageElement, cam: Camera, view: HTMLCanvasElement): HTMLCanvasElement {
  const [near, all] = [pixels(photo), pixels(panorama)];
  const g = context2d(view);
  const seen = g.getImageData(0, 0, view.width, view.height);
  fillHoles(place, near, all, cam, seen);
  g.putImageData(seen, 0, 0);
  const [W, H] = [view.width, view.height].map((n) => Math.round(n * REFERENCE)) as [number, number];
  return drawn(lookFromHome(place, near, all, cam, W, H), W, H);
}
