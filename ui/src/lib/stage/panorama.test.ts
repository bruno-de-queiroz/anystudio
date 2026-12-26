import { describe, expect, it } from 'vitest';
import { cross, lensOf, sub, type Vec3 } from '../poses';
import { clearedWalls, evenFloor, fillHoles, isHole, laidIn, lookFromHome, onGreen, PANORAMA, sameSpot, staysGreen, type Picture } from './panorama';
import { roomSides } from './shape';
import type { Camera, PlacedView, ScenePlace } from './types';
import { boxSeen, fromGuess, fromRoom, intoRoom, reachOf, touched, toWall, viewAhead, wallsIn } from './walls';

const HOLE = [0x78, 0x79, 0x7d, 255];
const HOME: Camera = { yaw: 0, pitch: 0, dist: 4, lens: 24, ty: 1.5 };
const box = { x: [-300, 300] as [number, number], z: [-400, 500] as [number, number], h: 300 };
const place = { id: 'room.png', url: '', shapeUrl: '', cam: HOME, geo: { w: 1, h: 1, p: [], box } } as ScenePlace;

const picture = (width: number, height: number, colour: (x: number, y: number) => number[]): Picture => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set([...colour(x, y), 255].slice(0, 4), (y * width + x) * 4);
  return { data, width, height };
};
const at = (d: ArrayLike<number>, W: number, x: number, y: number) => Array.from({ length: 3 }, (_, i) => d[(y * W + x) * 4 + i]!);
const red = picture(160, 90, () => [200, 0, 0]);
/* blue ahead, white behind */
const all = picture(360, 180, (x) => (x > 90 && x < 270 ? [0, 0, 200] : [250, 250, 250]));

