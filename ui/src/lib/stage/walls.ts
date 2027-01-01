import { dot, lensOf, type Vec3 } from '../poses';
import { turnTo } from './camera';
import { isSquare, type Corner } from './plan';
import type { Shape } from './shape';
import type { Camera, PlacedView, RoomBoxGeo, RoomSize, ScenePlace } from './types';

const LIKE = 2; // a wall that is farther off than this is another wall
const ON_WALL = 0.02;
const SLIVER = 0.03; // of the picture
const GRID = 24;
export const NEAREST = 0.5; // metres, all that is closer is white in a picture of the depth
const LEAST = 0.3; // of a picture
const TOUCHES = 0.12; // of the walls in a picture
const MOST = 3;
const ROOM = 0.3; // metres around the camera of the photo, which stays inside
const CLOSE = 3; // metres to the wall that a camera is turned to
const OUTDOORS = 15; // metres to what is all around, until somebody says it

type Move = (v: Vec3) => Vec3;

/* into the box of a room, which may be turned, and out of it */
function turnOf({ a = 0 }: RoomBoxGeo): [into: Move, out: Move] {
  const [s, c] = [Math.sin((a * Math.PI) / 180), Math.cos((a * Math.PI) / 180)];
  return [(v) => [v[0] * c - v[2] * s, v[1], v[0] * s + v[2] * c], (v) => [v[0] * c + v[2] * s, v[1], v[2] * c - v[0] * s]];
}

function toBall({ x, z, r }: NonNullable<RoomBoxGeo['ball']>, eye: Vec3): (d: Vec3) => number | null {
  const e: Vec3 = [eye[0] - x / 100, eye[1], eye[2] - z / 100];
  const c = dot(e, e) - (r / 100) ** 2;
  return (d) => {
    const [a, b] = [dot(d, d), dot(e, d)];
    const root = b * b - a * c;
    if (root < 0) return null;
    const far = Math.min((Math.sqrt(root) - b) / a, d[1] < 0 ? -e[1] / d[1] : Infinity);
    return far > 0 ? far : null;
  };
}

interface Wall {
  a: [x: number, z: number]; // its left end, as somebody in the room sees it, in the box and in metres
  way: [x: number, z: number]; // from there to its right end
  long: number;
  away: [x: number, z: number]; // into the room
}

/* the walls of a room that has any number of them */
const wallsOf = ({ loop = [] }: RoomBoxGeo): Wall[] =>
  loop.map(([x, z], i) => {
    const [right, near] = loop[(i + 1) % loop.length]!;
    const way: [number, number] = [(right - x) / 100, (near - z) / 100];
    const long = Math.hypot(...way);
    return { a: [x / 100, z / 100], way, long, away: [-way[1] / long, way[0] / long] };
  });

/* where a point is along a wall, 0 to 1, and how far before it */
const onto = ({ a, way, long, away }: Wall, x: number, z: number): [along: number, before: number] => [((x - a[0]) * way[0] + (z - a[1]) * way[1]) / long ** 2, (x - a[0]) * away[0] + (z - a[1]) * away[1]];

function toLoop(box: RoomBoxGeo, eye: Vec3): (d: Vec3) => number | null {
  const [into] = turnOf(box);
  const e = into(eye);
  const walls = wallsOf(box).map((wall) => ({ wall, before: onto(wall, e[0], e[2])[1] }));
  return (d) => {
    const v = into(d);
    let far = v[1] ? ((v[1] > 0 ? box.h / 100 : 0) - e[1]) / v[1] : Infinity;
    if (far <= 0) return null;
    for (const { wall, before } of walls) {
      const t = -before / (v[0] * wall.away[0] + v[2] * wall.away[1]);
      if (before <= 0 || !(t > 0 && t < far)) continue;
      const [along] = onto(wall, e[0] + v[0] * t, e[2] + v[2] * t);
      if (along > -1e-6 && along < 1 + 1e-6) far = t;
    }
    return far < Infinity ? far : null;
  };
}

