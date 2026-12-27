import { describe, expect, it } from 'vitest';
import { cross, lensOf, sub, type Vec3 } from '../poses';
import { closedRoom, depthAround, flatParts, laidIn, onGreen, PANORAMA, staysGreen, type Picture } from './panorama';
import { roomSides } from './shape';
import type { Camera, PlacedView, ScenePlace } from './types';
import { boxSeen, fromRoom, intoRoom, laidFlat, reachOf, resized, seesFloor, sharedPart, sizeOf, touched, toWall, viewAhead, windowsIn } from './walls';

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
    expect(windowsIn(seen, view, { w: 3, h: 1, P: [[0, eye[1], 20], [0, eye[1], 6.8], [0, 1, 3]] })).toEqual([window, null, null]);
    close(intoRoom(seen, { cam, walls: [-100, null, null, null] })([-1, 1, 3]), [-1, 1, 3]);
    const ahead = (from: Partial<Camera>) => viewAhead(seen, HOME, [view], { ...HOME, dist: 1, ...from }, 16 / 9);
    expect(ahead({ yaw: 180, tz: 1 })).toBe(view);
    expect(ahead({})).toBeUndefined();
    expect(ahead({ yaw: 90 })).toBeUndefined();
  });

  it('finds a window whose glass was measured a hand behind its wall, but not a wall that is off as a whole or a wrong measure at the edge', () => {
    const { eye } = lensOf(HOME, 16, 9);
    const [w, h] = [12, 8];
    const wall = box.z[0] / 100 - 0.3;
    const at = (z: number) =>
      Array.from({ length: w * h }, (_, i): Vec3 => {
        const [c, r] = [i % w, Math.floor(i / w)];
        const back = z - (c > 4 && c < 8 && r > 2 && r < 5 ? 0.3 : 0) - (c > 10 ? 0.4 : 0);
        return [eye[0] + (c - 5.5) * 0.1, eye[1] + (3.5 - r) * 0.1, back];
      });
    const found = windowsIn(box, { cam: HOME, walls: [null, null, null, null] }, { w, h, P: at(wall) });
    expect(found.flatMap((p, i) => (p ? [i] : []))).toEqual([41, 42, 43, 53, 54, 55]);
    expect(found[41]![2]).toBeCloseTo(box.z[0] / 100);
    const glass = (bar: number) =>
      windowsIn(box, { cam: HOME, walls: [null, null, null, null] }, { w: 13, h: 9, P: Array.from({ length: 13 * 9 }, (_, i): Vec3 => {
        const [c, r] = [i % 13, Math.floor(i / 13)];
        const open = c > 2 && c < 10 && r > 1 && r < 7 && !(c === 6 && r > 6 - bar);
        return [eye[0] + (c - 6) * 0.1, eye[1] + (4 - r) * 0.1, box.z[0] / 100 - (open ? 0.3 : 0)];
      }) }).filter(Boolean).length;
    expect([glass(0), glass(2), glass(5)]).toEqual([35, 35, 30]);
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

  it('knows whether a camera sees the floor', () => {
    expect(seesFloor(box, HOME, 16 / 9)).toBe(true);
    expect(seesFloor(box, { ...HOME, pitch: -40 }, 16 / 9)).toBe(false);
  });

  it('finds the wall in front of a camera, also in a room that is turned', () => {
    expect(toWall(box, [0, 1, 4])([0, 0, -1])).toBeCloseTo(8);
    expect(toWall(box, [0, 1, 0])([0, 0.5, 0])).toBeCloseTo(4);
    expect(toWall({ ...box, a: 90 }, [0, 1, 0])([0, 0, 1])).toBeCloseTo(3);
    expect(toWall(box, [0, 1, 9])([0, 0, 1])).toBeNull();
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

  it('cuts the barest piece of wall and the floor around the camera out of the open box', () => {
    const { sides, whole } = laidFlat(box);
    const colours = { left: [90, 0, 0], right: [90, 90, 0], far: [0, 90, 0], near: [0, 90, 90], floor: [0, 0, 90], ceiling: [250, 250, 250] };
    const inSide = (x: number, y: number) => Object.entries(sides).find(([, { at, size }]) => x >= at[0] && x < at[0] + size[0] && y >= at[1] && y < at[1] + size[1]);
    const open = picture(600, Math.round((600 * whole[1]) / whole[0]), (x, y) => {
      const [u, v] = [((x + 0.5) * whole[0]) / 600, ((y + 0.5) * whole[0]) / 600];
      const [name, side] = inSide(u, v) ?? [];
      if (name && name !== 'floor' && name !== 'near' && Math.floor(u * 4) % 2) return [250, 0, 250];
      return name ? [...colours[name as keyof typeof colours].slice(0, 2), name === 'floor' ? 90 + Math.round(((v - side!.at[1]) / side!.size[1]) * 100) : colours[name as keyof typeof colours][2]!] : [38, 38, 38];
    });
    const { wall, floor } = flatParts(place, open, HOME);
    expect(at(wall.data, wall.width, wall.width / 2, wall.height / 2)).toEqual(colours.near);
    const row = (y: number) => at(floor.data, floor.width, floor.width / 2, y)[2]!;
    expect(row(2)).toBeLessThan(row(floor.height - 3));
    const turned = flatParts(place, open, { ...HOME, yaw: 180 }).floor;
    expect(at(turned.data, turned.width, turned.width / 2, 2)[2]).toBeGreaterThan(row(2));
  });
});
