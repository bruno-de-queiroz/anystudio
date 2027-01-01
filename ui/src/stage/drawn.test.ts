import { describe, expect, it, vi } from 'vitest';
import { frameModel } from '../lib/prompts/picture';
import { pictureSignature } from '../lib/prompts/picture/signature';
import { plateKey } from '../lib/stage';
import { updateState } from '../model';
import { migrate } from '../model/migrate';
import { oldFilm } from '../model/sample';
import { arrangeFrame } from './arrange';
import { createDraw } from './drawn';
import { paintPlate } from './jobs';
import { fakeApi, ROOM, ROOM_CAM, stageFilm } from './sample';

vi.mock('../lib/stage', async (real) => ({ ...(await real<typeof import('../lib/stage')>()), castOf: () => ({ S: [], P: [], big: [], small: [], front: [] }), seesWindow: () => false }));

vi.mock('./arrange', async (real) => {
  const all = await real<typeof import('./arrange')>();
  return { ...all, arrangeFrame: vi.fn(all.arrangeFrame) };
});

vi.mock('./jobs', async (real) => ({ ...(await real<typeof import('./jobs')>()), frameRoom: async () => undefined, paintPlate: vi.fn() }));

const knobs = { model: 'qwen', mp: 1, seed: 1, random: false, layout: 'single' as const, lifelike: false, faces: true, control: 1, loras: {} };

const have = ['qwen', 'klein', 'h3image'].map((id) => ({ id: id as 'qwen' }));
const closed = { ...ROOM, geo: { ...ROOM.geo, box: { x: [-300, 300], z: [-400, 500], h: 300 } } };
const stood = (room: { i: string } | undefined, stage: object = { n: 'room', who: {}, sel: '' }) => updateState(stageFilm({ cam: ROOM_CAM, stage }), 'room', 'rooms', { room });

describe('the model of a frame', () => {
  it('is MiniMax H3 Image where a panorama shows the place, and Qwen elsewhere', () => {
    const open = { ...closed, geo: { ...closed.geo, box: { ...closed.geo.box, open: true } } };
    const ball = { ...open, geo: { ...open.geo, box: { ...open.geo.box, ball: { r: 900, y: 150 } } } };
    expect([closed, ball, open, undefined, { ...closed, i: 'older.png' }].map((room) => frameModel(stood(room), 1, have))).toEqual(['h3image', 'h3image', 'qwen', 'qwen', 'qwen']);
    expect(frameModel(stood(closed, { n: '', who: {}, sel: '' }), 1, have)).toBe('qwen');
  });

  it('is the one chosen for the film, and Qwen when its files are not there', () => {
    const p = stood(closed);
    const with_ = (pm: string) => ({ ...p, film: { ...p.film, pm } });
    expect(['qwen', 'klein', 'h3image'].map((pm) => frameModel(with_(pm), 1, have))).toEqual(['qwen', 'klein', 'h3image']);
    expect(frameModel(p, 1, have.slice(0, 2))).toBe('qwen');
    expect(frameModel(p, 1)).toBe('h3image'); // before the list is there
  });

  it('makes no picture out of date', () => {
    const p = stood(closed);
    expect(pictureSignature(p, 1)).toBe(pictureSignature({ ...p, film: { ...p.film, pm: 'qwen' } }, 1));
  });
});

