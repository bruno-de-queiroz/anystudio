/* Made-up inputs for the old code and for the new code: floor plan pictures, cameras, boxes, scenes,
   frames and gestures. The recorder runs the old files on them; the tests run the new files on the same ones.
   Plain JavaScript, so Node can load it without a build step. */
import { createHash } from 'node:crypto';

const BLACK = [0, 0, 0];
const RED = [255, 0, 0];

/** A white, opaque picture of width x height pixels, as RGBA. */
export function blankPicture(width, height) {
  return { width, height, pixels: new Uint8ClampedArray(width * height * 4).fill(255) };
}

/** Fill the rectangle from (x0, y0) up to, not including, (x1, y1). */
export function fillRect(picture, x0, y0, x1, y1, rgb = BLACK, alpha = 255) {
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * picture.width + x) * 4;
      picture.pixels[i] = rgb[0];
      picture.pixels[i + 1] = rgb[1];
      picture.pixels[i + 2] = rgb[2];
      picture.pixels[i + 3] = alpha;
    }
  }
  return picture;
}

/** Four walls of the given thickness around a rectangle. */
export function outlineBuilding(picture, x0, y0, x1, y1, thickness) {
  fillRect(picture, x0, y0, x1, y0 + thickness);
  fillRect(picture, x0, y1 - thickness, x1, y1);
  fillRect(picture, x0, y0, x0 + thickness, y1);
  fillRect(picture, x1 - thickness, y0, x1, y1);
  return picture;
}

/** A seeded generator of numbers from 0 up to 1, the same on every run. */
export function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** SHA-256 of the bytes of a typed array. Used instead of storing big arrays. */
export function hashOf(array) {
  return createHash('sha256').update(Buffer.from(array.buffer, array.byteOffset, array.byteLength)).digest('hex');
}

/** Random picture: some grey pixels, some coloured, some see-through. */
function noisePicture(width, height, seed) {
  const random = seededRandom(seed);
  const picture = blankPicture(width, height);
  for (let i = 0; i < width * height; i++) {
    const level = Math.floor(random() * 256);
    const roll = random();
    const rgb = roll < 0.3 ? [level, level, level] : [level, Math.floor(random() * 256), Math.floor(random() * 256)];
    picture.pixels.set(rgb, i * 4);
    picture.pixels[i * 4 + 3] = random() < 0.05 ? 40 : 255;
  }
  return picture;
}

/** The floor plans the old code is run on. Each is a picture of width x height RGBA pixels. */
export function samplePlans() {
  const oneRoom = outlineBuilding(blankPicture(120, 90), 10, 10, 110, 80, 8);

  const twoRooms = outlineBuilding(blankPicture(120, 90), 10, 10, 110, 80, 8);
  fillRect(twoRooms, 56, 10, 64, 40);
  fillRect(twoRooms, 56, 48, 64, 80);

  const window = outlineBuilding(blankPicture(120, 90), 10, 10, 110, 80, 8);
  fillRect(window, 40, 10, 72, 18, [255, 255, 255]);

  const openPlan = outlineBuilding(blankPicture(120, 90), 10, 10, 110, 80, 8);
  fillRect(openPlan, 30, 30, 50, 34);
  fillRect(openPlan, 80, 50, 84, 66);

  const letters = outlineBuilding(blankPicture(120, 90), 10, 10, 110, 80, 8);
  fillRect(letters, 20, 20, 23, 23);
  fillRect(letters, 26, 20, 29, 23);
  fillRect(letters, 32, 20, 35, 23);
  fillRect(letters, 60, 60, 61, 70);

  const notes = outlineBuilding(blankPicture(120, 90), 10, 10, 110, 80, 8);
  fillRect(notes, 12, 50, 108, 52, RED);
  fillRect(notes, 100, 12, 108, 20, [0, 0, 0], 0);

  const thinLines = outlineBuilding(blankPicture(120, 90), 10, 10, 110, 80, 2);

  return {
    oneRoom,
    twoRooms,
    window,
    openPlan,
    letters,
    notes,
    thinLines,
    blank: blankPicture(120, 90),
    noise: noisePicture(120, 90, 7),
  };
}

