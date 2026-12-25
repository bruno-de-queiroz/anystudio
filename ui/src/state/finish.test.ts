import { describe, expect, it, vi } from 'vitest';
import type { Project } from '../model';
import { createFilm } from './film';
import { fakeBackend } from './fake';
import { createFinish, keepFilm, todoStageTools } from './finish';
import type { Job } from './job';
import type { FinishContext } from './JobsProvider';
import { testFilm } from './test-film';
import { namedState } from './known';

async function setup() {
  const film = createFilm(fakeBackend({ one: testFilm() }));
  await film.actions.open('one');
  const project = () => film.store.get().project;
  const stage = { ...todoStageTools, applyScene: vi.fn((p: Project) => p), readScene: vi.fn() };
  const collect = vi.fn(async (_id: string, b: { folder: string; name: string }) => `${b.folder}/${b.name}.png`);
  const upload = vi.fn(async () => 'camera/shape.png');
  const look = vi.fn();
  const toast = vi.fn();
  const finish = createFinish({ collect, upload, stage, look });
  const context = { id: 'one', film: film.actions, project, toast } as unknown as FinishContext;
  const run = (job: Partial<Job> & Pick<Job, 'kind'>, found?: unknown, node = 'found') => {
    const outputs = found === undefined ? {} : { [node]: { storyboard: [typeof found === 'string' ? found : JSON.stringify(found)] } };
    return finish({ uid: 'j', id: 'p1', ...job }, { status: { status_str: 'success', messages: [] }, outputs }, context);
  };
  const frame = (id: number) => project().frames.find((f) => f.id === id) as any;
  return { film, project, frame, run, stage, collect, upload, toast, look };
}

