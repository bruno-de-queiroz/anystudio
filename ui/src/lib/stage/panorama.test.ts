import { describe, expect, it } from 'vitest';
import { cross, lensOf, sub, type Vec3 } from '../poses';
import { closedRoom, flatParts, type Picture } from './panorama';
import { roomSides } from './shape';
import type { Camera, PlacedView, ScenePlace } from './types';
import { horizonAt } from './pictures';
import { turnTo } from './camera';
import { ahead } from './backdrop';
import { boxSeen, cornered, cornersOf, emptySide, faceTo, fromAbove, fromRoom, insideOf, intoRoom, laidFlat, onPanorama, reachOf, resized, seesFloor, sharedPart, sizeOf, surfacesSeen, touched, toWall, wallsBefore, wallsNear, windowsIn } from './walls';

const HOME: Camera = { yaw: 0, pitch: 0, dist: 4, lens: 24, ty: 1.5 };
const box = { x: [-300, 300] as [number, number], z: [-400, 500] as [number, number], h: 300 };
const place = { id: 'room.png', url: '', shapeUrl: '', cam: HOME, geo: { w: 1, h: 1, p: [], box } } as ScenePlace;

const picture = (width: number, height: number, colour: (x: number, y: number) => number[]): Picture => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set([...colour(x, y), 255].slice(0, 4), (y * width + x) * 4);
  return { data, width, height };
};
const at = (d: ArrayLike<number>, W: number, x: number, y: number) => Array.from({ length: 3 }, (_, i) => d[(y * W + x) * 4 + i]!);

