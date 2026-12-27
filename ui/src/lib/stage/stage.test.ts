import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { CAMERAS, PLAIN_GEO, WHO, newScene, sampleShape } from '../../../scripts/sample-stage.mjs';
import { sampleSheetPixels } from '../../../scripts/sample-sheet-pixels.mjs';
import { lensOf, gripsOf } from '../poses';
import { drawRoom } from './backdrop';
import { Cache } from './cache';
import { aimAt, atHome, homeCam, orbit, plateKey, turnHere, zoom } from './camera';
import { cutPixels } from './cutPixels';
import { drawSizes } from './draw';
import { hiddenBy, onFloor } from './facts';
import { bodyOf, drawBody } from './figures';
import { facing, flatFigures, floorNear, putOn } from './placing';
import { dragOnFloor } from './pulls';
import type { Resources } from './resources';
import { seenAs } from './seen';
import { clayLight, decodeShape, distances, triangles, vertices } from './shape';
import { spotsOf } from './spots';
import { dollsOf, studioScene, ME } from './studio';
import type { Camera, StageScene, Who } from './types';

const old = JSON.parse(readFileSync(new URL('./old-results.json', import.meta.url), 'utf8'));
const short = (value: unknown) => createHash('sha1').update(JSON.stringify(value)).digest('hex');
const shape = sampleShape();
const fake = (width: number, height: number) => ({ width, height }) as HTMLCanvasElement;
const CUTS: Record<string, HTMLCanvasElement[]> = {
  'crate.png': [fake(181, 241), fake(141, 231), fake(181, 241), fake(201, 151)],
  'lamp.png': [fake(241, 561)],
  'lamp-top.png': [fake(501, 301)],
  'lamp-side.png': [fake(201, 521)],
};
const res = { shape: () => shape, cutOuts: (url: string) => CUTS[url] ?? null } as unknown as Resources;
const cameras = Object.entries(CAMERAS) as [string, Camera][];

function log(): { calls: unknown[]; g: CanvasRenderingContext2D } {
  const calls: unknown[] = [];
  const g = new Proxy({} as Record<string | symbol, unknown>, {
    set: (t, key, value) => {
      calls.push(['set', key, value]);
      t[key] = value;
      return true;
    },
    get: (t, key) => (key in t ? t[key] : (...args: unknown[]) => void calls.push([key, ...args])),
  });
  return { calls, g: g as unknown as CanvasRenderingContext2D };
}

describe('the surface of a place', () => {
  const eye = lensOf(newScene(CAMERAS.home).place!.cam, 16, 9).eye;
  const D = distances(shape.P, eye);
  const { cells, index } = triangles(shape, D);

  test('the same vertices and triangles go to the graphics card', () => {
    const textured = Array.from(new Float32Array(vertices(shape, null)));
    const clay = Array.from(new Float32Array(vertices(shape, clayLight(shape, D, cells))));
    expect([textured.length, index.length]).toEqual(old.mesh.sizes.slice(0, 2));
    expect(short(textured)).toBe(old.mesh.textured);
    expect(short(Array.from(new Uint16Array(index)))).toBe(old.mesh.index);
    expect(short(clay)).toBe(old.mesh.clay);
  });

  test('the shape picture is read as two bytes for each number', () => {
    const rgba = new Uint8ClampedArray([128, 0, 255, 255, 131, 232, 255, 255, 124, 24, 255, 255]);
    expect(decodeShape(rgba, 1, 1).P[0]).toEqual([0, 1, -1]);
  });
});

test('the same pieces are cut out of a sheet', () => {
  for (const [key, want] of Object.entries(old.cuts) as [string, { L: unknown; lab: string }][]) {
    const [name, args] = key.split(' ') as [string, string];
    const { data, width, height } = sampleSheetPixels(name);
    const got = cutPixels(data, width, height, ...(args ? args.split(',').map(Number) : []));
    expect(got.L).toEqual(want.L);
    expect(short(Array.from(got.lab))).toBe(want.lab);
  }
});

describe('who stands where', () => {
  test.each(cameras)('%s: the same boxes, hidden joints, sides and grips', (name, camera) => {
    const scene = newScene(camera);
    const got = spotsOf(scene, res, 1344, 768).map((q) => ({
      name: q.a.name,
      order: q.body ? q.order : undefined,
      z: q.z,
      x: q.x,
      y: q.y,
      w: q.w,
      h: q.h,
      flip: q.cut?.flip,
      top: q.cut?.top,
      cut: q.cut ? [q.cut.c.width, q.cut.c.height] : undefined,
    }));
    expect(JSON.parse(JSON.stringify(got))).toEqual(old.spots[name]);
    for (const who of ['Mara', 'Ben']) {
      const p = scene.who[who]!;
      expect([...hiddenBy(scene, res, p, 1344, 768)].sort((a, b) => a - b)).toEqual(old.hidden[name][who]);
      const seen = seenAs(camera, p);
      expect({ onFloor: onFloor(scene, res, p, 1344, 768), seen: { k: ['front', 'side', 'back'].indexOf(seen.view), left: seen.left, n: seen.angle } }).toEqual(
        old.facts[name][who],
      );
    }
    expect(gripsOf(scene.who.Mara, true, camera, 960, 549)).toHaveLength(old.grips[name]);
  });
});

