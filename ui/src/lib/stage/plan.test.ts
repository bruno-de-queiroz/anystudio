import { describe, expect, it } from 'vitest';
import { addStep, inward, isRoom, moveCorner, moveWall, setLength, takeCorner, tidy, wallLength, type Corner } from './plan';

const BOX: Corner[] = [[0, 0], [600, 0], [600, 400], [0, 400]];
const ELL: Corner[] = [[0, 0], [600, 0], [600, 200], [300, 200], [300, 400], [0, 400]];

describe('the corners of a room on its plan', () => {
  it('moves a wall and makes the walls beside it longer', () => {
    expect(inward(BOX, 0)).toEqual([0, 1]);
    expect(moveWall(BOX, 0, [33, -52])).toEqual([[0, -50], [600, -50], [600, 400], [0, 400]]);
    expect(moveWall(BOX, 3, [41, 9])).toEqual([[40, 0], [600, 0], [600, 400], [40, 400]]);
  });

  it('moves a corner, in line with the ones beside it when it is close to that', () => {
    expect(moveCorner(BOX, 1, [-103, 8])).toEqual([[0, 0], [495, 0], [600, 400], [0, 400]]);
    expect(moveCorner(BOX, 1, [-103, 48])[1]).toEqual([495, 50]);
  });

  it('gives a wall its length, and the next wall moves along', () => {
    const longer = setLength(ELL, 2, 235);
    expect(longer).toEqual([[0, 0], [600, 0], [600, 200], [365, 200], [365, 400], [0, 400]]);
    expect(wallLength(longer, 2)).toBe(235);
    expect(setLength(BOX, 3, 300)).toEqual([[0, 100], [600, 100], [600, 400], [0, 400]]);
  });

  it('puts a step into a wall, which goes away when it is pushed flat', () => {
    const step = addStep(BOX, 0);
    expect(step).toEqual([[0, 0], [300, 0], [300, 50], [600, 50], [600, 400], [0, 400]]);
    expect(isRoom(step)).toBe(true);
    expect(tidy(moveWall(step, 2, [0, -50]))).toEqual(BOX);
    expect(isRoom(addStep(BOX, 3))).toBe(true);
    expect(tidy(ELL)).toEqual(ELL);
  });

  it('knows what is no room', () => {
    expect(isRoom(BOX)).toBe(true);
    expect(isRoom(ELL)).toBe(true);
    expect(isRoom([...BOX].reverse())).toBe(false);
    expect(isRoom(moveWall(BOX, 0, [0, 500]))).toBe(false);
    expect(isRoom(moveWall(ELL, 2, [0, -300]))).toBe(false);
    expect(isRoom(takeCorner(BOX, 0))).toBe(false);
    expect(isRoom(takeCorner(ELL, 3))).toBe(true);
  });
});