/** The walls that stand between somebody and any of these points, by their corners. Only a room that is not a box has such walls. */
export function wallsBefore(box: RoomBoxGeo | undefined, eye: Vec3, points: Vec3[]): Vec3[][] {
  if (!box?.loop?.length) return [];
  const [into, out] = turnOf(box);
  const e = into(eye);
  const spots = points.map(into);
  return wallsOf(box)
    .filter((wall) => {
      const [, near] = onto(wall, e[0], e[2]);
      return near > 0 && spots.some((p) => {
        const [, far] = onto(wall, p[0], p[2]);
        const t = near / (near - far);
        const [along] = onto(wall, e[0] + (p[0] - e[0]) * t, e[2] + (p[2] - e[2]) * t);
        return far < 0 && along > 0 && along < 1;
      });
    })
    .map(({ a: [x, z], way }) => [[x, 0, z], [x + way[0], 0, z + way[1]], [x + way[0], box.h / 100, z + way[1]], [x, box.h / 100, z]].map((p) => out(p as Vec3)));
}

export interface FlatSide {
  at: [x: number, y: number];
  size: [wide: number, high: number];
  /* its corner on the left and on top, as somebody in the room sees it, and from there to the next ones. The floor has the wall in front of the photo on top, the ceiling at the bottom */
  corner: Vec3;
  across: Vec3;
  down: Vec3;
}

/** The sides of a room when its box is cut open and laid flat, as its panorama shows them, all in metres. sides.py and anyroom.py on the server lay them in the same way. */
export function laidFlat(box: RoomBoxGeo): { sides: Record<string, FlatSide> & Record<'floor' | 'ceiling', FlatSide>; whole: [wide: number, high: number] } {
  const [, out] = turnOf(box);
  const [left, right, far, near, high] = [...box.x, ...box.z, box.h].map((v) => v / 100) as [number, number, number, number, number];
  const [wide, deep] = [right - left, near - far];
  const side = (at: [number, number], size: [number, number], corner: Vec3, across: Vec3, down: Vec3): FlatSide => ({ at, size, corner: out(corner), across: out(across), down: out(down) });
  const fall: Vec3 = [0, -high, 0];
  if (box.loop?.length) {
    const walls = wallsOf(box);
    const deepIn = ({ a, way }: Wall) => 2 * a[1] + way[1];
    const ahead = walls.reduce((best, wall, i) => (deepIn(wall) < deepIn(walls[best]!) ? i : best), 0);
    const row = walls.map((_, i) => walls[(ahead - 1 + i + walls.length) % walls.length]!);
    const total = row.reduce((sum, { long }) => sum + long, 0);
    const first = Math.min(row[0]!.long, total - wide);
    let x = 0;
    return {
      sides: {
        ...Object.fromEntries(row.map(({ a, way, long }, i) => [`wall${i}`, side([(x += long) - long, deep], [long, high], [a[0], high, a[1]], [way[0], 0, way[1]], fall)])),
        floor: side([first, deep + high], [wide, deep], [left, 0, far], [wide, 0, 0], [0, 0, deep]),
        ceiling: side([first, 0], [wide, deep], [left, high, near], [wide, 0, 0], [0, 0, -deep]),
      },
      whole: [total, 2 * deep + high],
    };
  }
  return {
    sides: {
      left: side([0, deep], [deep, high], [left, high, near], [0, 0, -deep], fall),
      far: side([deep, deep], [wide, high], [left, high, far], [wide, 0, 0], fall),
      right: side([deep + wide, deep], [deep, high], [right, high, far], [0, 0, deep], fall),
      near: side([deep + wide, deep + high], [wide, high], [right, high, near], [-wide, 0, 0], fall),
      floor: side([deep, deep + high], [wide, deep], [left, 0, far], [wide, 0, 0], [0, 0, deep]),
      ceiling: side([deep, 0], [wide, deep], [left, high, near], [wide, 0, 0], [0, 0, -deep]),
    },
    whole: [deep + wide + Math.max(wide, deep), deep + high + Math.max(deep, high)],
  };
}

/** Where each side lies on the panorama: its left, top, right and lower edge, from 0 to 1. */
export function laidOut(box: RoomBoxGeo): Record<string, number[]> {
  const { sides, whole: [w, h] } = laidFlat(box);
  return Object.fromEntries(Object.entries(sides).map(([name, { at: [x, y], size: [wide, high] }]) => [name, [x / w, y / h, (x + wide) / w, (y + high) / h]]));
}

