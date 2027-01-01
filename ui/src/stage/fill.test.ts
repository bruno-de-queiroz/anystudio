// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFiller } from './fill';
import { updateState } from '../model';
import { fakeApi, fakeCanvas, figure, ROOM, stageFilm } from './sample';

const { castPicture, posePicture, wholeView } = vi.hoisted(() => ({ castPicture: vi.fn(), posePicture: vi.fn(), wholeView: vi.fn() }));
vi.mock('../lib/stage', async (real) => ({ ...(await real<typeof import('../lib/stage')>()), castPicture, posePicture, wholeView }));

const canvas = (width: number) => Object.assign(document.createElement('canvas'), { width, height: 1 });

function setup(data = stageFilm({ stage: { n: 'room', who: { mara: figure() }, sel: '' } })) {
  let project = data;
  const api = fakeApi();
  const resources = { cutOutsLoaded: vi.fn(async () => []) };
  const ctx = { id: 'one', project: () => project, api, resources: resources as never };
  return { api, ctx, change: (next: typeof data) => (project = next) };
}

const body = { images: ['@stage', '@one0r:mara', '@cast', 'kept.png'], spots: '@spots', width: 640, height: 360 };

beforeEach(() => {
  fakeCanvas();
  castPicture.mockReset().mockImplementation(async () => ({ picture: canvas(3), spots: canvas(4), front: canvas(7), frontSpots: canvas(8) }));
  posePicture.mockReset().mockImplementation(async () => ({ lines: canvas(5), body: canvas(6) }));
  wholeView.mockReset().mockImplementation(async () => canvas(9));
  HTMLImageElement.prototype.decode = async () => {};
});
afterEach(() => vi.restoreAllMocks());

describe('the pictures of a request', () => {
  it('uploads each named picture once, under the old names', async () => {
    const { api, ctx } = setup();
    const { fill } = createFiller();
    const place = vi.fn(async () => 'room.png');
    const out = await fill(ctx, 1, body, place);
    expect(out.images).toEqual(['room.png', 'mara.png', expect.stringMatching(/^camera\/cast-\d+\.png$/), 'kept.png']);
    expect(out.spots).toMatch(/^camera\/spots-\d+\.png$/);
    expect(api.upload).toHaveBeenCalledTimes(2);
    expect(api.upload.mock.calls[0]![4 as never]).toBe(true);
    await fill(ctx, 1, body, place);
    expect(castPicture).toHaveBeenCalledTimes(1);
    expect(api.upload).toHaveBeenCalledTimes(2);
  });

  it('draws the things in front of the people apart', async () => {
    const { ctx } = setup();
    const out = await createFiller().fill(ctx, 1, { front: '@front', front_spots: '@frontSpots', width: 640, height: 360 }, async () => 'room.png');
    expect(out).toMatchObject({ front: expect.stringMatching(/^camera\/front-\d+\.png$/), front_spots: expect.stringMatching(/^camera\/frontSpots-\d+\.png$/) });
  });

  it('draws the whole view once the panorama is there, sharper for a drawn film', async () => {
    const { ctx } = setup();
    const place = vi.fn(async () => {
      expect(wholeView).not.toHaveBeenCalled();
      return 'room.png';
    });
    const plain = await createFiller().fill(ctx, 1, { images: ['@whole', 'mara.png'], width: 640, height: 360 }, place);
    expect(plain.images).toEqual([expect.stringMatching(/^camera\/whole-\d+\.png$/), 'mara.png']);
    const sharp = await createFiller().fill(ctx, 1, { images: ['@sharp'], width: 640, height: 360 }, async () => 'room.png');
    expect(sharp.images).toEqual([expect.stringMatching(/^camera\/sharp-\d+\.png$/)]);
    expect(wholeView.mock.calls.map((x) => x.slice(2))).toEqual([[640, 360, false], [640, 360, true]]);
  });

  it('sends the panorama of the room, once it is there', async () => {
    const { ctx, change } = setup();
    const place = async () => {
      const film = stageFilm({ stage: { n: 'room', who: {}, sel: '' } });
      change(updateState(film, 'room', 'rooms', { room: { ...ROOM, pano: 'camera/panorama.png', flat: true } }));
      return 'room.png';
    };
    expect((await createFiller().fill(ctx, 1, { surfaces: '@panorama', width: 640, height: 360 }, place)).surfaces).toBe('camera/panorama.png');
  });

  it('draws a room from its plan', async () => {
    const { ctx } = setup();
    wholeView.mockClear();
    ctx.project = () => updateState(stageFilm({ stage: { n: 'room', who: {}, sel: '' } }), 'room', 'rooms', { room: { ...ROOM, geo: { ...ROOM.geo, box: { a: 0, x: [-200, 200], z: [0, 400], h: 250 } }, pano: 'camera/panorama.png', flat: true } });
    const out = await createFiller().fill(ctx, 1, { images: ['@plan'], width: 640, height: 360 }, async () => 'room.png');
    expect(out.images).toEqual([expect.stringMatching(/^camera\/plan-\d+\.png$/)]);
    expect(ctx.api.planOf).toHaveBeenCalledWith(ctx.id, { panorama: 'camera/panorama.png', sides: expect.objectContaining({ floor: expect.any(Array), far: expect.any(Array) }) });
    expect(wholeView.mock.calls[0]).toMatchObject([{ place: { panoUrl: 'camera/plan.png' } }, {}, 640, 360, true]);
  });

  it('draws them again when a figure has moved', async () => {
    const { ctx, change } = setup();
    const { fill } = createFiller();
    await fill(ctx, 1, body, async () => 'room.png');
    change(stageFilm({ stage: { n: 'room', who: { mara: figure({ x: 1 }) }, sel: '' } }));
    await fill(ctx, 1, body, async () => 'room.png');
    expect(castPicture).toHaveBeenCalledTimes(2);
  });

  it('draws each person alone, as lines and as a mannequin', async () => {
    const { ctx } = setup();
    const { fill } = createFiller();
    const person = { look: '@one0r:mara', lines: '@lines:mara', at: [1, 2, 3, 4] as [number, number, number, number], words: 'Add' };
    const request = { people: [{ ...person, body: '@body:mara' }, person], width: 640, height: 360 };
    const out = await fill(ctx, 1, request, async () => 'room.png');
    const lines = expect.stringMatching(/^camera\/lines-\d+\.png$/);
    expect(out.people).toEqual([
      { ...person, look: 'mara.png', lines, body: expect.stringMatching(/^camera\/mannequin-\d+\.png$/) },
      { ...person, look: 'mara.png', lines },
    ]);
    expect(posePicture.mock.calls.map((x) => [x[2], x[4]])).toEqual([['mara', false], ['mara', true]]);
  });

  it('tries a failed upload again', async () => {
    const { api, ctx } = setup();
    const { fill } = createFiller();
    api.upload.mockRejectedValueOnce(new Error('no'));
    const request = { images: ['@view'], width: 640, height: 360 };
    await expect(fill(ctx, 1, request, async () => '')).rejects.toThrow('no');
    await expect(fill(ctx, 1, request, async () => '')).resolves.toMatchObject({ images: [expect.stringMatching(/^camera\/blocks-/)] });
  });
});
