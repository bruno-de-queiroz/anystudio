// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import type { Asset } from '../../model/types';
import { stillPainted, stillThere } from './pictures';
import type { Resources } from './resources';
import { asPhotographed, fromWall, goesOn, inPanorama, lyingIn, nearestProp, partOf, pinned, pinOf, propBoxes, shownOf, propsAside, type Placed } from './roomProps';
import type { RoomBoxGeo, RoomProp, ScenePlace } from './types';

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

  it('are as wide and deep as the photo shows them, while they have the sheet that was measured with it', () => {
    const own = { i: 'chair.png', wide: 1, deep: 0.5, full: 1, sides: [], shape: 's', look: 'l' };
    const prop = { id: 'chair', t: 'Prop', n: 'chair', states: [{ id: 's', n: '', solid: own, views: [{ id: 'v', n: '', i: 'chair.png', made: { sheet: 'grid' } }] }] } as unknown as Asset;
    const at = (i: string) => pinned([prop], { props: { chair: { x: 1, z: 2, h: 0.8, form: { i, wide: 1.5, deep: 0.4 } } } })[0]!.solid;
    expect(at('chair.png')).toEqual({ ...own, wide: 1.5, deep: 0.4, by: [1.5, 0.8] });
    expect(at('old.png')).toEqual(own);
  });

  it('take their own part of the photo with them, but not the wall behind it', () => {
    const [all, part] = [partOf([shelf]), partOf([shelf], box)];
    expect(part([2.7, 1, 0.3])).toBe(true);
    expect([all([2.95, 1, 0]), part([2.95, 1, 0])]).toEqual([true, false]);
    for (const p of [[2.7, 0, 0.3], [2.7, 2.6, 0], [2.7, 1, 1.2], [1.5, 1, 0]] as [number, number, number][]) expect(part(p)).toBe(false);
  });
});

const cam = { yaw: 0, pitch: 0, dist: 4, lens: 24 };
const solid = { wide: 0.5, deep: 0.5, full: 1, shape: 's', look: 'l', sides: [] };
const chair: RoomProp = { id: 'chair.png', url: 'chair.png', asset: 'chair', name: 'Chair', x: 0, y: 0, z: 0, t: 0, h: 1, was: [0, 0, 0], solid };
const room = (props: RoomProp[], more: Partial<ScenePlace> = {}): ScenePlace => ({ id: 'room.png', url: '', shapeUrl: '', cam, geo: { w: 1, h: 1, p: [], box }, props, ...more });
const res = { hasSolid: () => true } as unknown as Resources;