/* how far a ray goes until it meets the walls, the floor or the ceiling. Nothing when it starts outside and leaves */
export function toWall(box: RoomBoxGeo, eye: Vec3): (d: Vec3) => number | null {
  if (box.ball) return toBall(box.ball, eye);
  if (box.loop?.length) return toLoop(box, eye);
  const [into] = turnOf(box);
  const e = into(eye);
  const [from, to] = [[box.x[0], 0, box.z[0]], [box.x[1], box.h, box.z[1]]];
  return (d) => {
    const v = into(d);
    let far = Infinity;
    for (let i = 0; i < 3; i++) if (v[i]) far = Math.min(far, ((v[i]! > 0 ? to : from)[i]! / 100 - e[i]!) / v[i]!);
    return far > 0 && far < Infinity ? far : null;
  };
}

/** The camera turns on its spot. In a room it steps back when it would stand right before a wall. */
export function faceTo(box: RoomBoxGeo, cam: Camera, yaw: number, pitch: number): Camera {
  const next = turnTo(cam, yaw, pitch);
  if (box.ball) return next;
  const { eye, forward } = lensOf(next, 16, 9);
  const far = (way: number) => toWall(box, eye)([forward[0] * way, 0, forward[2] * way]) ?? 0;
  const back = Math.max(0, Math.min(CLOSE - far(1), far(-1) - ROOM));
  return { ...next, tx: +((next.tx ?? 0) - forward[0] * back).toFixed(3), tz: +((next.tz ?? 0) - forward[2] * back).toFixed(3) };
}

/** The camera of the photo, turned to the middle of the widest side that neither the photo nor a view shows. */
export function emptySide(box: RoomBoxGeo, home: Camera, views: Camera[]): Camera {
  const seen = [home, ...views].map(({ yaw, lens }) => ({ yaw: (yaw + 360) % 360, half: (Math.atan(18 / lens) * 180) / Math.PI })).sort((a, b) => a.yaw - b.yaw);
  const gaps = seen.map(({ yaw, half }, i) => {
    const next = seen[i + 1] ?? { ...seen[0]!, yaw: seen[0]!.yaw + 360 };
    const [from, to] = [yaw + half, next.yaw - next.half];
    return { wide: to - from, middle: (from + to) / 2 };
  });
  return faceTo(box, home, gaps.reduce((a, b) => (b.wide > a.wide ? b : a)).middle, home.pitch);
}

/** Where in the panorama of a place the middle of a view from another camera is, from 0 to 1. */
export function onPanorama({ cam: home, geo }: Pick<ScenePlace, 'cam' | 'geo'>, cam: Camera): [x: number, y: number] {
  const { eye, forward } = lensOf(cam, 16, 9);
  const way: Vec3 = [forward[0], 0, forward[2]];
  const far = toWall(geo.box!, eye)(way) ?? 1;
  const at: Vec3 = [eye[0] + way[0] * far, eye[1], eye[2] + way[2] * far];
  if (geo.box!.ball) {
    const from = lensOf(home, 16, 9);
    const d: Vec3 = [at[0] - from.eye[0], 0, at[2] - from.eye[2]];
    return [0.5 + Math.atan2(dot(d, from.right), dot(d, from.forward)) / (2 * Math.PI), 0.5];
  }
  const { sides, whole } = laidFlat(geo.box!);
  const { floor: _, ceiling: __, ...walls } = sides;
  const { x, y } = Object.values(walls)
    .map(({ at: [x, y], size: [wide, high], corner, across, down }) => {
      const d: Vec3 = [at[0] - corner[0], at[1] - corner[1], at[2] - corner[2]];
      const [u, v] = [across, down].map((side) => dot(d, side) / dot(side, side)) as [number, number];
      return { x: x + u * wide, y: y + v * high, off: Math.hypot(...d.map((w, i) => w - u * across[i]! - v * down[i]!)) + Math.max(0, -u, u - 1) * wide };
    })
    .reduce((a, b) => (b.off < a.off ? b : a));
  return [x / whole[0], y / whole[1]];
}

/* whether a point is between the walls of a room that has any number of them */
const within = ({ loop = [] }: RoomBoxGeo, x: number, z: number): boolean =>
  loop.filter(([ax, az], i) => {
    const [bx, bz] = loop[(i + 1) % loop.length]!;
    return az / 100 > z !== bz / 100 > z && x < (ax + ((bx - ax) * (z * 100 - az)) / (bz - az)) / 100;
  }).length % 2 === 1;