/** Cameras for the view: x and y in plan pixels, a in degrees, mm the lens. */
export const SAMPLE_CAMERAS = [
  { x: 40.5, y: 40, a: 0, mm: 35 },
  { x: 60, y: 30, a: 90, mm: 20 },
  { x: 30, y: 60, a: 225, mm: 50 },
  { x: 80, y: 50, a: -30, mm: 28 },
];

/** Box sets for the view: [x0, y0, x1, y1, height in metres]. */
export const SAMPLE_BOX_SETS = [
  [],
  [[30, 30, 50, 50, 0.8]],
  [
    [20, 20, 40, 60, 1.8],
    [60, 40, 70, 50, 0.45],
  ],
];

/** Picture sizes for the view. */
export const SAMPLE_VIEW_SIZES = [[32, 24]];

/** Rubbed-out areas to try on a plan. */
export const SAMPLE_RUBS = [
  [],
  [[30, 30, 40, 50]],
  [[-5, 0, 200, 3]],
  [[10.4, 20.7, 30.2, 25]],
];

/** Widths given by the user for the plan reader: none, or metres. */
export const SAMPLE_PLAN_WIDTHS = [undefined, 6];

/** Masks for the box filter: [width, height, grow]. */
export const SAMPLE_BOX_FILTERS = [
  [3, 3, 0],
  [5, 3, 1],
  [4, 6, 0],
  [1, 1, 1],
  [7, 5, 0],
  [3, 9, 1],
];

/** A 0/1 mask, 40 x 30, from a seed. */
export function sampleMask(seed) {
  const random = seededRandom(seed);
  const mask = new Uint8Array(40 * 30);
  for (let i = 0; i < mask.length; i++) mask[i] = random() < 0.5 ? 1 : 0;
  return mask;
}

/** Floor plan corners for the plan map: picture placements. */
export const SAMPLE_PLACEMENTS = [
  { i: 'a.png', x: 1.5, y: -2, w: 8, a: 0.6, r: 0 },
  { i: 'b.png', x: -3.2, y: 4.1, w: 6.5, a: 1.25, r: -75 },
  { i: 'c.png', x: 0.25, y: 0.5, w: 12, a: 0.4, r: 359.5 },
];

/** Joints of a figure: six [x, y, z] points, moved by the seed. */
export function sampleJoints(seed) {
  return Array.from({ length: 6 }, (_, i) => [seed + i * 0.3, 1 + i * 0.1, seed * 0.5 - i * 0.7]);
}

/** Scenes for the plan lookups: one with a plan, one in its set, one alone, one in another set. */
export const SAMPLE_LOOKUP = {
  scenes: [
    { id: 1, plan: { i: 'm1.png', x: 0, y: 0, w: 6, a: 0.5, r: 0 }, d: { art: { set: 'Kitchen' } } },
    { id: 2, d: { art: { set: 'Kitchen' } } },
    { id: 3, d: {} },
    { id: 4, d: { art: { set: 'Garden' } } },
  ],
  assets: [{ n: 'Kitchen', d3: { model: 1 } }],
};

/** Frames for the layouts: each has a scene id, a camera and figures; geo is a stand-in transform. */
const FRAME_ONE = {
  id: 'f1',
  sc: 1,
  cam: { yaw: 30, dist: 5, pitch: 20, lens: 35 },
  figs: [{ n: 'Ana', j: sampleJoints(1) }],
};
const FRAME_TWO = {
  id: 'f2',
  sc: 1,
  cam: { yaw: -120, dist: 7, pitch: 5, lens: 20, ty: 1 },
  figs: [
    { n: 'Ana', j: sampleJoints(2) },
    { n: 'Ben', j: sampleJoints(2.2) },
  ],
};
const FRAME_THREE = {
  id: 'f3',
  sc: 1,
  cam: { yaw: 200, dist: 3, pitch: 40, lens: 50 },
  figs: [{ n: 'Ana', j: sampleJoints(2.3) }],
};
const FRAME_GEO = {
  id: 'f4',
  sc: 2,
  cam: { yaw: 10, dist: 4, pitch: 10, lens: 28 },
  geo: { s: 1.2, dx: 3, dz: -2 },
  figs: [{ n: 'Cy', j: sampleJoints(0.4) }],
};
const FRAME_EMPTY = { id: 'f5', sc: 1, cam: { yaw: 0, dist: 2, pitch: 0, lens: 35 }, figs: [] };