describe('createDraw', () => {
  it('leaves a frame without a real place to the filler', async () => {
    const project = migrate(oldFilm());
    const draw = createDraw({ resources: () => ({}) as never, models: async () => [{ id: 'qwen', name: 'Qwen', posed: true }] });
    const got = await draw({ id: 'film', project }, { frame: project.frames[0]!.id, knobs });
    expect(got.scene).toBeUndefined();
    expect(got.models).toHaveLength(1);
    const request = { model: 'qwen' as const, prompt: '', images: ['a.png'], width: 8, height: 8 };
    await expect(got.fill(request as never)).resolves.toMatchObject({ images: ['a.png'] });
  });

  it('keeps the place that was painted for this camera', async () => {
    const cam = { ...ROOM_CAM, yaw: 20 };
    const plate = { k: plateKey({ id: 'room.png' }, cam, '16:9'), i: 'camera/room-1.png' };
    let project = stageFilm({ cam, stage: { n: 'room', who: {}, sel: '', plate } });
    const api = fakeApi();
    const jobs = { list: () => [], start: vi.fn(async () => undefined) };
    const film = { result: (edit: (p: typeof project) => typeof project) => void (project = edit(project)) };
    const draw = createDraw({ api, resources: () => ({ ready: async () => {}, picture: () => ({ naturalWidth: 1344, naturalHeight: 768 }) }) as never, models: async () => [] });
    const got = await draw({ id: 'film', project, work: { project: () => project, jobs, film } } as never, { frame: 1, knobs });
    await expect(got.fill({ model: 'qwen', prompt: '', images: [], place: '@stage', width: 8, height: 8 } as never)).resolves.toMatchObject({ place: 'camera/room-1.png' });
    expect(api.pictureGraph).not.toHaveBeenCalled();
    expect(jobs.start.mock.calls.map(([spec]: any) => spec.kind)).toEqual(['body']);
  });

  it.each([[7, undefined], [8, 8]])('paints the place of a frame without people again for another seed: %i', async (seed, wanted) => {
    const cam = { ...ROOM_CAM, yaw: 20 };
    const plate = { k: plateKey({ id: 'room.png' }, cam, '16:9'), i: 'camera/room-1.png' };
    let project = stageFilm({ cam, img: 'a.png', seeds: { 'a.png': 7 }, stage: { n: 'room', who: {}, sel: '', plate } });
    vi.mocked(paintPlate).mockReset().mockResolvedValue('camera/room-2.png');
    const jobs = { list: () => [], start: vi.fn(async () => undefined) };
    const film = { result: (edit: (p: typeof project) => typeof project) => void (project = edit(project)) };
    const draw = createDraw({ api: fakeApi(), resources: () => ({ ready: async () => {}, picture: () => ({ naturalWidth: 1344, naturalHeight: 768 }) }) as never, models: async () => [] });
    const got = await draw({ id: 'film', project, work: { project: () => project, jobs, film } } as never, { frame: 1, knobs: { ...knobs, seed } });
    await expect(got.fill({ place: '@stage', width: 8, height: 8 } as never)).resolves.toMatchObject({ place: wanted ? 'camera/room-2.png' : 'camera/room-1.png' });
    expect(vi.mocked(paintPlate).mock.calls.map((c) => c[4])).toEqual(wanted ? [wanted] : []);
  });

  it('draws the people while the place is painted', async () => {
    let project = stageFilm({ cam: { ...ROOM_CAM, yaw: 20 }, stage: { n: 'room', who: {}, sel: '' } });
    let painted!: (file: string) => void;
    vi.mocked(paintPlate).mockImplementation(async (_ctx, _frame, _text, sent) => {
      sent?.();
      return new Promise((r) => (painted = r));
    });
    const jobs = { list: () => [], start: vi.fn(async () => undefined) };
    const film = { result: (edit: (p: typeof project) => typeof project) => void (project = edit(project)) };
    const draw = createDraw({ api: fakeApi(), resources: () => ({ ready: async () => {}, picture: () => ({ naturalWidth: 1344, naturalHeight: 768 }) }) as never, models: async () => [] });
    const got = await draw({ id: 'film', project, work: { project: () => project, jobs, film } } as never, { frame: 1, knobs });
    const body = got.fill({ place: '@stage', width: 8, height: 8 } as never);
    painted('camera/room-2.png');
    await expect(body).resolves.toMatchObject({ place: 'camera/room-2.png' });
  });

  it.each([['qwen', 'h3image'], ['klein', 'klein']])('paints with the usual model of a place that is measured on the way: %s', async (model, used) => {
    let project = stood(undefined);
    const jobs = { list: () => [], start: vi.fn(async () => undefined) };
    const film = { result: (edit: (p: typeof project) => typeof project) => void (project = edit(project)) };
    vi.mocked(arrangeFrame).mockImplementationOnce(async () => void (project = stood(closed)));
    const draw = createDraw({ api: fakeApi(), resources: () => ({ ready: async () => {}, picture: () => ({ naturalWidth: 1344, naturalHeight: 768 }) }) as never, models: async () => have as never });
    const got = await draw({ id: 'film', project, work: { project: () => project, jobs, film } } as never, { frame: 1, knobs: { ...knobs, model } });
    expect(got.model).toBe(used);
  });
});
