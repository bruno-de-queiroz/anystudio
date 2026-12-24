/* A made-up film for the dev page and the tests: pictures are drawn in the page, the names are Mara, Flat and Lamp. */
import type { Project } from '../../model';

const picture = (fill: string, label: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" fill="${fill}"/><circle cx="160" cy="80" r="40" fill="#cba"/><text x="16" y="190" font-size="20" fill="#fff">${label}</text></svg>`,
  )}`;

const PLAN = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="260"><rect width="400" height="260" fill="#e8e2d0"/><rect x="20" y="20" width="360" height="220" fill="none" stroke="#333" stroke-width="10"/><rect x="200" y="20" width="10" height="110" fill="#333"/></svg>',
)}`;

/** Eight joints of one figure at a place: only the two that the map reads matter. */
const figure = (x: number, z: number) => Array.from({ length: 8 }, (_, i) => [x, 1 - i * 0.1, z]);
const view = (id: string, i: string) => ({ id, n: '', i });

export const DEMO_FILM = (): Project & { rev: number } => ({
  v: 2,
  rev: 1,
  name: 'Night shift',
  film: {
    format: '16:9',
    links: [{ a: 'style', s: 'warm' }],
    d: { director: { story: 'A nurse finds a letter in the lamp.', tone: 'Quiet' }, art: { style: 'Warm and grainy' } },
    last: undefined,
  },
  scenes: [
    {
      id: 1,
      links: [
        { a: 'flat', s: 'day' },
        { a: 'mara', s: 'home' },
        { a: 'lamp', s: 'lamp' },
      ],
      d: { director: { head: 'INT. FLAT - DAY', purpose: 'Mara finds the letter', mood: 'Calm' }, art: { dressing: 'Plates on the table' } },
      plan: { i: PLAN, x: 0.5, y: 1.25, w: 9, a: 0.65, r: 0 },
    },
    { id: 2, links: [{ a: 'yard', s: 'day' }], d: { director: { head: 'EXT. YARD - NIGHT' } } },
  ],
  frames: [
    { id: 1, sc: 1, cam: { yaw: -30, dist: 6, pitch: -5, lens: 35 }, figs: [{ n: 'mara', j: figure(0.5, 0) }], links: [] },
    { id: 2, sc: 1, cam: { yaw: 40, dist: 4, pitch: -8, lens: 50 }, figs: [{ n: 'mara', j: figure(-1.5, 1.5) }], links: [] },
    { id: 3, sc: 2, cam: { yaw: 0, dist: 7, pitch: -4, lens: 28 }, figs: [], links: [] },
  ],
  assets: [
    {
      id: 'flat', t: 'Background', n: 'Flat', states: [
        { id: 'day', n: 'Day', views: [view('v1', picture('#567', 'Flat'))] },
        { id: 'night', n: 'Night', views: [view('v2', picture('#234', 'Flat at night'))] },
      ],
    },
    {
      id: 'yard', t: 'Background', n: 'Yard', states: [{ id: 'day', n: 'Day', views: [view('v3', picture('#585', 'Yard'))] }],
    },
    {
      id: 'mara', t: 'Character', n: 'Mara', states: [
        { id: 'home', n: 'At home', wear: 'Grey jumper', views: [view('v4', picture('#865', 'Mara'))] },
        { id: 'ninety', n: '1990s', wear: 'Denim jacket', views: [view('v5', picture('#876', 'Mara 1990s'))] },
      ],
    },
    { id: 'lamp', t: 'Prop', n: 'Lamp', states: [{ id: 'lamp', n: 'Lamp', views: [view('v6', picture('#654', 'Lamp'))] }] },
    { id: 'style', t: 'Style', n: 'Warm grain', states: [{ id: 'warm', n: 'Warm', views: [view('v7', picture('#a73', 'Warm'))] }] },
  ],
  nextId: 20,
});
