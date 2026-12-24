// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MakeProvider, type Make } from '../../make';
import { fakeBackend } from '../../state/fake';
import { Providers, useFilmActions, type FilmActions } from '../../state';
import { DEMO_FILM } from '../film/sample';
import { SceneScreen } from './index';

const FILM = 'one';
let root: Root;
let film: FilmActions;

/* oxlint-disable react/globals */
function Hands() {
  film = useFilmActions();
  return null;
}
/* oxlint-enable react/globals */

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

beforeEach(async () => {
  const box = document.body.appendChild(document.createElement('div'));
  root = createRoot(box);
  act(() =>
    root.render(
      <Providers backend={fakeBackend({ [FILM]: DEMO_FILM() })} finish={() => undefined}>
        <MakeProvider value={{} as Make}>
          <Hands />
          <SceneScreen scene={1} />
        </MakeProvider>
      </Providers>,
    ),
  );
  await act(() => film.open(FILM));
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('one scene', () => {
  it('shows only what its own frames use', () => {
    expect(document.body.textContent).toContain('Lamp');
    expect(document.body.textContent).not.toContain('Yard');
    act(() => [1, 2].forEach((id) => void film.unlink({ level: 'frame', id }, 'lamp')));
    expect(document.querySelector('[data-type="Prop"]')).toBeNull();
  });
});
