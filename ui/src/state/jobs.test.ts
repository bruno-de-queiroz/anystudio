import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBackend } from './fake';
import { jobOf, saysJob } from './job';
import { createJobs } from './jobs';

function memory() {
  const map = new Map<string, string>();
  return { map, getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k) };
}

function setup(storage = memory()) {
  const backend = fakeBackend();
  const finish = vi.fn(async () => 'done');
  const failed = vi.fn();
  const jobs = createJobs({ backend, storage, finish, failed });
  jobs.listen();
  jobs.openFilm('one');
  const first = () => jobs.store.get().jobs[0]!;
  return { backend, finish, failed, jobs, storage, first };
}

const tick = (ms = 1000) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('jobs', () => {
  it('follows a job until it is done', async () => {
    const { backend, jobs, storage, first } = setup();
    const result = jobs.actions.start({ kind: 'pic', f: 1 }, () => ({}));
    expect(saysJob(first())).toBe('Generating picture, waiting');
    await tick(0);
    expect(storage.map.get('storyboard.jobs.one')).toContain('"p1"');
    backend.finish('p1');
    await tick();
    expect(await result).toBe('done');
    expect(jobs.store.get().jobs).toEqual([]);
    expect(storage.map.get('storyboard.jobs.one')).toBe('[]');
  });

  it('shows what the server does without ComfyUI, also when it fails', async () => {
    const { jobs, storage, first } = setup();
    const said = jobs.actions.during({ kind: 'outlines', f: 'place', says: 'Placing the props' }, async () => 7);
    expect(saysJob(first())).toBe('Placing the props');
    expect(await said).toBe(7);
    await expect(jobs.actions.during({ kind: 'outlines', f: 'place' }, () => Promise.reject(new Error('No')))).rejects.toThrow('No');
    expect(jobs.store.get().jobs).toEqual([]);
    expect(storage.map.get('storyboard.jobs.one')).toBe('[]');
  });

  it('looks at once when ComfyUI says that a job is over', async () => {
    const { backend, jobs } = setup();
    const result = jobs.actions.start({ kind: 'pic', f: 1 }, () => ({}));
    await tick(0);
    backend.finish('p1');
    backend.emit({ type: 'executing', id: 'p1', node: '7' });
    await tick(1);
    expect(jobs.store.get().jobs).toHaveLength(1);
    backend.emit({ type: 'executing', id: 'p1' });
    await tick(1);
    expect(await result).toBe('done');
  });

  it('counts every step that the node says is coming, without going back', async () => {
    const { backend, jobs, first } = setup();
    void jobs.actions.start({ kind: 'clip', f: 1 }, () => ({}));
    await tick(0);
    const now = () => jobs.progress.get(first().uid);
    const done = { value: 1, max: 1, state: 'finished' };
    const state = (nodes: Record<string, { value: number; max: number; state: string }>) => backend.emit({ type: 'progress_state', id: 'p1', nodes });
    backend.emit({ type: 'anystudio.steps', id: 'p1', steps: { '7.text': 10, '7.sample': 40, '7.face1_sample': 50 } });
    state({ '7.text': done, '7.sample': { value: 2, max: 4, state: 'running' } });
    expect([saysJob(first()), now()]).toEqual(['Rendering clip', 0.3]);
    backend.emit({ type: 'progress', id: 'p1', value: 4, max: 4, node: '7.sample' });
    state({ '7.sample': done });
    expect(now()).toBe(0.4);
    state({ '7.text': done, '7.sample': done, '7.face1_sample': done });
    expect(saysJob(first())).toBe('Finishing');
  });

  it('counts the parts whose time came with the graph', async () => {
    const { backend, jobs, first } = setup();
    void jobs.actions.start({ kind: 'place', f: 'place' }, () => ({ clip: { inputs: {} }, space: { _meta: { seconds: 1 } }, ask: { _meta: { seconds: 3 } } }));
    await tick(0);
    expect(first().steps).toEqual({ space: 1, ask: 3 });
    backend.emit({ type: 'execution_start', id: 'p1' });
    expect(saysJob(first())).toBe('Measuring the place, starting');
    backend.emit({ type: 'progress_state', id: 'p1', nodes: { space: { value: 1, max: 1, state: 'finished' }, ask: { value: 30, max: 90, state: 'running' } } });
    expect([saysJob(first()), jobs.progress.get(first().uid)]).toEqual(['Measuring the place', 0.5]);
  });

  it('knows the steps that were told before the job had its id, and counts the sampler of other jobs', async () => {
    const { backend, jobs, first } = setup();
    backend.emit({ type: 'anystudio.steps', id: 'p1', steps: { a: 1 } });
    void jobs.actions.start({ kind: 'pic', f: 1 }, () => ({}));
    await tick(0);
    expect(first().steps).toEqual({ a: 1 });
    void jobs.actions.start({ kind: 'pic', f: 2 }, () => ({}));
    await tick(0);
    backend.emit({ type: 'progress', id: 'p2', value: 9, max: 10, node: '12.load' });
    backend.emit({ type: 'progress', id: 'p2', value: 2, max: 10, node: '12.sample' });
    expect(jobs.progress.get(jobs.store.get().jobs[1]!.uid)).toBe(0.2);
  });

  it('says why a job failed, and nothing when it was interrupted', async () => {
    const { backend, jobs } = setup();
    const bad = expect(jobs.actions.start({ kind: 'clip', f: 1 }, () => ({}))).rejects.toThrow(
      'The clip could not be made. Out of memory',
    );
    const quiet = jobs.actions.start({ kind: 'pic', f: 2 }, () => ({}));
    await tick(0);
    backend.finish('p1', 'error', 'Out of memory\nat line 1');
    backend.finish('p2', 'error');
    await tick();
    await bad;
    expect(await quiet).toBeUndefined();
  });

  it('gives a job up after four looks without it', async () => {
    const { backend, jobs } = setup();
    const result = expect(jobs.actions.start({ kind: 'pic', f: 1 }, () => ({}))).rejects.toThrow('no longer has');
    await tick(0);
    backend.queued = [];
    await tick(3000);
    expect(jobs.store.get().jobs).toHaveLength(1);
    await tick();
    await result;
    expect(jobs.store.get().jobs).toEqual([]);
  });

  it('keeps following while the server does not answer', async () => {
    const { backend, jobs, finish } = setup();
    const history = backend.history;
    void jobs.actions.start({ kind: 'pic', f: 1 }, () => ({}));
    await tick(0);
    backend.history = async () => Promise.reject(new Error('offline'));
    await tick(10000);
    backend.history = history;
    backend.finish('p1');
    await tick();
    expect(finish).toHaveBeenCalledOnce();
  });

  it('stops jobs and cancels them, also one that is still being built', async () => {
    const { backend, jobs, finish } = setup();
    void jobs.actions.start({ kind: 'pic', f: 1 }, () => ({}));
    await tick(0);
    let build!: (g: object) => void;
    void jobs.actions.start({ kind: 'pic', f: 2 }, () => new Promise((r) => (build = r)));
    await jobs.actions.stopAll();
    build({});
    await tick(2000);
    expect(backend.cancelled).toEqual(['p1', 'p2']);
    expect(finish).not.toHaveBeenCalled();
  });

  it('shows a job again after a refresh, as far as it was', async () => {
    const storage = memory();
    const one = setup(storage);
    void one.jobs.actions.start({ kind: 'sheet', put: { asset: 'mara' } }, () => ({}));
    await tick(0);
    one.backend.emit({ type: 'progress', id: 'p1', value: 6, max: 10, node: 'sample' });
    one.jobs.close();
    const two = setup(storage);
    expect([saysJob(two.first()), two.jobs.progress.get(two.first().uid)]).toEqual(['Making the character sheet', 0.6]);
    two.backend.finish('p1');
    await tick();
    expect(two.finish).toHaveBeenCalledOnce();
    expect(setup(storage).jobs.store.get().jobs).toEqual([]);
  });

  it('takes up the stored jobs of a film, but not those that only a page knew what to do with', async () => {
    const storage = memory();
    const one = setup(storage);
    void one.jobs.actions.start({ kind: 'pic', f: 1 }, () => ({}));
    void one.jobs.actions.start({ kind: 'sheet', f: 0 }, () => ({}));
    await tick(0);
    one.jobs.close();
    const two = setup(storage);
    expect(two.jobs.store.get().jobs.map((j) => j.kind)).toEqual(['pic']);
    two.backend.finish('p1');
    await tick();
    expect(two.finish).toHaveBeenCalledOnce();
    expect(one.finish).not.toHaveBeenCalled();
  });

  it('picks the job a frame shows, and keeps pictures and clips apart', () => {
    const list = [
      { uid: 'a', kind: 'clip' as const, f: 1 },
      { uid: 'b', kind: 'pic' as const, f: 2 },
    ];
    expect(jobOf(list, 2)?.uid).toBe('b');
    expect(jobOf(list, 2, 'film', 1)?.uid).toBe('a');
    expect(jobOf(list, 2, 'pv', 1)).toBeUndefined();
    const both = [{ uid: 'p', kind: 'pic' as const, f: 1 }, { uid: 'v', kind: 'clip' as const, pv: true, f: 1 }];
    expect([jobOf(both, 1, 'picture')?.uid, jobOf(both, 1, 'clip')?.uid]).toEqual(['p', 'v']);
    expect([jobOf(both.slice(1), 1, 'picture'), jobOf(both.slice(1), 1)?.uid, jobOf(both.slice(0, 1), 1, 'clip')]).toEqual([undefined, 'v', undefined]);
  });
});
