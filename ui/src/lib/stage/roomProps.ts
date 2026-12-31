import type { Asset, State } from '../../model/types';
import { lensOf, type Vec3 } from '../poses';
import { ahead } from './backdrop';
import { layer } from './canvas';
import { closedRoom } from './panorama';
import type { Resources } from './resources';
import { seenFrom } from './seen';
import type { Solid } from './solid';
import type { Camera, RoomBoxGeo, RoomProp, ScenePlace, StageScene, Who } from './types';
import { insideOf, onWall, wallsBefore, wallsNear } from './walls';

const AROUND = 15; // degrees. Up to here the photo of the place shows a thing well enough
const THIN = 0.65; // what fills less of its outline is torn sooner
const AROUND_THIN = 4;
const CORNER = 1.5; // a wall that is less far than this many times the nearest one counts too
const AIR = 0.12;
const WALL = 0.1;
const FLOOR = 0.05;
const NEAR = 0.5;
const THICK = 0.06; // metres that a rug lies higher in a picture of the depth, or it is not there
const AHEAD = 0.1;
const CORE = 0.5; // of a thing. Its outer half can stand a little in the wall behind it
const COARSE = 256; // pixels, to see how much of a thing is seen
const EDGE = 0.05; // of the height of a picture

/** The shape of a prop, when it was measured on the sheet that it has now. */
export function solidOf(state: { views: { i: string }[]; solid?: unknown } | undefined): Solid | undefined {
  const solid = state?.solid as (Solid & { i: string }) | undefined;
  return solid?.i && solid.i === state!.views[0]?.i ? solid : undefined;
}

/** The state that a prop has where it stands: its first one, if no frame says otherwise. */
export const stateAt = (prop: Asset, { s }: { s?: string }): State => prop.states.find((x) => x.id === s) ?? prop.states[0]!;

