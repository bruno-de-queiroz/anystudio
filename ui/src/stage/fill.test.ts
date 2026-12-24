// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFiller } from './fill';
import { fakeApi, fakeCanvas, figure, stageFilm } from './sample';

const nodePictures = vi.hoisted(() => vi.fn());
vi.mock('../lib/stage', async (real) => ({ ...(await real<typeof import('../lib/stage')>()), nodePictures }));

const canvas = (width: number) => Object.assign(document.createElement('canvas'), { width, height: 1 });

function setup(data = stageFilm({ stage: { n: 'room', who: { mara: figure() }, sel: '' } })) {
  let project = data;
  const api = fakeApi();
  const resources = { cutOutsLoaded: vi.fn(async () => []) };
  const ctx = { id: 'one', project: () => project, api, resources: resources as never };
  return { api, ctx, change: (next: typeof data) => (project = next) };
}

const body = { images: ['@stage', '@one0r:mara', '@map', 'kept.png'], poses: '@poses', spots: '@spots', width: 640, height: 360 };

beforeEach(() => {
  fakeCanvas();
  nodePictures.mockReset().mockImplementation(async () => ({ poses: canvas(2), map: canvas(3), spots: canvas(4) }));
});
afterEach(() => vi.restoreAllMocks());

describe('the pictures of a request', () => {
  it('uploads each named picture once, under the old names', async () => {
    const { api, ctx } = setup();
    const { fill } = createFiller();
    const place = vi.fn(async () => 'room.png');
    const out = await fill(ctx, 1, body, place);
    expect(out.images).toEqual(['room.png', 'mara.png', expect.stringMatching(/^camera\/map-\d+\.png$/), 'kept.png']);
    expect(out.poses).toMatch(/^camera\/poses-\d+\.png$/);
    expect(out.spots).toMatch(/^camera\/spots-\d+\.png$/);
    expect(api.upload).toHaveBeenCalledTimes(3);
    expect(api.upload.mock.calls[0]![4 as never]).toBe(true);
    await fill(ctx, 1, body, place);
    expect(nodePictures).toHaveBeenCalledTimes(1);
    expect(api.upload).toHaveBeenCalledTimes(3);
  });

  it('draws them again when a figure has moved', async () => {
    const { ctx, change } = setup();
    const { fill } = createFiller();
    await fill(ctx, 1, body, async () => 'room.png');
    change(stageFilm({ stage: { n: 'room', who: { mara: figure({ x: 1 }) }, sel: '' } }));
    await fill(ctx, 1, body, async () => 'room.png');
    expect(nodePictures).toHaveBeenCalledTimes(2);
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
