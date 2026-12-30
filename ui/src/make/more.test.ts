import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { editState } from '../state/edits';
import { takeView } from '../state/views';
import { createFilm } from '../state/film';
import { fakeBackend } from '../state/fake';
import { createJobs } from '../state/jobs';
import { withDefaults } from '../state/server';
import { testFilm } from '../state/test-film';
import { clipPrompts } from './clips';
import { cameraIn } from '../stage/edits';
import { createMore } from './more';
import { todoStage } from './tools';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

async function setup() {
  const start = testFilm() as any;
  Object.assign(start.frames[0], { dur: 3, img: 'frames/1.png', cam: { yaw: 0, pitch: 8, dist: 5.2, lens: 35 }, d: {} });
  Object.assign(start.frames[1], { dur: 3, cam: start.frames[0].cam, d: {} });
  const backend = fakeBackend({ one: withDefaults(start) });
  const film = createFilm(backend);
  await film.actions.open('one');
  const jobs = createJobs({ backend, finish: (job) => `${job.kind}-${job.f ?? job.dir}.png`, failed: () => {} });
  jobs.openFilm('one');
  const api = {
    pictureGraph: vi.fn(async () => ({})),
    extractGraph: vi.fn(async () => ({})),
    upload: vi.fn(async (_id: string, folder: string, _blob: Blob, name: string) => `${folder}/${name}`),
    fileUrl: (_id: string, path: string) => path,
  };
  const media = { size: async () => [1344, 768] as [number, number], crop: vi.fn(async () => new Blob()), above: vi.fn(async () => new Blob()), frameAt: vi.fn(async () => new Blob()) };
  const toast = vi.fn();
  const open = vi.fn();
  const go = vi.fn();
  const readScene = vi.fn();
  const sheet = vi.fn();
  const weakSheet = vi.fn(async () => false);
  const emptyRoom = vi.fn(async () => {});
  const more = createMore({ film: film.actions, store: film.store, jobs: jobs.actions, api, media, stage: { ...todoStage, readScene, emptyRoom, weakSheet, cameraIn }, sheet, toast, open, go });
  const finish = async (work: Promise<void>) => {
    let done = false;
    void work.then(() => (done = true));
    for (let i = 0; i < 40 && !done; i++) {
      for (const id of backend.queued) backend.finish(id);
      await vi.advanceTimersByTimeAsync(1000);
    }
    await work;
  };
  const project = () => film.store.get().project as any;
  const frame = (k = 0) => project().frames[k];
  return { readScene, emptyRoom, weakSheet, sheet, jobs, film, api, media, toast, open, go, more, finish, project, frame };
}

