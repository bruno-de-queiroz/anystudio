import { dot, lensOf, type Vec3 } from '../poses';
import { layer } from './canvas';
import { EMPTY } from './colours';
import type { Camera, RoomBoxGeo, ScenePlace } from './types';
import { laidFlat, wallsNear, type FlatSide } from './walls';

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
function sample({ data, width, height }: Picture, x: number, y: number, out: Uint8ClampedArray, at: number): void {
  const [x0, y0] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [x - x0, y - y0];
  const column = (c: number) => Math.max(0, Math.min(width - 1, c));
  const row = (r: number) => Math.max(0, Math.min(height - 1, r)) * width;
  const [l, r, t, b] = [column(x0), column(x0 + 1), row(y0), row(y0 + 1)];
  for (let c = 0; c < 3; c++) {
    const top = data[(t + l) * 4 + c]! * (1 - fx) + data[(t + r) * 4 + c]! * fx;
    const bottom = data[(b + l) * 4 + c]! * (1 - fx) + data[(b + r) * 4 + c]! * fx;
    out[at + c] = top * (1 - fy) + bottom * fy;
  }
  out[at + 3] = 255;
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

const SPOTS = 24;

/* the piece of the floor of a room with any number of walls that is farthest from all of them, and half of how wide it is */
function openFloor(box: RoomBoxGeo, { corner, across, down, size }: FlatSide): { middle: number[]; half: number } {
  const spots = Array.from({ length: SPOTS ** 2 }, (_, i) => {
    const [u, v] = [((i % SPOTS) + 0.5) / SPOTS, (Math.floor(i / SPOTS) + 0.5) / SPOTS];
    const [x, z] = [0, 2].map((k) => corner[k]! + across[k]! * u + down[k]! * v) as [number, number];
    return { middle: [u * size[0], v * size[1]], half: Math.min(PIECE, wallsNear(box, x, z)[0]!.far / Math.SQRT2) };
  });
  return spots.reduce((a, b) => (b.half > a.half ? b : a));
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
        sample(panorama, a * scale - 0.5, b * scale - 0.5, data, (y * width + x) * 4);
      }
    return { data, width, height };
  };
  const { side, from, wide } = barest(panorama, Object.values(walls), scale);
  const onFloor = (v: Vec3) => [floor.across, floor.down].map((way, i) => dot(v, way) / floor.size[i]!);
  const open = geo.box!.loop?.length && openFloor(geo.box!, floor);
  const half = open ? open.half : Math.min(PIECE, ...floor.size.map((v) => v / 2 / Math.SQRT2));
  const middle = open ? open.middle : onFloor(lensOf(home, 16, 9).eye.map((v, i) => v - floor.corner[i]!) as Vec3).map((v, i) => Math.max(half * Math.SQRT2, Math.min(floor.size[i]! - half * Math.SQRT2, v)));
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
