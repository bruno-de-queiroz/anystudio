// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFinish, type FinishContext } from '../state';
import { fakeBackend } from '../state/fake';
import { createFilm } from '../state/film';
import { createJobs } from '../state/jobs';
import { applyScene } from './apply';
import type { StageContext } from './context';
import { arrange, syncHeights } from './edits';
import { readPlace, setPose, standWhere, whereAgain } from './jobs';
import { backgroundOf, stageFrame, stageResolved } from './scene';
import { fakeApi, figure, ROOM, stageFilm } from './sample';
import { createStageTools, readScene } from './tools';

/* the real film and jobs on a server in memory; `answer` gives what the next job returns */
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

  it('reads a picture only when it was not read, and not in a real place', async () => {
    const t = await open(stageFilm({ img: 'frame.png', links: [{ a: 'mara', s: 'maras' }] }));
    const reading = readScene(1, t.context(), t.api);
    await t.answer(found({ cam: { lens: 50, yaw: 10 }, items: [{ t: 'Character', n: 'Mara', fig: [[0, 0, 0]] }] }));
    await reading;
    expect(t.frame()).toMatchObject({ seen: 'frame.png', figs: [{ n: 'mara' }], cam: { lens: 50, yaw: 10 } });
    expect(t.api.extractGraph.mock.calls[0]).toMatchObject(['one', { image: 'frame.png', known: [{ name: 'Mara' }, { name: 'Room' }] }]);
    expect(readScene(1, t.context(), t.api)).toBeUndefined();
  });

  it('keeps the camera of a frame in a real place', () => {
    const p = placed({ mara: figure() });
    const out = applyScene(p, 1, { cam: { lens: 85, yaw: 40 }, items: [] });
    expect(stageFrame(out, 1)).toMatchObject({ seen: 'frame.png', cam: { lens: 35 } });
  });
});
