import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { shallow } from './equal';
import { fakeBackend } from './fake';
import { createFilm } from './film';
import { framesUsingState, changedSince, isOutdated, outdatedFrames, resolvedAt } from './selectors';
import { testFilm } from './test-film';

async function open() {
  const backend = fakeBackend({ one: testFilm(), two: testFilm() });
  const film = createFilm(backend);
  await film.actions.open('one');
  return { backend, ...film, project: () => film.store.get().project };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('changes and undo', () => {
  it('marks only the frames of the changed state', async () => {
    const { actions, project } = await open();
    expect(actions.editState('kitchen', 'day', { wear: 'rain' }).outdated).toEqual([1, 2]);
    expect([...outdatedFrames(project())]).toEqual([1, 2]);
    actions.undo();
    expect([...outdatedFrames(project())]).toEqual([]);
  });

  it('knows which picture of an asset a frame still shows', async () => {
    const { actions, project } = await open();
    const at = { level: 'frame', id: 1 } as const;
    const changed = () => changedSince(project(), 1, resolvedAt(project(), at)[0]!);
    expect(changed()).toBe(false);
    actions.setState(at, 'kitchen', 'night');
    expect(changed()).toBe(true);
    actions.setState(at, 'kitchen', 'day');
    expect(changed()).toBe(false);
    actions.setState(at, 'kitchen', 'night');
    actions.addPicture(1, { file: 'frames/new.png' });
    expect(changed()).toBe(false);
  });

  it('leaves pictures alone for names and state notes', async () => {
    const { actions } = await open();
    expect(actions.editState('kitchen', 'day', { n: 'Noon', note: 'warm' }).outdated).toEqual([]);
  });

  it('marks for a new link, a note of the film and a camera', async () => {
    const { actions } = await open();
    expect(actions.setState({ level: 'frame', id: 1 }, 'kitchen', 'night').outdated).toEqual([1]);
    expect(actions.editFilm({ art: { style: 'ink' } }).outdated).toEqual([1, 2, 3]);
    expect(actions.editFrame(2, { ask: 'sits' }).outdated).toEqual([]);
    expect(actions.editFrame(2, { cam: { yaw: 5 } }).outdated).toEqual([2]);
  });

  it('makes one step of the typing in one field', async () => {
    const { actions, store, project } = await open();
    for (const ask of ['a', 'ab', 'abc']) actions.editFrame(1, { ask }, { merge: 'ask:1' });
    actions.editFrame(2, { ask: 'x' }, { merge: 'ask:2' });
    expect(store.get().undo).toBe('Edit frame');
    actions.undo();
    actions.undo();
    expect(project().frames[0]!.ask).toBe('');
    expect(store.get().undo).toBeUndefined();
    actions.redo();
    expect(project().frames[0]!.ask).toBe('abc');
  });

  it('starts a new step after the field was left, and adds none for no change', async () => {
    const { actions, project } = await open();
    actions.editFrame(1, { ask: 'a' }, { merge: 'k' });
    actions.endStep();
    actions.editFrame(1, { ask: 'ab' }, { merge: 'k' });
    expect(actions.editFrame(1, { ask: 'ab' }).step).toBeUndefined();
    actions.undo();
    expect(project().frames[0]!.ask).toBe('a');
  });

  it('keeps a job result through undo, outdated where the state differs', async () => {
    const { actions, project } = await open();
    actions.editState('kitchen', 'day', { wear: 'rain' });
    actions.addPicture(1, { file: 'frames/new.png', sig: 's' });
    actions.undo();
    const frame = project().frames[0]!;
    expect(frame.img).toBe('frames/new.png');
    expect(isOutdated(project(), frame)).toBe(true);
  });

  it('never hands out an id again', async () => {
    const { actions, project } = await open();
    actions.change('Add', (p) => ({ ...p, nextId: p.nextId + 1 }));
    actions.undo();
    expect(project().nextId).toBe(11);
  });

  it('undoes from a toast only while it is the last step', async () => {
    const { actions } = await open();
    const { step } = actions.editFrame(1, { ask: 'a' });
    actions.editFrame(2, { ask: 'b' });
    expect(actions.undoStep(step)).toBe(false);
  });

  it('reorders frames', async () => {
    const { actions, project } = await open();
    actions.moveFrame(3, 0);
    expect(project().frames.map((f) => f.id)).toEqual([3, 1, 2]);
  });
});

describe('selectors', () => {
  it('give the same result for the same project', async () => {
    const { project } = await open();
    const at = { level: 'frame', id: 1 } as const;
    expect(resolvedAt(project(), at)).toBe(resolvedAt(project(), at));
    expect(framesUsingState(project(), 'kitchen', 'day')).toBe(framesUsingState(project(), 'kitchen', 'day'));
    expect(outdatedFrames(project())).toBe(outdatedFrames(project()));
  });

  it('compare by signature when the picture says what it was made from', async () => {
    const { actions, project } = await open();
    actions.addPicture(1, { file: 'x.png', sig: 'a' });
    expect(isOutdated(project(), project().frames[0]!, () => 'a')).toBe(false);
    expect(isOutdated(project(), project().frames[0]!, () => 'b')).toBe(true);
  });

  it('shallow', () => {
    expect(shallow([1, 2], [1, 2])).toBe(true);
    expect(shallow({ a: 1 }, { a: 2 })).toBe(false);
    expect(shallow(new Set([1]), new Set([2]))).toBe(false);
  });
});

describe('saving', () => {
  it('waits, sends once with the revision, and goes on from the new one', async () => {
    const { actions, backend, store } = await open();
    actions.editFrame(1, { ask: 'a' });
    await vi.advanceTimersByTimeAsync(400);
    actions.editFrame(1, { ask: 'ab' });
    await vi.advanceTimersByTimeAsync(400);
    expect(backend.saves).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(100);
    expect(backend.saves.map((s) => s.rev)).toEqual([1]);
    expect(store.get().status).toBe('saved');
    actions.editFrame(1, { ask: 'abc' });
    await vi.advanceTimersByTimeAsync(500);
    expect(backend.saves.map((s) => s.rev)).toEqual([1, 2]);
  });

  it('runs one save at a time and sends what came meanwhile', async () => {
    const { actions, backend } = await open();
    const save = backend.save;
    let running = 0;
    let most = 0;
    backend.save = async (id, data) => {
      most = Math.max(most, ++running);
      await new Promise((r) => setTimeout(r, 2000));
      running--;
      return save(id, data);
    };
    actions.editFrame(1, { ask: 'a' });
    await vi.advanceTimersByTimeAsync(600);
    actions.editFrame(1, { ask: 'ab' });
    await vi.advanceTimersByTimeAsync(10000);
    expect(most).toBe(1);
    expect(backend.films.one.frames[0].ask).toBe('ab');
    expect(backend.saves).toHaveLength(2);
  });

  it('tries again after a network error', async () => {
    const { actions, backend, store } = await open();
    backend.offline = true;
    actions.editFrame(1, { ask: 'a' });
    await vi.advanceTimersByTimeAsync(500);
    expect(store.get().status).toBe('retrying');
    await expect(actions.open('two')).rejects.toThrow('not saved');
    backend.offline = false;
    await vi.advanceTimersByTimeAsync(3000);
    expect(store.get().status).toBe('saved');
  });

  it('stops at a conflict until the other version is loaded', async () => {
    const { actions, backend, store, project } = await open();
    backend.films.one.rev = 7;
    actions.editFrame(1, { ask: 'mine' });
    await vi.advanceTimersByTimeAsync(500);
    actions.editFrame(1, { ask: 'more' });
    await actions.flush();
    await vi.advanceTimersByTimeAsync(10000);
    expect(store.get().status).toBe('conflict');
    expect(backend.saves).toHaveLength(0);
    await actions.reload();
    expect(project().frames[0]!.ask).toBe('');
    expect(store.get().status).toBe('saved');
  });

  it('takes what another window saved, but never over a change of its own', async () => {
    const { actions, backend, store, project } = await open();
    actions.follow();
    const theirs = (ask: string) => ({ ...structuredClone(backend.films.one), frames: backend.films.one.frames.map((f: object) => ({ ...f, ask })) });
    backend.saveElsewhere('one', theirs('theirs'));
    await vi.advanceTimersByTimeAsync(0);
    expect(project().frames[0]!.ask).toBe('theirs');
    actions.editFrame(1, { ask: 'mine' });
    await vi.advanceTimersByTimeAsync(500);
    expect([store.get().status, backend.films.one.frames[0].ask]).toEqual(['saved', 'mine']);
    actions.editFrame(1, { ask: 'more' });
    backend.saveElsewhere('one', theirs('late'));
    await vi.advanceTimersByTimeAsync(0);
    expect(project().frames[0]!.ask).toBe('more');
  });

  it('saves over the other version when asked, and saves on after it', async () => {
    const { actions, backend, store } = await open();
    backend.films.one.rev = 7;
    actions.editFrame(1, { ask: 'mine' });
    await vi.advanceTimersByTimeAsync(500);
    expect(store.get().status).toBe('conflict');
    await actions.keepMine();
    expect([store.get().status, backend.films.one.frames[0].ask]).toEqual(['saved', 'mine']);
    actions.editFrame(1, { ask: 'more' });
    await vi.advanceTimersByTimeAsync(500);
    expect(backend.films.one.frames[0].ask).toBe('more');
  });

  it('writes before it opens another film, and at once on flush', async () => {
    const { actions, backend } = await open();
    actions.editFrame(1, { ask: 'a' });
    await actions.open('two');
    expect(backend.films.one.frames[0].ask).toBe('a');
    actions.editFrame(1, { ask: 'b' });
    await actions.flush();
    expect(backend.films.two.frames[0].ask).toBe('b');
  });

  it('writes nothing when undo brings back what is saved', async () => {
    const { actions, backend } = await open();
    actions.editFrame(1, { ask: 'a' });
    actions.undo();
    await vi.advanceTimersByTimeAsync(1000);
    expect(backend.saves).toHaveLength(0);
  });
});
