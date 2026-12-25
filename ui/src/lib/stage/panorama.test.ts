import { describe, expect, it } from 'vitest';
import { cross, lensOf, sub, type Vec3 } from '../poses';
import { fillHoles, isHole, laidIn, lookFromHome, onGreen, PANORAMA, sameSpot, toWall, type Picture } from './panorama';
import { roomSides } from './shape';
import type { Camera, ScenePlace } from './types';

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

  it('lays a view on the wall it shows, in the light of the room, and holds the rest', () => {
    const { width: W, height: H } = PANORAMA;
    const dark = picture(W, H, () => [40, 40, 20]);
    const striped = picture(160, 90, (x) => (x % 2 ? [240, 240, 240] : [160, 160, 160]));
    const behind: Camera = { ...HOME, yaw: 180, lens: 50 };
    const { picture: d, missing } = laidIn(place, red, dark, [{ cam: behind, photo: striped }]);
    expect(at(d, W, W / 2, H / 2)).toEqual([200, 0, 0]);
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
