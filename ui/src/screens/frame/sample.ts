/* A made-up film for the tests and the dev page. */
import type { Project } from '../../model';

const colours = ['#7a5c8e', '#3f7d6b', '#a0643c', '#48648f', '#8f4a5a', '#6b7a3a'];

/** A flat synthetic picture with a word on it. */
export const picture = (word: string, k = 0) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='1344' height='768' viewBox='0 0 1344 768'><rect width='1344' height='768' fill='${colours[k % colours.length]}'/><circle cx='${300 + k * 90}' cy='330' r='150' fill='#ffffff33'/><rect y='560' width='1344' height='208' fill='#00000044'/><text x='672' y='420' font-size='120' font-family='sans-serif' fill='white' text-anchor='middle'>${word}</text></svg>`,
  )}`;

const view = (id: string, word: string, k: number) => ({ id, n: '', i: picture(word, k) });
const state = (id: string, n: string, word: string, k: number) => ({ id, n, views: [view(`v${id}`, word, k)] });

export const sampleFilm = () =>
  ({
    v: 2,
    rev: 1,
    film: { links: [{ a: 'ink', s: 'ink1' }], format: '16:9', art: { palette: 'Warm greys' } },
    scenes: [{ id: 1, links: [{ a: 'flat', s: 'day' }], d: { director: { head: 'INT. FLAT - DAY' }, photo: { light: 'Low sun' } } }],
    frames: [
      {
        id: 1,
        sc: 1,
        ask: 'Mara sits by the window and looks at the lamp.',
        script: 'Mara waits.',
        action: '',
        dur: 3,
        img: picture('Frame 1', 3),
        vers: [picture('Frame 1 old', 4), picture('Frame 1', 3)],
        v: 1,
        cam: { yaw: 30, pitch: 8, dist: 5.2, lens: 35 },
        links: [{ a: 'mara', s: 'home' }, { a: 'lamp', s: 'new' }],
        d: {},
      },
      { id: 2, sc: 1, ask: '', dur: 3, img: picture('Frame 2', 5), cam: { yaw: 0, pitch: 8, dist: 5.2, lens: 50 }, links: [] },
    ],
    assets: [
      { id: 'mara', t: 'Character', n: 'Mara', states: [state('home', 'At home', 'Mara', 0), state('old', '1990s', 'Mara 90', 4)] },
      { id: 'flat', t: 'Background', n: 'Flat', states: [state('day', 'Day', 'Flat', 1), state('night', 'Night', 'Flat N', 3)] },
      { id: 'lamp', t: 'Prop', n: 'Lamp', states: [state('new', 'New', 'Lamp', 2)] },
      { id: 'ink', t: 'Style', n: 'Ink', states: [state('ink1', 'Default', 'Ink', 5)] },
    ],
    nextId: 50,
  }) as unknown as Project & { rev: number };
