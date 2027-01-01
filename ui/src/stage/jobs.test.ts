// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lensOf } from '../lib/poses';
import { asPhotographed } from '../lib/stage';
import { createFinish, type FinishContext } from '../state';
import { fakeBackend } from '../state/fake';
import { createFilm } from '../state/film';
import { createJobs } from '../state/jobs';
import { addView, updateState, type Project } from '../model';
import { applyScene, swapScene } from './apply';
import { measureBody, measureSolids, weakSheet } from './bodies';
import type { StageContext } from './context';
import { movesFrom, withMoves } from './scene';
import { arrange, cameraIn, movedIn, propIn, propOut, pinProp, propsAsSeen, propsInPicture, propsInScenario, settle, syncHeights } from './edits';
import { frameCommands } from './frame-commands';
import { frameRoom, readPlace, setPose } from './jobs';
import { fitPlace } from './measured';
import { emptyRoom, keepViews, namedOf, paintRoom, withoutPicture, shapeRoom } from './panorama';
import { backgroundOf, bodyOf, pinsIn, placeRoom, propsOf, sceneOfFrame, sizeOfRoom, stageFrame, stageResolved, type Room } from './scene';
import { fakeApi, fakeCanvas, figure, ROOM, ROOM_CAM, stageFilm } from './sample';
import { createStageTools, readScene } from './tools';

// what the models saw in a real picture: a woman, and a small girl nearer to the camera, whom they took for a far adult
const SEEN = { yaw: 20.7, pitch: 20.2, dist: 4.4, lens: 29, ty: 0.76 };
const ADULT = [[0.428, 1.411, 0.528], [0.385, 1.32, 0.366], [0.219, 1.283, 0.335], [0.185, 1.025, 0.348], [0.172, 0.797, 0.433], [0.532, 1.27, 0.321], [0.584, 1.021, 0.298], [0.642, 0.856, 0.466], [0.29, 0.816, 0.338], [0.275, 0.423, 0.307], [0.271, 0.068, 0.214], [0.428, 0.812, 0.353], [0.422, 0.426, 0.434], [0.427, 0.06, 0.392]];
const CHILD = [[0.056, 0.268, -0.357], [0.063, 0.084, -0.269], [0.204, 0.055, -0.231], [0.266, -0.164, -0.212], [0.281, -0.184, -0.417], [-0.081, 0.04, -0.232], [-0.137, -0.181, -0.231], [-0.138, -0.179, -0.441], [0.113, -0.397, -0.291], [0.106, -0.739, -0.378], [0.118, -1.044, -0.362], [-0.011, -0.396, -0.286], [-0.043, -0.737, -0.37], [-0.068, -1.042, -0.354]];

async function open(data = stageFilm()) {
  const backend = fakeBackend({ one: data });
  const { store, actions } = createFilm(backend);
  const api = fakeApi();
  const stage = createStageTools({ placeText: () => 'the empty place', api });
  const finish = createFinish({ collect: async () => 'camera/room.png', upload: api.upload, stage, look: () => {} });
  const context = () => ({ id: 'one', film: actions, project: () => store.get().project, toast: () => {}, jobs: jobs.actions }) as FinishContext;
  const jobs = createJobs({ backend, finish: (job, entry) => finish(job, entry, context()), failed: () => {} });
  await actions.open('one');
  jobs.openFilm('one');
  const ctx: StageContext = { id: 'one', project: () => store.get().project, film: actions, jobs: jobs.actions, api, resources: undefined as never };
  async function answer(outputs: object) {
    await vi.advanceTimersByTimeAsync(0);
    const id = backend.queued[0]!;
    backend.finish(id);
    backend.done[id]!.outputs = outputs as Record<string, unknown>;
    await vi.advanceTimersByTimeAsync(1100);
  }
  return { ctx, api, stage, store, actions, backend, context, answer, frame: () => stageFrame(store.get().project, 1)! };
}

const found = (value: unknown) => ({ found: { storyboard: [JSON.stringify(value)] } });
const placed = (who: object, more: object = {}) => stageFilm({ img: 'frame.png', stage: { n: 'room', who, sel: '', ...more } });

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('the stage of a frame', () => {
  it('starts in the place of its background with everybody in it, in the pose they had', () => {
    const p = arrange(stageFilm(), 1);
    expect(stageFrame(p, 1)!.stage).toMatchObject({ n: 'room', who: { mara: { h: 1.6 } } });
    expect(arrange(p, 1)).toBe(p);
    const sat = arrange(stageFilm({ stage: { n: 'other', who: { mara: figure({ x: 3, ps: 'sit', ph: 1 }) }, sel: '' } }), 1);
    expect(stageFrame(sat, 1)!.stage!.who['mara']).toMatchObject({ ps: 'sit', ph: 1 });
    expect(stageFrame(sat, 1)!.stage!.who['mara']!.x).not.toBe(3);
  });

  it('gives the painter the figures of a plain room that nobody touched', () => {
    const p = settle(arrange(stageFilm(), 1, true), 1);
    expect(stageFrame(p, 1)).toMatchObject({ stage: { mine: 1 }, figs: [{ n: 'mara' }] });
    expect(settle(p, 1)).toBe(p);
  });

  it('is a plain room without a shape, with the characters in it', () => {
    const stage = stageFrame(arrange(stageFilm(), 1, true), 1)!.stage!;
    expect(stage.n).toBe('');
    expect(stage.who['mara']!.h).toBe(1.6);
  });

  it('gives everybody the height of their asset, and marks the picture', () => {
    const p = syncHeights(placed({ mara: figure({ h: 1.2 }) }));
    expect(stageFrame(p, 1)).toMatchObject({ old: true, stage: { who: { mara: { h: 1.6 } } } });
    expect(syncHeights(p)).toBe(p);
  });
});