/** The walls as a spot of the room sees them, the nearest first. far: in metres, away: the way into the room from there. */
export function wallsNear(box: RoomBoxGeo, x: number, z: number): { far: number; away: [x: number, z: number] }[] {
  const [into, out] = turnOf(box);
  const at = into([x, 0, z]);
  if (box.loop?.length) {
    const walls = wallsOf(box).map((wall) => {
      const [along] = onto(wall, at[0], at[2]);
      const u = Math.max(0, Math.min(1, along));
      const v = out([wall.away[0], 0, wall.away[1]]);
      return { far: Math.hypot(at[0] - wall.a[0] - u * wall.way[0], at[2] - wall.a[1] - u * wall.way[1]), away: [v[0], v[2]] as [number, number] };
    });
    const way = within(box, at[0], at[2]) ? 1 : -1;
    return walls.sort((a, b) => a.far - b.far).map((wall) => ({ ...wall, far: wall.far * way }));
  }
  return [...box.x, ...box.z]
    .map((wall, i) => {
      const [axis, way] = [i < 2 ? 0 : 2, i % 2 ? -1 : 1];
      const v = out(axis ? [0, 0, way] : [way, 0, 0]);
      return { far: (at[axis] - wall / 100) * way, away: [v[0], v[2]] as [number, number] };
    })
    .sort((a, b) => a.far - b.far);
}

const FLAT = 0.2; // metres before a wall: the frame of a window is nearer, furniture is not

/** Whether a point belongs to a wall. Along the view a wall that is seen at a slant would be much further behind it. */
export const onWall = (box: RoomBoxGeo, [x, , z]: Vec3, far = FLAT): boolean => !box.ball && wallsNear(box, x, z)[0]!.far < far;

/** The nearest spot that is this far from all walls. */
export function insideOf(box: RoomBoxGeo, x: number, z: number, air: number): [x: number, z: number] {
  if (box.open || box.ball) return [x, z];
  if (box.loop?.length) {
    for (let tries = 0; tries < 2 * box.loop.length; tries++) {
      const wall = wallsNear(box, x, z).find(({ far }) => far < air - 1e-6);
      if (!wall) break;
      [x, z] = [x + wall.away[0] * (air - wall.far), z + wall.away[1] * (air - wall.far)];
    }
    return [x, z];
  }
  const [into, out] = turnOf(box);
  const at = into([x, 0, z]);
  const between = (v: number, [from, to]: [number, number]) => Math.max(from / 100 + air, Math.min(to / 100 - air, v));
  const v = out([between(at[0], box.x), 0, between(at[2], box.z)]);
  return [v[0], v[2]];
}

/* how much a camera looks at each of the four walls, from -1 to 1 */
function aheadIn(box: RoomBoxGeo, cam: Camera): (wall: number) => number {
  const v = turnOf(box)[0](lensOf(cam, 16, 9).forward);
  return (i) => v[i < 2 ? 0 : 2] * (i % 2 ? 1 : -1);
}

/** The box of a room with the wall that was behind its photo where the views saw it: from the photo alone it is only a guess. */
export function boxSeen(box: RoomBoxGeo, cam: Camera, views: Pick<PlacedView, 'walls'>[]): RoomBoxGeo {
  if (box.own || box.ball) return box;
  const ahead = aheadIn(box, cam);
  const sides = [...box.x, ...box.z].map((at, i) => (ahead(i) < -0.5 && views.map((v) => v.walls[i]).find((w) => w != null)) || at);
  return { ...box, x: [sides[0]!, sides[1]!], z: [sides[2]!, sides[3]!] };
}

/* The model paints a view a little wider or deeper than the room is. This is how its walls come on the walls of the room, so that corner meets corner, and back. */
function fitOf(box: RoomBoxGeo, { cam, walls }: Pick<PlacedView, 'cam' | 'walls'>): [Move, Move] {
  const [into, out] = turnOf(box);
  const { eye } = lensOf(cam, 16, 9);
  const e = into(eye);
  const grow = [...box.x, ...box.z].map((at, i) => {
    const k = walls[i] == null || box.ball || box.loop?.length ? 1 : (at / 100 - e[i < 2 ? 0 : 2]) / (walls[i] / 100 - e[i < 2 ? 0 : 2]);
    return k > 1 / LIKE && k < LIKE ? k : 1;
  });
  const by = (change: (v: number, k: number) => number): Move => (p) => {
    const v = into([p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]]);
    const q = out([change(v[0], grow[v[0] < 0 ? 0 : 1]!), v[1], change(v[2], grow[v[2] < 0 ? 2 : 3]!)]);
    return [q[0] + eye[0], q[1] + eye[1], q[2] + eye[2]];
  };
  return [by((v, k) => v * k), by((v, k) => v / k)];
}

