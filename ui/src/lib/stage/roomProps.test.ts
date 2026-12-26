import { describe, expect, it } from 'vitest';
import type { Asset } from '../../model/types';
import { fromWall, looksLeft, partOf, pinned, type Placed } from './roomProps';
import type { RoomBoxGeo } from './types';

const box: RoomBoxGeo = { x: [-300, 300], z: [-400, 500], h: 300 };
const shelf: Placed = { prop: { id: 'shelf.png', asset: 'shelf', name: 'Shelf', url: '', x: 2.8, z: 0, t: 270, h: 2 }, size: { wide: 1, deep: 0.4 }, x: 2.8, z: 0 };

describe('the props of a room', () => {
  it('have their back to the wall, and in a corner to both walls', () => {
    expect(fromWall(box, 0, -3.8)).toBe(0);
    expect(fromWall(box, 2.8, 0)).toBe(270);
    expect(fromWall(box, -2.8, 0)).toBe(90);
    expect(fromWall(box, -2.5, -3.5)).toBe(45);
    expect(fromWall({ ...box, open: true }, 0, -3.8)).toBeUndefined();
    expect(fromWall({ ...box, ball: { x: 0, z: 0, r: 4 } }, 0, -3.8)).toBeUndefined();
  });

  it('are the pinned ones that have a sheet', () => {
    const prop = (id: string, made?: object) => ({ id, t: 'Prop', n: id, states: [{ id: `${id}s`, n: '', views: [{ id: `${id}v`, n: '', i: `${id}.png`, made }] }] }) as unknown as Asset;
    const at = { x: 1, z: 2, t: 90, h: 0.8, was: [1, 2, 90] };
    const found = pinned([prop('chair', { sheet: 'grid' }), prop('rug')], { props: { chair: at, rug: at, gone: at } });
    expect(found).toEqual([{ id: 'chair.png', asset: 'chair', name: 'chair', y: 0, ...at }]);
  });

  it('take their own part of the photo with them, but not the wall behind it', () => {
    const [all, part] = [partOf([shelf]), partOf([shelf], box)];
    expect(part([2.7, 1, 0.3])).toBe(true);
    expect([all([2.95, 1, 0]), part([2.95, 1, 0])]).toEqual([true, false]);
    for (const p of [[2.7, 0, 0.3], [2.7, 2.6, 0], [2.7, 1, 1.2], [1.5, 1, 0]] as [number, number, number][]) expect(part(p)).toBe(false);
  });

  it('look left or right in the view of a corner', () => {
    const [chair, table] = [{ wide: 0.5, deep: 0.5 }, { wide: 2, deep: 0.8 }];
    const cut = (shown: (x: number, y: number) => boolean) => ({ width: 40, height: 40, data: Uint8ClampedArray.from({ length: 40 * 40 * 4 }, (_, i) => (shown((i >> 2) % 40, Math.floor(i / 160)) ? 255 : 0)) });
    const back = (left: boolean) => cut((x, y) => y > 20 || x < 15 === left);
    expect([looksLeft(back(true), chair), looksLeft(back(false), chair)]).toEqual([false, true]);
    const foot = (left: boolean) => cut((x, y) => y < 30 || x < 6 === left);
    expect([looksLeft(foot(true), table), looksLeft(foot(false), table)]).toEqual([false, true]);
  });
});