describe('the jobs', () => {
  it('reads the shape of a place once', async () => {
    const data = stageFilm();
    delete (data.assets[0]!.states[0] as { room?: unknown }).room;
    const t = await open(data);
    const background = () => backgroundOf(stageResolved(t.store.get().project, 1))!;
    const reading = readPlace(t.ctx, 1, background());
    await t.answer(found({ items: [], geo: ROOM.geo, cam: ROOM.cam, shape: btoa('png') }));
    await expect(reading).resolves.toMatchObject({ i: 'room.png', shape: expect.stringMatching(/^camera\/shape-/) });
    await readPlace(t.ctx, 1, background());
    expect(t.api.extractGraph).toHaveBeenCalledTimes(1);
  });

  it('measures a place again, and its frames keep their view of it', async () => {
    const moved = { ...ROOM_CAM, yaw: 30, dist: 4, tx: 1 };
    const data = placed({ mara: figure({ x: 0.5, z: 1 }), kid: figure({ x: 1, z: -1, y: 0.4 }) }, {});
    data.frames.push({ ...structuredClone(data.frames[0]!), id: 2, cam: moved } as never);
    const t = await open(data);
    // the same photo, half as big again: seen from its camera, everything is 1.5 times as far away
    const eye = lensOf(ROOM_CAM, 16, 9).eye;
    const cam = { ...ROOM_CAM, ty: 1.5 * eye[1] - (eye[1] - 0.95) };
    const now = lensOf(cam, 16, 9).eye;
    const far = (p: number[]) => p.map((v, i) => 100 * (now[i]! + 1.5 * (v / 100 - eye[i]!)));
    const commands = frameCommands({ ctx: t.ctx, frame: 1, toast: (x: object) => toasts.push(x), fail: (e: unknown) => { throw e; } } as never);
    const toasts: { undo?: () => void }[] = [];
    commands.measurePlace();
    await t.answer(found({ items: [], geo: { ...ROOM.geo, p: ROOM.geo.p.map(far) }, cam, shape: btoa('new') }));
    expect(t.api.extractGraph.mock.calls[0]).toMatchObject(['one', { image: 'room.png', empty: true, seed: expect.any(Number) }]);
    expect(t.frame()).toMatchObject({ cam, old: true });

    const spot = (c: Parameters<typeof lensOf>[0], p: { x: number; y?: number; z: number }) => lensOf(c, 1600, 900).toScreen([p.x, p.y ?? 0, p.z]);
    const second = () => stageFrame(t.store.get().project, 2)!;
    for (const id of ['mara', 'kid']) {
      const [was, is] = [stageFrame(data, 1)!.stage!.who[id]!, t.frame().stage!.who[id]!];
      const [a, b] = [spot(ROOM_CAM, was), spot(cam, is)];
      expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(4);
      expect(b[2] / a[2]).toBeCloseTo(1.5, 1);
      expect(is.h).toBe(was.h);
      const [c, d] = [spot(moved, was), spot(second().cam!, second().stage!.who[id]!)];
      expect(Math.hypot(c[0] - d[0], c[1] - d[1])).toBeLessThan(4);
    }
    toasts[0]!.undo!();
    expect(t.frame().cam).toEqual(ROOM_CAM);
    expect(t.frame().stage!.who['mara']!.x).toBeCloseTo(0.5, 1);
  });

  it('says how big a place is, and says nothing of a room outdoors', () => {
    const box = { x: [-300, 400], z: [-500, 480], h: 310 };
    const room = (more: object) => ({ ...ROOM, cam: { ...ROOM_CAM, ty: 0.5 }, geo: { ...ROOM.geo, box: { ...box, ...more } } }) as never;
    expect(sizeOfRoom(room({}))).toBe('The camera is 1.02 m above the floor. The room is about 7.0 by 9.8 m, and 3.1 m high.');
    expect(sizeOfRoom(room({ open: true }))).toBe('The camera is 1.02 m above the floor.');
  });

  it('keeps a place as it was when it could not be measured', async () => {
    const t = await open(placed({ mara: figure() }));
    const failed = vi.fn();
    frameCommands({ ctx: t.ctx, frame: 1, toast: vi.fn(), fail: failed } as never).measurePlace();
    await t.answer(found({ items: [], geo: { ...ROOM.geo, p: [null] }, cam: ROOM.cam }));
    expect(failed).toHaveBeenCalled();
    expect(backgroundOf(stageResolved(t.store.get().project, 1))!.state).toMatchObject({ room: ROOM });
  });

  it('paints the things of a place close up once, before the first other camera', async () => {
    fakeCanvas();
    const data = placed({ mara: figure() });
    Object.assign(data.assets[0]!.states[0]!, { room: { ...ROOM, geo: { ...ROOM.geo, box: { x: [-300, 300], z: [-400, 500], h: 300, open: true } }, things: [[0.2, 0.4, 0.1, 0.1]] } });
    data.frames.push({ ...structuredClone(data.frames[0]!), id: 2 });
    const t = await open(data);
    const both = Promise.all([frameRoom(t.ctx, 1), frameRoom(t.ctx, 2)]);
    await t.answer({});
    for (const room of await both) expect(room).toMatchObject({ i: 'room.png', sharp: 'camera/room.png' });
    await frameRoom(t.ctx, 1);
    expect(t.api.sharpGraph.mock.calls).toEqual([['one', { image: 'room.png', things: [[0.2, 0.4, 0.1, 0.1]], seed: expect.any(Number) }]]);
    vi.restoreAllMocks();
  });

  it('paints a closed room all around once, for all its frames, and nothing outdoors', async () => {
    fakeCanvas();
    const inside = (more: object) => ({ ...ROOM, geo: { ...ROOM.geo, box: { x: [-300, 300], z: [-400, 500], h: 300, ...more } } });
    const film = (more: object) => {
      const data = placed({ mara: figure() });
      Object.assign(data.assets[0]!.states[0]!, { room: inside(more), wear: 'At night' });
      data.frames.push({ ...structuredClone(data.frames[0]!), id: 2 });
      return data;
    };
    const resources = { ready: async () => {}, shape: () => null, picture: () => ({ naturalWidth: 16, naturalHeight: 9 }) } as never;
    const t = await open(film({}));
    const ctx = { ...t.ctx, resources };
    const data = () => t.store.get().project;
    const both = Promise.all([frameRoom(ctx, 1), frameRoom(ctx, 2)]);
    await t.answer({});
    for (const room of await both) expect(room).toMatchObject({ i: 'room.png', pano: 'camera/room.png' });
    expect(t.api.roomGraph.mock.calls).toEqual([['one', { pictures: [{ image: 'room.png', cam: ROOM.cam }], box: { x: [-300, 300], z: [-400, 500], h: 300 }, seed: expect.any(Number) }]]);
    await frameRoom(ctx, 1);
    expect(t.api.roomGraph).toHaveBeenCalledTimes(1);
    const pano = () => (backgroundOf(stageResolved(t.store.get().project, 1))!.state.room as { pano?: string }).pano;
    t.actions.result((p) => ({ ...p, assets: p.assets.map((a) => ({ ...a, states: a.states.map((s) => (s.room ? { ...s, room: { ...s.room, pano: 'camera/old.png' } } : s)) })) }));
    const toasts: { undo?: () => void }[] = [];
    const again = paintRoom({ ...ctx, toast: (x) => void toasts.push(x) }, backgroundOf(stageResolved(data(), 1))!.asset.id, backgroundOf(stageResolved(data(), 1))!.state.id);
    await t.answer({});
    await again;
    expect(pano()).toBe('camera/room.png');
    const seeds = () => (t.api.roomGraph.mock.calls as unknown[][]).map((c) => (c[1] as { seed: number }).seed);
    expect(seeds()[1]).toBe(seeds()[0]! + 1);
    expect(backgroundOf(stageResolved(data(), 1))!.state.room).toMatchObject({ r: seeds()[1] });
    toasts[0]!.undo!();
    expect(pano()).toBe('camera/old.png');
    const late = paintRoom({ ...ctx, toast: () => {} }, backgroundOf(stageResolved(data(), 1))!.asset.id, backgroundOf(stageResolved(data(), 1))!.state.id);
    await vi.waitFor(() => expect(t.api.roomGraph).toHaveBeenCalledTimes(3));
    const sized = (z: number) => t.actions.result((p) => ({ ...p, assets: p.assets.map((a) => ({ ...a, states: a.states.map((s) => (s.room ? { ...s, room: { ...s.room, geo: { ...ROOM.geo, box: { x: [-300, 300], z: [-400, z], h: 300 } } } } : s)) })) }));
    sized(700);
    await t.answer({});
    await late;
    expect(pano()).toBe('camera/old.png');
    sized(500);
    const { asset, state } = backgroundOf(stageResolved(data(), 1))!;
    const room = () => backgroundOf(stageResolved(data(), 1))!.state.room as unknown as Room;
    const cam = { ...ROOM.cam, yaw: 180 };
    t.actions.result((p) => addView(p, asset.id, state.id, { n: 'The beds', i: 'beds.png', made: { camera: { cam, i: 'room.png' } } }).project);
    const keep = () => keepViews({ ...ctx, toast: (x) => void toasts.push(x) }, asset.id, state.id);
    const kept = keep();
    await t.answer(found({ shape: btoa('shape'), walls: [null, null, null, 450] }));
    await t.answer({});
    await kept;
    expect((t.api.depthGraph.mock.calls as unknown[][])).toEqual([['one', { image: 'beds.png', cam, turn: 0 }]]);
    expect(room()).toMatchObject({ pano: 'camera/room.png', laid: ['beds.png'], depths: { 'beds.png': { cam, walls: [null, null, null, 450], shape: expect.stringMatching(/^camera\/shape-/) } } });
    expect(sceneOfFrame(data(), 1, (file) => file).place).toMatchObject({ geo: { box: { z: [-400, 450] } }, views: [{ url: 'beds.png' }] });
    expect((t.api.roomGraph.mock.calls as unknown[][]).at(-1)![1]).toMatchObject({ pictures: [{ image: 'room.png' }, { image: 'beds.png', cam, walls: [null, null, null, 450] }], seed: expect.any(Number) });
    expect(t.api.pictureGraph).not.toHaveBeenCalled();
    const asked = t.api.roomGraph.mock.calls.length;
    t.actions.result((p) => addView(p, asset.id, state.id, { n: 'Not saved', i: 'moved.png', made: { camera: { cam: { ...cam, yaw: 90 }, i: 'room.png', props: { lamp: figure() } } } }).project);
    await keep();
    expect(t.api.roomGraph).toHaveBeenCalledTimes(asked);
    const out = await open(film({ open: true }));
    const wide = { ...out.ctx, resources };
    expect(await frameRoom(wide, 1)).not.toHaveProperty('pano');
    expect(out.api.pictureGraph).not.toHaveBeenCalled();
    const at = backgroundOf(stageResolved(out.store.get().project, 1))!;
    const size = { shape: 'ball' as const, radius: 20, wide: 6, deep: 9, high: 3 };
    const shaped = shapeRoom({ ...wide, toast: () => {} }, at.asset.id, at.state.id, size);
    await out.answer({});
    await shaped;
    const place = () => backgroundOf(stageResolved(out.store.get().project, 1))!.state.room as unknown as Room;
    expect(place()).toMatchObject({ pano: 'camera/room.png', geo: { box: { ball: { r: 2000 } } } });
    expect(place().flat).toBeUndefined();
    expect(await frameRoom(wide, 1)).toHaveProperty('pano');
    out.actions.result((p) => addView(p, at.asset.id, at.state.id, { n: 'Behind', i: 'behind.png', made: { camera: { cam, i: 'room.png' } } }).project);
    const behind = keepViews({ ...wide, toast: () => {} }, at.asset.id, at.state.id);
    await out.answer(found({ shape: btoa('shape'), walls: [null, null, null, null] }));
    await out.answer({});
    await behind;
    expect(place()).toMatchObject({ pano: 'camera/room.png', laid: ['behind.png'] });
    expect(out.api.roomGraph).toHaveBeenLastCalledWith('one', { pictures: [{ image: 'room.png', cam: ROOM.cam }, { image: 'behind.png', cam, walls: [null, null, null, null] }], box: expect.objectContaining({ ball: { x: 0, z: 495, r: 2000 } }), seed: expect.any(Number) });
    const shaped2 = shapeRoom({ ...wide, toast: () => {} }, at.asset.id, at.state.id, []);
    await vi.waitFor(() => expect(place().geo.box).toMatchObject({ loop: [], own: true }));
    await vi.waitFor(() => expect((out.api.roomGraph.mock.calls as unknown[][]).at(-1)![1]).toMatchObject({ box: { loop: [] } }));
    const asks = (out.api.roomGraph.mock.calls as unknown[][]).at(-1)![1] as { box: { x: [number, number]; z: [number, number] } };
    const loop = [[0, 0], [600, 0], [600, 300], [300, 300], [300, 900], [0, 900]];
    await out.answer(found({ ...asks.box, loop }));
    await shaped2;
    expect(place()).toMatchObject({ pano: 'camera/room.png', flat: 'loop', geo: { box: { loop } } });
    expect(await frameRoom(wide, 1)).toHaveProperty('pano');
    const boxed = shapeRoom({ ...wide, toast: () => {} }, at.asset.id, at.state.id, [[0, 0], [600, 0], [600, 900], [0, 900]]);
    await vi.waitFor(() => expect(place().geo.box).not.toHaveProperty('loop'));
    expect(sceneOfFrame(out.store.get().project, 1, (file) => file).place).not.toHaveProperty('pano');
    await out.answer({});
    await boxed;
    expect(place()).toMatchObject({ pano: 'camera/room.png', flat: true });
    expect(out.api.pictureGraph).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('knows a pose of the list, and reads any other from a picture one time', async () => {
    const t = await open(placed({ mara: figure() }));
    await setPose(t.ctx, 1, 'mara', 'walk');
    expect(t.frame().stage!.who['mara']).toMatchObject({ ps: 'walk', ph: 1 });
    expect(t.api.poseGraph).not.toHaveBeenCalled();
    const joints = Array.from({ length: 14 }, (_, i) => [i / 20, 1 - i / 20, 0]);
    const posing = setPose(t.ctx, 1, 'mara', 'waves  with both arms');
    await t.answer(found({ items: [{ fig: joints }] }));
    await posing;
    expect(t.frame().stage!.who['mara']).toMatchObject({ ps: 'say', say: 'waves with both arms' });
    await setPose(t.ctx, 1, 'mara', 'waves with both arms');
    expect(t.api.poseGraph).toHaveBeenCalledTimes(1);
  });

  it('reads a picture only when it was not read', async () => {
    const t = await open(stageFilm({ img: 'frame.png', links: [{ a: 'mara', s: 'maras' }] }));
    const reading = readScene(1, t.context(), t.api);
    await t.answer(found({ cam: { lens: 50, yaw: 10 }, items: [{ t: 'Character', n: 'Mara', fig: [[0, 0, 0]] }] }));
    await reading;
    expect(t.frame()).toMatchObject({ seen: 'frame.png', figs: [{ n: 'mara' }], cam: { lens: 50, yaw: 10 } });
    expect(t.api.extractGraph.mock.calls[0]).toMatchObject(['one', { image: 'frame.png', known: [], people: [['Mara', 'adult']] }]);
    expect(readScene(1, t.context(), t.api)).toBeUndefined();
  });

  it('keeps the camera of a frame in a real place', () => {
    const p = placed({ mara: figure() });
    const out = applyScene(p, 1, { cam: { lens: 85, yaw: 40 }, items: [] });
    expect(stageFrame(out, 1)).toMatchObject({ seen: 'frame.png', cam: { lens: 35 } });
  });

  it('puts the people of the last picture of a clip where they stand in it, seen from the same camera', () => {
    const camera = { yaw: 22, pitch: 21, dist: 6.12, lens: 35, ty: 0.754, tx: -1.351, tz: 0.415 };
    const data = placed({ mara: figure(), kid: figure({ h: 1.03 }) }, { follow: 1 });
    data.assets.push({ ...data.assets[1]!, id: 'kid', n: 'Kid', states: [{ ...data.assets[1]!.states[0]!, id: 'kids' }] });
    data.film.format = '1.85:1';
    Object.assign(data.frames[0]!, { cam: camera, links: [...data.frames[0]!.links!, { a: 'kid', s: 'kids' }] });
    const out = stageFrame(applyScene(data, 1, { cam: SEEN, items: [{ t: 'Character', n: 'Mara', fig: ADULT }, { t: 'Character', n: 'Kid', fig: CHILD }] }), 1)!;
    const { mara, kid } = out.stage!.who;
    expect(out.cam).toEqual(camera);
    expect(out.stage!.follow).toBeUndefined();
    expect([mara!.ps, kid!.ps]).toEqual(['pic', 'pic']);
    const lens = lensOf(camera, 1376, 736);
    expect(lens.toScreen([kid!.x, 0, kid!.z])[2]).toBeLessThan(lens.toScreen([mara!.x, 0, mara!.z])[2] - 0.5);
    for (const [who, x] of [[mara!, 752], [kid!, 720]] as const) expect(Math.abs(lens.toScreen([who.x, who.h / 2, who.z])[0] - x)).toBeLessThan(40);
  });

  it('puts a found thing exactly where the picture shows it, on the floor or hanging, and learns its size', () => {
    const prop = (id: string, more = {}) => ({ id, t: 'Prop', n: id, states: [{ id: `${id}s`, n: 'Default', views: [{ id: `${id}v`, n: '', i: `${id}.png` }] }], ...more }) as never;
    const data = placed({ mara: figure() }, { out: { stove: 1 } });
    data.assets.push(prop('stove'), prop('lamp'), prop('cup', { tall: 0.12 }));
    data.frames[0]!.links!.push(...['stove', 'lamp', 'cup'].map((a) => ({ a, s: `${a}s` })));
    const cam = { ...ROOM.cam, yaw: 20 };
    const [W, H] = [1344, 768];
    const lens = lensOf(cam, W, H);
    const spots = { stove: { b: [0.2, 0.5, 0.15, 0.25], z: 9 }, lamp: { b: [0.45, 0.05, 0.05, 0.12], z: 1 }, cup: { b: [0.6, 0.6, 0.02, 0.03] } };
    Object.assign(data.frames[0]!, { at: { img: 'frame.png', cam }, spots: { img: 'frame.png', eye: lens.eye[1] / 2, at: spots } });
    const out = propsInPicture(data, 1);
    const { who, out: left } = stageFrame(out, 1)!.stage!;
    for (const [id, { b }] of Object.entries(spots) as [string, { b: number[] }][]) {
      const p = who[id]!;
      const foot = lens.toScreen([p.x, p.y!, p.z]);
      const top = lens.toScreen([p.x, p.y! + p.h, p.z]);
      expect(Math.abs(foot[0] - (b[0]! + b[2]! / 2) * W)).toBeLessThan(2);
      expect(Math.abs(foot[1] - (b[1]! + b[3]!) * H)).toBeLessThan(2);
      expect(Math.abs(top[1] - b[1]! * H)).toBeLessThan(2);
    }
    expect(who['stove']!.y).toBeCloseTo(0);
    expect(lens.toScreen([who['lamp']!.x, who['lamp']!.y!, who['lamp']!.z])[2]).toBeCloseTo(2, 1);
    expect(who['cup']!.h).toBe(0.12);
    expect(out.assets.find((a) => a.id === 'stove')!.tall).toBe(who['stove']!.h);
    expect(left).toEqual({});
    expect(syncHeights(out)).toBe(out);
    expect(propsInPicture({ ...data, frames: data.frames.map((f) => ({ ...f, img: 'other.png' })) }, 1)).toMatchObject({ frames: [{ stage: { who: { mara: {} } } }] });
  });

  it('keeps the found things in the scenario, and a new measure of it takes them along', () => {
    const prop = { id: 'stove', t: 'Prop', n: 'Stove', states: [{ id: 'stoves', n: 'Default', views: [{ id: 'stovev', n: '', i: 'stove.png' }] }] } as never;
    const data = placed({}, {});
    data.assets.push(prop);
    const out = propsInScenario(data, 'room', 'rooms', { img: ROOM.i, at: { stove: { b: [0.2, 0.5, 0.15, 0.25] } } });
    const pins = (p: typeof out) => propsOf(p.assets, p.assets.find((a) => a.id === 'room')!.states[0]);
    const { stove } = pins(out).who;
    const [W, H] = [1344, 768];
    const seen = (cam: typeof ROOM.cam, p = stove!) => lensOf(cam, W, H).toScreen([p.x, p.y ?? 0, p.z]);
    expect(Math.abs(seen(ROOM.cam)[0] - 0.275 * W)).toBeLessThan(6);
    expect(Math.abs(seen(ROOM.cam)[1] - 0.75 * H)).toBeLessThan(6);
    expect(out.frames).toEqual(data.frames);

    const cam = { ...ROOM.cam, dist: ROOM.cam.dist * 2 };
    const fitted = fitPlace(out, updateState(out, 'room', 'rooms', { room: { ...ROOM, cam } }), 'room', 'rooms');
    expect(Math.abs(seen(cam, pins(fitted).who['stove'])[0] - seen(ROOM.cam)[0])).toBeLessThan(6);

    const round = { ...ROOM, geo: { ...ROOM.geo, box: { x: [-300, 300], z: [-400, 500], h: 300, ball: { x: 0, z: 0, r: 2000 } } } };
    const other = { ...ROOM.cam, yaw: ROOM.cam.yaw + 90 };
    const viewed = [ROOM.cam, other].reduce((p, c, k) => addView(p, 'room', 'rooms', { n: `${k}`, i: `${k}.png`, made: { camera: { cam: c, i: ROOM.i } } }).project, updateState(out, 'room', 'rooms', { room: round }));
    const again = fitPlace(viewed, updateState(viewed, 'room', 'rooms', { room: { ...round, cam, geo: { ...round.geo, box: { x: [-300, 300], z: [-400, 500], h: 300, open: true } } } }), 'room', 'rooms');
    const kept = again.assets.find((a) => a.id === 'room')!.states[0]!;
    expect(kept.room).toMatchObject({ cam, geo: { box: { ball: { r: 2000 } } } });
    expect(kept.views.slice(1).map((v) => (v.made as { camera: { cam: object } }).camera.cam)).toMatchObject([cam, { yaw: other.yaw, pitch: other.pitch }]);

    const { yaw } = ROOM.cam;
    const turned = { ...ROOM.cam, yaw: (yaw + 180) % 360 };
    const spots = { img: 'back.png', at: { stove: { b: [0.2, 0.5, 0.15, 0.25] } } };
    const from = (camera?: object) => pins(propsInScenario(addView(data, 'room', 'rooms', { n: 'Back', i: 'back.png', made: { camera } }).project, 'room', 'rooms', spots)).who['stove']!;
    expect(Math.abs(seen(turned, from({ cam: turned, i: ROOM.i }))[0] - 0.275 * W)).toBeLessThan(6);
    expect(from()).toMatchObject({ x: expect.any(Number), z: expect.any(Number) });

    expect(pins(pinProp(data, 'room', 'rooms', 'stove')).who['stove']).toMatchObject({ x: expect.any(Number), z: expect.any(Number) });
    expect(pins({ ...out, assets: out.assets.filter((a) => a.id !== 'stove') }).who).toEqual({});
  });

  it('puts the found things where they were measured in the photo, but not one that somebody moved', () => {
    const solid = { i: 'x.png', wide: 1, deep: 0.5, full: 1, sides: [], shape: 's.png', look: 'l.png' };
    const prop = (id: string) => ({ id, t: 'Prop', n: id, states: [{ id: `${id}s`, n: 'Default', solid, views: [{ id: `${id}v`, n: '', i: 'x.png', made: { sheet: 'grid' } }] }] });
    const data = updateState(placed({}, {}), 'room', 'rooms', { room: { ...ROOM, geo: { ...ROOM.geo, box: { x: [-400, 400], z: [-400, 900], h: 300 } } } });
    data.assets.push(prop('desk') as never, prop('lamp') as never);
    const b = { b: [0.4, 0.5, 0.1, 0.25] };
    const start = propsInScenario(data, 'room', 'rooms', { img: ROOM.i, at: { desk: b, lamp: b } });
    const props = (p: Project) => p.assets.find((a) => a.id === 'room')!.states[0]!.props as Record<string, { x: number; z: number; h: number; t?: number; was?: number[] }>;
    const moved = updateState(start, 'room', 'rooms', { props: { ...props(start), lamp: { ...props(start)['lamp']!, x: 2 } } as never });
    const spot = { x: 0.3, y: 0.6, z: -0.4, t: 80, h: 1.3, form: [1.1, 0.4] as [number, number] };
    const turned = updateState(start, 'room', 'rooms', { props: { ...props(start), lamp: { ...props(start)['lamp']!, t: 10 } } as never });
    expect(props(propsAsSeen(turned, 'room', 'rooms', { lamp: spot }))['lamp']).toEqual(props(turned)['lamp']);
    const out = propsAsSeen(moved, 'room', 'rooms', { desk: spot, lamp: spot });
    const { desk, lamp } = props(out);
    expect(desk).toMatchObject({ y: 0.6, t: 80, h: 1.3, was: [desk!.x, desk!.z, 80], form: { i: 'x.png', wide: 1.1, deep: 0.4 } });
    expect(Math.hypot(desk!.x - spot.x, desk!.z - spot.z)).toBeLessThan(0.75);
    expect(lamp).toEqual(props(moved)['lamp']);
    expect(out.assets.find((a) => a.id === 'desk')).toMatchObject({ tall: 1.3 });
  });

  it('names the props in a picture and the edge that cuts them off, but not one of which only a sliver is left', () => {
    const card = (name: string, x: number, w: number) => ({ prop: { id: name, name } as never, x, y: 40, w, h: 20 });
    const cards = [card('round rug', -95, 100), card('stool 2', -5, 10), card('chair', -90, 100), card('shelf', 50, 20)];
    expect(namedOf(cards, [0.002, 0.004, 0.1, 0.2], 100, 100).map((q) => [q.n, q.cut])).toEqual([['shelf', undefined], ['chair', 'left'], ['stool', 'left']]);
  });

  it('does not show a view its own picture when it is made again', () => {
    const [own, other] = [{ yaw: 90 }, { yaw: 180 }].map((cam) => ({ cam, url: 'x.png' }));
    expect(withoutPicture({ views: [own, other] } as never, { yaw: 90 } as never).views).toEqual([other]);
    expect(withoutPicture({} as never, { yaw: 90 } as never).views).toBeUndefined();
  });

  it('knows what a view moved, and only that', () => {
    const pins = { desk: figure({ x: 1 }), lamp: figure({ x: 2 }), stove: figure({ x: 3 }) };
    const { stove: _out, ...rest } = pins;
    const moves = movesFrom(pins, { ...rest, lamp: figure({ x: 2.5 }) });
    expect(moves).toEqual({ lamp: figure({ x: 2.5 }), stove: null });
    expect(withMoves({ ...pins, chair: figure() }, moves)).toEqual({ desk: pins.desk, lamp: figure({ x: 2.5 }), chair: figure() });
    expect(movesFrom(pins, { ...pins, lamp: figure({ x: 2 }) })).toBeUndefined();
  });

  it('knows the camera of the photo and of the views that were made of it', () => {
    const cam = { ...ROOM.cam, yaw: 90 };
    const data = addView(addView(placed({}), 'room', 'rooms', { n: 'Side', i: 'side.png', made: { camera: { cam, i: ROOM.i } } }).project, 'room', 'rooms', { n: 'Old', i: 'old.png', made: { camera: { cam, i: 'other.png' } } }).project;
    const state = data.assets.find((a) => a.id === 'room')!.states[0];
    expect([ROOM.i, 'side.png', 'old.png'].map((i) => cameraIn(state, i))).toEqual([ROOM.cam, cam, undefined]);
  });

  it('has all props of its scenario, and one that is moved or taken out there stays in the scenario as it is', async () => {
    const data = placed({ mara: figure() });
    data.assets.push(...(['desk', 'lamp'].map((id) => ({ id, t: 'Prop', n: id, states: [{ id: `${id}s`, n: 'Default', views: [{ id: `${id}v`, n: '', i: `${id}.png`, made: { sheet: 'grid' } }] }] })) as never[]));
    const pins = { desk: { x: 1, z: 1, h: 1, t: 0 }, lamp: { x: 2, z: 1, h: 1, t: 0 } };
    const t = await open(updateState(data, 'room', 'rooms', { props: pins as never }));
    const p = () => t.store.get().project;
    const stage = () => t.frame().stage!;
    const scenario = () => p().assets.find((a) => a.id === 'room')!.states[0]!;
    const there = () => placeRoom(p(), stageResolved(p(), 1), stage())!.props!.map(({ asset, x }) => [asset, x]);
    expect(there()).toEqual([['desk', 1], ['lamp', 2]]);
    const shown = pinsIn(scenario(), stage());
    expect(movedIn(p(), 1, { ...stage().who, ...shown })).toEqual(stage().who);
    const kept = movedIn(p(), 1, { ...stage().who, ...shown, desk: { ...shown['desk']!, x: 3 } });
    expect(Object.keys(kept).sort()).toEqual(['desk', 'mara']);
    t.actions.editFrame(1, { stage: { ...stage(), who: kept } } as never);
    expect(there()).toEqual([['desk', 3], ['lamp', 2]]);
    t.actions.editFrame(1, { stage: { ...stage(), out: { lamp: 1 } } } as never);
    expect(there()).toEqual([['desk', 3]]);
    expect(scenario().props).toEqual(pins);
  });

  it('gives a prop of its scenario another state in one frame only, and takes it out and puts it back there', async () => {
    const view = (i: string) => ({ id: i, n: '', i, made: { sheet: 'grid' } });
    const data = placed({ mara: figure() });
    data.assets.push({ id: 'desk', t: 'Prop', n: 'Desk', states: [{ id: 'new', n: 'New', views: [view('new.png')] }, { id: 'old', n: 'Old', views: [view('old.png')] }] } as never);
    data.frames[0]!.links!.push({ a: 'desk', s: 'new' });
    const pins = { desk: { x: 1, z: 1, h: 1, t: 0 } };
    const start = updateState(data, 'room', 'rooms', { props: pins as never });
    const there = (p: Project) => placeRoom(p, stageResolved(p, 1), stageFrame(p, 1)!.stage)!.props?.map(({ id, x }) => [id, x]) ?? [];
    const src = (file: string) => file;
    expect(sceneOfFrame(start, 1, src).cast.map((a) => a.name)).toEqual(['mara']); // it was linked too: once is enough
    const old = propIn(start, 1, 'desk', 'old');
    expect(there(old)).toEqual([['old.png', 1]]);
    const out = propOut(old, 1, 'desk');
    expect(there(out)).toEqual([]);
    expect(stageFrame(out, 1)).toMatchObject({ old: true, stage: { out: { desk: 1 } } });
    expect(out.frames[0]!.links!.some((l) => l.a === 'desk')).toBe(false);
    expect(there(propIn(out, 1, 'desk'))).toEqual([['new.png', 1]]);
    expect(out.assets.find((a) => a.id === 'room')!.states[0]!.props).toEqual(pins);
  });

  it('puts a prop that a frame adds into its place, where it can be moved, and the scenario knows nothing of it', () => {
    const data = placed({ mara: figure() });
    const view = (i: string) => ({ id: i, n: '', i, made: { sheet: 'grid' } });
    data.assets.push({ id: 'vase', t: 'Prop', n: 'Vase', tall: 0.4, states: [{ id: 'full', n: 'Full', views: [view('full.png')] }, { id: 'broken', n: 'Broken', views: [view('broken.png')] }] } as never);
    const there = (p: Project) => placeRoom(p, stageResolved(p, 1), stageFrame(p, 1)!.stage)?.props?.map(({ id, h }) => [id, h]) ?? [];
    const added = propIn(data, 1, 'vase', 'broken');
    expect(there(added)).toEqual([['broken.png', 0.4]]);
    expect(added.frames[0]!.links).toContainEqual({ a: 'vase', s: 'broken' });
    expect(added.assets.find((a) => a.id === 'room')).toEqual(data.assets.find((a) => a.id === 'room'));
    expect(asPhotographed(sceneOfFrame(added, 1, (file) => file).place!)).toBe(false);
    const { who } = stageFrame(added, 1)!.stage!;
    expect(movedIn(added, 1, { ...who, vase: { ...who.vase!, x: 0, z: 0, t: 0 } })).toMatchObject({ vase: { x: 0 } });
    const cam = { ...ROOM.cam, yaw: ROOM.cam.yaw + 25, tx: 0.4 };
    const aside = stageFrame(propIn({ ...data, frames: data.frames.map((f) => ({ ...f, cam })) } as Project, 1, 'vase'), 1)!.stage!.who.vase!;
    const [x, y] = lensOf(cam, 16, 9).toScreen([aside.x, 0, aside.z]);
    expect(x > 0 && x < 16 && y > 4 && y < 9).toBe(true); // this camera sees it
    expect(there(propIn(added, 1, 'vase', 'full'))).toEqual([['full.png', 0.4]]);
    const out = propOut(added, 1, 'vase');
    expect(there(out)).toEqual([]);
    expect(out.frames[0]!.links!.some((l) => l.a === 'vase')).toBe(false);
  });

  it('turns a seat to its table and other furniture away from its wall, and remembers where the photo shows it', () => {
    const room = { ...ROOM, geo: { ...ROOM.geo, box: { x: [-400, 400], z: [-400, 900], h: 300 } } };
    const props = ['Table', 'Chair', 'Stove'].map((n) => ({ id: n.toLowerCase(), t: 'Prop', n, states: [{ id: `${n}s`, n: 'Default', views: [] }] }));
    const start = stageFilm();
    const data = updateState({ ...start, assets: [...start.assets.filter((a) => a.id !== 'stove'), ...props] } as Project, 'room', 'rooms', { room });
    const at = { table: { b: [0.45, 0.5, 0.1, 0.25] }, chair: { b: [0.35, 0.5, 0.05, 0.25] }, stove: { b: [0.7, 0.5, 0.1, 0.25] } };
    const out = propsInScenario(data, 'room', 'rooms', { img: ROOM.i, at });
    const pins = (p: Project) => propsOf(p.assets, p.assets.find((a) => a.id === 'room')!.states[0]).who as Record<string, { x: number; z: number; t?: number; was?: number[] }>;
    const { table, chair, stove } = pins(out);
    const way = (Math.atan2(table!.x - chair!.x, table!.z - chair!.z) * 180) / Math.PI;
    expect(chair!.t).toBe(Math.round((way + 360) % 360));
    expect(stove!.t! % 45).toBe(0);
    const { props: known } = out.assets.find((a) => a.id === 'room')!.states[0]!;
    const moved = updateState(out, 'room', 'rooms', { props: { ...known, stove: { ...known!['stove']!, x: 3 } } });
    expect(pins(propsInScenario(moved, 'room', 'rooms', { img: ROOM.i, at }))).toMatchObject({ stove: { x: 3, was: stove!.was }, table });
    const cam = { ...ROOM.cam, dist: ROOM.cam.dist * 2 };
    for (const pin of [stove!, pins(fitPlace(out, updateState(out, 'room', 'rooms', { room: { ...room, cam } }), 'room', 'rooms')).stove!]) expect(pin.was).toEqual([pin.x, pin.z, pin.t]);
  });

  it('looks for the camera of a chosen picture in the real place, and keeps the scene of each picture', async () => {
    const t = await open(placed({ mara: figure({ x: 1, hand: 1 }) }, {}));
    t.actions.editFrame(1, { seen: 'frame.png', at: { img: 'frame.png', cam: { ...ROOM.cam } } });
    const choose = (img: string) => {
      const before = t.frame();
      t.actions.editFrame(1, { img });
      t.actions.result((p) => swapScene(p, 1, before));
      return readScene(1, t.context(), t.api);
    };
    const cam = { yaw: 30, pitch: 10, dist: 4, lens: 35, ty: 1, tx: 0.5, tz: 0 };
    const reading = choose('other.png');
    await t.answer(found({ cam: SEEN, items: [{ t: 'Character', n: 'Mara', fig: ADULT }], room: { cam } }));
    await reading;
    expect(t.api.extractGraph.mock.calls[0]).toMatchObject(['one', { image: 'other.png', room: { i: 'room.png', shape: 'shape.png', cam: ROOM.cam } }]);
    expect(t.frame()).toMatchObject({ cam, seen: 'other.png', at: { img: 'other.png', cam }, stage: { n: 'room', who: { mara: { ps: 'pic' } } } });
    expect(choose('frame.png')).toBeUndefined();
    expect(t.frame()).toMatchObject({ cam: ROOM.cam, stage: { who: { mara: { x: 1, hand: 1 } } } });
    expect(choose('other.png')).toBeUndefined();
    expect(t.frame().cam).toEqual(cam);
    t.actions.editFrame(1, { at: undefined });
    expect(choose('other.png')).toBeDefined();
  });

  it('looks for the camera again when asked to, also when it is known', async () => {
    const t = await open(placed({ mara: figure() }));
    t.actions.editFrame(1, { seen: 'frame.png', at: { img: 'frame.png', cam: { ...ROOM.cam } } });
    void readScene(1, t.context(), t.api, { seed: 5, search: true });
    await vi.waitFor(() => expect(t.api.extractGraph).toHaveBeenCalled());
    expect(t.api.extractGraph.mock.calls[0]).toMatchObject(['one', { seed: 5, room: { i: 'room.png' } }]);
  });

  it('leaves the scene as it is when the picture shows another place', () => {
    const p = placed({ mara: figure() });
    const out = applyScene(p, 1, { cam: SEEN, items: [{ t: 'Character', n: 'Mara', fig: ADULT }], room: { cam: null } });
    expect(stageFrame(out, 1)).toEqual({ ...stageFrame(p, 1), seen: 'frame.png' });
  });

  it('puts nobody right behind somebody else', () => {
    const data = stageFilm();
    data.assets.push({ ...data.assets[1]!, id: 'kid', n: 'Kid', states: [{ ...data.assets[1]!.states[0]!, id: 'kids' }] });
    data.frames[0]!.links!.push({ a: 'kid', s: 'kids' });
    const { who } = stageFrame(arrange(data, 1), 1)!.stage!;
    const lens = lensOf(ROOM.cam, 1344, 768);
    const [a, b] = [who['mara']!, who['kid']!].map((p) => lens.toScreen([p.x, 0.5, p.z])[0]);
    expect(Math.abs(a! - b!)).toBeGreaterThan(60);
  });
});

describe('the mannequin of a character', () => {
  const J = Array.from({ length: 14 }, (_, i) => [0, i / 10, 0]);

  it('is measured once from the sheet, and kept with the character', async () => {
    const film = placed({ mara: figure() });
    film.assets.push({ id: 'lantern', t: 'Prop', n: 'Lantern', states: [{ id: 'lanterns', n: 'Default', views: [{ id: 'lanternv', n: '', i: 'lantern.png' }] }] } as never);
    film.frames[0]!.links.push({ a: 'lantern', s: 'lanterns' } as never);
    const { ctx, api, answer, frame } = await open(film);
    const mara = () => stageResolved(ctx.project(), 1).find((r) => r.asset.id === 'mara')!;
    const made = Promise.all([measureBody(ctx, mara()), measureBody(ctx, mara())]);
    await answer(found({ j: J, file: btoa('body') }));
    await made;
    expect(api.bodyGraph.mock.calls).toEqual([['one', { image: 'mara.png' }]]);
    expect(bodyOf(mara().state)).toMatchObject({ i: 'mara.png', j: J, file: expect.stringMatching(/^camera\/body-/) });
    const scene = sceneOfFrame(ctx.project(), 1, (file) => file);
    expect(scene.cast[0]).toMatchObject({ name: 'mara', body: expect.stringMatching(/^camera\/body-/) });
    expect(scene.who['mara']!.b).toEqual(J);
    frameCommands({ ctx, frame: 1 } as never).place('lantern');
    expect(Object.values(frame().stage!.who).map((p) => p.b)).toEqual([undefined, undefined]);
    expect(bodyOf({ ...mara().state, views: [{ i: 'other.png' }] } as never)).toBeUndefined();
  });
});

describe('the shape of a prop', () => {
  const made = { wide: 0.6, deep: 0.2, full: 0.7, sides: [{ row: 0, eye: [0.6, 0.4, 0.7] }] };

  it('is measured once from its sheet, and drawn where it is pinned', async () => {
    const film = placed({});
    const prop = (id: string, sheet: boolean) => ({ id, t: 'Prop', n: id, states: [{ id: `${id}s`, n: 'Default', views: [{ id: `${id}v`, n: '', i: `${id}.png`, made: sheet ? { sheet: 'grid' } : {} }] }] });
    film.assets.push(prop('shelf', true) as never, prop('photo', false) as never);
    const pin = { x: 1, y: 0, z: 1, t: 0, h: 1.6 };
    Object.assign(film.assets.find((a) => a.id === 'room')!.states[0]!, { props: { shelf: pin, photo: pin } });
    const { ctx, api, answer } = await open(film);
    const room = () => ctx.project().assets.find((a) => a.id === 'room')!.states[0]!;
    const both = Promise.all([measureSolids(ctx, room()), measureSolids(ctx, room())]);
    await answer(found({ ...made, shape: btoa('shape'), look: btoa('look') }));
    await both;
    expect(api.solidGraph.mock.calls).toEqual([['one', { image: 'shelf.png' }]]);
    const files = { shape: expect.stringMatching(/^src:camera\/solid-shape-/), look: expect.stringMatching(/^src:camera\/solid-look-/) };
    const [shelf] = sceneOfFrame(ctx.project(), 1, (file) => `src:${file}`).place!.props!;
    expect(shelf).toMatchObject({ solid: { ...made, ...files } });
    await measureSolids(ctx, room());
    expect(api.solidGraph).toHaveBeenCalledTimes(1);
  });

  it('is weak when its sheet contradicts itself, and missing when the sheet has not six views', async () => {
    const film = placed({});
    const prop = (id: string) => ({ id, t: 'Prop', n: id, states: [{ id: `${id}s`, n: 'Default', views: [{ id: `${id}v`, n: '', i: `weak-${id}.png`, made: { sheet: 'grid' } }] }] });
    film.assets.push(prop('good') as never, prop('odd') as never, prop('five') as never);
    const { ctx, answer } = await open(film);
    const pictures = { shape: btoa('shape'), look: btoa('look') };
    for (const [id, says, weak] of [['good', { ...made, ...pictures }, false], ['odd', { ...made, ...pictures, weak: true }, true], ['five', { weak: true }, true]] as const) {
      const asked = weakSheet(ctx, id, `${id}s`);
      await answer(found(says));
      expect(await asked).toBe(weak);
      expect(await weakSheet(ctx, id, `${id}s`)).toBe(weak);
    }
    expect(await weakSheet(ctx, 'room', 'rooms')).toBe(false);
  });

  it('takes the props out of the photo and the views of a room, which keeps its size and is painted once', async () => {
    fakeCanvas();
    const film = placed({});
    const shape = { ...made, i: 'shelf.png', shape: 'shape.png', look: 'look.png' };
    film.assets.push({ id: 'shelf', t: 'Prop', n: 'Shelf', states: [{ id: 'shelfs', n: 'Default', solid: shape, views: [{ id: 'shelfv', n: '', i: 'shelf.png', made: { sheet: 'grid' } }] }] } as never);
    const box = { x: [-300, 300], z: [-400, 500], h: 300 };
    const old = { ...ROOM, geo: { ...ROOM.geo, box }, pano: 'camera/old.png', flat: true, sharp: 'camera/sharp.png' };
    const away = { ...ROOM.cam, yaw: ROOM.cam.yaw + 30 };
    const data = addView(updateState(film, 'room', 'rooms', { room: old, look: 'A room with a shelf' }), 'room', 'rooms', { n: 'Aside', i: 'aside.png', made: { camera: { cam: away, i: ROOM.i } } }).project;
    const b = [0.4, 0.5, 0.1, 0.3];
    const { ctx: at, api, answer } = await open(propsInScenario(data, 'room', 'rooms', { img: ROOM.i, at: { shelf: { b } } }));
    const ctx = { ...at, resources: { ready: async () => {}, shape: () => null, picture: () => ({ naturalWidth: 1344, naturalHeight: 768 }) } as never };
    const room = () => at.project().assets.find((a) => a.id === 'room')!.states[0]!.room as unknown as Room;
    expect(room()).toMatchObject({ taken: { shelf: { [ROOM.i]: b } }, pano: 'camera/old.png' });
    const toasts: { undo?: () => void }[] = [];
    const emptied = emptyRoom({ ...ctx, toast: (x) => void toasts.push(x) }, 'room', 'rooms');
    const measuredView = found({ shape: btoa('shape'), walls: [null, null, null, null] });
    for (const said of [found({ outlines: 'spots' }), {}, measuredView, {}, measuredView, {}]) await answer(said);
    await emptied;
    const { shape: own, look, wide, deep } = shape;
    expect(api.outlinesGraph.mock.calls).toEqual([['one', { image: ROOM.i, props: [{ name: 'Shelf', box: b }] }]]);
    expect((api.seatProps.mock.calls as unknown[][])[0]![1]).toMatchObject({ outlines: 'spots', props: { shelf: { solid: { shape: own, look, wide, deep }, box: b } } });
    const asked = (api.pictureGraph.mock.calls as unknown[][]).map(([, body]) => body as { prompt: string; control: number; images: string[] });
    expect(asked).toHaveLength(2);
    for (const i of [0, 1]) expect(asked[i]).toMatchObject({ control: 0, width: 1344, height: 768, prompt: expect.stringMatching(/^Remove the Shelf from <image1>/) });
    expect(api.roomGraph.mock.calls).toEqual([['one', { pictures: [{ image: 'camera/room.png', cam: ROOM.cam }, { image: 'camera/room.png', cam: away, walls: [null, null, null, null] }], box, seed: expect.any(Number) }]]);
    expect(api.depthGraph.mock.calls).toEqual([['one', { image: 'camera/room.png', cam: ROOM.cam, turn: 0 }], ['one', { image: 'camera/room.png', cam: away, turn: 0 }]]);
    expect(room()).toMatchObject({ i: ROOM.i, cam: ROOM.cam, geo: { box }, laid: ['aside.png'], without: ['shelf'], cleared: { [ROOM.i]: { i: 'camera/room.png', of: ['shelf'] }, 'aside.png': { of: ['shelf'] } } });
    expect(sceneOfFrame(at.project(), 1, (file) => file).place).toMatchObject({ url: 'camera/room.png', apart: ['shelf'], views: [{ url: 'camera/room.png' }] });
    await emptyRoom({ ...ctx, toast: () => {} }, 'room', 'rooms');
    expect(api.pictureGraph).toHaveBeenCalledTimes(2);
    expect(api.roomGraph).toHaveBeenCalledTimes(1);
    toasts[0]!.undo!();
    expect(room()).toMatchObject({ pano: 'camera/old.png' });
    expect(room().taken).toBeUndefined();
    vi.restoreAllMocks();
  });

  it('is taken out again when its outline shows that it was left in the photo', async () => {
    fakeCanvas();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ fillRect() {}, drawImage() {}, getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4).fill(1) }) } as never);
    const film = placed({});
    const shape = { ...made, i: 'shelf.png', shape: 'shape.png', look: 'look.png' };
    film.assets.push({ id: 'shelf', t: 'Prop', n: 'Shelf', states: [{ id: 'shelfs', n: 'Default', solid: shape, views: [{ id: 'shelfv', n: '', i: 'shelf.png', made: { sheet: 'grid' } }] }] } as never);
    const room = { ...ROOM, geo: { ...ROOM.geo, box: { x: [-300, 300], z: [-400, 500], h: 300 } }, taken: { shelf: { [ROOM.i]: [0.4, 0.5, 0.1, 0.3] } }, cleared: { [ROOM.i]: { i: 'empty.png', of: ['shelf'] } } };
    const { ctx: at, api, answer } = await open(updateState(film, 'room', 'rooms', { room, props: { shelf: { x: 0, z: 0, t: 0, h: 1 } } as never }));
    const painted = paintRoom({ ...at, toast: () => {}, resources: { ready: async () => {}, shape: () => null, picture: () => ({ naturalWidth: 1344, naturalHeight: 768 }) } as never }, 'room', 'rooms');
    for (const said of [found({ outlines: 'spots' }), {}, {}, {}, found({ shape: btoa('shape'), walls: [null, null, null, null] }), {}]) await answer(said);
    await painted;
    const seeds = (api.pictureGraph.mock.calls as unknown[][]).map(([, body]) => (body as { seed: number }).seed);
    expect(new Set(seeds).size).toBe(3);
    expect((api.seatProps.mock.calls as unknown[][])[0]![1]).toMatchObject({ room: { empty: 'camera/room.png' } });
    vi.restoreAllMocks();
  });

  it('is laid into its box when its outline cannot be found, as wide and deep as on its sheet', async () => {
    fakeCanvas();
    const film = placed({});
    const shape = { ...made, i: 'shelf.png', shape: 'shape.png', look: 'look.png' };
    film.assets.push({ id: 'shelf', t: 'Prop', n: 'Shelf 2', states: [{ id: 'shelfs', n: 'Default', solid: shape, views: [{ id: 'shelfv', n: '', i: 'shelf.png', made: { sheet: 'grid' } }] }] } as never);
    const b = [0.4, 0.5, 0.1, 0.3];
    const box = { x: [-300, 300], z: [-400, 500], h: 300 };
    const data = updateState(film, 'room', 'rooms', {
      room: { ...ROOM, geo: { ...ROOM.geo, box }, taken: { shelf: { [ROOM.i]: b } }, cleared: { [ROOM.i]: { i: 'empty.png', of: ['shelf'] } } },
      props: { shelf: { x: 0, z: 0, t: 0, h: 1, form: { i: 'shelf.png', wide: 1.2, deep: 0.1 } } } as never,
    });
    const { ctx: at, api, answer } = await open(data);
    api.outlinesGraph.mockRejectedValueOnce(new Error('No model'));
    const toasts: unknown[] = [];
    const ctx = { ...at, toast: (x: unknown) => void toasts.push(x), resources: { ready: async () => {}, shape: () => null, picture: () => ({ naturalWidth: 1344, naturalHeight: 768 }) } as never };
    const painted = paintRoom(ctx, 'room', 'rooms');
    for (const said of [found({ shape: btoa('shape'), walls: [null, null, null, null] }), {}]) await answer(said);
    await painted;
    expect(toasts[0]).toEqual({ text: 'No model', bad: true });
    const [, sent] = (api.seatProps.mock.calls as unknown[][])[0]! as [string, { outlines: string; props: Record<string, { name: string; solid: { wide: number; deep: number } }> }];
    expect(sent.outlines).toBe('');
    expect(sent.props['shelf']!.name).toBe('Shelf');
    expect([sent.props['shelf']!.solid.wide, sent.props['shelf']!.solid.deep]).toEqual([expect.closeTo(0.6), expect.closeTo(0.2)]);
    vi.restoreAllMocks();
  });
});
