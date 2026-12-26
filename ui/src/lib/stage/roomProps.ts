import type { Asset } from '../../model/types';
import { lensOf, type Lens, type Vec3 } from '../poses';
import { context2d, layer } from './canvas';
import type { Resources } from './resources';
import { seenFrom } from './seen';
import type { Camera, RoomBoxGeo, RoomProp, ScenePlace, Who } from './types';
import { insideOf, onWall, wallsNear } from './walls';

const AROUND = 15; // degrees. Up to here the photo of the place shows a thing well enough
const THIN = 0.65; // what fills less of its outline is torn sooner
const AROUND_THIN = 4;
const LONG = 1.3;
const STRIPS = 60;
const CORNER = 1.5; // a wall that is less far than this many times the nearest one counts too
const AIR = 0.12;
const WALL = 0.1;
const FLOOR = 0.05;
const NEAR = 0.3;

/** The props of a scenario that have a sheet, where they are pinned. */
export function pinned(assets: Asset[], state: { props?: unknown } | undefined): Omit<RoomProp, 'url'>[] {
  return Object.entries((state?.props ?? {}) as Who).flatMap(([id, { x, y = 0, z, t = 0, h, was }]) => {
    const prop = assets.find((a) => a.id === id);
    const sheet = prop?.states[0]!.views[0];
    return sheet?.made?.sheet ? [{ id: sheet.i, asset: id, name: prop!.n, x, y, z, t, h: prop!.states[0]!.tall ?? prop!.tall ?? h, ...(was && { was }) }] : [];
  });
}

/** Furniture has its back to the wall, or to both walls of a corner. */
export function fromWall(box: RoomBoxGeo, x: number, z: number): number | undefined {
  if (box.open || box.ball) return undefined;
  const [first, second] = wallsNear(box, x, z);
  const both = second!.far < first!.far * CORNER ? [first!, second!] : [first!];
  const way = [0, 1].map((i) => both.reduce((sum, wall) => sum + wall.away[i]!, 0)) as [number, number];
  return Math.round(((Math.atan2(way[0], way[1]) * 180) / Math.PI + 360) % 360);
}

interface Size {
  wide: number;
  deep: number;
}

export interface Placed {
  prop: RoomProp;
  size: Size;
  x: number; // its middle. Its pin is the point of it that is nearest to the photo
  z: number;
}

const aspect = (c: HTMLCanvasElement) => c.width / c.height;

function place(room: ScenePlace, prop: RoomProp, row: HTMLCanvasElement[]): Placed {
  const [front, side = front] = row as [HTMLCanvasElement, HTMLCanvasElement?];
  const size = { wide: prop.h * aspect(front), deep: prop.h * aspect(row.length > 2 ? side : front) };
  const { eye } = lensOf(room.cam, 16, 9);
  const d = (seenFrom(eye, prop) * Math.PI) / 180;
  const far = Math.hypot(prop.x - eye[0], prop.z - eye[2]) || 1;
  const half = (Math.abs(Math.sin(d)) * size.wide + Math.abs(Math.cos(d)) * size.deep) / 2;
  const [x, z] = insideOf(room.geo.box!, prop.x + ((prop.x - eye[0]) / far) * half, prop.z + ((prop.z - eye[2]) / far) * half, Math.min(size.wide, size.deep) / 2);
  return { prop, size, x, z };
}

const turned = (from: Vec3, to: Vec3, { x, z }: Placed) => {
  const [a, b] = [from, to].map((eye) => Math.atan2(eye[0] - x, eye[2] - z)) as [number, number];
  return (Math.acos(Math.cos(a - b)) * 180) / Math.PI;
};

const MOVED = 0.05;
const TURNED = 5;

const inPhoto = (prop: RoomProp): RoomProp => (prop.was ? { ...prop, x: prop.was[0], z: prop.was[1], t: prop.was[2] } : prop);
const moved = ({ x, z, t, was }: RoomProp) => !!was && (Math.hypot(x - was[0], z - was[1]) > MOVED || Math.abs(t - was[2]) > TURNED);