describe('what a finished job does', () => {
  it('gives a frame its picture, and reads the scene from it unless it was painted over the figures', async () => {
    const { frame, run, stage } = await setup();
    expect(await run({ kind: 'pic', f: 1, fmt: '16:9', seed: 7, sig: 's', used: [{ i: 'mara.png', n: 'Mara' }] })).toBe('frames/frame-1.png');
    expect(frame(1)).toMatchObject({ img: 'frames/frame-1.png', old: false, seeds: { 'frames/frame-1.png': 7 }, used: { 'frames/frame-1.png': [{ i: 'mara.png', n: 'Mara' }] } });
    expect(stage.readScene).toHaveBeenCalledWith(1, expect.anything());
    await run({ kind: 'pic', f: 2, keep: true });
    expect([frame(2).seen, stage.readScene.mock.calls.length]).toEqual(['frames/frame-2.png', 1]);
  });

  it('keeps a clip, a place from the camera and a picture of an asset', async () => {
    const { project, frame, run, film, collect } = await setup();
    await run({ kind: 'clip', f: 1, key: 'k1' });
    await run({ kind: 'clip', f: 1, key: 'k2', pv: true });
    expect(project().film.renders).toEqual({ k1: 'clips/clip-1.png', k2: 'clips/preview-1.png' });
    film.actions.editFrame(2, { stage: { who: {} } });
    await run({ kind: 'room', f: 2, key: 'k', r: 4 });
    expect(frame(2).stage.plate).toEqual({ k: 'k', i: 'camera/room.png', r: 4 });
    const before = project();
    expect(await run({ kind: 'sheet', dir: 'props/lamp' })).toBe('props/lamp/sheet.png');
    expect(project()).toBe(before);
    expect(collect).toHaveBeenLastCalledWith('one', { prompt: 'p1', folder: 'props/lamp', name: 'sheet' });
    const { id: asset, states } = before.assets[0]!;
    await run({ kind: 'sheet', dir: 'props/lamp', put: { asset, state: states[0]!.id, view: { n: 'Back' }, keep: true } });
    expect(project().assets[0]!.states[0]!.views.at(-1)).toMatchObject({ n: 'Back', i: 'props/lamp/sheet.png' });
  });

  it('adds the painted end picture and says so', async () => {
    const { frame, run, film, toast, look } = await setup();
    film.actions.editFrame(2, { next: { raw: 'r.png', L: [] } });
    await run({ kind: 'last', f: 2, raw: 'r.png', pm: 'qwen' });
    expect(frame(2).next).toMatchObject({ i: 'frames/frame-2-end.png', L: [{ i: 'frames/frame-2-end.png', pm: 'qwen' }] });
    const [message] = toast.mock.calls[0]!;
    expect(message.text).toContain('Frame 2');
    message.action.run();
    expect(look).toHaveBeenCalledWith(2);
  });

  it('keeps the 3D scene of an empty place on its state', async () => {
    const { project, run, upload } = await setup();
    const scene = { cam: { yaw: 0 }, geo: { w: 1, h: 2, p: [], box: null }, shape: btoa('x'), items: [{ t: 'Prop', n: 'stove', look: '', b: [0.1, 0.2, 0.3, 0.4] }] };
    const job = { kind: 'place' as const, asset: 'kitchen', state: 'day', img: 'k/day.png' };
    await run(job, scene);
    expect(project().assets[0]!.states[0]!.room).toMatchObject({ i: 'k/day.png', shape: 'camera/shape.png', things: [[0.1, 0.2, 0.3, 0.4]] });
    expect(upload).toHaveBeenCalledOnce();
    await run({ ...job, state: 'night' }, scene);
    expect(project().assets[0]!.states[1]!.room).toBeUndefined();
  });

  it('asks what to keep of a read picture, or applies it to the 3D scene', async () => {
    const { frame, run, stage } = await setup();
    const scene = { items: [{ t: 'Character', n: 'Mara' }], shape: 'x' };
    await run({ kind: 'look', f: 1, img: 'frames/1.png' }, scene);
    expect(frame(1).found.items).toEqual([
      { t: 'Character', n: 'Mara', keep: true },
      expect.objectContaining({ t: 'Background', n: 'Kitchen', keep: true }),
    ]);
    expect(frame(1).found.shape).toBeUndefined();
    await run({ kind: 'look', f: 1, img: 'frames/1.png', auto: true }, scene);
    expect(stage.applyScene).toHaveBeenCalled();
    await run({ kind: 'look', f: 1, img: 'gone.png', auto: true }, scene);
    expect(stage.readScene).toHaveBeenCalledWith(1, expect.anything());
  });

  it('keeps the props that were found in a scenario on its state, each with its own name', async () => {
    const { project, run } = await setup();
    const prop = (n: string) => ({ t: 'Prop', n, look: '', b: [0.1, 0.2, 0.3, 0.4] });
    await run({ kind: 'look', asset: 'kitchen', state: 'day', img: 'k/day.png' }, { eye: 1.5, items: [prop('chair'), { t: 'Background', n: 'Kitchen' }, prop('chair')] });
    const [day, night] = project().assets[0]!.states;
    expect(day!.found).toMatchObject({ img: 'k/day.png', eye: 1.5, items: [{ n: 'chair', keep: true }, { n: 'chair 2' }] });
    expect(day!.found!.items).toHaveLength(2);
    expect(night!.found).toBeUndefined();
  });

  it('knows a character in one of its states, and says when a picture shows another place', async () => {
    const { frame, run, film, toast } = await setup();
    const state = (id: string, n: string) => ({ id, n, views: [{ id: `${id}v`, n: '', i: `${id}.png` }] });
    film.actions.result((p) => ({ ...p, assets: [...p.assets, { id: 'zoe', t: 'Character', n: 'Zoe', states: [state('dry', 'Default'), state('wet', 'Wet')] }] }));
    await run({ kind: 'look', f: 1, img: 'frames/1.png' }, { items: [{ t: 'Character', n: 'Zoe / Wet' }] });
    expect(frame(1).found.items[0]).toEqual({ t: 'Character', n: 'Zoe', s: 'wet', keep: true });
    await run({ kind: 'look', f: 1, img: 'frames/1.png', auto: true }, { items: [], room: { cam: null } });
    expect(toast.mock.calls[0]![0].text).toContain('camera could not be found');
  });

  it('gives a pose to whoever asked, and keeps a joined film', async () => {
    const { run, film, project } = await setup();
    expect(await run({ kind: 'pose', f: 1 }, { items: [{ t: 'x' }, { fig: [[1]] }] })).toEqual([[1]]);
    keepFilm(film.actions, { filename: 'f.mp4', subfolder: 's', type: 'output', seconds: 3 }, 'k', 'Draft');
    expect(project().film.last).toMatchObject({ filename: 'f.mp4', key: 'k', q: 'Draft' });
  });

  it('knows a prop by what it is, when there is one of its kind', () => {
    const prop = (n: string) => ({ id: n, t: 'Prop', n, states: [{ id: `${n}s`, n: 'Default', views: [] }] });
    const p = { assets: ['Stove', 'Storm lantern', 'Red chair', 'Blue chair'].map(prop) } as never;
    expect(['wooden stove', 'Lantern', 'chair', 'Red chair', 'Pot'].map((n) => namedState(p, 'Prop', n).n)).toEqual(['Stove', 'Storm lantern', 'chair', 'Red chair', 'Pot']);
  });
});