/* a point of a view in the room, where on a wall it is seen, and how far behind that it would be */
function pressed(box: RoomBoxGeo, view: Pick<PlacedView, 'cam' | 'walls'>): (p: Vec3) => { at: Vec3; on: Vec3; behind: number } {
  const [fit] = fitOf(box, view);
  const { eye } = lensOf(view.cam, 16, 9);
  const far = toWall(box, eye);
  return (p) => {
    const q = fit(p);
    const d: Vec3 = [q[0] - eye[0], q[1] - eye[1], q[2] - eye[2]];
    const t = far(d);
    if (t === null) return { at: q, on: q, behind: 0 };
    const on: Vec3 = [eye[0] + d[0] * t, eye[1] + d[1] * t, eye[2] + d[2] * t];
    return { at: t < 1 - ON_WALL ? on : q, on, behind: (1 - t) * Math.hypot(...d) };
  };
}

/** A point of a view in the room. What is seen through a window stays on the wall. */
export function intoRoom(box: RoomBoxGeo, view: Pick<PlacedView, 'cam' | 'walls'>): Move {
  const at = pressed(box, view);
  return (p) => at(p).at;
}

const OUTSIDE = 3; // metres behind a wall
const NICHE = 0.12;
const BAR = 8; // points
const OFF = 0.6; // how far from its place a wall may be measured

/** Where on the walls the windows of a view are. The glass of a bright one is measured as the ground of a niche in its wall. */
export function windowsIn(box: RoomBoxGeo, view: Pick<PlacedView, 'cam' | 'walls'>, { w, h, P }: Shape): (Vec3 | null)[] {
  const at = pressed(box, view);
  const points = P.map((p) => p && at(p));
  const out = points.map((p) => (p && p.behind > OUTSIDE ? p.on : null));
  if (box.ball) return out;
  const [into] = turnOf(box);
  const sides = points.map((p) => p && into(p.on));
  const niche = new Set<number>();
  const before = box.loop?.length
    ? wallsOf(box).map((wall) => (v: Vec3) => {
        const [along, far] = onto(wall, v[0], v[2]);
        return along > -1e-6 && along < 1 + 1e-6 ? far : Infinity;
      })
    : [...box.x, ...box.z].map((wall, k) => (v: Vec3) => v[k < 2 ? 0 : 2] - wall / 100);
  before.forEach((off) => {
    const here = points.flatMap((p, i) => (p && Math.abs(off(sides[i]!)) < 1e-6 ? [{ i, behind: p.behind }] : []));
    const plain = here.map((p) => p.behind).filter((v) => v > -NICHE && v < OFF).sort((a, b) => a - b);
    const middle = plain[plain.length >> 1] ?? 0;
    for (const p of here) if (p.behind - middle > NICHE) niche.add(p.i);
  });
  const edge = [...niche].filter((i) => i % w === 0 || i % w === w - 1 || i < w || i >= w * (h - 1)); // there the measure is often wrong
  for (const i of edge) if (niche.delete(i)) edge.push(i - 1, i + 1, i - w, i + w);
  for (let c = 0; c < w; c++) {
    const down = Array.from({ length: h }, (_, r) => r * w + c);
    const bar = down.filter((i) => !niche.has(i) && [-1, 1].every((way) => Array.from({ length: BAR }, (_, k) => i + way * (k + 1)).some((q) => niche.has(q))));
    if (bar.length < down.filter((i) => niche.has(i)).length) for (const i of bar) niche.add(i); // half a bar stands in the window like a post
  }
  for (const i of niche) out[i] = points[i] && points[i].on;
  return out;
}

/** The way from a point of the room to the same point in the view. */
export const fromRoom = (box: RoomBoxGeo, view: Pick<PlacedView, 'cam' | 'walls'>): Move => fitOf(box, view)[1];

/* the two walls that stand across the look of a camera, the one it looks at first, and the other two */
function across(box: RoomBoxGeo, cam: Camera): { ahead: number; axis: 'x' | 'z'; other: 'x' | 'z' } {
  const ahead = aheadIn(box, cam);
  const [first] = [0, 1, 2, 3].sort((a, b) => ahead(b) - ahead(a)) as [number];
  return { ahead: first % 2, axis: first < 2 ? 'x' : 'z', other: first < 2 ? 'z' : 'x' };
}