describe('the whole room around the eye of its picture', () => {
  it('puts the picture in the middle, as wide as its lens, on green', () => {
    const { width: W, height: H } = PANORAMA;
    const { picture: d, missing } = onGreen(place, red);
    expect(at(d, W, W / 2, H / 2)).toEqual([200, 0, 0]);
    expect(at(d, W, 5, H / 2)).toEqual([0, 255, 0]);
    const free = [5, W * 0.41, W / 2].map((x) => at(missing, W, Math.round(x), H / 2)[0]!);
    expect(free[0]).toBe(255);
    expect(free[1]).toBeLessThan(255);
    expect(free[2]).toBeLessThan(free[1]!);
    let wide = 0;
    for (let x = 0; x < W; x++) if (at(d, W, x, H / 2)[0] === 200) wide++;
    expect((wide / W) * 360).toBeCloseTo((2 * Math.atan(18 / 24) * 180) / Math.PI, -0.5);
  });

  it('knows a panorama in which the model left some of the green', () => {
    expect(staysGreen(picture(100, 50, (x) => (x < 5 ? [4, 240, 10] : [120, 140, 90])))).toBe(true);
    expect(staysGreen(picture(100, 50, () => [90, 150, 80]))).toBe(false);
  });

  it('lays a view on the wall it shows, in the light of the room, and holds the rest', () => {
    const { width: W, height: H } = PANORAMA;
    const dark = picture(W, H, () => [40, 40, 20]);
    const striped = picture(160, 90, (x) => (x % 2 ? [240, 240, 240] : [160, 160, 160]));
    const behind: Camera = { ...HOME, yaw: 180, lens: 50 };
    const { picture: d, missing } = laidIn(place, red, dark, [{ cam: behind, walls: [null, null, null, null], photo: striped }]);
    expect(at(d, W, W / 2, H / 2)).toEqual([40, 40, 20]);
    expect(at(d, W, Math.round(W * 0.35), H / 2)).toEqual([40, 40, 20]);
    const wall = Array.from({ length: 60 }, (_, x) => at(d, W, x, H / 2));
    const mean = [0, 1, 2].map((c) => wall.reduce((sum, p) => sum + p[c]!, 0) / wall.length);
    expect(mean[0]).toBeCloseTo(40, -1);
    expect(mean[2]).toBeCloseTo(20, -1);
    expect(new Set(wall.map((p) => p[0])).size).toBeGreaterThan(3);
    const free = [W / 2, 5].map((x) => at(missing, W, x, H / 2)[0]!);
    expect(free[0]).toBe(178);
    expect(free[1]).toBeLessThan(free[0]!);
  });

  it('sets what stands before a wall into the panorama where it stands', () => {
    const { width: W, height: H } = PANORAMA;
    const cam: Camera = { ...HOME, yaw: 180, lens: 50 };
    const [w, h] = [160, 90];
    const lens = lensOf(cam, w, h);
    const far = toWall(box, lens.eye);
    const isPost = (p: Vec3) => Math.abs(p[0] - 1) < 0.2;
    const P = Array.from({ length: w * h }, (_, i): Vec3 => {
      const [a, b] = [((i % w) + 0.5 - w / 2) / lens.scale, (h / 2 - Math.floor(i / w) - 0.5) / lens.scale];
      const d = lens.forward.map((f, k) => f + a * lens.right[k]! + b * lens.up[k]!) as Vec3;
      const to = (t: number) => lens.eye.map((e, k) => e + d[k]! * t) as Vec3;
      const near = to((4.5 - lens.eye[2]) / d[2]);
      return isPost(near) ? near : to(far(d)!);
    });
    const made = picture(w, h, (x, y) => (isPost(P[y * w + x]!) ? [0, 0, 250] : [90, 90, 90]));
    const from = { cam, walls: [null, null, null, null], photo: made, shape: { w, h, P } };
    const { picture: d } = laidIn(place, red, picture(W, H, () => [90, 90, 90]), [from]);
    /* the middle of the panorama looks to -z */
    const seen = ([x, , z]: Vec3, of = d) => at(of, W, Math.round((Math.atan2(x, 4 - z) / (2 * Math.PI) + 0.5) * W), H / 2);
    const post = (c: number[]) => c[2]! > 2 * c[0]!;
    expect(post(seen([1, 1.5, 4.5]))).toBe(true);
    expect(post(seen([0.9, 1.5, 5]))).toBe(false);
    const cleared = clearedWalls(place, { ...picture(W, H, () => []), data: new Uint8ClampedArray(d) }, [from]);
    expect(seen([1, 1.5, 4.5], cleared).every((v) => Math.abs(v - 90) < 20)).toBe(true);
  });

  it('puts the corners of a view on the corners of the room, and the wall behind the photo where the view saw it', () => {
    const cam: Camera = { ...HOME, yaw: 180, dist: 1 };
    const { eye } = lensOf(cam, 16, 9);
    const view: PlacedView = { url: 'beds.png', shapeUrl: '', cam, walls: [-270, 240, null, 620] };
    const seen = boxSeen(box, HOME, [{ walls: [null, null, null, null] }, view]);
    expect(seen).toEqual({ ...box, z: [-400, 620] });
    const close = (p: Vec3, q: Vec3) => p.forEach((v, i) => expect(v).toBeCloseTo(q[i]!, 5));
    close(intoRoom(seen, view)([-2.7, 0, 6.2]), [-3, 0, 6.2]);
    close(intoRoom(seen, view)([2.4, 1, 6.2]), [3, 1, 6.2]);
    close(fromRoom(seen, view)([3, 1, 6.2]), [2.4, 1, 6.2]);
    const window = intoRoom(seen, view)([0, eye[1], 20]);
    close(window, [0, eye[1], 6.2]);
    close(intoRoom(seen, { cam, walls: [-100, null, null, null] })([-1, 1, 3]), [-1, 1, 3]);
    const ahead = (from: Partial<Camera>) => viewAhead(seen, HOME, [view], { ...HOME, dist: 1, ...from }, 16 / 9);
    expect(ahead({ yaw: 180, tz: 1 })).toBe(view);
    expect(ahead({})).toBeUndefined();
    expect(ahead({ yaw: 90 })).toBeUndefined();
  });

  it('puts the first guess of the walls on the walls that were seen', () => {
    const guess = fromGuess({ ...box, z: [-400, 700] }, { ...box, z: [-400, 600] }, HOME);
    expect(guess([3, 0, 7])).toEqual([expect.closeTo(3), expect.closeTo(0), expect.closeTo(6)]);
    expect(guess([3, 0, 2])).toEqual([expect.closeTo(3), expect.closeTo(0), expect.closeTo(2)]);
  });

  it('puts the painted walls on the walls of the room, and goes on from the photo', () => {
    const { width: W, height: H } = PANORAMA;
    const painted = wallsIn(box, HOME, [
      { cam: { ...HOME, yaw: 90 }, walls: [-360, null, 100, 480] },
      { cam: { ...HOME, yaw: 270 }, walls: [null, 300, null, 520] },
      { cam: { ...HOME, yaw: 180, pitch: 50 }, walls: [-340, null, null, 500] },
    ]);
    expect(painted).toEqual([-360, 300, null, 500]);
    const { eye } = lensOf(HOME, 16, 9);
    /* red where the painted wall to the left is, up to its corner with the wall behind */
    const corner = (x: number) => W / 2 + (Math.atan2(x, -(5 - eye[2])) / Math.PI) * (W / 2);
    const bare = picture(W, H, (x) => (x < W / 2 && x > corner(-3.6) ? [250, 0, 0] : [0, 250, 0]));
    const { picture: d } = laidIn({ ...place, painted }, picture(160, 90, () => [0, 0, 250]), bare, []);
    const found = Array.from({ length: W / 2 }, (_, x) => x).find((x) => at(d, W, x, H / 2)[0]! > 125)!;
    expect(Math.abs(found - corner(-3))).toBeLessThan(3);
  });

  it('finds the wall in front of a camera, also in a room that is turned', () => {
    expect(toWall(box, [0, 1, 4])([0, 0, -1])).toBeCloseTo(8);
    expect(toWall(box, [0, 1, 0])([0, 0.5, 0])).toBeCloseTo(4);
    expect(toWall({ ...box, a: 90 }, [0, 1, 0])([0, 0, 1])).toBeCloseTo(3);
    expect(toWall(box, [0, 1, 9])([0, 0, 1])).toBeNull();
  });

  it('fills what the picture never saw, and leaves what a thing in it hides', () => {
    const W = 64;
    const view = picture(W, 36, () => HOLE);
    fillHoles(place, red, all, { ...HOME, yaw: 180 }, view);
    expect(at(view.data, W, 32, 18)).toEqual([250, 250, 250]);
    const back = picture(W, 36, () => HOLE);
    fillHoles(place, red, all, { ...HOME, yaw: 180, pitch: 15 }, back);
    expect(at(back.data, W, 32, 35)).toEqual([200, 0, 0]);
    const ahead = picture(W, 36, (x) => (x < 32 ? HOLE : [1, 2, 3]));
    fillHoles(place, red, all, HOME, ahead);
    expect(isHole(ahead.data, (18 * W + 20) * 4)).toBe(true);
    expect(at(ahead.data, W, 50, 18)).toEqual([1, 2, 3]);
    const strip = picture(W, 36, (x) => (x < 6 ? HOLE : [1, 2, 3]));
    fillHoles(place, red, all, { ...HOME, yaw: 180 }, strip);
    expect(isHole(strip.data, (18 * W + 3) * 4)).toBe(true);
  });

  it('looks from the eye of the picture at the same spot, with the sharper picture where there is one', () => {
    const cam: Camera = { yaw: 90, pitch: 0, dist: 1, lens: 35, ty: 1.5, tz: -1 };
    const away = lensOf(cam, 16, 9);
    const { eye, forward, lens } = sameSpot(place, cam);
    const wall: Vec3 = [-3, 1.5, away.eye[2]];
    const far = Math.hypot(...wall.map((v, i) => v - eye[i]!));
    forward.forEach((v, i) => expect(v).toBeCloseTo((wall[i]! - eye[i]!) / far));
    expect(lens).toBeCloseTo((35 * far) / 4);
    expect(at(lookFromHome(place, red, all, HOME, 32, 18), 32, 16, 9)).toEqual([200, 0, 0]);
    expect(at(lookFromHome(place, red, all, { ...HOME, yaw: 180 }, 32, 18), 32, 16, 9)).toEqual([250, 250, 250]);
  });

  it('knows which pictures show what a camera sees, and how far the room is', () => {
    const back = { cam: { ...HOME, yaw: 180 }, walls: box } as unknown as PlacedView;
    expect(touched(box, HOME, [back], { ...HOME, yaw: 10 }, 16 / 9)).toEqual([null]);
    expect(touched(box, HOME, [back], { ...HOME, yaw: 190 }, 16 / 9)).toEqual([back]);
    const [near, far] = reachOf(box, HOME, 16 / 9);
    expect(near).toBeGreaterThanOrEqual(0.5);
    expect(near).toBeLessThan(far);
    expect(far).toBeLessThan(Math.hypot(6, 9, 3));
  });

  it('evens the floor, but not what stands on it or hangs on a wall', () => {
    const [W, H] = [48, 27];
    const lens = lensOf(HOME, W, H);
    const [near, far] = reachOf(box, HOME, W / H);
    const away = toWall(box, lens.eye);
    const t = (x: number, y: number) => away(lens.forward.map((v, i) => v + (lens.right[i]! * (x + 0.5 - W / 2) + lens.up[i]! * (H / 2 - y - 0.5)) / lens.scale) as Vec3)!;
    const depth = picture(W, H, (x, y) => Array(3).fill(((far - (x < 8 ? 1 : t(x, y))) / (far - near)) * 255));
    const stripes = picture(W, H, (x) => (x % 2 ? [200, 200, 200] : [0, 0, 0]));
    const d = evenFloor(stripes, depth, box, HOME);
    const apart = (x: number, y: number) => Math.abs(at(d, W, x, y)[0]! - at(d, W, x + 1, y)[0]!);
    expect(apart(24, H - 1)).toBeLessThan(60);
    expect(apart(24, H / 2 - 0.5)).toBe(200);
    expect(apart(2, H - 1)).toBe(200);
  });

  it('turns all sides of the room to the inside', () => {
    const { P, index } = roomSides({ ...box, a: 30 });
    const dots = [];
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = index.slice(i, i + 3).map((k) => P[k]!) as [Vec3, Vec3, Vec3];
      const inside = sub([0, 1.5, 0], a);
      dots.push(cross(sub(b, a), sub(c, a)).reduce((n, v, k) => n + v * inside[k]!, 0));
    }
    expect(dots).toHaveLength(12);
    expect(dots.every((d) => d > 0)).toBe(true);
  });
});