describe('placing and the camera', () => {
  const scene = newScene(CAMERAS.turned);

  test('free floor near a point of the picture', () => {
    const points = [[0.5, 0.8], [0.33, 0.76], [0.67, 0.72], [0.1, 0.5], [0.9, 0.95]] as const;
    expect(points.map(([u, v]) => floorNear(scene.place!, u, v, [[0, 0], [0.5, 0.5]]))).toEqual(old.floorNear);
  });

  test('somebody new gets a free spot and faces the camera', () => {
    let who: Who = {};
    const heights = { Mara: 1.7, Ben: 1.7, Crate: 0.3, Lamp: 0.3 };
    for (const [name, h] of Object.entries(heights)) who = putOn({ ...scene, who }, name, h);
    const [x, y] = lensOf(scene.camera, 16, 9).toScreen([who.Mara!.x, 0, who.Mara!.z]);
    expect(Math.abs(x / 16 - 0.5)).toBeLessThan(0.1);
    expect(Math.abs(y / 9 - 0.8)).toBeLessThan(0.1);
    const all = Object.values(who);
    for (const [i, a] of all.entries()) {
      expect(a.t).toBe(facing(scene.camera, a.x, a.z));
      for (const b of all.slice(0, i)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(0.5);
    }
  });

  test.each(cameras)('%s: home, plate name and "look here"', (name, camera) => {
    const s = newScene(camera);
    const picture = { naturalWidth: 640, naturalHeight: 360 } as HTMLImageElement;
    expect({ homeCam: homeCam(camera, s.place!.cam), atHome: atHome(s, picture), plateKey: Number(plateKey(s.place!, camera, '16:9')) }).toEqual(old.home[name]);
    expect(aimAt(camera, s.who.Mara!)).toEqual(old.aim[name]);
  });

  test('the blocks of a plain room', () => expect(flatFigures(structuredClone(WHO))).toEqual(old.flat));

  test('the moves of the camera stay in their limits', () => {
    expect(orbit(CAMERAS.home, 100, 1000)).toMatchObject({ yaw: 330, pitch: 60 });
    const back = turnHere(CAMERAS.home, 900, 0);
    const [was, now] = [CAMERAS.home, back].map((c) => lensOf(c, 16, 9));
    now!.eye.forEach((v, i) => expect(v).toBeCloseTo(was!.eye[i]!, 2));
    expect(now!.forward[2]).toBeCloseTo(-was!.forward[2], 2);
    expect(zoom(CAMERAS.home, 5000).dist).toBe(+(5.2 * Math.exp(120 * 0.0012)).toFixed(2));
    expect(zoom({ ...CAMERAS.home, dist: 0.8 }, -120).dist).toBe(0.8);
  });

  test('nobody is dragged where there is no floor', () => {
    const lens = lensOf(CAMERAS.home, 960, 549);
    expect(dragOnFloor(WHO.Mara!, lens, 480, 0)).toBeNull();
    expect(dragOnFloor(WHO.Mara!, lens, 480, 500)).toMatchObject({ hand: 1 });
  });
});

describe('drawing, as a list of canvas calls', () => {
  test.each(['open', 'set', 'geo'])('the %s room', (kind) => {
    for (const [name, camera] of cameras) {
      const { calls, g } = log();
      const canvas = { width: 960, height: 549, getContext: () => g } as unknown as HTMLCanvasElement;
      drawRoom(canvas, camera, kind === 'set', kind === 'geo' ? PLAIN_GEO : null);
      expect(short(calls), name).toBe(old.room[`${kind} ${name}`]);
    }
  });

  test('how high the things in a place are, where the camera sees them', () => {
    const { calls, g } = log();
    g.measureText = () => ({ width: 40 }) as TextMetrics;
    const scene = newScene(CAMERAS.home);
    const camera = { yaw: 0, pitch: 8, dist: 5, lens: 35 };
    const place = { geo: { sizes: [['door', 0, 0, 2.04], ['chair', 0.1, 0, 2.04], ['chair behind the camera', 0, 9, 0.9]] } };
    drawSizes(g, { ...scene, camera, place } as unknown as StageScene, 960, 540);
    const said = (calls as [string, string, number, number][]).filter(([what]) => what === 'fillText');
    expect(said.map(([, says]) => says)).toEqual(['door 2.04 m', 'chair 2.04 m']);
    expect(said[0]![3] - said[1]![3]).toBeGreaterThan(960 / 40);
  });

  test.each(cameras)('%s: a figure', (name, camera) => {
    const { calls, g } = log();
    drawBody(g, lensOf(camera, 960, 549), bodyOf(WHO.Ben!, 1), 960, 549);
    expect(short(calls)).toBe(old.body[name]);
  });
});

describe('the studio', () => {
  test.each([
    ['body', { height: 1.72 }, 'body'],
    ['face', { height: 1.72, faces: true }, 'face'],
    ['single', { height: 1.1 }, ''],
  ] as const)('%s: the same camera and layout', (name, input, mode) => {
    const scene = studioScene(input);
    const want = old.studio[name];
    expect(scene.camera).toEqual(want.cam);
    expect(scene.who[ME]).toEqual(want.who);
    const got = dollsOf(scene, mode, res, 1344, 768)!;
    expect(got.rows).toBe(want.rows);
    expect(got.dolls.map((d) => ({ k: d.k, dx: d.dx, dy: d.dy, box: d.box, t: d.own.who[ME]!.t }))).toEqual(want.dolls);
  });
});

test('a cache drops what was unused longest, and says so', () => {
  const gone: number[] = [];
  const cache = new Cache<number>(2, (v) => gone.push(v));
  cache.set('a', 1);
  cache.set('b', 2);
  cache.get('a');
  cache.set('c', 3);
  expect([cache.has('a'), cache.has('b'), gone]).toEqual([true, false, [2]]);
  cache.clear();
  expect(gone).toEqual([2, 1, 3]);
});
