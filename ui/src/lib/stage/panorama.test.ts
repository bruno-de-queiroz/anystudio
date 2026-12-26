import { describe, expect, it } from 'vitest';
import { cross, lensOf, sub, type Vec3 } from '../poses';
import { clearedWalls, closedRoom, depthAround, evenFloor, fillHoles, isHole, laidIn, lookFromHome, onGreen, PANORAMA, sameSpot, staysGreen, type Picture } from './panorama';
import { roomSides } from './shape';
import type { Camera, PlacedView, ScenePlace } from './types';
import { boxSeen, fromGuess, fromRoom, intoRoom, reachOf, resized, sharedPart, sizeOf, throughWindow, touched, toWall, viewAhead } from './walls';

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
    const window = d.slice();
    for (let y = 0; y < H; y++) for (let x = 0; x < W / 8; x++) window.set([250, 240, 160], (y * W + x) * 4);
    for (let y = 0; y < H; y++) for (let x = W / 8 - 60; x < W / 8; x++) if (post(at(d, W, x, y))) window.set([0, 0, 250], (y * W + x) * 4);
    const behind = seen([1, 1.5, 4.5], clearedWalls(place, { ...picture(W, H, () => []), data: window }, [from]));
    expect(behind[0]! - behind[2]!).toBeLessThan(90);
  });

  it('leaves the frame of a window on a wall that the photo sees at a slant', () => {
    const { width: W, height: H } = PANORAMA;
    const [w, h] = [160, 90];
    const lens = lensOf(HOME, w, h);
    const far = toWall(box, lens.eye);
    const frame = (before: number) =>
      Array.from({ length: w * h }, (_, i): Vec3 => {
        const [a, b] = [((i % w) + 0.5 - w / 2) / lens.scale, (h / 2 - Math.floor(i / w) - 0.5) / lens.scale];
        const d = lens.forward.map((f, k) => f + a * lens.right[k]! + b * lens.up[k]!) as Vec3;
        const p = lens.eye.map((e, k) => e + d[k]! * far(d)!) as Vec3;
        return p[0] < -2.99 && p[1] > 0.5 && p[1] < 2 ? [-3 + before, p[1], p[2]] : p;
      });
    const around = picture(W, H, (_, y) => (Math.abs(y - H / 2) < 8 ? [200, 150, 90] : [90, 90, 90]));
    const changed = (before: number) => {
      const cleared = clearedWalls(place, around, [{ cam: HOME, walls: [null, null, null, null], shape: { w, h, P: frame(before) } }]);
      return cleared.some((v, i) => v !== around.data[i]);
    };
    expect([changed(0.15), changed(0.5)]).toEqual([false, true]);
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
    const outside = throughWindow(seen, view);
    expect(outside([0, eye[1], 20])).toEqual(window);
    expect([outside([0, eye[1], 6.8]), outside([0, 1, 3])]).toEqual([null, null]);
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

  it('makes a room larger or smaller around its photo, and round', () => {
    expect(sizeOf(box, HOME)).toMatchObject({ round: false, wide: 6, high: 3 });
    const { eye } = lensOf(HOME, 16, 9);
    const size = { ...sizeOf(box, HOME), wide: 8, deep: 12, high: 3 };
    const next = resized(box, HOME, size);
    expect(next).toMatchObject({ x: [-400, 400], z: [box.z[0], box.z[0] + 1200], h: 300, own: true });
    expect(sizeOf(next, HOME)).toMatchObject({ wide: 8, deep: 12, high: 3 });
    expect(boxSeen(next, HOME, [{ walls: [null, null, null, 620] }])).toBe(next);
    expect(resized(box, HOME, { ...size, deep: 1 }).z[1] / 100).toBeGreaterThan(eye[2]);
    const round = resized({ ...box, open: true }, HOME, { ...size, round: true, radius: 15 });
    expect(closedRoom({ box: round } as never)).toBe(true);
    expect(sizeOf(round, HOME)).toMatchObject({ round: true, radius: 15, wide: 6 });
    expect(resized(round, HOME, { ...sizeOf(round, HOME), round: false })).not.toHaveProperty('ball');
    expect(toWall(round, eye)([0, -1, 0])).toBeCloseTo(eye[1]);
    expect(toWall(round, [eye[0], 0, eye[2]])([0, 0, -2])).toBeCloseTo(7.5);
    expect(toWall(round, [eye[0], 0, eye[2]])([0, 1, 0])).toBeCloseTo(15);
  });

  it('shows how far everything is all around, near is white', () => {
    const { width: W, height: H } = PANORAMA;
    const d = depthAround(place);
    const { eye } = lensOf(HOME, 16, 9);
    const far = toWall(box, eye);
    const [ahead, down] = [far([0, 0, -1])!, far([0, -1, 0])!];
    const [a, b] = [at(d, W, W / 2, H / 2)[0]!, at(d, W, W / 2, H - 1)[0]!];
    expect(d.reduce((most, v, i) => (i % 4 === 3 ? most : Math.max(most, v)), 0)).toBe(255);
    expect(Math.sign(b - a)).toBe(Math.sign(ahead - down));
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
    expect(sharedPart(box, HOME, null, HOME, 16 / 9).map((v) => +v.toFixed(2))).toEqual([0, 1]);
    const [left, right] = sharedPart(box, HOME, null, { ...HOME, yaw: 40 }, 16 / 9);
    expect(right - left).toBeLessThan(0.8);
    expect([left < 0.01, right > 0.99]).toContain(true);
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

  it.each([[{ ...box, a: 30 }, 12], [{ ...box, ball: { x: 0, z: 0, r: 500 } }, 2 * 64 * 16 + 64]] as const)('turns all sides of the room to the inside', (room, count) => {
    const { P, index } = roomSides(room as never);
    const dots = [];
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = index.slice(i, i + 3).map((k) => P[k]!) as [Vec3, Vec3, Vec3];
      const inside = sub([0, 1.5, 0], a);
      dots.push(cross(sub(b, a), sub(c, a)).reduce((n, v, k) => n + v * inside[k]!, 0));
    }
    expect(dots).toHaveLength(count);
    expect(dots.every((d) => d > -1e-9)).toBe(true);
  });
});