/** Layout cases: which scenes and frames are in play, and whether the big map is drawn. */
export const SAMPLE_LAYOUTS = [
  {
    name: 'planned-big',
    big: true,
    sceneId: 1,
    scenes: [{ id: 1, plan: { i: 'p.png', x: 0.5, y: 1.25, w: 9, a: 0.6, r: 15 }, d: {} }],
    assets: [],
    frames: [FRAME_ONE, FRAME_TWO],
  },
  {
    name: 'planned-small',
    big: false,
    sceneId: 1,
    scenes: [{ id: 1, plan: { i: 'p.png', x: -1, y: 0, w: 7, a: 0.8, r: -40 }, d: {} }],
    assets: [],
    frames: [FRAME_ONE, FRAME_TWO, FRAME_THREE],
  },
  {
    name: 'no-plan-grouping',
    big: false,
    sceneId: 1,
    scenes: [{ id: 1, d: {} }],
    assets: [],
    frames: [FRAME_ONE, FRAME_THREE, FRAME_TWO],
  },
  {
    name: 'real-set-geo',
    big: true,
    sceneId: 2,
    scenes: [
      { id: 1, d: { art: { set: 'Kitchen' } } },
      { id: 2, d: { art: { set: 'Kitchen' } } },
    ],
    assets: [{ n: 'Kitchen', d3: {} }],
    frames: [FRAME_GEO, { ...FRAME_ONE, sc: 2, geo: { s: 0.8, dx: -1, dz: 2 } }],
  },
  {
    name: 'shared-plan-second-scene',
    big: true,
    sceneId: 2,
    scenes: [
      { id: 1, plan: { i: 'q.png', x: 2, y: -1, w: 10, a: 0.7, r: 90 }, d: { art: { set: 'Lab' } } },
      { id: 2, d: { art: { set: 'Lab' } } },
    ],
    assets: [],
    frames: [{ ...FRAME_GEO, sc: 2 }, { ...FRAME_TWO, sc: 2 }],
  },
  {
    name: 'empty-scene',
    big: true,
    sceneId: 1,
    scenes: [{ id: 1, d: {} }],
    assets: [],
    frames: [FRAME_EMPTY],
  },
];

/** Gestures on the plan: the handle, the screen box, the pointer start and end, the plan before. */
export const SAMPLE_GESTURES = [
  { handle: 'move', box: { left: 12, top: 30, width: 408, height: 472 }, start: [100, 60], end: [120, 50] },
  { handle: 'size', box: { left: 0, top: 0, width: 204, height: 236 }, start: [200, 220], end: [40, 30] },
  { handle: 'turn', box: { left: 0, top: 0, width: 204, height: 236 }, start: [100, 100], end: [150, 40] },
  { handle: 'turn', box: { left: 0, top: 0, width: 204, height: 236 }, start: [100, 100], end: [102, 40] },
  { handle: 'size', box: { left: 5, top: 5, width: 300, height: 400 }, start: [102, 117], end: [103, 118] },
  { handle: 'move', box: { left: 0, top: 0, width: 204, height: 236 }, start: [50, 50], end: [50, 50] },
];

/** The arrow keys tried on a plan, in order. */
export const SAMPLE_KEYS = ['ArrowLeft', 'ArrowDown', 'ArrowDown', 'ArrowRight', 'ArrowUp', 'Enter'];

/** The plan the gestures start from. */
export const SAMPLE_GESTURE_PLAN = { i: 'g.png', x: 0.5, y: 0.5, w: 6, a: 0.5, r: 10 };