describe('the whole room around the eye of its picture', () => {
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
    expect(sizeOf(box, HOME)).toMatchObject({ shape: 'box', wide: 6, high: 3 });
    const { eye } = lensOf(HOME, 16, 9);
    const size = { ...sizeOf(box, HOME), wide: 8, deep: 12, high: 3 };
    const next = resized(box, HOME, size);
    expect(next).toMatchObject({ x: [-400, 400], z: [box.z[0], box.z[0] + 1200], h: 300, own: true });
    expect(sizeOf(next, HOME)).toMatchObject({ wide: 8, deep: 12, high: 3 });
    expect(boxSeen(next, HOME, [{ walls: [null, null, null, 620] }])).toBe(next);
    expect(resized(box, HOME, { ...size, deep: 1 }).z[1] / 100).toBeGreaterThan(eye[2]);
    const round = resized({ ...box, open: true }, HOME, { ...size, shape: 'ball', radius: 15 });
    expect(closedRoom({ box: round } as never)).toBe(true);
    expect(sizeOf(round, HOME)).toMatchObject({ shape: 'ball', radius: 15, wide: 6 });
    expect(resized(round, HOME, { ...sizeOf(round, HOME), shape: 'box' })).not.toHaveProperty('ball');
    expect(toWall(round, eye)([0, -1, 0])).toBeCloseTo(eye[1]);
    expect(toWall(round, [eye[0], 0, eye[2]])([0, 0, -2])).toBeCloseTo(7.5);
    expect(toWall(round, [eye[0], 0, eye[2]])([0, 1, 0])).toBeCloseTo(15);
  });

  it('knows whether a camera sees the floor', () => {
    expect(seesFloor(box, HOME, 16 / 9)).toBe(true);
    expect(seesFloor(box, { ...HOME, pitch: -40 }, 16 / 9)).toBe(false);
  });

  it('names the surfaces that a camera sees more than a sliver of', () => {
    expect(surfacesSeen(box, HOME, 16 / 9)).toEqual(expect.arrayContaining(['walls', 'floor']));
    expect(surfacesSeen(box, { ...HOME, pitch: -40 }, 16 / 9)).toEqual(['walls', 'mouldings', 'ceiling']);
    expect(surfacesSeen(box, { ...HOME, lens: 200, pitch: 0 }, 16 / 9)).toEqual(['walls']);
  });

  it('names the sky of an open place only when the horizon is in the picture', () => {
    const open = { ...box, ball: { x: 0, z: 0, r: 2000 } };
    expect(surfacesSeen(open, HOME, 16 / 9)).toEqual(['ground', 'sky']);
    expect(surfacesSeen(open, { ...HOME, pitch: 45 }, 16 / 9)).toEqual(['ground']);
    expect(surfacesSeen(open, { ...HOME, pitch: -40 }, 16 / 9)).toEqual(['sky']);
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

describe('a room with any number of walls', () => {
  const loop: [number, number][] = [[-300, -400], [300, -400], [300, -100], [0, -100], [0, 500], [-300, 500]];
  const ell = { ...box, own: true, loop };
  const middle: Vec3 = [-1.5, 1, -2.5];

  it('ends at its walls, not at its box, also when it is turned', () => {
    const to = toWall(ell, middle);
    expect([to([1, 0, 0]), to([-1, 0, 0]), to([0, 0, -1]), to([0, 0, 1]), to([0, -1, 0]), to([0, 1, 0])].map((v) => +v!.toFixed(5))).toEqual([4.5, 1.5, 1.5, 7.5, 1, 2]);
    expect(toWall(ell, [2, 1, -2])([0, 0, 1])).toBeCloseTo(1);
    expect(toWall(ell, [-1.5, 1, 3])([1, 0, 0])).toBeCloseTo(1.5);
    expect(toWall({ ...ell, a: 90 }, [-2.5, 1, 1.5])([-1, 0, 0])).toBeCloseTo(1.5);
    expect(toWall(ell, [2, 9, -2])([0, 1, 0])).toBeNull();
  });

  it('hides what stands behind one of its walls, and nothing in a box', () => {
    const eye: Vec3 = [-1.5, 1, 3];
    const round = (walls: Vec3[][]) => walls.map((wall) => wall.map((p) => p.map((v) => +v.toFixed(3) + 0)));
    expect(round(wallsBefore(ell, eye, [[2, 1, -3]]))).toEqual([[[0, 0, -1], [0, 0, 5], [0, 3, 5], [0, 3, -1]]]);
    expect(wallsBefore(ell, eye, [[-2, 1, -3]])).toEqual([]);
    expect(wallsBefore({ ...ell, a: 90 }, [-3, 1, -1.5], [[3, 1, 2]])).toHaveLength(1);
    expect(wallsBefore(box, eye, [[2, 1, -3]])).toEqual([]);
  });

  it('shows of a wall only what is before the camera', () => {
    const wall: Vec3[] = [[0, 0, -1], [0, 0, 1], [0, 2, 1], [0, 2, -1]];
    expect(ahead(wall, ([, , z]) => z).map((p) => p.map((v) => +v.toFixed(3)))).toEqual([[0, 0, 0.1], [0, 0, 1], [0, 2, 1], [0, 2, 0.1]]);
    expect(ahead(wall, () => -1)).toEqual([]);
  });

  it('keeps a camera in the room, away from every wall and out of the part that is not there', () => {
    expect(wallsNear(ell, 2, -2)[0]!.far).toBeCloseTo(1);
    expect(wallsNear(ell, 2, 3)[0]!.far).toBeCloseTo(-2);
    expect(insideOf(ell, -1.5, 0, 0.3)).toEqual([-1.5, 0]);
    for (const [px, pz] of [[2, 3], [2.95, -3.95], [0.1, -0.9], [-9, 9], [9, -2]] as [number, number][]) {
      const [x, z] = insideOf(ell, px, pz, 0.3);
      expect(wallsNear(ell, x, z)[0]!.far).toBeGreaterThan(0.29);
    }
  });

  it('lies cut open as one strip of walls, with the floor and the ceiling in the shape of the room', () => {
    const { sides, whole } = laidFlat(ell);
    expect(whole).toEqual([30, 21]);
    expect(Object.values(sides).map(({ at, size }) => [...at, ...size])).toEqual([[0, 9, 9, 3], [9, 9, 6, 3], [15, 9, 3, 3], [18, 9, 3, 3], [21, 9, 6, 3], [27, 9, 3, 3], [9, 12, 6, 9], [9, 0, 6, 9]]);
    const wallAt = (yaw: number) => onPanorama({ cam: HOME, geo: { ...place.geo, box: ell } }, { ...turnTo(HOME, yaw, 0), tx: -1.5, tz: -2.5, dist: 0.01 });
    expect(wallAt(0)[0]! * 30).toBeCloseTo(10.5, 1);
    expect(wallAt(0)[1]! * 21).toBeGreaterThan(9);
  });

  it.each([[loop], [[[-300, -400], [100, -400], [300, -200], [300, 500], [-300, 500]]]] as [number, number][][][])('has every side turned to the inside, and as much floor as ceiling', (corners) => {
    const { P, uv, index } = roomSides({ ...ell, loop: corners });
    expect(uv!.every(([u, v]) => u >= 0 && u <= 1 && v >= 0 && v <= 1)).toBe(true);
    const size = { floor: 0, ceiling: 0 };
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = index.slice(i, i + 3).map((k) => P[k]!) as [Vec3, Vec3, Vec3];
      const out = cross(sub(b, a), sub(c, a));
      if (Math.abs(out[1]) > 1e-6) size[a[1] === 0 ? 'floor' : 'ceiling'] += out[1] / 2;
      else {
        const [x, z] = [0, 2].map((k) => (a[k]! + b[k]! + c[k]!) / 3 + (out[k]! / Math.hypot(...out)) * 0.1) as [number, number];
        expect(wallsNear({ ...ell, loop: corners }, x, z)[0]!.far).toBeGreaterThan(0);
      }
    }
    const area = Math.abs(corners.reduce((sum, [x, z], i) => sum + x * corners[(i + 1) % corners.length]![1] - corners[(i + 1) % corners.length]![0] * z, 0)) / 2e4;
    expect(size.floor).toBeCloseTo(area);
    expect(size.ceiling).toBeCloseTo(-area);
  });

  it('finds the glass of a window behind any of its walls', () => {
    const cam = { ...HOME, tx: -1.5, tz: 0, dist: 0.01 };
    const { eye } = lensOf(cam, 16, 9);
    const P = Array.from({ length: 12 * 8 }, (_, i): Vec3 => {
      const [c, r] = [i % 12, Math.floor(i / 12)];
      return [eye[0] + (c - 5.5) * 0.1, eye[1] + (3.5 - r) * 0.1, -4 - (c > 4 && c < 8 && r > 2 && r < 5 ? 0.3 : 0)];
    });
    expect(windowsIn(ell, { cam, walls: [null, null, null, null] }, { w: 12, h: 8, P }).flatMap((p, i) => (p ? [i] : []))).toEqual([41, 42, 43, 53, 54, 55]);
  });

  it('is a box until its corners are found, and keeps its size', () => {
    const next = cornered(box, HOME, []);
    expect(next).toMatchObject({ loop: [], own: true, x: box.x });
    expect(sizeOf(next, HOME)).toMatchObject({ shape: 'box', wide: 6, high: 3 });
    expect(laidFlat(next)).toEqual(laidFlat(box));
    expect(resized(next, HOME, sizeOf(next, HOME))).not.toHaveProperty('loop');
  });

  it('keeps the corners that somebody set, also when it gets another size', () => {
    expect(cornersOf(box)).toEqual([[-300, -400], [300, -400], [300, 500], [-300, 500]]);
    const set = cornered(box, HOME, [[-300, -400], [200, -400], [200, 100], [100, 100], [100, 500], [-300, 500]]);
    expect(set).toMatchObject({ own: true, x: [-300, 200], z: [-400, 500] });
    const wider = resized(set, HOME, { ...sizeOf(set, HOME), wide: 10 });
    expect(wider.x[1] - wider.x[0]).toBe(1000);
    expect(wider.loop!.map(([x]) => x - wider.x[0])).toEqual([0, 1000, 1000, 800, 800, 0]);
    expect(resized(set, HOME, { ...sizeOf(set, HOME), shape: 'ball' })).not.toHaveProperty('loop');
    expect(cornered(set, HOME, []).loop).toEqual([]);
  });

  it('is a plain box again when it has four straight walls, with its camera inside', () => {
    const { x, z } = box;
    const plain = cornered(ell, HOME, cornersOf({ ...box, z: [z[0], 200] }));
    expect(plain).toMatchObject({ x, z: [z[0], 430], own: true });
    expect(plain).not.toHaveProperty('loop');
    expect(cornered(box, HOME, [[x[0], z[0]], [x[1], z[0]], [x[1] - 50, z[1]], [x[0], z[1]]]).loop).toHaveLength(4);
  });

  it('shows on its plan where a camera stands and looks', () => {
    const { x, z, way } = fromAbove(box, HOME);
    expect([x, z, way].map((v) => Math.round(v) || 0)).toEqual([0, 400, 0]);
    expect(Math.round(fromAbove({ ...box, a: 0 }, { ...HOME, yaw: 90 }).way)).toBe(-90);
  });

  it('takes its piece of floor where there is most of it', () => {
    const { sides, whole } = laidFlat(ell);
    const { at: [fx, fy] } = sides.floor;
    const open = picture(600, 420, (x, y) => {
      const [u, v] = [(x / 600) * whole[0] - fx, (y / 420) * whole[1] - fy];
      return v < 0 || u < 0 || u > 6 ? [90, 90, 90] : u < 3 || v < 3 ? [0, 0, 200] : [38, 38, 38];
    });
    const { floor } = flatParts({ ...place, geo: { ...place.geo, box: ell } }, open, HOME);
    for (const [x, y] of [[2, 2], [floor.width - 3, 2], [2, floor.height - 3], [floor.width - 3, floor.height - 3]] as const) expect(at(floor.data, floor.width, x, y)).toEqual([0, 0, 200]);
  });
});

describe('onPanorama', () => {
  const looks = (degrees: number) => turnTo(HOME, HOME.yaw + degrees, 0);

  it('goes around an open place from the way its photo looks, which is the middle', () => {
    const open = { cam: HOME, geo: { ...place.geo, box: resized(box, HOME, { ...sizeOf(box, HOME), shape: 'ball', radius: 20 }) } };
    expect(onPanorama(open, HOME)[0]).toBeCloseTo(0.5);
    expect(onPanorama(open, looks(-90))[0]).toBeCloseTo(0.75);
    expect(onPanorama(open, looks(90))[0]).toBeCloseTo(0.25);
    expect(Math.abs(onPanorama(open, looks(180))[0] - 0.5)).toBeCloseTo(0.5);
  });

  it('is on the wall of the open box that the camera looks at', () => {
    const { sides, whole } = laidFlat(box);
    const names = [0, -90, 180, 90].map((degrees) => {
      const [x, y] = onPanorama(place, looks(degrees)).map((v, i) => v * whole[i]!) as [number, number];
      return Object.entries(sides).find(([, { at, size }]) => x > at[0] && x < at[0] + size[0] && y > at[1] && y < at[1] + size[1])?.[0];
    });
    expect(names).toEqual(['far', 'right', 'near', 'left']);
  });
});

describe('a new view', () => {
  const round = { ...box, ball: { x: 0, z: 0, r: 1500 } };
  const looks = (...yaws: number[]) => yaws.map((yaw) => ({ ...HOME, yaw }));

  it('begins behind the photo, then on the widest side that is left', () => {
    expect(emptySide(round, HOME, [])).toEqual(turnTo(HOME, HOME.yaw + 180, HOME.pitch));
    expect(emptySide(round, HOME, looks(HOME.yaw + 180)).yaw).toBeCloseTo((HOME.yaw + 90) % 360);
    expect(emptySide(round, HOME, looks(HOME.yaw + 180, HOME.yaw + 90)).yaw).toBeCloseTo((HOME.yaw + 270) % 360);
  });

  it('steps back from a wall that it is turned to, and stays in the room', () => {
    const ahead = (cam: Camera, way: number) => {
      const { eye, forward } = lensOf(cam, 16, 9);
      return toWall(box, eye)([forward[0] * way, 0, forward[2] * way])!;
    };
    const near = faceTo(box, faceTo(box, HOME, HOME.yaw, 0), HOME.yaw + 180, 0);
    expect(ahead(near, 1)).toBeGreaterThan(2.9);
    expect(ahead(near, -1)).toBeGreaterThan(0.29);
  });
});

describe('horizonAt', () => {
  it('is in the middle of a level picture, and higher when the camera looks down', () => {
    expect(horizonAt({ ...HOME, pitch: 0 }, 16 / 9)).toBeCloseTo(0.5);
    expect(horizonAt({ ...HOME, pitch: 3.8, lens: 18 }, 1.75)).toBeCloseTo(0.4557, 3);
  });
});
