import { describe, expect, it } from 'vitest';
import { lensOf, type Vec3 } from '../poses';
import { closedGaps, filled, lensAt, outlines, sidesTo, surfaceOf, type SolidSide } from './solid';

const corner = (row: number, x: number): SolidSide => ({ row, eye: [x, 0.4, 0.7] });
const [right, left, front, back]: SolidSide[] = [corner(0, 0.6), corner(1, -0.6), { row: 2, eye: [0, 0, 1], straight: true }, { row: 3, eye: [0, 0, -1], straight: true }] as const;
const rows = (sides: SolidSide[]) => sides.map((s) => s.row);

describe('the shape of a prop', () => {
  it('is seen from its nearest corner, and the other one fills the gaps', () => {
    const all = [right!, left!, front!, back!];
    expect(rows(sidesTo(all, [2, 1, 2]))).toEqual([0, 1]);
    expect(rows(sidesTo(all, [-2, 1, 2]))).toEqual([1, 0]);
    expect(rows(sidesTo(all, [0.2, 1, 3]))).toEqual([0, 1]);
    expect(rows(sidesTo(all, [0, 0.5, -3]))).toEqual([3]);
  });

  it('is seen from its side and its back, and not from a corner, by who stands beside or behind it, if its sheet has a back', () => {
    const side: SolidSide = { row: 4, eye: [1, 0, 0], straight: true };
    expect(rows(sidesTo([right!, left!, front!, back!, side], [3, 3, -2]))).toEqual([4, 3]);
    expect(rows(sidesTo([right!, left!, front!, back!, side], [3, 1, 0.2]))).toEqual([4, 2]);
    expect(rows(sidesTo([right!, left!, front!, back!, side], [3, 3, 0.2]))).toEqual([0]);
    expect(rows(sidesTo([right!, left!, front!, side], [3, 3, -2]))).toEqual([0]);
  });

  it('is torn where something else is behind', () => {
    const [w, h] = [4, 4];
    const data = new Uint8ClampedArray(w * 3 * h * 4);
    const put = (x: number, y: number, p: Vec3) =>
      p.forEach((v, k) => {
        const n = Math.round(v * 1000) + 32768;
        data.set([n >> 8, n & 255, 255, 255], (y * w * 3 + x + k * w) * 4);
      });
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) put(x, y, [x / 4, y / 4, x < 2 ? 0 : -9]);
    const surface = surfaceOf({ data, width: w * 3, height: h }, 1, { row: 0, eye: [0, 0, 1] });
    expect([surface.whole, surface.index.length]).toEqual([2 * 3 * 6, 2 * 3 * 6]);
    expect([...surface.points.slice(5, 8)]).toEqual([0.25, 0, 0]);
    expect(surfaceOf({ data, width: w * 3, height: h }, 1, { row: 0, eye: [0, 0, 1], mirrored: true }).points[5]).toBe(-0.25);
  });

  it('goes on a little beyond what was measured, so that its look has the last word about its edge', () => {
    const [w, h] = [8, 8];
    const data = new Uint8ClampedArray(w * 3 * h * 4);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < 4; x++)
        [x / 8, y / 8, x / 16].forEach((v, k) => {
          const n = Math.round(v * 1000) + 32768;
          data.set([n >> 8, n & 255, 255, 255], (y * w * 3 + x + k * w) * 4);
        });
    const { points, index } = surfaceOf({ data, width: w * 3, height: h }, 1, { row: 0, eye: [0, 0, 1] });
    expect(Math.max(...index.map((i) => i % w))).toBe(5);
    expect([...points.slice(5 * 5, 5 * 5 + 3)].map((v) => v.toFixed(2))).toEqual(['0.63', '0.00', '0.31']);
  });

  it('holds together where a seat goes to the back, but not from its edge to what is below', () => {
    const [w, h] = [3, 64];
    const torn = (y: (row: number) => number) => {
      const data = new Uint8ClampedArray(w * 3 * h * 4);
      for (let row = 0; row < h; row++)
        for (let x = 0; x < w; x++)
          [x / 64, y(row), row < 32 ? -0.3 : 0].forEach((v, k) => {
            const n = Math.round(v * 1000) + 32768;
            data.set([n >> 8, n & 255, 255, 255], (row * w * 3 + x + k * w) * 4);
          });
      const { firm, whole, index } = surfaceOf({ data, width: w * 3, height: h }, 1, { row: 0, eye: [0, 0, 1] });
      return [whole > firm, index.length > whole];
    };
    expect(torn((row) => (64 - row) / 64)).toEqual([true, false]);
    expect(torn((row) => (row < 32 ? 0.6 : 0.4) - row / 200)).toEqual([false, true]);
  });

  it('has its slits closed, and not its openings', () => {
    const rows = ['...................', '...................', '..##.######....##..', '..##.######....##..', '...................', '...................'];
    const mask = Uint8Array.from(rows.join(''), (c) => (c === '#' ? 1 : 0));
    const shut = closedGaps(mask, 19, 6, 1);
    expect([...Array(6).keys()].map((y) => [...shut.slice(y * 19, y * 19 + 19)].map((v) => (v ? '#' : '.')).join('')).slice(2, 4)).toEqual(Array(2).fill('..#########....##..'));
  });

  it.each([[1, 1], [1.4, 0.7]])('stands in the room as its camera sees it, %s times as wide and %s times as deep', (wide, deep) => {
    const lens = lensOf({ yaw: 30, pitch: 12, dist: 5, lens: 30 }, 1600, 900);
    const [at, turned, tall]: [Vec3, number, number] = [[1, 0.2, -0.5], 70, 1.6];
    const own = lensAt(lens, at, turned, tall, [wide, deep]);
    const [s, c] = [Math.sin((turned * Math.PI) / 180), Math.cos((turned * Math.PI) / 180)];
    const [u, up, v] = [0.3, 0.8, -0.2];
    const [x, y, z] = lens.toScreen([at[0] + (u * wide * c + v * deep * s) * tall, at[1] + up * tall, at[2] + (v * deep * c - u * wide * s) * tall]);
    const d = [u - own.eye[0], up - own.eye[1], v - own.eye[2]];
    const along = (way: Vec3) => way.reduce((sum, n, i) => sum + n * d[i]!, 0);
    expect(along(own.forward) * tall).toBeCloseTo(z);
    expect(800 + (along(own.right) * own.scale) / along(own.forward)).toBeCloseTo(x);
    expect(450 - (along(own.up) * own.scale) / along(own.forward)).toBeCloseTo(y);
  });

  it('has the outline of a corner that faces the camera, and only what is inside of it comes from another side', () => {
    const corner = { row: 0, eye: [0.6, 0.4, 0.7] as [number, number, number] };
    expect(outlines(corner, [0, 1, 4])).toBe(true);
    expect(outlines(corner, [0, 1, -4])).toBe(false);
    expect(outlines({ ...corner, straight: true }, [0, 1, 4])).toBe(false);
    const rows = ['.......', '.#####.', '.#...#.', '.#.#.#.', '.#####.', '.#...#.', '.#...#.'];
    const mask = Uint8Array.from(rows.join(''), (c) => (c === '#' ? 1 : 0));
    const got = filled(mask, 7, 7);
    expect(rows.map((_, y) => Array.from(got.subarray(y * 7, y * 7 + 7), (v) => (v ? '#' : '.')).join(''))).toEqual(['.......', '.#####.', '.#####.', '.#####.', '.#####.', '.#...#.', '.#...#.']);
  });
});
