import type { Asset } from '../../model/types';
import { lensOf, type Vec3 } from '../poses';
import { layer } from './canvas';
import { closedRoom } from './panorama';
import type { Resources } from './resources';
import { seenFrom } from './seen';
import type { Solid } from './solid';
import type { Camera, RoomBoxGeo, RoomProp, ScenePlace, Who } from './types';
import { insideOf, onWall, wallsNear } from './walls';

const AROUND = 15; // degrees. Up to here the photo of the place shows a thing well enough
const THIN = 0.65; // what fills less of its outline is torn sooner
const AROUND_THIN = 4;
const CORNER = 1.5; // a wall that is less far than this many times the nearest one counts too
const AIR = 0.12;
const WALL = 0.1;
const FLOOR = 0.05;
const NEAR = 0.5;
const AHEAD = 0.1;
const COARSE = 256; // pixels, to see how much of a thing is seen

/** The shape of a prop, when it was measured on the sheet that it has now. */
export function solidOf(state: { views: { i: string }[]; solid?: unknown } | undefined): Solid | undefined {
  const solid = state?.solid as (Solid & { i: string }) | undefined;
  return solid?.i && solid.i === state!.views[0]?.i ? solid : undefined;
}

/** The props of a scenario that have a sheet, where they are pinned. */
export function pinned(assets: Asset[], state: { props?: unknown } | undefined): Omit<RoomProp, 'url'>[] {
  return Object.entries((state?.props ?? {}) as Who).flatMap(([id, { x, y = 0, z, t = 0, h, was }]) => {
    const prop = assets.find((a) => a.id === id);
    const sheet = prop?.states[0]!.views[0];
    const solid = solidOf(prop?.states[0]);
    return sheet?.made?.sheet ? [{ id: sheet.i, asset: id, name: prop!.n, ...(prop!.look && { look: prop!.look }), x, y, z, t, h: prop!.states[0]!.tall ?? prop!.tall ?? h, ...(was && { was }), ...(solid && { solid }) }] : [];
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

function place(room: ScenePlace, prop: RoomProp, solid: Solid): Placed {
  const size = { wide: prop.h * solid.wide, deep: prop.h * solid.deep };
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

/** Whether the photo of a room still shows everything that is in it, where it is. */
export const asPhotographed = ({ props = [], apart = [] }: ScenePlace): boolean => !props.some(moved) && apart.every((id) => props.some((prop) => prop.asset === id));

/** Whether the panorama on the walls and the props before them are all of a room: it was emptied. The surface of its photo would only tear and double it. */
export const inPanorama = ({ apart, geo, panoUrl }: ScenePlace, res: Pick<Resources, 'picture'>): boolean => !!apart?.length && closedRoom(geo) && !!panoUrl && !!res.picture(panoUrl);

/** The props that the photo of the room does not show as this camera sees them: from another side only the photographed side is there, some were moved, and some were taken out of it. gone: where the photo has them. */
export function propsAside(room: ScenePlace, res: Resources, camera: Camera): { at: Placed; gone?: Placed }[] {
  if (!room.geo.box) return [];
  const [home, eye] = [room.cam, camera].map((c) => lensOf(c, 16, 9).eye) as [Vec3, Vec3];
  return (room.props ?? []).flatMap((prop) => {
    const { solid } = prop;
    if (!solid || !res.hasSolid(solid)) return [];
    const at = place(room, prop, solid);
    if (room.apart?.includes(prop.asset)) return [{ at }];
    const gone = place(room, inPhoto(prop), solid);
    return moved(prop) || turned(home, eye, gone) > (solid.full < THIN ? AROUND_THIN : AROUND) ? [{ at, gone }] : [];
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

export interface Card {
  prop: RoomProp;
  z: number; // how far it is
  x: number; // the block that it fills, in the picture
  y: number;
  w: number;
  h: number;
  picture: HTMLCanvasElement;
}

/* the corners of the block that a thing fills. steps: and points between them */
function corners({ prop, size, x, z }: Placed, steps = 1): Vec3[] {
  const [s, c] = [Math.sin((prop.t * Math.PI) / 180), Math.cos((prop.t * Math.PI) / 180)];
  const along = Array.from({ length: steps + 1 }, (_, i) => i / steps - 0.5);
  return along.flatMap((u) => along.flatMap((v) => [0, prop.h].map((up): Vec3 => [x + u * size.wide * c + v * size.deep * s, (prop.y ?? 0) + up, z - u * size.wide * s + v * size.deep * c])));
}

/* the block that a thing fills in a picture */
function blockOf(points: Vec3[]) {
  const [xs, ys] = [0, 1].map((i) => points.map((p) => p[i]!)) as [number[], number[]];
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, right: Math.max(...xs), end: Math.max(...ys), near: Math.min(...points.map((p) => p[2])) };
}

/** Where a picture from this camera shows the props of a room, 0..1. */
export function propBoxes(room: ScenePlace, camera: Camera, aspect: number): Record<string, number[]> {
  const lens = lensOf(camera, aspect, 1);
  const boxes = (room.props ?? []).flatMap((prop) => {
    if (!prop.solid) return [];
    const points = corners(place(room, prop, prop.solid), 16).map((p) => lens.toScreen(p)); // one can stand beside the camera
    const b = blockOf(points.filter((p) => p[2] > AHEAD));
    const [x, y, right, end] = [Math.max(0, b.x / aspect), Math.max(0, b.y), Math.min(1, b.right / aspect), Math.min(1, b.end)];
    return right > x && end > y ? [[prop.asset, [x, y, right - x, end - y]] as [string, number[]]] : [];
  });
  return Object.fromEntries(boxes);
}

/** The props as this camera sees them, from the shapes that were measured on their sheets, far ones first. gone: what the photo shows of them. One right in front of the camera is only left out. depth: how far they are and not how they look. */
export function propCards(room: ScenePlace, res: Resources, camera: Camera, W: number, H: number, depth?: [near: number, far: number]): { cards: Card[]; gone: Placed[] } {
  const lens = lensOf(camera, W, H);
  const aside = propsAside(room, res, camera);
  const cards = aside
    .flatMap(({ at }) => {
      const { x, y, right, end, near } = blockOf(corners(at).map((p) => lens.toScreen(p)));
      if (near < NEAR || x > W || y > H || right < 0 || end < 0) return [];
      const [picture, g] = layer(W, H);
      g.imageSmoothingQuality = 'high';
      const { prop } = at;
      res.drawSolid(g, prop.solid!, [at.x, prop.y ?? 0, at.z], prop.t, prop.h, camera, W, H, depth);
      return [{ prop, z: lens.toScreen([at.x, 0, at.z])[2], x, y, w: right - x, h: end - y, picture }];
    })
    .sort((a, b) => b.z - a.z);
  return { cards, gone: aside.flatMap((q) => q.gone ?? []) };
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

const covered = (g: CanvasRenderingContext2D): number => g.getImageData(0, 0, COARSE, COARSE).data.filter((v, i) => i % 4 === 3 && v > 127).length / COARSE ** 2;