describe('what the frame screen asks for', () => {
  it('tells what a clip is made of', async () => {
    const { more, project } = await setup();
    const info = more.clipInfo!(project(), 1);
    expect(info.words).toContain('From 0.00 to 3.00 seconds');
    expect(info.preview).toBeUndefined();
    expect(clipPrompts.plan(project())).toMatchObject({ label: 'Run 3 clips', clips: [1, 2, 3], join: false });
  });

  it('reads a picture and takes over what was ticked in one step', async () => {
    const { sheet, more, finish, film, frame, project, api } = await setup();
    await finish(more.extract!(1));
    expect(api.extractGraph).toHaveBeenCalledOnce();
    const box = [0, 0, 0.5, 0.5];
    film.actions.editFrame(1, { found: { img: 'frames/1.png', items: [{ t: 'Prop', n: 'Lamp', keep: true, look: 'brass', b: box }, { t: 'Character', n: 'No', b: box }] } });
    await finish(more.useFound!(1));
    const lamp = project().assets.find((a: any) => a.n === 'Lamp');
    expect(lamp.states[0].views[0].i).toBe('props/lamp/Lamp.png');
    expect(frame().links.map((l: any) => l.a)).toContain(lamp.id);
    expect(frame().found).toBeUndefined();
    expect(sheet.mock.calls).toEqual([[lamp.id, lamp.states[0].id]]);
    film.actions.undo();
    expect(project().assets.some((a: any) => a.n === 'Lamp')).toBe(false);
  });

  it('finds the props of a scenario and keeps them in it, not in a frame', async () => {
    const { sheet, more, finish, film, project, api } = await setup();
    const box = [0, 0, 0.5, 0.5] as [number, number, number, number];
    film.actions.result((p) => ({ ...p, assets: [...p.assets, { id: 'hut', t: 'Background', n: 'Hut', states: [{ id: 'huts', n: 'Default', views: [{ id: 'hutv', n: '', i: 'hut.png' }], room: { i: 'hut.png' } }] }] }));
    const hut = () => project().assets.find((a: any) => a.id === 'hut').states[0];
    await finish(more.extractProps!('hut', 'huts', 'hutv'));
    expect(api.extractGraph.mock.calls).toEqual([['one', { image: 'hut.png', known: [], names: true, props: true }]]);
    film.actions.change('Found', (p) => editState(p, 'hut', 'huts', { found: { img: 'hut.png', items: [{ t: 'Prop', n: 'Lamp', keep: true, b: box }, { t: 'Prop', n: 'Rug', b: box }] } }));
    const frames = project().frames;
    await finish(more.useProps!('hut', 'huts'));
    const lamp = project().assets.find((a: any) => a.n === 'Lamp');
    expect(lamp.states[0].views[0].i).toBe('props/lamp/Lamp.png');
    expect(project().assets.some((a: any) => a.n === 'Rug')).toBe(false);
    expect(hut().found).toBeUndefined();
    expect(project().frames).toBe(frames);
    expect(sheet.mock.calls).toEqual([[lamp.id, lamp.states[0].id]]);
  });

  it('looks at a rug from straight above when the camera of its picture is known', async () => {
    const { more, finish, film, media } = await setup();
    const cam = { yaw: 0, pitch: 8, dist: 5, lens: 24 };
    film.actions.result((p) => ({ ...p, assets: [...p.assets, { id: 'hut', t: 'Background', n: 'Hut', states: [{ id: 'huts', n: 'Default', views: [{ id: 'hutv', n: '', i: 'hut.png' }], room: { i: 'hut.png', shape: 'shape.png', cam, geo: { w: 1, h: 1, p: [] } } }] }] }));
    film.actions.change('Found', (p) => editState(p, 'hut', 'huts', { found: { img: 'hut.png', items: [{ t: 'Prop', n: 'Lamp', keep: true, b: [0, 0, 0.5, 0.5] }, { t: 'Prop', n: 'Round rug', keep: true, b: [0.2, 0.7, 0.4, 0.2] }] } }));
    await finish(more.useProps!('hut', 'huts'));
    expect(media.above.mock.calls).toEqual([['hut.png', [0.2, 0.7, 0.4, 0.2], cam]]);
    expect(media.crop).toHaveBeenCalledTimes(1);
  });

  it('makes a weak sheet of a prop again with the next seed, and says so when none is good', async () => {
    const { more, film, project, sheet, weakSheet, toast, emptyRoom } = await setup();
    film.actions.result((p) => ({ ...p, film: { ...p.film, seed: 40 }, assets: [...p.assets, { id: 'hut', t: 'Background', n: 'Hut', states: [{ id: 'huts', n: 'Default', views: [{ id: 'hutv', n: '', i: 'hut.png' }] }] }] }) as any);
    const use = (n: string) => {
      film.actions.result((p) => editState(p, 'hut', 'huts', { found: { img: 'hut.png', items: [{ t: 'Prop', n, keep: true, b: [0, 0, 0.5, 0.5] }] } }));
      return more.useProps!('hut', 'huts');
    };
    let k = 0;
    sheet.mockImplementation(async (asset: string, state: string) => film.actions.result((p) => takeView(p, { asset, state, view: { id: p.assets.find((x) => x.id === asset)!.states[0]!.views[0]!.id, n: '' }, keep: true }, `sheet-${++k}.png`)));
    weakSheet.mockResolvedValueOnce(true);
    await use('Shelf');
    expect(sheet.mock.calls.map((c) => c[2])).toEqual([undefined, 41]);
    expect(toast).not.toHaveBeenCalled();
    expect(emptyRoom).toHaveBeenCalledTimes(1);
    weakSheet.mockResolvedValue(true);
    await use('Radio');
    expect(sheet.mock.calls.slice(2).map((c) => c[2])).toEqual([undefined, 41, 42]);
    expect(toast.mock.calls).toEqual([[{ text: expect.stringContaining('The sheet of Radio'), bad: true }]]);
    sheet.mockClear().mockImplementation(async () => {}); // stopped
    await use('Clock');
    expect(sheet).toHaveBeenCalledTimes(1);
    expect(project().assets.some((a: any) => a.n === 'Clock')).toBe(true);
  });

  it('empties the room of a scenario once, after the last sheet of its props', async () => {
    const { more, film, project, sheet, emptyRoom, jobs } = await setup();
    const box = [0, 0, 0.5, 0.5];
    const items = ['Lamp', 'Rug'].map((n) => ({ t: 'Prop', n, keep: true, b: box }));
    film.actions.result((p) => ({ ...p, assets: [...p.assets, { id: 'hut', t: 'Background', n: 'Hut', states: [{ id: 'huts', n: 'Default', views: [{ id: 'hutv', n: '', i: 'hut.png' }], props: { stool: { x: 0, z: 0, h: 1 } }, found: { img: 'hut.png', items } }] }] }) as any);
    const ready: (() => void)[] = [];
    sheet.mockImplementation(() => new Promise<void>((done) => void ready.push(done)));
    const used = more.useProps!('hut', 'huts');
    await vi.advanceTimersByTimeAsync(10);
    expect(project().assets.filter((a: any) => ['Lamp', 'Rug'].includes(a.n))).toHaveLength(2);
    ready[0]!();
    await vi.advanceTimersByTimeAsync(10);
    expect(emptyRoom).not.toHaveBeenCalled();
    ready[1]!();
    await used;
    expect(emptyRoom.mock.calls).toEqual([[expect.objectContaining({ id: 'one' }), 'hut', 'huts']]);
    void jobs.actions.start({ kind: 'sheet', put: { asset: 'stool' } }, () => ({}));
    film.actions.result((p) => editState(p, 'hut', 'huts', { found: { img: 'hut.png', items: [] } }));
    await more.useProps!('hut', 'huts');
    expect(emptyRoom).toHaveBeenCalledTimes(1);
  });

  it('finds what a person wears, and makes props of it', async () => {
    const { sheet, more, finish, film, project, api } = await setup();
    film.actions.result((p) => ({ ...p, assets: [...p.assets, { id: 'ada', t: 'Character', n: 'Ada', states: [{ id: 'adas', n: 'Default', views: [{ id: 'adav', n: '', i: 'ada.png' }] }] }] }));
    await finish(more.extractProps!('ada', 'adas', 'adav'));
    expect(api.extractGraph.mock.calls).toEqual([['one', { image: 'ada.png', known: [], names: true, props: 'worn' }]]);
    film.actions.change('Found', (p) => editState(p, 'ada', 'adas', { found: { img: 'ada.png', items: [{ t: 'Prop', n: 'Hat', keep: true, b: [0, 0, 0.5, 0.5] }] } }));
    await finish(more.useProps!('ada', 'adas'));
    const [hat, ada] = ['Hat', 'Ada'].map((n) => project().assets.find((a: any) => a.n === n));
    expect(sheet.mock.calls).toEqual([[hat.id, hat.states[0].id]]);
    expect([ada.states[0].found, ada.states[0].props]).toEqual([undefined, undefined]);
  });

  it('takes over the state that was seen, and reads the figures again when other people are in it', async () => {
    const { more, finish, film, frame, readScene } = await setup();
    const state = (id: string, n: string) => ({ id, n, views: [{ id: `${id}v`, n: '', i: `${id}.png` }] });
    const who = { id: 'zoe', t: 'Character' as const, n: 'Zoe', states: [state('dry', 'Default'), state('wet', 'Wet')] };
    film.actions.result((p) => ({ ...p, assets: [...p.assets, who] }));
    const item = { t: 'Character', n: who.n, s: 'wet', keep: true, b: [0, 0, 1, 1] };
    const use = async () => {
      film.actions.editFrame(1, { found: { img: 'frames/1.png', items: [item] } });
      await finish(more.useFound!(1));
    };
    film.actions.editFrame(1, { links: [] });
    await use();
    expect(frame().links).toEqual([{ a: who.id, s: 'wet' }]);
    expect(readScene).toHaveBeenCalledTimes(1);
    film.actions.editFrame(1, { links: [{ a: who.id, s: 'dry' }] });
    await use();
    expect(frame().links).toEqual([{ a: who.id, s: 'wet' }]);
    expect(readScene).toHaveBeenCalledTimes(1);
  });

  it('gives a chosen picture its own camera, and an earlier one its old camera back', async () => {
    const { more, film, readScene } = await setup();
    more.choosePicture!(1, () => film.actions.addPicture(1, { file: 'frames/other.png' }));
    expect(readScene).toHaveBeenCalledWith(1, expect.anything(), undefined);
  });

  it('refuses a name twice', async () => {
    const { more, film } = await setup();
    const x = { t: 'Prop', n: 'Lamp', keep: true, b: [0, 0, 1, 1] };
    film.actions.editFrame(1, { found: { img: 'frames/1.png', items: [x, x] } });
    await expect(more.useFound!(1)).rejects.toThrow('Lamp is used twice');
  });

  it('continues a clip into a new frame, and changes the picture they share', async () => {
    const { more, finish, film, frame, project, go, api, toast, readScene } = await setup();
    const key = clipPrompts.preview({ id: 'one', project: project() }, 1) as { key: string };
    film.actions.result((p) => ({ ...p, film: { ...p.film, renders: { [key.key]: 'clips/preview-1.mp4' } } }));
    film.actions.editFrame(1, { at: { img: frame().img, cam: { yaw: 40, pitch: 8, dist: 5.2, lens: 35 } }, stage: { n: 'place', sel: '', who: { ann: { x: 1, z: 0, y: 0, t: 0, h: 1.7, hand: 1 } } } });
    await finish(more.continueClip!(1));
    expect(frame().next).toMatchObject({ fmt: '16:9', L: [] });
    expect(api.pictureGraph).toHaveBeenCalledOnce();
    const raw = frame().next.raw;
    await finish(more.nextTry!(1));
    expect(api.pictureGraph).toHaveBeenCalledTimes(2);
    await finish(more.nextUse!(1));
    expect(project().frames).toHaveLength(4);
    expect([frame().end.to, frame(1).img, project().trans[1].text]).toEqual([frame(1).id, raw, 'Continues without a cut']);
    expect(go).toHaveBeenCalledWith(frame(1).id, 1);
    expect(frame(1)).toMatchObject({ cam: { yaw: 40 }, stage: { n: 'place', follow: 1, who: { ann: { x: 1 } } } });
    expect(frame(1).stage.who.ann.hand).toBeUndefined();
    expect(readScene).toHaveBeenCalledWith(frame(1).id, expect.objectContaining({ id: 'one' }), true);
    expect(toast.mock.calls[0]![0].text).toContain('goes on from frame 1 without a cut');
    await finish(more.changeEnd!(1));
    expect(frame().next.L).toEqual([{ i: raw }]);
    film.actions.editFrame(1, { next: { ...frame().next, i: 'other.png' } });
    await finish(more.nextUse!(1));
    expect([frame().end.i, frame(1).img, frame().next]).toEqual(['other.png', 'other.png', undefined]);
  });

  it('asks the dialog for an asset', async () => {
    const { more, open } = await setup();
    const done = () => {};
    more.newAsset!('Prop', done);
    more.library!('Prop', done);
    expect(open.mock.calls).toEqual([['choose', { type: 'Prop', fresh: true, done }], ['choose', { type: 'Prop', done }]]);
  });
});
