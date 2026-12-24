/* A made-up room with two people and two props, the same for the recorder, the tests and the comparison page */

export const ROOM_CAM = { yaw: 0, pitch: 8, dist: 5.2, lens: 35, ty: 0.95 };

export const CAMERAS = {
  home: { ...ROOM_CAM },
  turned: { yaw: 35, pitch: 15, dist: 4.2, lens: 35, ty: 0.95 },
  near: { yaw: 330, pitch: 5, dist: 2.6, lens: 50, ty: 1.1 },
  high: { yaw: 10, pitch: 58, dist: 5, lens: 24, ty: 0.95 },
  slid: { yaw: 20, pitch: -8, dist: 4, lens: 35, ty: 0.6, tx: 0.4, tz: -0.3 },
  side: { yaw: 80, pitch: 10, dist: 4, lens: 35, ty: 0.95 },
};

export const WHO = {
  Mara: { x: 0.25, z: 0.1, y: 0, t: 20, h: 1.7, ps: 'stand' },
  Ben: { x: 1.2, z: -0.7, y: 0, t: 300, h: 1.2, ps: 'walk' },
  Crate: { x: -0.7, z: 0.8, y: 0, t: 40, h: 0.6 },
  Lamp: { x: -1, z: -0.8, y: 0.85, t: 0, h: 0.4 },
};

/* eye and directions of the camera of the room, written out: this is test data, not the camera of the app */
const EYE = [0, 1.4928, 5.1494];
const rayOf = (u, v) => [(u - 0.5) * 1.03, (0.5 - v) * 0.58 - 0.104, -1];

/* boxes: x0, x1, y0, y1, z0, z1, colour */
const SOFA = [-1.6, -0.3, 0, 0.85, -1.2, -0.4, [120, 70, 60]];
const PILLAR = [0.8, 1.15, 0, 2.2, 0.1, 0.4, [60, 100, 90]];

function hit(d) {
  let best = { t: 1e9, colour: [0, 0, 0] };
  const take = (t, colour) => {
    if (t > 0 && t < best.t) best = { t, colour };
  };
  const at = (t) => EYE.map((e, i) => e + d[i] * t);
  const wall = (axis, value, colour) => {
    const t = (value - EYE[axis]) / d[axis];
    take(t, colour);
  };
  wall(1, 0, [150, 130, 105]);
  wall(1, 2.8, [215, 215, 210]);
  wall(2, -3, [190, 180, 160]);
  wall(0, -2.2, [160, 170, 180]);
  wall(0, 2.2, [175, 160, 170]);
  for (const b of [SOFA, PILLAR]) {
    for (let axis = 0; axis < 3; axis++)
      for (const side of [0, 1]) {
        const t = (b[axis * 2 + side] - EYE[axis]) / d[axis];
        const p = at(t);
        if ([0, 1, 2].every((i) => i === axis || (p[i] >= b[i * 2] && p[i] <= b[i * 2 + 1]))) take(t, b[6]);
      }
  }
  return { point: at(best.t), colour: best.colour };
}

const mm = (v) => Math.round(v * 1000) / 1000;

/** The fine surface, rounded to millimetres as the server writes it. A corner is left without points. */
export function sampleShape(w = 128, h = 72) {
  const P = [];
  for (let r = 0; r < h; r++)
    for (let c = 0; c < w; c++) P.push(r < 4 && c < 6 ? null : hit(rayOf(c / (w - 1), r / (h - 1))).point.map(mm));
  return { w, h, P };
}

export function sampleGeo(w = 64, h = 36) {
  const p = [];
  for (let r = 0; r <= h; r++)
    for (let c = 0; c <= w; c++) p.push(hit(rayOf(c / w, r / h)).point.map((v) => Math.round(v * 100)));
  return { w, h, p, box: { a: 0, x: [-220, 220], z: [-300, 450], h: 280, c: ['968269', 'bebaa8', 'd7d7d2'] } };
}

/** The three tiles of the shape picture: x, y and z, two bytes each; blue says that there is a point. */
export function encodeShape({ w, h, P }) {
  const d = new Uint8ClampedArray(w * 3 * h * 4);
  for (let r = 0; r < h; r++)
    for (let c = 0; c < w; c++)
      for (let k = 0; k < 3; k++) {
        const i = (r * w * 3 + c + k * w) * 4;
        const point = P[r * w + c];
        const v = point ? Math.round(point[k] * 1000) + 32768 : 0;
        d[i] = v >> 8;
        d[i + 1] = v & 255;
        d[i + 2] = point ? 255 : 0;
        d[i + 3] = 255;
      }
  return { width: w * 3, height: h, data: d };
}