/** The props that the photo of the room does not show as this camera sees them: from another side only the photographed side is there, and some were moved. gone: where the photo has them. */
export function propsAside(room: ScenePlace, res: Resources, camera: Camera): { at: Placed; gone: Placed }[] {
  if (!room.geo.box) return [];
  const [home, eye] = [room.cam, camera].map((c) => lensOf(c, 16, 9).eye) as [Vec3, Vec3];
  return (room.props ?? []).flatMap((prop) => {
    const row = res.cutOuts(prop.url, true);
    if (!row?.length) return [];
    const [at, gone] = [place(room, prop, row), place(room, inPhoto(prop), row)];
    return moved(prop) || turned(home, eye, gone) > (solid(row[0]!) < THIN ? AROUND_THIN : AROUND) ? [{ at, gone }] : [];
  });
}

/** Whether a point of the room is where a thing is. box: a point on its walls is not. */
export function partOf(things: Placed[], box?: RoomBoxGeo): (p: Vec3) => boolean {
  return (p) =>
    things.some(({ prop, size, x, z }) => {
      const [s, c] = [Math.sin((prop.t * Math.PI) / 180), Math.cos((prop.t * Math.PI) / 180)];
      const [dx, y, dz] = [p[0] - x, p[1] - (prop.y ?? 0), p[2] - z];
      return y > FLOOR && y < prop.h * 1.1 && Math.abs(dx * c - dz * s) < size.wide * 0.6 + AIR && Math.abs(dx * s + dz * c) < size.deep * 0.6 + AIR;
    }) && !(box && onWall(box, p, WALL));
}

/** Whether the front of a thing looks left in the view of one of its corners. Its long face goes away from the corner that is lowest there, and the back of a seat is its highest part. */
export function looksLeft({ data, width: W, height: H }: Pick<ImageData, 'data' | 'width' | 'height'>, { wide, deep }: Size): boolean {
  const middle = (top: number, end: number) => {
    let [sum, n] = [0, 0];
    for (let y = Math.floor(top * H); y < end * H; y++) for (let x = 0; x < W; x++) if (data[(y * W + x) * 4 + 3]! > 128) [sum, n] = [sum + x, n + 1];
    return sum / n / W;
  };
  return Math.max(wide / deep, deep / wide) > LONG ? middle(0.97, 1) > 0.5 === wide > deep : middle(0, 0.15) > 0.5;
}

const pixelsOf = (c: HTMLCanvasElement) => context2d(c).getImageData(0, 0, c.width, c.height);

const parts = new WeakMap<HTMLCanvasElement, number>();

/* how much of its outline a thing fills: a chair less than a cupboard */
function solid(cut: HTMLCanvasElement): number {
  const known = parts.get(cut);
  if (known !== undefined) return known;
  const { data } = pixelsOf(cut);
  let n = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i]! > 128) n++;
  const part = (n * 4) / data.length;
  parts.set(cut, part);
  return part;
}

/* the side of a sheet that is nearest to what the camera sees. face: where that side is on the block that the thing fills, from its left to its right end */
function sideOf(res: Resources, { prop, size, x, z }: Placed, eye: Vec3): { cut: HTMLCanvasElement; flip: boolean; face?: [Spot, Spot] } {
  const row = res.cutOuts(prop.url, true)!;
  const all = res.cutOuts(prop.url)!;
  const d = seenFrom(eye, { ...prop, x, z });
  const n = Math.abs(d);
  if (n > 135 && row[2]) return { cut: row[2], flip: false, face: [[0.5, -0.5], [-0.5, -0.5]] };
  if (n > 70 && row[1]) return { cut: row[1], flip: d > 0, face: d > 0 ? [[0.5, 0.5], [0.5, -0.5]] : [[-0.5, -0.5], [-0.5, 0.5]] };
  if (n > 20 && all.length === 3) return { cut: all[1]!, flip: looksLeft(pixelsOf(all[1]!), size) ? d < 0 : d > 0 };
  return { cut: row[0]!, flip: false, face: [[-0.5, 0.5], [0.5, 0.5]] };
}

type Spot = [across: number, ahead: number]; // of a block, from its middle