/** How large a place is, as its photo sees it. */
export function sizeOf(box: RoomBoxGeo, cam: Camera): RoomSize {
  const { axis, other } = across(box, cam);
  const [wide, deep] = [box[other], box[axis]].map(([from, to]) => (to - from) / 100) as [number, number];
  return { shape: box.ball ? 'ball' : 'box', wide, deep, high: box.h / 100, radius: box.ball ? box.ball.r / 100 : box.open ? OUTDOORS : Math.round(Math.max(wide, deep) * 5) / 10 };
}

/** The place in another size. The wall that its photo looks at stays where it is, and its camera stays inside. */
export function resized({ open: _, ball: __, loop, ...box }: RoomBoxGeo, cam: Camera, size: RoomSize): RoomBoxGeo {
  const { eye } = lensOf(cam, 16, 9);
  if (size.shape === 'ball') return { ...box, own: true, ball: { x: Math.round(eye[0] * 100), z: Math.round(eye[2] * 100), r: Math.round(Math.max(size.radius, eye[1] + 1) * 100) } };
  const { ahead, axis, other } = across(box, cam);
  const at = turnOf(box)[0](eye);
  const [e, o] = [at[axis === 'x' ? 0 : 2], at[other === 'x' ? 0 : 2]];
  const out = ahead ? 1 : -1;
  const wall = box[axis][ahead] / 100;
  const back = out * Math.min(out * (wall - out * size.deep), out * e - ROOM);
  const half = size.wide / 2;
  const middle = Math.max(o + ROOM - half, Math.min(o - ROOM + half, (box[other][0] + box[other][1]) / 200));
  const cm = (from: number, to: number) => [Math.round(from * 100), Math.round(to * 100)] as [number, number];
  const next = { ...box, own: true, [axis]: ahead ? cm(back, wall) : cm(wall, back), [other]: cm(middle - half, middle + half), h: Math.round(Math.max(size.high, eye[1] + ROOM) * 100) };
  if (!loop?.length) return next;
  const to = (v: number, was: [number, number], now: [number, number]) => Math.round(now[0] + ((v - was[0]) / (was[1] - was[0])) * (now[1] - now[0]));
  return { ...next, loop: loop.map(([x, z]) => [to(x, box.x, next.x), to(z, box.z, next.z)]) };
}

/** The corners of a room, on its plan. */
export const cornersOf = ({ x, z, loop }: RoomBoxGeo): Corner[] => (loop?.length ? loop : [[x[0], z[0]], [x[1], z[0]], [x[1], z[1]], [x[0], z[1]]]);

/** A room with other corners. None: they are looked for in its pictures. Four straight walls are a box, and its camera stays inside. */
export function cornered({ open: _, ball: __, loop: ___, ...box }: RoomBoxGeo, cam: Camera, loop: Corner[]): RoomBoxGeo {
  if (!loop.length) return { ...box, own: true, loop };
  const [x, z] = [0, 1].map((axis) => [Math.min(...loop.map((q) => q[axis]!)), Math.max(...loop.map((q) => q[axis]!))]) as [[number, number], [number, number]];
  if (!isSquare(loop)) return { ...box, own: true, x, z, loop };
  const at = turnOf(box)[0](lensOf(cam, 16, 9).eye);
  const around = ([from, to]: [number, number], eye: number): [number, number] => [Math.min(from, Math.round((eye - ROOM) * 100)), Math.max(to, Math.round((eye + ROOM) * 100))];
  return { ...box, own: true, x: around(x, at[0]), z: around(z, at[2]) };
}

/** Where a camera stands on the plan of a room, and how many degrees it looks to the right of the far wall. */
export function fromAbove(box: RoomBoxGeo, cam: Camera): { x: number; z: number; way: number } {
  const { eye, forward } = lensOf(cam, 16, 9);
  const [into] = turnOf(box);
  const [at, way] = [into(eye), into(forward)];
  return { x: at[0] * 100, z: at[2] * 100, way: (Math.atan2(way[0], -way[2]) * 180) / Math.PI };
}

