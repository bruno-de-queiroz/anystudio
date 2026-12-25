import { describe, expect, it } from 'vitest';
import { faceLeft, sheetCut, trimEdge, type Pixels } from './sheet';

const HAIR = [40, 30, 30];
const SKIN = [190, 130, 100];
const GREY = [215, 212, 206];

function picture(at: (x: number, y: number) => number[] | null): Pixels {
  const data = new Uint8ClampedArray(100 * 300 * 4);
  for (let y = 0; y < 300; y++)
    for (let x = 0; x < 100; x++) {
      const c = at(x, y);
      if (c) data.set([...c, 255], (y * 100 + x) * 4);
    }
  return { data, width: 100, height: 300 };
}

describe('the views of a sheet', () => {
  it('takes the one that the camera sees, turned the right way', () => {
    const three = ['front', 'side', 'back'];
    const toLeft = () => true;
    const toRight = () => false;
    expect(sheetCut(three, 'side', true, toLeft)).toMatchObject({ picture: 'side', flip: false });
    expect(sheetCut(three, 'side', false, toLeft)).toMatchObject({ picture: 'side', flip: true });
    expect(sheetCut(three, 'side', true, toRight)).toMatchObject({ picture: 'side', flip: true });
    expect(sheetCut(three, 'back', true, toLeft)).toMatchObject({ picture: 'back', flip: false });
    expect(sheetCut(['one'], 'back', false, toLeft)).toMatchObject({ picture: 'one', view: 'front' });
    expect(sheetCut([], 'front', false, toLeft)).toBeUndefined();
  });

  it('finds the side the face is on', () => {
    const front = picture((x) => (x > 30 && x < 70 ? SKIN : HAIR));
    expect(faceLeft(front, picture((x) => (x < 30 ? SKIN : HAIR)))).toBe(true);
    expect(faceLeft(front, picture((x) => (x > 70 ? SKIN : HAIR)))).toBe(false);
  });
});

it('takes a thin light edge away, and leaves light things that are not at the edge', () => {
  const p = picture((x, y) => {
    if (x < 10 || x > 89) return null;
    if (x < 13 || x > 86) return GREY;
    return x > 45 && x < 55 && y > 100 && y < 110 ? GREY : HAIR;
  });
  trimEdge(p);
  const seen = (x: number, y: number) => p.data[(y * 100 + x) * 4 + 3]! > 0;
  expect([seen(11, 150), seen(88, 150)]).toEqual([false, false]);
  expect([seen(13, 150), seen(50, 105)]).toEqual([true, true]);
});
