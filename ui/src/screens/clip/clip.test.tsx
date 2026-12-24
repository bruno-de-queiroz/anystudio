// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider, queryOptions } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Make } from '../../make';
import { MakeProvider } from '../../make';
import { deleteFiles } from '../../api';
import { fakeBackend } from '../../state/fake';
import { Providers, useFilmActions, useFilmStore, type FilmActions } from '../../state';
import { testFilm } from '../../state/test-film';
import { ClipScreen } from './index';
import { clipView } from './state';
import { clipOf, keyOf, pvKey } from '../../lib/prompts/clip';
import type { Project } from '../../model';

vi.mock('../../api', async (importOriginal) => {
  const mod = await importOriginal<typeof import('../../api')>();
  return {
    ...mod,
    deleteFiles: vi.fn(async () => undefined),
    modelsQuery: () =>
      queryOptions({ queryKey: ['models'], queryFn: async () => [{ id: 'wan', name: 'Wan', posed: false }] }),
  };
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

const make = { clip: vi.fn(async () => undefined), preview: vi.fn(async () => undefined), stop: vi.fn(async () => undefined) } as unknown as Make;
let root: Root;
let box: HTMLElement;

const buttonWith = (text: string) => [...document.body.querySelectorAll('button')].find((b) => b.textContent?.trim() === text);

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear();
  vi.mocked(deleteFiles).mockClear();
  const data = testFilm();
  data.frames = data.frames.map((f) => ({ ...f, cam: { yaw: 0, pitch: 0, dist: 3, lens: 35 } })) as typeof data.frames;
  const view = clipView(data as unknown as Project);
  const one = view.frames[0]!;
  const clip = clipOf(view, one)!;
  data.film = { ...data.film, renders: { [keyOf(view, clip)]: 'clips/clip-1.mp4', [pvKey(view, one)]: 'clips/preview-1.mp4' } } as typeof data.film;
  box = document.createElement('div');
  document.body.append(box);
  root = createRoot(box);
  await act(async () =>
    root.render(
      <Providers backend={fakeBackend({ one: data })} finish={() => undefined}>
        <Hands />
        <QueryClientProvider client={new QueryClient()}>
          <MakeProvider value={make}>
            <ClipScreen frame={1} />
          </MakeProvider>
        </QueryClientProvider>
      </Providers>,
    ),
  );
  await act(async () => void (await film.open('one')));
});

afterEach(async () => {
  await act(async () => root.unmount());
  box.remove();
});

describe('the clip panel', () => {
  it('plays the preview of the frame and offers the make form', async () => {
    expect(box.querySelector('video')?.getAttribute('src')).toContain('preview-1.mp4');
    expect(buttonWith('Preview again')).toBeDefined();
    expect(box.querySelectorAll('button[type="submit"]')).toHaveLength(1);
    expect(box.textContent).not.toContain('Wan');
  });

  it('makes another take with the one button', async () => {
    await act(async () => buttonWith('Preview again')?.click());
    expect(Object.values((store.get().project.film as { takes?: Record<string, number> }).takes ?? {})).toEqual([1]);
    expect(make.preview).toHaveBeenCalledWith(1, expect.objectContaining({ model: 'h3' }));
  });

  it('asks before it deletes a clip, then removes it from the film and the folder', async () => {
    await act(async () => box.querySelector<HTMLButtonElement>('button[aria-label="Delete clip"]')?.click());
    expect(document.body.textContent).toContain('Delete this clip?');
    await act(async () => document.body.querySelector<HTMLButtonElement>('[data-answer="yes"]')?.click());
    expect(Object.values(store.get().project.film.renders ?? {})).not.toContain('clips/preview-1.mp4');
    expect(deleteFiles).toHaveBeenCalledWith('one', ['clips/preview-1.mp4']);
  });
});
