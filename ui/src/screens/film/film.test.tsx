// @vitest-environment jsdom
import { act, Profiler } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { LinkedAssets, NotesPanel } from '../../components/organisms';
import { fakeBackend } from '../../state/fake';
import { Providers, useFilmActions, useFilmStore, type FilmActions } from '../../state';
import { FilmScreen } from './index';
import { DEMO_FILM } from './sample';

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

const draws: Record<string, number> = {};
const onRender = (id: string) => void (draws[id] = (draws[id] ?? 0) + 1);

function typeNote(key: string, text: string) {
  const el = document.querySelector<HTMLTextAreaElement>(`textarea[data-n="${key}"]`)!;
  const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
  act(() => {
    set.call(el, text);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

beforeEach(async () => {
  for (const k of Object.keys(draws)) delete draws[k];
  const box = document.body.appendChild(document.createElement('div'));
  root = createRoot(box);
  act(() =>
    root.render(
      <Providers backend={fakeBackend({ [FILM]: DEMO_FILM() })} finish={() => undefined}>
        <Hands />
        <FilmScreen />
      </Providers>,
    ),
  );
  await act(() => film.open(FILM));
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('the whole film', () => {
  it('a note is written to the film as one step, and is read back', () => {
    typeNote('story', 'A nurse finds a letter');
    expect((store.get().project.film.d as { director: { story: string } }).director.story).toBe('A nurse finds a letter');
    expect(store.get().undo).toBe('Edit film');
  });

  it('typing a note draws the notes and not the references', () => {
    act(() =>
      root.render(
        <Providers backend={fakeBackend({ [FILM]: DEMO_FILM() })} finish={() => undefined}>
          <Hands />
          <Profiler id="links" onRender={() => onRender('links')}>
            <LinkedAssets at={{ level: 'film' }} />
          </Profiler>
          <Profiler id="notes" onRender={() => onRender('notes')}>
            <NotesPanel at={{ level: 'film' }} label="Notes" />
          </Profiler>
        </Providers>,
      ),
    );
    for (const k of Object.keys(draws)) delete draws[k];
    typeNote('story', 'A nurse');
    typeNote('story', 'A nurse finds');
    expect(draws.links ?? 0).toBe(0);
    expect(draws.notes).toBeGreaterThan(0);
  });

  it('the finished film is the file it was last joined into', () => {
    expect(document.querySelector('video')).toBeNull();
    act(() => film.editFilm({ last: { filename: 'film.mp4', subfolder: 'x', type: 'output', q: 'Draft', seconds: 9 } }));
    expect(document.querySelector('video')?.getAttribute('src')).toContain('film.mp4');
  });

  it('a new format keeps drawings on the same place of the picture', () => {
    const marks = [{ id: 'm', c: 'red', s: [[[0.25, 0.5]]] }];
    act(() => film.editFrame(1, { dws: [{ id: 'd', img: 'a.png', marks }] }));
    act(() => film.editFilm({ format: '4:3' }));
    const drawn = store.get().project.frames[0]!.dws as { marks: { s: number[][][] }[] }[];
    expect(drawn[0]!.marks[0]!.s[0]![0]![0]).toBeCloseTo(0.5 - (0.25 * 0.984375) / 0.75);
    expect(drawn[0]!.marks[0]!.s[0]![0]![1]).toBeCloseTo(0.5);
  });

  it('a reference is listed by its kind with its state', () => {
    const style = document.querySelector('[data-type="Style"]');
    expect(style?.textContent).toContain('Warm grain');
  });
});
