// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Toaster } from '../../components';
import type { Project } from '../../model';
import { createAppRouter } from '../../routes';
import { Providers, useFilmActions, useFilmStore, type FilmActions } from '../../state';
import { fakeBackend } from '../../state/fake';
import { momentAt, rangeOf } from './moment';
import { spansOf } from '../timeline/flow';
import { FlowPanel } from './index';

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

const twoScenes = (): Project & { rev: number } => ({
  v: 2,
  rev: 1,
  film: { links: [] },
  scenes: [{ id: 1, links: [] }, { id: 2, links: [], out: undefined }],
  frames: [1, 2, 3].map((id) => ({ id, sc: id < 3 ? 1 : 2, dur: 3, ask: '', links: [] })),
  assets: [],
  nextId: 10,
});

let film: FilmActions;
let store: ReturnType<typeof useFilmStore>;

/* oxlint-disable react/globals */
function Hands() {
  film = useFilmActions();
  store = useFilmStore();
  return null;
}
/* oxlint-enable react/globals */

let root: Root;
let box: HTMLElement;

const project = () => store.get().project;
const scene = () => project().scenes[0] as { pace?: unknown };
const durations = () => project().frames.map((f) => (f as unknown as { dur: number }).dur);
const button = (text: string) => [...box.querySelectorAll('button')].find((b) => b.textContent?.trim() === text);

async function show(of?: number) {
  root = createRoot(box);
  const router = createAppRouter(() => <FlowPanel scene={of} />, createMemoryHistory({ initialEntries: ['/'] }));
  await act(async () =>
    root.render(
      <Providers backend={fakeBackend({ film: twoScenes() })} finish={() => undefined}>
        <Hands />
        <QueryClientProvider client={new QueryClient()}>
          <RouterProvider router={router} />
          <Toaster />
        </QueryClientProvider>
      </Providers>,
    ),
  );
  await act(async () => void (await film.open('film')));
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear();
  box = document.createElement('div');
  document.body.append(box);
});

afterEach(async () => {
  await act(async () => root.unmount());
  box.remove();
});

describe('the flow of a scene', () => {
  it('gives the frames new lengths with a preset, and undo takes them back', async () => {
    await show(1);
    await act(async () => button('Build up')?.click());
    const [a, b, c] = durations();
    expect(a).toBeGreaterThan(b!);
    expect(a! + b!).toBeCloseTo(6);
    expect(c).toBe(3);
    await act(async () => film.undo());
    expect(durations()).toEqual([3, 3, 3]);
  });

  it('shapes the curve with the keyboard, and a run of presses is one undo step', async () => {
    await show(1);
    const point = box.querySelector<SVGElement>('[data-p="1"][tabindex]')!;
    const press = (key: string) => act(async () => point.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })));
    await press('ArrowUp');
    await press('ArrowUp');
    expect(scene()).toHaveProperty('pace');
    await act(async () => film.endStep());
    await act(async () => film.undo());
    expect(scene()).not.toHaveProperty('pace');
  });
});

describe('the flow of the film', () => {
  it('has one graph per scene', async () => {
    await show();
    expect(box.querySelectorAll('[data-graph]')).toHaveLength(2);
    expect(box.textContent).toContain('9 s');
  });
});

describe('playing the pictures', () => {
  it('covers one scene, and finds the frame at a time', () => {
    const spans = spansOf(twoScenes());
    expect(rangeOf(spans, 2)).toEqual({ begin: 6, end: 9 });
    expect(momentAt(spans, {}, 4).index).toBe(1);
    expect(momentAt(spans, { 1: { text: 'Whip pan', len: 1 } }, 2.5).over).toBeCloseTo(0.5);
  });
});
