import { expect, it } from 'vitest';
import { sheetCut } from './sheet';

it('takes the view of a sheet that the camera sees', () => {
  const three = ['front', 'left', 'back'];
  const six = ['front', 'turned left', 'left', 'back', 'right', 'turned right'];
  expect(sheetCut(three, 'side', true)).toMatchObject({ picture: 'left', flip: false });
  expect(sheetCut(three, 'side', false)).toMatchObject({ picture: 'left', flip: true });
  expect(sheetCut(three, 'back', true)).toMatchObject({ picture: 'back' });
  expect(sheetCut(six, 'side', true)).toMatchObject({ picture: 'left', flip: false });
  expect(sheetCut(six, 'side', false)).toMatchObject({ picture: 'right', flip: false });
  expect(sheetCut(six, 'back', false)).toMatchObject({ picture: 'back' });
  expect(sheetCut(['one'], 'back', false)).toMatchObject({ picture: 'one', view: 'front' });
  expect(sheetCut([], 'front', false)).toBeUndefined();
});