describe('the props of an emptied room', () => {
  it('stand in it for every camera when its pictures do not show them', () => {
    expect(propsAside(room([chair]), res, cam)).toEqual([]);
    expect(propsAside(room([chair], { apart: ['chair'] }), res, cam)).toEqual([{ at: expect.objectContaining({ x: 0 }) }]);
  });

  it('stand before its panorama, once that is loaded', () => {
    const loaded = (there: boolean) => ({ picture: () => (there ? {} : null) }) as unknown as Resources;
    const emptied = { apart: ['chair'], panoUrl: 'panorama.png' };
    expect(inPanorama(room([chair], emptied), loaded(true))).toBe(true);
    expect(inPanorama(room([chair], emptied), loaded(false))).toBe(false);
    expect(inPanorama(room([chair], { panoUrl: 'panorama.png' }), loaded(true))).toBe(false);
    expect(inPanorama(room([chair], { ...emptied, geo: { w: 1, h: 1, p: [], box: { ...box, open: true } } }), loaded(true))).toBe(false);
  });

  it('are where the photo shows them, until one is moved or taken away', () => {
    expect(asPhotographed(room([chair], { apart: ['chair'] }))).toBe(true);
    expect(asPhotographed(room([{ ...chair, x: 1 }]))).toBe(false);
    expect(asPhotographed(room([], { apart: ['chair'] }))).toBe(false);
  });

  it('have a box in every picture that sees them', () => {
    const [x, y, w, h] = propBoxes(room([chair]), cam, 1.75)['chair']!;
    expect(x! + w! / 2).toBeCloseTo(0.5, 1);
    expect(y! + h!).toBeGreaterThan(0.5);
    expect(propBoxes(room([chair]), { ...cam, yaw: 180, tz: 5 }, 1.75)).toEqual({});
    const sofa = { ...chair, x: 1.5, t: 90, solid: { ...chair.solid!, wide: 3 } }; // it goes on behind the camera
    const seen = propBoxes(room([sofa]), { ...cam, dist: 1, tz: chair.z - 1 }, 1.75)['chair']!;
    expect(seen[0]).toBeGreaterThan(0.5);
    expect(seen[0]! + seen[2]!).toBe(1);
  });

  it('stand where the photo has them, also when the box of the room ends before that, and new ones stay inside', () => {
    const at = (prop: RoomProp) => propsAside(room([prop], { apart: ['chair'] }), res, cam)[0]!.at;
    const close = { ...chair, x: 2.9, was: [2.9, 0, 0] as [number, number, number] };
    expect(at(close).x).toBeGreaterThan(2.95);
    expect(at({ ...close, was: undefined }).x).toBeCloseTo(2.75);
    const middle = { x: 1.2, z: -2, t: 30, h: 1.4 };
    const [x, z] = pinOf(cam, chair.solid!, middle);
    const back = at({ ...chair, ...middle, x, z, was: [x, z, 30] });
    expect(back.x).toBeCloseTo(middle.x, 1);
    expect(back.z).toBeCloseTo(middle.z, 1);
  });

  it('take nothing of the floor with them when they lie on it', () => {
    const rug = { ...shelf, prop: { ...shelf.prop, h: 1, solid: { ...chair.solid!, flat: true } } };
    expect(partOf([shelf])([2.7, 0.5, 0.1])).toBe(true);
    expect(partOf([rug])([2.7, 0.5, 0.1])).toBe(false);
    const [, y, , h] = propBoxes(room([{ ...chair, solid: { ...chair.solid!, flat: true } }]), { ...cam, pitch: 20 }, 1.75)['chair']!;
    expect(h!).toBeLessThan(propBoxes(room([chair]), { ...cam, pitch: 20 }, 1.75)['chair']![3]!);
    expect(y!).toBeGreaterThan(0.5);
  });
});

describe('the nearest prop', () => {
  it('is measured where the camera sees it', () => {
    const near = (one: RoomProp) => nearestProp(room([one], { apart: ['chair'] }), res, cam, 1.75);
    expect(near(chair)).toBeCloseTo(4, 0);
    expect(near({ ...chair, z: 2, was: [0, 2, 0] })).toBeCloseTo(2, 0);
    expect(near({ ...chair, z: 7, was: [0, 7, 0] })).toBe(Infinity);
  });
});

describe('a rug on the screen', () => {
  it('fills only the floor that it lies on, where it was moved to', () => {
    const rug = { ...chair, h: 1.6, solid: { ...chair.solid!, flat: true as const } };
    const at = (who: object, prop: RoomProp = rug) => lyingIn({ place: room([prop]), who: who as never, camera: { ...cam, pitch: 20 } }, 'chair', 1750, 1000);
    const lying = at({})!;
    expect(lying.h).toBeLessThan(lying.w / 2);
    expect(at({ chair: { x: 1, z: 0, t: 0, h: 1.6 } })!.x).toBeGreaterThan(lying.x + 100);
    expect(at({}, chair)).toBeNull();
  });
});

