import { expect, test } from 'vitest';
import { flat } from './legacy';
import { migrate } from './migrate';
import { oldFilm } from './sample';

const old = () => oldFilm().assets as any[];
const assets = () => migrate(oldFilm()).assets;

test('flat gives back the old asset when no view had other clothes', () => {
  for (const n of ['Flat', 'Lamp', 'Ink', 'Tom']) {
    expect(flat(assets().find((a) => a.n === n)!)).toEqual(old().find((a) => a.n === n));
  }
});

test('flat of each state is the asset in those clothes', () => {
  const mara = assets()[0]!;
  const [coat, dress] = mara.states;
  const was = old()[0];
  expect(flat(mara)).toEqual({ ...was, vs: [was.vs[0]] });
  expect(flat(mara, dress)).toEqual({
    t: 'Character', n: 'Mara', tall: 1.7, kg: 62, how: 'as she is', prev: was.prev,
    look: 'Short dark hair', wear: 'a red dress', i: 'mara/red.png', vn: 'Red dress', one: true,
    vs: [{ i: 'mara/red-back.png', n: 'The back' }],
  });
  expect(flat(mara, coat)).toEqual(flat(mara));
});
