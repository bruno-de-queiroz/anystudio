// @vitest-environment jsdom
/** How often each part draws. The rows are what a screen would write. */
import { act, memo, useRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FilmActions } from './film';
import { fakeBackend } from './fake';
import { useAsset, useFilmActions, useFrame, useFrameIds, useResolved } from './FilmProvider';
import { useFrameJob, useJobActions, useProgress } from './JobsProvider';
import type { JobActions } from './jobs';
import { useOverlayActions, useOverlay } from './OverlayProvider';
import { Providers } from './Providers';
import { useSelection, useSelectionActions } from './SelectionProvider';
import { testFilm } from './test-film';

const draws: Record<string, number> = {};
const drew = (name: string) => void (draws[name] = (draws[name] ?? 0) + 1);

const Bar = ({ job }: { job: string }) => {
  const ref = useRef<HTMLDivElement>(null);
  useProgress(job, ref);
  drew('bar');
  return <div ref={ref} role="progressbar" />;
};

const Row = memo(({ id }: { id: number }) => {
  const frame = useFrame(id);
  const refs = useResolved({ level: 'frame', id });
  const job = useFrameJob(id);
  drew(`row${id}`);
  return (
    <li>
      {String(frame?.ask)} {refs.map((r) => r.state.n).join()}
      {job && <Bar job={job.uid} />}
    </li>
  );
});

const Timeline = () => {
  const ids = useFrameIds();
  drew('timeline');
  return <ul>{ids.map((id) => <Row key={id} id={id} />)}</ul>;
};

const Tile = () => {
  const asset = useAsset('kitchen');
  drew('tile');
  return <b>{asset?.n}</b>;
};

let film: FilmActions;
let jobs: JobActions;
let overlay: ReturnType<typeof useOverlayActions>;
let selection: ReturnType<typeof useSelectionActions>;
// the test takes hold of the actions here, to call them from outside
/* oxlint-disable react/globals */
const Hands = () => {
  film = useFilmActions();
  jobs = useJobActions();
  overlay = useOverlayActions();
  selection = useSelectionActions();
  return null;
};
/* oxlint-enable react/globals */

const Note = () => {
  const toast = useOverlay((s) => s.toast);
  const frame = useSelection((s) => s.frame);
  drew('note');
  return (
    <i>
      {toast?.text}
      {frame}
    </i>
  );
};

let root: Root;
let box: HTMLElement;
const backend = () => fakeBackend({ one: testFilm() });
let server: ReturnType<typeof backend>;

const since = async (run: () => unknown) => {
  for (const k of Object.keys(draws)) delete draws[k];
  await act(async () => void (await run()));
  return { ...draws };
};

beforeEach(async () => {
  vi.useFakeTimers();
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear();
  server = backend();
  box = document.createElement('div');
  root = createRoot(box);
  await act(async () =>
    root.render(
      <Providers backend={server} finish={(job, _entry, { film }) => film.addPicture(Number(job.f), { file: 'new.png' })}>
        <Hands />
        <Timeline />
        <Tile />
        <Note />
      </Providers>,
    ),
  );
  await act(() => film.open('one'));
});

afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
});

describe('drawing', () => {
  it('typing in frame 1 draws its row only', async () => {
    expect(await since(() => film.editFrame(1, { ask: 'a' }, { merge: 'ask' }))).toEqual({ row1: 1 });
    expect(await since(() => film.editFrame(1, { ask: 'ab' }, { merge: 'ask' }))).toEqual({ row1: 1 });
  });

  it('changing a state draws only the frames that use it', async () => {
    const seen = await since(() => film.editState('kitchen', 'day', { wear: 'rain' }));
    // the tile shows the asset that holds the state
    expect(seen).toEqual({ row1: 1, row2: 1, tile: 1 });
    expect(await since(() => film.editState('kitchen', 'night', { wear: 'fog' }))).toEqual({ row3: 1, tile: 1 });
  });

  it('a job draws its own frame, and a progress tick draws nothing', async () => {
    const started = await since(() => void jobs.start({ kind: 'pic', f: 2 }, () => ({})));
    expect(started).toEqual({ row2: 1, bar: 1 });
    const tick = (value: number) => () => server.emit({ type: 'progress', id: 'p1', value, max: 10, node: 'sample' });
    // the first message also says that the job runs
    expect(await since(tick(2))).toEqual({ row2: 1, bar: 1 });
    expect(await since(tick(5))).toEqual({});
    const bar = box.querySelector<HTMLElement>('[role=progressbar]')!;
    expect(bar.style.getPropertyValue('--p')).toBe('0.5');
    expect(bar.getAttribute('aria-valuenow')).toBe('50');
    server.finish('p1');
    // one draw for the new picture, one as the job goes; no other row
    expect(await since(() => vi.advanceTimersByTimeAsync(1000))).toEqual({ row2: 2, bar: 1 });
    expect(box.querySelector('[role=progressbar]')).toBeNull();
  });

  it('a toast and an opened frame draw no row', async () => {
    expect(await since(() => overlay.toast({ text: 'Saved' }))).toEqual({ note: 1 });
    expect(await since(() => selection.openFrame(2))).toEqual({ note: 1 });
    expect(await since(() => vi.advanceTimersByTimeAsync(10000))).toEqual({ note: 1 });
  });
});
