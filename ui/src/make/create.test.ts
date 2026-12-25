import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GenerateValues } from '../components/organisms';
import { createFilm } from '../state/film';
import { fakeBackend } from '../state/fake';
import { createJobs } from '../state/jobs';
import { testFilm } from '../state/test-film';
import { takeView, type NewView } from '../state/views';
import { createMake } from './create';
import { todoPrompts, todoStage, type Prompts } from './tools';

const knobs: GenerateValues = { model: 'qwen', mp: 1, seed: 5, random: false, layout: 'single', lifelike: false, faces: false, control: 1, loras: {} };
const made = { filename: 'f.mp4', subfolder: 's', type: 'output', seconds: 6 };

async function setup(over: Partial<Prompts> = {}) {
  const backend = fakeBackend({ one: testFilm() });
  const film = createFilm(backend);
  await film.actions.open('one');
  const jobs = createJobs({
    backend,
    finish: (job) => {
      const file = `${job.kind}-${job.f ?? job.dir}.png`;
      if (job.put) film.actions.result((p) => takeView(p, job.put as NewView, file));
      return file;
    },
    failed: () => {},
  });
  jobs.openFilm('one');
  const api = {
    pictureGraph: vi.fn(async () => ({})),
    clipGraph: vi.fn(async () => ({})),
    joinFilm: vi.fn(async () => made),
  };
  const toast = vi.fn();
  const fail = vi.fn();
  let joined = false;
  const prompts: Prompts = {
    ...todoPrompts,
    picture: (_film, frame) => ({ body: { frame } }),
    view: () => ({ body: { prompt: 'a lamp' }, dir: 'props/lamp', name: 'sheet' }),
    preview: (_film, frame) => ({ body: {}, frame, key: `p${frame}` }),
    clip: (_film, frame) => ({ body: {}, frame, key: `c${frame}` }),
    film: () => ((joined = true), { body: { clips: [], width: 1, height: 1 }, key: 'all' }),
    plan: () => ({ label: 'Run', says: '', pictures: [{ frame: 1, knobs }], previews: [2], clips: [1, 3], join: !joined }),
    ...over,
  };
  const { make, running } = createMake({ film: film.actions, store: film.store, jobs: jobs.actions, prompts, stage: todoStage, api, toast, fail, watch: () => {} });
  const finish = async (work: Promise<void>) => {
    let done = false;
    void work.then(() => (done = true));
    for (let i = 0; i < 40 && !done; i++) {
      for (const id of backend.queued) backend.finish(id);
      await vi.advanceTimersByTimeAsync(1000);
    }
    expect(done).toBe(true);
  };
  const project = () => film.store.get().project;
  return { backend, film, jobs, api, toast, fail, make, running, finish, project };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('make', () => {
  it('runs pictures, previews, clips and then the film', async () => {
    const { make, finish, api, toast, project, running } = await setup();
    const says: string[] = [];
    running.subscribe(() => void (running.get().says && says.push(running.get().says!)));
    await finish(make.run());
    expect(says).toEqual(expect.arrayContaining(['Making picture 1 of 1', 'Making preview 1 of 1', 'Rendering clip 1 of 2', 'Joining the film']));
    expect([api.pictureGraph.mock.calls.length, api.clipGraph.mock.calls.length, api.joinFilm.mock.calls.length]).toEqual([1, 3, 1]);
    expect(project().film.last).toMatchObject({ filename: 'f.mp4', key: 'all' });
    expect(toast.mock.calls[0]![0].text).toBe('Draft film ready, 6 seconds');
    expect(running.get().says).toBeUndefined();
  });

  it('stops what runs and starts nothing more', async () => {
    const { make, backend, api, running } = await setup();
    const run = make.run();
    await vi.advanceTimersByTimeAsync(0);
    await make.stop();
    await vi.advanceTimersByTimeAsync(2000);
    await run;
    expect([backend.queued, api.clipGraph.mock.calls.length, running.get().says]).toEqual([[], 0, undefined]);
  });

  it('adds a made view to its state, and keeps the old one as a version', async () => {
    const { make, finish, project } = await setup();
    const draft = { n: 'Back', pics: [], knobs };
    await finish(make.view('kitchen', 'day', draft));
    const day = () => project().assets[0]!.states[0]!;
    expect(day().views.map((v) => [v.id, v.n, v.i])).toEqual([['v1', '', 'k/day.png'], ['v10', 'Back', 'sheet-props/lamp.png']]);
    expect(day().views[1]!.made).toMatchObject({ prompt: 'a lamp', seed: 5, pm: 'qwen' });
    await finish(make.view('kitchen', 'day', { ...draft, id: 'v1' }));
    expect([day().views.length, day().vers![0]!.views[0]!.i, project().nextId]).toEqual([2, 'k/day.png', 11]);
  });

  it('keeps one version when all views are made again, and everything the recipe needs', async () => {
    const drafts = [{ id: 'v1', n: '', pics: [], knobs }, { id: 'v2', n: 'Back', pics: [], knobs }];
    const { make, finish, project } = await setup({ views: () => drafts });
    const day = () => project().assets[0]!.states[0]!;
    await finish(make.view('kitchen', 'day', { n: 'Back', pics: [], knobs }));
    drafts[1]!.id = day().views[1]!.id;
    await finish(make.views('kitchen', 'day'));
    expect(day().vers).toHaveLength(1);
    expect(day().vers![0]!.views.map((v) => v.i)).toEqual(['k/day.png', 'sheet-props/lamp.png']);
    expect(day().views[0]!.made).toMatchObject({ real: false, faces: false, loras: {}, control: 1, layout: 'single' });
  });

  it('makes only what a note changed, without joining, and not while something else runs', async () => {
    const { make, finish, api, fail } = await setup();
    const changed = { pictures: [{ frame: 1, knobs }], previews: [], clips: [3] };
    const first = make.again(changed);
    await make.again(changed);
    expect(fail.mock.calls[0]![0].message).toContain('being made already');
    await finish(first);
    expect([api.pictureGraph.mock.calls.length, api.clipGraph.mock.calls.length, api.joinFilm.mock.calls.length]).toEqual([1, 1, 0]);
  });

  it('keeps the camera of the editor with the recipe', async () => {
    const { make, finish, project } = await setup();
    const camera = { cam: { yaw: 90, pitch: 3, dist: 3, lens: 50 } };
    await finish(make.view('kitchen', 'day', { n: 'Side', pics: [], knobs, camera }));
    expect(project().assets[0]!.states[0]!.views[1]!.made).toMatchObject({ camera });
  });

  it('says what went wrong instead of failing', async () => {
    const { make, fail } = await setup(todoPrompts);
    await make.picture(1, knobs);
    expect(fail.mock.calls[0]![0].message).toBe('TODO_prompts.picture is not written yet');
    await make.place(1);
    expect(fail.mock.calls[1]![0].message).toBe('TODO_stage.place is not written yet');
    await expect(make.received(1)).resolves.toBe('');
  });
});
