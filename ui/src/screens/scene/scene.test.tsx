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
  it('what comes from the film is marked and stays; what is the scene\'s own can be removed', () => {
    expect(document.body.textContent).toContain('From film');
    expect(button('Take Warm grain out of this scene')).toBeUndefined();
    act(() => button('Take Lamp out of this scene').click());
    expect(scene(1).links.map((l) => l.a)).toEqual(['flat', 'mara']);
  });

  it('arrow keys move the plan, and one run of keys is one step', () => {
    act(() => button('Open the floor plan').click());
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
