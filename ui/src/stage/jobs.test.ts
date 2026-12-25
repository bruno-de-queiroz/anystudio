// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lensOf } from '../lib/poses';
import { createFinish, type FinishContext } from '../state';
import { fakeBackend } from '../state/fake';
import { createFilm } from '../state/film';
import { createJobs } from '../state/jobs';
import { applyScene, swapScene } from './apply';
import type { StageContext } from './context';
import { arrange, syncHeights } from './edits';
import { placeSaid, readPlace, setPose, standWhere, whereAgain } from './jobs';
import { backgroundOf, stageFrame, stageResolved } from './scene';
import { fakeApi, figure, ROOM, stageFilm } from './sample';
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

const said = (value: unknown) => ({ said: { storyboard: [typeof value === 'string' ? value : JSON.stringify(value)] } });
const found = (value: unknown) => ({ found: { storyboard: [JSON.stringify(value)] } });
const placed = (who: object, more: object = {}) => stageFilm({ img: 'frame.png', stage: { n: 'room', who, sel: '', ...more } });

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('the stage of a frame', () => {
  it('starts in the place of its background, and everybody comes with the first figures', () => {
    const p = arrange(stageFilm(), 1);
    expect(stageFrame(p, 1)!.stage).toMatchObject({ n: 'room', who: {}, first: 1 });
    expect(arrange(p, 1)).toBe(p);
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
    await t.answer(found({ geo: ROOM.geo, cam: ROOM.cam, shape: btoa('png') }));
    await expect(reading).resolves.toMatchObject({ i: 'room.png', shape: expect.stringMatching(/^camera\/shape-/) });
    await readPlace(t.ctx, 1, background());
    expect(t.api.extractGraph).toHaveBeenCalledTimes(1);
  });

  it('puts people where the vision model says, without a step, and asks only once', async () => {
    const t = await open(placed({ mara: figure() }));
    const placing = standWhere(t.ctx, 1, {});
    await t.answer(said('Here: [{"name": "mara", "box": [200, 100, 400, 900], "pose": "walk"}]'));
    await expect(placing).resolves.toBe(true);
    expect(t.frame().stage!.who['mara']).toMatchObject({ said: 1, ps: 'walk' });
    expect(t.frame().stage!.who['mara']!.x).toBeLessThan(0);
    expect(t.store.get().undo).toBeUndefined();
    await expect(standWhere(t.ctx, 1, {})).resolves.toBe(false);
    expect(t.api.whereGraph).toHaveBeenCalledTimes(1);
  });

  it('finds another place in one step, and leaves all as before when there is none', async () => {
    const t = await open(placed({ mara: figure({ said: 1 }) }));
    const again = whereAgain(t.ctx, 1);
    await t.answer(said('[{"name": "Mara", "box": [600, 100, 800, 900], "pose": "stand"}]'));
    await again;
    expect(t.frame().stage!.who['mara']!.x).toBeGreaterThan(0);
    t.actions.undo();
    expect(t.frame().stage!.who['mara']).toMatchObject({ x: 0, said: 1 });
    expect(t.store.get().undo).toBeUndefined();

    const none = whereAgain(t.ctx, 1);
    const failed = expect(none).rejects.toThrow('No other places');
    await t.answer(said('nothing'));
    await failed;
    expect(t.frame().stage!.who['mara']).toMatchObject({ x: 0, said: 1 });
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
    const who = { mara: figure({ x: 99, z: 99 }), kid: figure({ x: 99, z: 99, h: 1 }) };
    const answer = '[{"name": "mara", "box": [450, 100, 550, 800], "pose": "stand"}, {"name": "kid", "box": [450, 300, 550, 600], "pose": "stand"}]';
    const out = placeSaid(ROOM, who, ['mara', 'kid'], (id) => id, answer);
    const lens = lensOf(ROOM.cam, 1344, 768);
    const [a, b] = [out['mara']!, out['kid']!].map((p) => lens.toScreen([p.x, 0.5, p.z])[0]);
    expect(Math.abs(a! - b!)).toBeGreaterThan(60);
  });
});
