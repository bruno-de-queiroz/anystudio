import { dot, lensOf, type Vec3 } from '../poses';
import type { Camera, PlacedView, RoomBoxGeo, RoomSize } from './types';

const LIKE = 2; // a wall that is farther off than this is another wall
const ON_WALL = 0.02;
const GRID = 24;
export const NEAREST = 0.5; // metres, all that is closer is white in a picture of the depth
const LEAST = 0.3; // of a picture
const TOUCHES = 0.12; // of the walls in a picture
const MOST = 3;
const ROOM = 0.3; // metres around the camera of the photo, which stays inside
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

/* how far a ray goes until it meets the walls, the floor or the ceiling. Nothing when it starts outside and leaves */
export function toWall(box: RoomBoxGeo, eye: Vec3): (d: Vec3) => number | null {
  if (box.ball) return toBall(box.ball, eye);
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

/** The four walls as a spot of the room sees them, the nearest first. far: in metres, away: the way into the room from there. */
export function wallsNear(box: RoomBoxGeo, x: number, z: number): { far: number; away: [x: number, z: number] }[] {
  const [into, out] = turnOf(box);
  const at = into([x, 0, z]);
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
    const k = walls[i] == null || box.ball ? 1 : (at / 100 - e[i < 2 ? 0 : 2]) / (walls[i] / 100 - e[i < 2 ? 0 : 2]);
    return k > 1 / LIKE && k < LIKE ? k : 1;
  });
  const by = (change: (v: number, k: number) => number): Move => (p) => {
    const v = into([p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]]);
    const q = out([change(v[0], grow[v[0] < 0 ? 0 : 1]!), v[1], change(v[2], grow[v[2] < 0 ? 2 : 3]!)]);
    return [q[0] + eye[0], q[1] + eye[1], q[2] + eye[2]];
  };
  return [by((v, k) => v * k), by((v, k) => v / k)];
}

/* a point of a view in the room, and how far behind the wall it would be */
function pressed(box: RoomBoxGeo, view: Pick<PlacedView, 'cam' | 'walls'>): (p: Vec3) => [at: Vec3, behind: number] {
  const [fit] = fitOf(box, view);
  const { eye } = lensOf(view.cam, 16, 9);
  const far = toWall(box, eye);
  return (p) => {
    const q = fit(p);
    const d: Vec3 = [q[0] - eye[0], q[1] - eye[1], q[2] - eye[2]];
    const t = far(d);
    return t !== null && t < 1 - ON_WALL ? [[eye[0] + d[0] * t, eye[1] + d[1] * t, eye[2] + d[2] * t], (1 - t) * Math.hypot(...d)] : [q, 0];
  };
}

/** A point of a view in the room. What is seen through a window stays on the wall. */
export function intoRoom(box: RoomBoxGeo, view: Pick<PlacedView, 'cam' | 'walls'>): Move {
  const at = pressed(box, view);
  return (p) => at(p)[0];
}

const OUTSIDE = 3; // metres behind a wall

/** Where on the wall a point of a view is seen through a window, and nothing for a point of the room itself. */
export function throughWindow(box: RoomBoxGeo, view: Pick<PlacedView, 'cam' | 'walls'>): (p: Vec3) => Vec3 | null {
  const at = pressed(box, view);
  return (p) => {
    const [spot, behind] = at(p);
    return behind > OUTSIDE ? spot : null;
  };
}

/** The way from a point of the room to the same point in the view. */
export const fromRoom = (box: RoomBoxGeo, view: Pick<PlacedView, 'cam' | 'walls'>): Move => fitOf(box, view)[1];

/** The panorama has the walls that the photo let guess. They go on the walls that were seen since. */
export const fromGuess = (box: RoomBoxGeo, guess: RoomBoxGeo, cam: Camera): Move => fromRoom(box, { cam, walls: [...guess.x, ...guess.z] });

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
  return { round: !!box.ball, wide, deep, high: box.h / 100, radius: box.ball ? box.ball.r / 100 : box.open ? OUTDOORS : Math.round(Math.max(wide, deep) * 5) / 10 };
}

/** The place in another size. The wall that its photo looks at stays where it is, and its camera stays inside. */
export function resized({ open: _, ball: __, ...box }: RoomBoxGeo, cam: Camera, size: RoomSize): RoomBoxGeo {
  const { eye } = lensOf(cam, 16, 9);
  if (size.round) return { ...box, own: true, ball: { x: Math.round(eye[0] * 100), z: Math.round(eye[2] * 100), r: Math.round(Math.max(size.radius, eye[1] + 1) * 100) } };
  const { ahead, axis, other } = across(box, cam);
  const at = turnOf(box)[0](eye);
  const [e, o] = [at[axis === 'x' ? 0 : 2], at[other === 'x' ? 0 : 2]];
  const out = ahead ? 1 : -1;
  const wall = box[axis][ahead] / 100;
  const back = out * Math.min(out * (wall - out * size.deep), out * e - ROOM);
  const half = size.wide / 2;
  const middle = Math.max(o + ROOM - half, Math.min(o - ROOM + half, (box[other][0] + box[other][1]) / 200));
  const cm = (from: number, to: number) => [Math.round(from * 100), Math.round(to * 100)] as [number, number];
  return { ...box, own: true, [axis]: ahead ? cm(back, wall) : cm(wall, back), [other]: cm(middle - half, middle + half), h: Math.round(Math.max(size.high, eye[1] + ROOM) * 100) };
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

/** The view that shows what a camera of the room looks at, when the photo of the room does not. */
export function viewAhead(box: RoomBoxGeo, home: Camera, views: PlacedView[], cam: Camera, aspect: number): PlacedView | undefined {
  const { eye, forward } = lensOf(cam, 16, 9);
  const t = toWall(box, eye)(forward);
  if (t === null) return undefined;
  const spot: Vec3 = [eye[0] + forward[0] * t, eye[1] + forward[1] * t, eye[2] + forward[2] * t];
  /* how far from the middle of the picture it is, 1 at its border */
  const off = (of: Camera, p: Vec3): number => {
    const lens = lensOf(of, aspect * 100, 100);
    const [x, y, z] = lens.toScreen(p);
    return z > 0 && dot(lens.forward, forward) > 0 ? Math.max(Math.abs(x / (aspect * 50) - 1), Math.abs(y / 50 - 1)) : Infinity;
  };
  if (off(home, spot) < 1) return undefined;
  const [best] = views.map((v) => ({ v, at: off(v.cam, fromRoom(box, v)(spot)) })).sort((a, b) => a.at - b.at);
  return best && best.at < 0.9 ? best.v : undefined;
}
