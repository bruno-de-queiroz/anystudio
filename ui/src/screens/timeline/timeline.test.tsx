// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '../../components';
import { createAppRouter } from '../../routes';
import type { Project } from '../../model';
import { fakeBackend } from '../../state/fake';
import { Providers, useFilmActions, useFilmStore, useSelectionActions, type FilmActions } from '../../state';
import { TimelineScreen } from './index';
import { clipStart } from './status';

const hoisted = vi.hoisted(() => ({ draws: new Map<number, number>() }));

vi.mock('../../state', async (importOriginal) => {
  const mod = await importOriginal<typeof import('../../state')>();
  return {
    ...mod,
    useFrame: (id: number) => {
      hoisted.draws.set(id, (hoisted.draws.get(id) ?? 0) + 1);
      return mod.useFrame(id);
    },
  };
});

const longFilm = (): Project & { rev: number } => ({
  v: 2,
  rev: 1,
  film: { links: [] },
  scenes: [{ id: 1, links: [] }],
  frames: Array.from({ length: 100 }, (_, i) => ({ id: i + 1, sc: 1, dur: 3, ask: '', links: [] })),
  assets: [],
  nextId: 200,
});

let film: FilmActions;
let store: ReturnType<typeof useFilmStore>;
let selection: ReturnType<typeof useSelectionActions>;

/* oxlint-disable react/globals */
function Hands() {
  film = useFilmActions();
  store = useFilmStore();
  selection = useSelectionActions();
  return null;
}
/* oxlint-enable react/globals */

let root: Root;
let box: HTMLElement;
let router: ReturnType<typeof createAppRouter>;

const project = () => store.get().project;
const cards = () => [...box.querySelectorAll('[data-frame]')];
const labelled = (label: string) => box.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear();
  hoisted.draws.clear();
  const server = fakeBackend({ film: longFilm() });
  box = document.createElement('div');
  document.body.append(box);
  root = createRoot(box);
  router = createAppRouter(() => <TimelineScreen />, createMemoryHistory({ initialEntries: ['/'] }));
  await act(async () =>
    root.render(
      <Providers backend={server} finish={() => undefined}>
        <Hands />
        <QueryClientProvider client={new QueryClient()}>
          <RouterProvider router={router} />
          <Toaster />
        </QueryClientProvider>
      </Providers>,
    ),
  );
  await act(async () => void (await film.open('film')));
});

afterEach(async () => {
  await act(async () => root.unmount());
  box.remove();
});

describe('the timeline', () => {
  it('shows every frame of the film, in order', () => {
    expect(cards()).toHaveLength(100);
    expect(cards()[0]?.getAttribute('data-frame')).toBe('1');
    expect(cards()[99]?.getAttribute('data-frame')).toBe('100');
  });

  it('draws one card when one frame changes', async () => {
    await act(async () => void film.editFrame(50, { ask: 'a' }));
    hoisted.draws.clear();
    await act(async () => void film.editFrame(50, { ask: 'b' }, { merge: 'ask:50' }));
    expect([...hoisted.draws.entries()]).toEqual([[50, 1]]);
  });

  it('knows the first frame of a clip, so its progress shows on all its frames', () => {
    const joined = { ...longFilm(), trans: { 1: {}, 2: {} } } as unknown as Project;
    expect([1, 2, 3, 4].map((id) => clipStart(joined, id))).toEqual([1, 1, 1, 4]);
  });

  it('has no flow editor', () => {
    expect(box.querySelector('[data-graph]')).toBeNull();
  });

  it('asks before it deletes a frame, and deletes it when asked to', async () => {
    await act(async () => selection.openFrame(3));
    await act(async () => labelled('Delete frame')?.click());
    expect(document.body.textContent).toContain('Delete frame 3?');
    await act(async () => document.body.querySelector<HTMLButtonElement>('[data-answer="yes"]')?.click());
    expect(project().frames).toHaveLength(99);
    await act(async () => film.undo());
    expect(project().frames).toHaveLength(100);
  });

  it('adds a frame at the end of its scene and opens it', async () => {
    await act(async () => box.querySelector<HTMLButtonElement>('[data-a="add"][data-sc="1"]')?.click());
    expect(project().frames).toHaveLength(101);
    const added = project().frames.at(-1)!;
    expect(added.sc).toBe(1);
    expect(router.state.location.pathname).toBe(`/frame/${added.id}`);
  });

  it('moves to the next frame with the right arrow', async () => {
    await act(async () => selection.openFrame(10));
    const wrap = box.querySelector<HTMLDivElement>('[data-timeline]')!;
    await act(async () => wrap.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })));
    expect(router.state.location.pathname).toBe('/frame/11');
  });
});