describe('a window that is cut off', () => {
  it('goes on at the side where the picture shows it up to the edge', () => {
    const picture = (from: number, to: number) => ({ from, to }) as unknown as HTMLCanvasElement;
    let seen = { from: 0, to: 0 };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: (from: unknown) => (seen = from as typeof seen),
      getImageData: (_x: number, _y: number, W: number, H: number) => ({ data: Uint8ClampedArray.from({ length: W * H * 4 }, (_, i) => ((i >> 2) % W >= seen.from * W && (i >> 2) % W < seen.to * W ? 255 : 0)) }),
    } as never);
    expect([picture(0, 0.4), picture(0.2, 0.8), picture(0.5, 1)].map(goesOn)).toEqual([['left'], [], ['right']]);
    vi.restoreAllMocks();
  });
});

describe('things that stand before each other', () => {
  it('are only seen where nothing is before them', () => {
    type Quarters = { quarters?: Set<number> };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement & Quarters) {
      const own = (this.quarters ??= new Set());
      return {
        drawImage(this: { globalCompositeOperation?: string }, picture: Quarters) {
          for (const q of picture.quarters!) if (this.globalCompositeOperation) own.delete(q); else own.add(q);
        },
        getImageData: (_x: number, _y: number, W: number, H: number) => {
          const data = new Uint8ClampedArray(W * H * 4);
          for (const q of own) data.fill(255, q * W * H, (q + 1) * W * H);
          return { data };
        },
      } as never;
    } as never);
    const cards = [[0, 1, 2], [1], [1, 2]].map((quarters) => ({ picture: { quarters: new Set(quarters) } as unknown as HTMLCanvasElement }));
    expect(shownOf(cards)).toEqual([0.25, 0, 0.5]);
    vi.restoreAllMocks();
  });
});

describe('a picture that props were taken out of', () => {
  it('is checked for what it still shows', () => {
    const [W, H] = [336, 192];
    const drawn = (things: number[]) => ({ naturalWidth: W, naturalHeight: H, things }) as unknown as HTMLImageElement;
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement & { things?: number[] }) {
      return {
        drawImage: (picture: { things: number[] }) => void (this.things = picture.things),
        getImageData: () => {
          const data = new Uint8ClampedArray(W * H * 4).fill(120);
          for (const from of this.things!) for (let y = 60; y < 120; y++) for (let x = from; x < from + 50; x++) data.fill(x % 8 < 4 ? 20 : 230, (y * W + x) * 4, (y * W + x) * 4 + 3);
          return { data, width: W, height: H };
        },
      } as never;
    } as never);
    const boxes = [40, 200].map((x) => [x / W, 60 / H, 50 / W, 60 / H]);
    expect(stillThere(drawn([40, 200]), drawn([200]), boxes)).toEqual([false, true]);
    vi.restoreAllMocks();
  });

  it('is checked by the outlines of its props, also when one was painted beside its place', () => {
    const [W, H] = [336, 192];
    const drawn = (things: [from: number, value: number][]) => ({ naturalWidth: W, naturalHeight: H, things }) as unknown as HTMLImageElement;
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement & { things?: [number, number][] }) {
      return {
        drawImage: (picture: { things: [number, number][] }) => void (this.things = picture.things),
        getImageData: () => {
          const data = new Uint8ClampedArray(W * H * 4);
          for (const [from, value] of this.things!) for (let y = 60; y < 120; y++) data.fill(value, (y * W + from) * 4, (y * W + from + 50) * 4);
          return { data, width: W, height: H };
        },
      } as never;
    } as never);
    const boxes = [40, 200, 280].map((x) => [x / W, 60 / H, 50 / W, 60 / H]);
    const labels = drawn([[40, 1], [200, 2]]);
    expect(stillPainted(drawn([[40, 200], [200, 200]]), drawn([[205, 200]]), labels, [1, 2, 3], boxes)).toEqual([false, true, undefined]);
    const dark = drawn([[40, 60], [52, 30]]); // a dark thing with a brighter edge
    expect(stillPainted(dark, drawn([]), drawn([[40, 1]]), [1], boxes)).toEqual([false]);
    expect(stillPainted(dark, dark, drawn([[40, 1]]), [1], boxes)).toEqual([true]);
    vi.restoreAllMocks();
  });
});