/* what a camera sees of the walls, the floor and the ceiling, at points all over its picture, and how far ahead each is */
function seenBy(box: RoomBoxGeo, cam: Camera, aspect: number): { at: Vec3; far: number }[] {
  const { eye, right, up, forward, scale } = lensOf(cam, aspect * GRID, GRID);
  const reach = toWall(box, eye);
  return Array.from({ length: (GRID + 1) ** 2 }, (_, i) => {
    const [x, y] = [((i % (GRID + 1)) / GRID - 0.5) * aspect * GRID, (0.5 - Math.floor(i / (GRID + 1)) / GRID) * GRID];
    const d = [0, 1, 2].map((k) => forward[k]! + (right[k]! * x + up[k]! * y) / scale) as Vec3;
    const far = reach(d) ?? 0;
    return { at: [eye[0] + d[0] * far, eye[1] + d[1] * far, eye[2] + d[2] * far] as Vec3, far };
  });
}

/** The surfaces of a place that a camera sees more than a sliver of. */
export function surfacesSeen(box: RoomBoxGeo, cam: Camera, aspect: number): string[] {
  const points = seenBy(box, cam, aspect);
  const share = (on: (y: number) => boolean) => points.filter(({ at: [, y] }) => on(y)).length / points.length > SLIVER;
  const [floor, ceiling] = [share((y) => y < ON_WALL), share((y) => y > box.h / 100 - ON_WALL)];
  if (box.ball) {
    const { forward, up, scale } = lensOf(cam, aspect, 1);
    const sky = forward[1] + (up[1] * (0.5 - SLIVER)) / scale > 0; // the horizon is lower
    return [...(floor ? ['ground'] : []), ...(sky ? ['sky'] : [])];
  }
  return ['walls', ...(floor ? ['floor'] : []), ...(ceiling ? ['mouldings', 'ceiling'] : [])];
}

/** If a camera sees the floor of a room. */
export const seesFloor = (box: RoomBoxGeo, cam: Camera, aspect: number): boolean => seenBy(box, cam, aspect).some(({ at: [, y] }) => y < ON_WALL);

/** How far the room is from a camera, where it is nearest and where it is farthest. */
export function reachOf(box: RoomBoxGeo, cam: Camera, aspect: number): [near: number, far: number] {
  const far = seenBy(box, cam, aspect).map((p) => p.far).filter((v) => v > 0);
  return [Math.max(NEAREST, Math.min(...far)), Math.max(...far) + ON_WALL];
}

/* where in a picture of a room these points are, from its left to its right border */
function shownIn(box: RoomBoxGeo, home: Camera, view: PlacedView | null, points: { at: Vec3 }[], aspect: number): number[] {
  const lens = lensOf(view?.cam ?? home, aspect * GRID, GRID);
  const move: Move = view ? fromRoom(box, view) : (p) => p;
  return points
    .map(({ at }) => lens.toScreen(move(at)))
    .filter(([x, y, z]) => z > 0 && x >= 0 && x <= aspect * GRID && y >= 0 && y <= GRID)
    .map(([x]) => x / (aspect * GRID));
}

/** From where to where a picture of a room shows what a camera sees too, in parts of its width. */
export function sharedPart(box: RoomBoxGeo, home: Camera, view: PlacedView | null, cam: Camera, aspect: number): [from: number, to: number] {
  const shown = shownIn(box, home, view, seenBy(box, cam, aspect), aspect);
  const [from, to] = [Math.min(...shown), Math.max(...shown)];
  const more = Math.max(0, LEAST - (to - from)) / 2;
  return [Math.max(0, from - more), Math.min(1, to + more)];
}

/** The pictures of a room that show walls which a camera sees, the one that shows the most of them first. One that shows far less than the best would only bring in its own side. The photo of the room is null. */
export function touched(box: RoomBoxGeo, home: Camera, views: PlacedView[], cam: Camera, aspect: number): (PlacedView | null)[] {
  const walls = seenBy(box, cam, aspect).filter(({ at: [, y] }) => y > ON_WALL && (box.ball || y < box.h / 100 - ON_WALL));
  const share = (view: PlacedView | null) => shownIn(box, home, view, walls, aspect).length / walls.length;
  const seen = [null, ...views].map((view) => ({ view, part: share(view) })).sort((a, b) => b.part - a.part);
  return seen.filter(({ part }) => part > Math.max(TOUCHES, seen[0]!.part / 2)).slice(0, MOST).map(({ view }) => view);
}