const spotOf = ({ prop, size, x, z }: Placed, [u, v]: Spot, up: number): Vec3 => {
  const [s, c] = [Math.sin((prop.t * Math.PI) / 180), Math.cos((prop.t * Math.PI) / 180)];
  return [x + u * size.wide * c + v * size.deep * s, (prop.y ?? 0) + up, z - u * size.wide * s + v * size.deep * c];
};

export interface Card {
  prop: RoomProp;
  z: number; // how far it is
  far: { x: number; z: number }[]; // and how far from its left to its right end
  x: number;
  y: number;
  w: number;
  h: number;
  picture: HTMLCanvasElement;
}

type Drawn = Pick<Card, 'far' | 'x' | 'y' | 'w' | 'h'>;

const around = (points: Vec3[], far: Card['far']): Drawn => {
  const [xs, ys] = [0, 1].map((i) => points.map((p) => p[i]!)) as [number[], number[]];
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y, far };
};

/* a side seen straight stands upright in the room, so its near end is larger: drawn in strips */
function onFace(g: CanvasRenderingContext2D, cut: HTMLCanvasElement, at: Placed, face: [Spot, Spot], lens: Lens): Drawn | null {
  const [points, far]: [Vec3[], Card['far']] = [[], []];
  const on = (k: number, up: number) => lens.toScreen(spotOf(at, [0, 1].map((i) => face[0][i]! + ((face[1][i]! - face[0][i]!) * k) / STRIPS) as Spot, up));
  for (let k = 0; k < STRIPS; k++) {
    const [top, next, foot] = [on(k, at.prop.h), on(k + 1, at.prop.h), on(k, 0)];
    if ([top, next, foot].some((p) => p[2] < NEAR)) continue;
    const [w, h] = [cut.width / STRIPS, cut.height];
    g.setTransform((next[0] - top[0]) / w, (next[1] - top[1]) / w, (foot[0] - top[0]) / h, (foot[1] - top[1]) / h, top[0], top[1]);
    const more = Math.min(w + 1, cut.width - k * w); // or a line stays between two strips
    g.drawImage(cut, k * w, 0, more, h, 0, 0, more, h);
    points.push(top, next, foot);
    far.push({ x: top[0], z: top[2] });
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  return points.length ? around(points, far) : null;
}

/* the view of a corner fills the outline of the block */
function onBlock(g: CanvasRenderingContext2D, cut: HTMLCanvasElement, at: Placed, lens: Lens): Drawn | null {
  const points = [-0.5, 0.5].flatMap((u) => [-0.5, 0.5].flatMap((v) => [0, at.prop.h].map((up) => lens.toScreen(spotOf(at, [u, v], up)))));
  if (points.some((p) => p[2] < NEAR)) return null;
  const drawn = around(points, []);
  g.drawImage(cut, drawn.x, drawn.y, drawn.w, drawn.h);
  return drawn;
}

function mirrored(cut: HTMLCanvasElement): HTMLCanvasElement {
  const [v, g] = layer(cut.width, cut.height);
  g.scale(-1, 1);
  g.drawImage(cut, -cut.width, 0);
  return v;
}

/** The props as this camera sees them, each with the nearest side of its sheet and as large as it is there, far ones first. gone: what the photo shows of them. One right in front of the camera is only left out. */
export function propCards(room: ScenePlace, res: Resources, camera: Camera, W: number, H: number): { cards: Card[]; gone: Placed[] } {
  const lens = lensOf(camera, W, H);
  const aside = propsAside(room, res, camera);
  const cards = aside
    .flatMap(({ at }) => {
      const { cut, flip, face } = sideOf(res, at, lens.eye);
      const [picture, g] = layer(W, H);
      g.imageSmoothingQuality = 'high';
      const side = flip ? mirrored(cut) : cut;
      const drawn = face ? onFace(g, side, at, face, lens) : onBlock(g, side, at, lens);
      if (!drawn || drawn.x > W || drawn.y > H || drawn.x + drawn.w < 0 || drawn.y + drawn.h < 0) return [];
      return [{ prop: at.prop, z: lens.toScreen([at.x, 0, at.z])[2], picture, ...drawn }];
    })
    .sort((a, b) => b.z - a.z);
  return { cards, gone: aside.map((q) => q.gone) };
}
