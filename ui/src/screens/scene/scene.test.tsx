// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { fakeBackend } from '../../state/fake';
import { Providers, useFilmActions, useFilmStore, type FilmActions } from '../../state';
import { DEMO_FILM } from '../film/sample';
import { SceneScreen } from './index';

const FILM = 'one';
let root: Root;
let film: FilmActions;
let store: ReturnType<typeof useFilmStore>;

/* oxlint-disable react/globals */
function Hands() {
  film = useFilmActions();
  store = useFilmStore();
  return null;
}
/* oxlint-enable react/globals */

const scene = (id: number) => store.get().project.scenes.find((s) => s.id === id)!;

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

beforeEach(async () => {
  const box = document.body.appendChild(document.createElement('div'));
  root = createRoot(box);
  act(() =>
    root.render(
      <Providers backend={fakeBackend({ [FILM]: DEMO_FILM() })} finish={() => undefined}>
        <Hands />
        <SceneScreen scene={1} />
      </Providers>,
    ),
  );
  await act(() => film.open(FILM));
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = '';
});

const button = (name: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === name || b.getAttribute('aria-label') === name)!;

describe('one scene', () => {
  it('a reference from the film is marked, and taking it out leaves a skip in this scene', () => {
    expect(document.body.textContent).toContain('From film');
    act(() => button('Take Warm grain out of this frame').click());
    expect(scene(1).skip).toEqual(['style']);
  });

  it('deleting asks first, then takes the scene and its frames', () => {
    act(() => button('Delete scene').click());
    expect(document.body.textContent).toContain('This deletes 2 frames.');
    expect(store.get().project.scenes).toHaveLength(2);
    act(() => document.querySelector<HTMLButtonElement>('[data-answer="yes"]')!.click());
    expect(store.get().project.scenes.map((s) => s.id)).toEqual([2]);
    expect(store.get().project.frames.map((f) => f.id)).toEqual([3]);
  });

  it('arrow keys move the plan, and one run of keys is one step', () => {
    act(() => button('Move or resize').click());
    const handle = document.querySelector<SVGRectElement>('rect[data-pl="move"]')!;
    const press = (key: string) => act(() => handle.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })));
    const x = (scene(1).plan as { x: number }).x;
    press('ArrowRight');
    press('ArrowRight');
    expect((scene(1).plan as { x: number }).x).toBeCloseTo(x + 0.2);
    expect(store.get().undo).toBe('Edit scene');
  });
});