export function roomPixels(w = 640, h = 360) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const { point, colour } = hit(rayOf(x / (w - 1), y / (h - 1)));
      const odd = (Math.floor(point[0] * 2.5) + Math.floor(point[1] * 2.5) + Math.floor(point[2] * 2.5)) & 1;
      const i = (y * w + x) * 4;
      for (let k = 0; k < 3; k++) data[i + k] = colour[k] - (odd ? 22 : 0);
      data[i + 3] = 255;
    }
  return { width: w, height: h, data };
}

/* a plain room read from a picture: a box with furniture, a window and a door */
export const PLAIN_GEO = {
  box: { a: 12, x: [-300, 320], z: [-280, 400], h: 260 },
  blocks: [
    ['furniture', -200, -60, 0, 90, -250, -170],
    ['window', -300, -300, 90, 220, -100, 100],
    ['door', 100, 190, 0, 210, -280, -280],
    ['furniture', 120, 230, 0, 45, 0, 80],
  ],
  tone: { floor: '#8a7a66', top: '#d8d8d8', walls: ['#c9c2b4', '#bdb6a8', '#d0c9bb', '#c4bdaf'] },
};

/* Pieces on a plain background, as on a sheet: [x, y, w, h, colour] on 1200 x 800 */
export const SHEETS = {
  'crate.png': [
    [80, 120, 180, 240, '#7a4a2a'],
    [360, 130, 140, 230, '#2a5a7a'],
    [620, 120, 180, 240, '#5a7a2a'],
    [900, 180, 200, 150, '#7a2a5a'],
    [300, 500, 160, 200, '#444444'],
  ],
  'lamp.png': [[480, 120, 240, 560, '#b08020']],
  'lamp-top.png': [[350, 250, 500, 300, '#806010']],
  'lamp-side.png': [[500, 140, 200, 520, '#c09030']],
};

export function paintSheet(g, pieces) {
  g.fillStyle = '#e9e9e9';
  g.fillRect(0, 0, 1200, 800);
  for (const [x, y, w, h, colour] of pieces) {
    g.fillStyle = colour;
    g.beginPath();
    g.roundRect(x, y, w, h, 30);
    g.fill();
    g.fillStyle = '#202020';
    g.fillRect(x + w / 4, y + h / 5, w / 3, h / 6);
  }
}

/** The assets as the old app keeps them. */
export function oldAssets() {
  return [
    { n: 'Room', t: 'Background', i: 'room.png', room: { i: 'room.png', cam: ROOM_CAM, geo: sampleGeo(), shape: 'shape.png' } },
    { n: 'Mara', k: 'Mara', t: 'Character', i: 'mara.png' },
    { n: 'Ben', k: 'Ben', t: 'Character', i: 'ben.png' },
    { n: 'Crate', k: 'Crate', t: 'Prop', i: 'crate.png', made: { sheet: true } },
    {
      n: 'Lamp',
      k: 'Lamp',
      t: 'Prop',
      i: 'lamp.png',
      vs: [
        { n: 'From above', i: 'lamp-top.png' },
        { n: 'From the side', i: 'lamp-side.png' },
      ],
    },
  ];
}

/** The same as a scene of the new stage. url: from a file name to something that can be loaded. */
export function newScene(camera, url = (name) => name) {
  return {
    place: { id: 'room.png', url: url('room.png'), shapeUrl: url('shape.png'), cam: { ...ROOM_CAM }, geo: sampleGeo() },
    camera: { ...camera },
    format: { width: 1344, height: 768 },
    cast: [
      { name: 'Mara', kind: 'Character' },
      { name: 'Ben', kind: 'Character' },
      { name: 'Crate', kind: 'Prop', picture: url('crate.png'), sheet: true },
      { name: 'Lamp', kind: 'Prop', picture: url('lamp.png'), views: { above: url('lamp-top.png'), side: url('lamp-side.png') } },
    ],
    who: structuredClone(WHO),
  };
}