/** The props of a scenario that have a sheet, where they are pinned. */
export function pinned(assets: Asset[], state: { props?: unknown } | undefined): Omit<RoomProp, 'url'>[] {
  return Object.entries((state?.props ?? {}) as Who).flatMap(([id, { x, y = 0, z, t = 0, h, was, s, form }]) => {
    const prop = assets.find((a) => a.id === id);
    const state = prop && stateAt(prop, { s });
    const sheet = state?.views[0];
    const own = solidOf(state);
    const solid = own && form && form.i === sheet?.i ? { ...own, wide: form.wide, deep: form.deep, by: [form.wide / own.wide, form.deep / own.deep] as [number, number] } : own;
    return sheet?.made?.sheet ? [{ id: sheet.i, asset: id, name: prop!.n, ...(prop!.look && { look: prop!.look }), x, y, z, t, h: state!.tall ?? prop!.tall ?? h, ...(was && { was }), ...(solid && { solid }) }] : [];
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

export interface Placed {
  prop: RoomProp;
  size: Pick<Solid, 'wide' | 'deep'>; // in metres
  x: number; // its middle. Its pin is the point of it that is nearest to the photo
  z: number;
}

/* how far the middle of a thing is behind the point of it that is nearest to the photo */
function halfOf(eye: Vec3, at: { x: number; z: number; t: number; h: number }, { wide, deep }: Placed['size']): number {
  const d = (seenFrom(eye, at) * Math.PI) / 180;
  return (Math.abs(Math.sin(d)) * wide + Math.abs(Math.cos(d)) * deep) / 2;
}

function place(room: ScenePlace, prop: RoomProp, solid: Solid): Placed {
  const size = { wide: prop.h * solid.wide, deep: prop.h * solid.deep };
  const { eye } = lensOf(room.cam, 16, 9);
  const far = Math.hypot(prop.x - eye[0], prop.z - eye[2]) || 1;
  const half = halfOf(eye, prop, size);
  const [x, z] = [prop.x + ((prop.x - eye[0]) / far) * half, prop.z + ((prop.z - eye[2]) / far) * half];
  const [inX, inZ] = prop.was ? [x, z] : insideOf(room.geo.box!, x, z, Math.min(size.wide, size.deep) / 2); // the photo knows better than the box where a thing is
  return { prop, size, x: inX, z: inZ };
}

const turned = (from: Vec3, to: Vec3, { x, z }: Placed) => {
  const [a, b] = [from, to].map((eye) => Math.atan2(eye[0] - x, eye[2] - z)) as [number, number];
  return (Math.acos(Math.cos(a - b)) * 180) / Math.PI;
};

const MOVED = 0.05;
const TURNED = 5;

const inPhoto = (prop: RoomProp): RoomProp => (prop.was ? { ...prop, x: prop.was[0], z: prop.was[1], t: prop.was[2] } : prop);
const moved = ({ x, z, t, was }: RoomProp) => !!was && (Math.hypot(x - was[0], z - was[1]) > MOVED || Math.abs(t - was[2]) > TURNED);

/** Whether the photo of a room still shows everything that is in it, where it is. */
export const asPhotographed = ({ props = [], apart = [] }: ScenePlace): boolean => props.every((prop) => prop.was && !moved(prop)) && apart.every((id) => props.some((prop) => prop.asset === id));

/** Whether the panorama on the walls and the props before them are all of a room: it was emptied. The surface of its photo would only tear and double it. */
export const inPanorama = ({ apart, geo, panoUrl }: ScenePlace, res: Pick<Resources, 'picture'>): boolean => !!apart?.length && closedRoom(geo) && !!panoUrl && !!res.picture(panoUrl);

/** The props that the photo of the room does not show as this camera sees them: from another side only the photographed side is there, some were moved, some were taken out of it, and some were never there. gone: where the photo has them. */
export function propsAside(room: ScenePlace, res: Resources, camera: Camera): { at: Placed; gone?: Placed }[] {
  if (!room.geo.box) return [];
  const [home, eye] = [room.cam, camera].map((c) => lensOf(c, 16, 9).eye) as [Vec3, Vec3];
  return (room.props ?? []).flatMap((prop) => {
    const { solid } = prop;
    if (!solid || !res.hasSolid(solid)) return [];
    const at = place(room, prop, solid);
    if (!prop.was || room.apart?.includes(prop.asset)) return [{ at }];
    const gone = place(room, inPhoto(prop), solid);
    return moved(prop) || turned(home, eye, gone) > (solid.full < THIN ? AROUND_THIN : AROUND) ? [{ at, gone }] : [];
  });
}

/** Whether a point of the room is where a thing is. box: a point on its walls is not. */
export function partOf(things: Placed[], box?: RoomBoxGeo): (p: Vec3) => boolean {
  return (p) =>
    things.some(({ prop, size, x, z }) => {
      if (prop.solid?.flat) return false;
      const [s, c] = [Math.sin((prop.t * Math.PI) / 180), Math.cos((prop.t * Math.PI) / 180)];
      const [dx, y, dz] = [p[0] - x, p[1] - (prop.y ?? 0), p[2] - z];
      return y > FLOOR && y < prop.h * 1.1 && Math.abs(dx * c - dz * s) < size.wide * 0.6 + AIR && Math.abs(dx * s + dz * c) < size.deep * 0.6 + AIR;
    }) && !(box && onWall(box, p, WALL));
}

export interface Card {
  prop: RoomProp;
  z: number; // how far it is
  x: number; // the block that it fills, in the picture
  y: number;
  w: number;
  h: number;
  foot: Vec3; // the middle of it, on the ground
  picture: HTMLCanvasElement;
}

/* the corners of the block that a thing fills. steps: and points between them */
function corners({ prop, size, x, z }: Placed, steps = 1): Vec3[] {
  const [s, c] = [Math.sin((prop.t * Math.PI) / 180), Math.cos((prop.t * Math.PI) / 180)];
  const along = Array.from({ length: steps + 1 }, (_, i) => i / steps - 0.5);
  return along.flatMap((u) => along.flatMap((v) => [0, prop.solid?.flat ? 0 : prop.h].map((up): Vec3 => [x + u * size.wide * c + v * size.deep * s, (prop.y ?? 0) + up, z - u * size.wide * s + v * size.deep * c])));
}

/* the block that a thing fills in a picture */
function blockOf(points: Vec3[]) {
  const [xs, ys] = [0, 1].map((i) => points.map((p) => p[i]!)) as [number[], number[]];
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, right: Math.max(...xs), end: Math.max(...ys), near: Math.min(...points.map((p) => p[2])) };
}

/* the left, upper, right and lower edge of a prop in a picture from this camera, 0..1 and beyond */
function edgesOf(room: ScenePlace, prop: RoomProp, camera: Camera, aspect: number): number[] | null {
  if (!prop.solid) return null;
  const lens = lensOf(camera, aspect, 1);
  const points = corners(place(room, prop, prop.solid), 16).map((p) => lens.toScreen(p)).filter((p) => p[2] > AHEAD); // one can stand beside the camera
  if (!points.length) return null;
  const { x, y, right, end } = blockOf(points);
  return [x / aspect, y, right / aspect, end];
}

/** The block in the picture of a prop that lies flat, where it is now: not as high as it is long. */
export function lyingIn({ place: room, who, camera }: Pick<StageScene, 'place' | 'who' | 'camera'>, asset: string, W: number, H: number): Pick<Card, 'x' | 'y' | 'w' | 'h'> | null {
  const prop = room?.props?.find((q) => q.asset === asset && q.solid?.flat);
  const edges = prop && edgesOf(room!, { ...prop, ...who[asset] }, camera, W / H);
  if (!edges) return null;
  const [x, y, right, end] = edges.map((v, i) => v * (i % 2 ? H : W)) as [number, number, number, number];
  return { x, y, w: right - x, h: end - y };
}

/** Where a picture from this camera shows the props of a room, 0..1. */
export function propBoxes(room: ScenePlace, camera: Camera, aspect: number): Record<string, number[]> {
  const boxes = (room.props ?? []).flatMap((prop) => {
    const [x, y, right, end] = (edgesOf(room, prop, camera, aspect) ?? [0, 0, 0, 0]).map((v) => Math.min(1, Math.max(0, v))) as [number, number, number, number];
    return right > x && end > y ? [[prop.asset, [x, y, right - x, end - y]] as [string, number[]]] : [];
  });
  return Object.fromEntries(boxes);
}

/** The pin of a prop whose middle stands there. */
export function pinOf(cam: Camera, solid: Pick<Solid, 'wide' | 'deep'>, middle: { x: number; z: number; t: number; h: number }): [x: number, z: number] {
  const { eye } = lensOf(cam, 16, 9);
  const far = Math.hypot(middle.x - eye[0], middle.z - eye[2]) || 1;
  const half = halfOf(eye, middle, { wide: middle.h * solid.wide, deep: middle.h * solid.deep });
  return [middle.x - ((middle.x - eye[0]) / far) * half, middle.z - ((middle.z - eye[2]) / far) * half];
}

/** The props as this camera sees them, from the shapes that were measured on their sheets, far ones first. gone: what the photo shows of them. One right in front of the camera is only left out. depth: how far they are and not how they look. */
export function propCards(room: ScenePlace, res: Resources, camera: Camera, W: number, H: number, depth?: [near: number, far: number]): { cards: Card[]; gone: Placed[] } {
  const lens = lensOf(camera, W, H);
  const aside = propsAside(room, res, camera);
  const cards = aside
    .flatMap(({ at }) => {
      const { x, y, right, end, near } = blockOf(corners(at).map((p) => lens.toScreen(p)));
      const flat = !!at.prop.solid!.flat; // the camera can stand on it
      if ((near < NEAR && !flat) || x > W || y > H || right < 0 || end < 0) return [];
      const [picture, g] = layer(W, H);
      g.imageSmoothingQuality = 'high';
      const { prop } = at;
      res.drawSolid(g, prop.solid!, [at.x, (prop.y ?? 0) + (flat && depth ? THICK : 0), at.z], prop.t, prop.h, camera, W, H, depth);
      g.globalCompositeOperation = 'destination-out';
      for (const wall of wallsBefore(room.geo.box, lens.eye, corners({ ...at, size: { wide: at.size.wide * CORE, deep: at.size.deep * CORE } }))) {
        g.beginPath();
        ahead(wall, (p) => lens.toScreen(p)[2]).forEach((p) => g.lineTo(...(lens.toScreen(p).slice(0, 2) as [number, number])));
        g.fill();
      }
      g.globalCompositeOperation = 'source-over';
      return [{ prop, z: lens.toScreen([at.x, 0, at.z])[2], x, y, w: right - x, h: end - y, foot: [at.x, prop.y ?? 0, at.z] as Vec3, picture }];
    })
    .sort((a, b) => +!!b.prop.solid!.flat - +!!a.prop.solid!.flat || b.z - a.z);
  return { cards, gone: aside.flatMap((q) => q.gone ?? []) };
}

/** How near the nearest prop is that a camera sees. */
export function nearestProp(room: ScenePlace, res: Resources, camera: Camera, aspect: number): number {
  const lens = lensOf(camera, aspect, 1);
  const seen = propsAside(room, res, camera)
    .flatMap(({ at }) => corners(at, 8))
    .map((p) => lens.toScreen(p))
    .filter(([x, y, z]) => z > NEAR && x >= 0 && x <= aspect && y >= 0 && y <= 1);
  return Math.min(Infinity, ...seen.map((p) => p[2]));
}

/** How much of the picture shows each of these things, which come far ones first, when those before it are taken off. 0 to 1. */
export function shownOf(cards: Pick<Card, 'picture'>[]): number[] {
  const [before, b] = layer(COARSE, COARSE);
  const shown = [...cards].reverse().map(({ picture }) => {
    const [, g] = layer(COARSE, COARSE);
    g.drawImage(picture, 0, 0, COARSE, COARSE);
    g.globalCompositeOperation = 'destination-out';
    g.drawImage(before, 0, 0);
    b.drawImage(picture, 0, 0, COARSE, COARSE);
    return covered(g);
  });
  return shown.reverse();
}

/** The sides of a picture where what it shows goes on. */
export function goesOn(picture: HTMLCanvasElement): string[] {
  const [, g] = layer(COARSE, COARSE);
  g.drawImage(picture, 0, 0, COARSE, COARSE);
  const { data } = g.getImageData(0, 0, COARSE, COARSE);
  const along = (x: number) => Array.from({ length: COARSE }, (_, y) => data[(y * COARSE + x) * 4 + 3]!).filter((v) => v > 127).length / COARSE;
  return Object.entries({ left: 0, right: COARSE - 1 }).flatMap(([side, x]) => (along(x) > EDGE ? [side] : []));
}

const covered = (g: CanvasRenderingContext2D): number => g.getImageData(0, 0, COARSE, COARSE).data.filter((v, i) => i % 4 === 3 && v > 127).length / COARSE ** 2;
