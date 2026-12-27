// @vitest-environment jsdom
import { QueryClientProvider } from '@tanstack/react-query';
import { act, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '../../shell/App';
import { MakeProvider, type Make } from '../../make';
import { useFilmActions, useFilmStore, useSelection } from '../../state';
import { fakeBackend } from '../../state/fake';
import { Providers } from '../../state/Providers';
import FrameScreen, { useStageSlot, type StageSlot } from '.';
import { drawnWords } from '../../model';
import { frameOf } from './data';
import { sampleFilm } from './sample';

const draws = vi.hoisted(() => ({}) as Record<string, number>);
vi.mock('../../components', async (real) => {
  const all = await real<typeof import('../../components')>();
  const count = (name: 'ReferenceList' | 'PictureStage' | 'GeneratePanel') => (props: object) => {
    draws[name] = (draws[name] ?? 0) + 1;
    const Real = all[name] as React.ComponentType<object>;
    return <Real {...props} />;
  };
  return { ...all, ReferenceList: count('ReferenceList'), PictureStage: count('PictureStage'), GeneratePanel: count('GeneratePanel') };
});

let film: ReturnType<typeof useFilmActions>;
let store: ReturnType<typeof useFilmStore>;
let shown: { asset?: string };
let slot: StageSlot;
/* oxlint-disable react/globals */
function Hands() {
  film = useFilmActions();
  store = useFilmStore();
  shown = useSelection((s) => s);
  useEffect(() => void film.open('one'), []);
  return null;
}
const Stage = () => {
  slot = useStageSlot();
  return <canvas />;
};
/* oxlint-enable react/globals */

const picture = vi.fn(async () => {});
const preview = vi.fn(async () => {});
const make = { picture, preview, received: async () => 'the words', stop: async () => {} } as unknown as Make;

let root: Root;
let box: HTMLElement;

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

beforeEach(async () => {
  localStorage.clear();
  const queries = createQueryClient();
  queries.setQueryData(['models'], [{ id: 'qwen', name: 'Qwen', posed: true }]);
  queries.setQueryData(['loras'], { files: [], models: {} });
  box = document.body.appendChild(document.createElement('div'));
  root = createRoot(box);
  const backend = fakeBackend({ one: sampleFilm() });
  await act(async () =>
    root.render(
      <QueryClientProvider client={queries}>
        <Providers backend={backend} finish={() => {}}>
          <MakeProvider value={make}>
            <Hands />
            <FrameScreen id={1} stage={<Stage />} />
          </MakeProvider>
        </Providers>
      </QueryClientProvider>,
    ),
  );
});

afterEach(() => {
  act(() => root.unmount());
  box.remove();
  vi.clearAllMocks();
});

const q = <T extends Element = HTMLElement>(s: string) => document.querySelector<T & HTMLElement>(s)!;
const frame = () => frameOf(store.get().project, 1)!;
const click = (s: string) => act(async () => q(s).click());
const type = (el: Element, value: string) =>
  act(async () => {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
const since = async (run: () => Promise<unknown>) => {
  for (const k of Object.keys(draws)) delete draws[k];
  await run();
  return { ...draws };
};
const section = (t: string) => q(`[data-type="${t}"]`);

describe('frame screen', () => {
  it('typing how a face looks draws neither references nor the picture, and is one undo step', async () => {
    await act(async () => film.editFrame(1, { stage: { n: 'flat', sel: 'mara', who: { mara: { x: 0, z: 0, t: 0, h: 1.7 } } } }));
    await click('[role="tab"][data-t="cam"]');
    const field = q<HTMLInputElement>('[data-mood]');
    const drew = await since(async () => {
      await type(field, 'A');
      await type(field, 'A smile');
    });
    expect(drew.PictureStage).toBeUndefined();
    expect(frame()).toMatchObject({ moods: { mara: 'A smile' }, old: true });
    const strength = q<HTMLInputElement>('[data-strong] input[type="number"]');
    expect(strength.value).toBe('3');
    await type(strength, '5');
    expect(frame()).toMatchObject({ strong: { mara: 5 } });
    await act(async () => void film.undo());
    await act(async () => void film.undo());
    expect(frame().moods).toBeUndefined();
    expect(document.querySelector('[data-strong]')).toBeNull();
  });

  it('has no box for a description, and shows what the image model receives', async () => {
    expect(document.querySelector('[data-gp]')).toBeNull();
    await act(async () => {
      const box = q<HTMLDetailsElement>('[data-received]');
      box.open = true;
      box.dispatchEvent(new Event('toggle'));
    });
    await act(async () => new Promise((done) => setTimeout(done, 200)));
    expect(q('[data-received]').textContent).toContain('the words');
  });

  it('shows everything it uses, also what an earlier film had on the scene or the film', () => {
    expect(section('Character').textContent).toContain('Mara');
    expect(section('Background').textContent).toContain('Flat');
    expect(section('Style').textContent).toContain('Ink');
  });

  it('adds an asset in a chosen state', async () => {
    await act(async () => void film.unlink({ level: 'frame', id: 1 }, 'mara'));
    await click('[aria-label="Add to Characters"]');
    await act(async () => q('[data-slot="picker"] button').click());
    await act(async () => [...document.querySelectorAll<HTMLElement>('[data-states] button')][1]!.click());
    expect(frame().links).toContainEqual({ a: 'mara', s: 'old' });
  });

  it('takes an asset out and keeps the note of another', async () => {
    await click('[aria-label="Take Ink out of this frame"]');
    expect(frame().links.map((l) => l.a)).not.toContain('ink');
    await click('[data-how="mara"]');
    await type(q('textarea[aria-label^="How to use Mara"]'), 'only the face');
    expect(q('[data-how="mara"]').dataset.noted).toBe('');
    expect(frame().links[0]!.how).toBe('only the face');
  });

  it('lists the props of its scenario, and takes one out or adds it again for this frame only', async () => {
    const pins = { lamp: { x: 1, z: 1, h: 1, t: 0 }, vase: { x: 2, z: 1, h: 1, t: 0 } };
    await act(async () =>
      film.change('Test', (p) => {
        const flat = p.assets.find((a) => a.id === 'flat')!;
        const day = { ...flat.states[0]!, props: pins, room: { i: flat.states[0]!.views[0]!.i, shape: 'shape.png', cam: { yaw: 0, pitch: 8, dist: 4, lens: 35 }, geo: { p: [], w: 1, h: 1 } } };
        const vase = { id: 'vase', t: 'Prop', n: 'Vase', states: [{ id: 'v', n: 'Default', views: [{ id: 'vv', n: '', i: 'vase.png' }] }] };
        return { ...p, assets: [...p.assets.map((a) => (a === flat ? { ...a, states: [day, flat.states[1]!] } : a)), vase] } as typeof p;
      }),
    );
    const names = () => [...section('Prop').querySelectorAll('[title="Look closer"]')].length;
    expect(names()).toBe(2);
    expect(section('Prop').textContent).toContain('Vase');
    await click('[aria-label="Take Vase out of this frame"]');
    expect(names()).toBe(1);
    expect(frame()).toMatchObject({ old: true, stage: { n: 'flat', out: { vase: 1 } } });
    await click('[aria-label="Add to Props"]');
    await act(async () => q('[data-slot="picker"] button').click());
    expect(names()).toBe(2);
    expect(frame().stage!.out).toEqual({});
    expect(frame().links.some((l) => l.a === 'vase')).toBe(false);
    expect(store.get().project.assets.find((a) => a.id === 'flat')!.states[0]!.props).toEqual(pins);
  });

  it('opens an asset from its tile', async () => {
    await act(async () => section('Prop').querySelector<HTMLElement>('[title="Look closer"]')!.click());
    expect(shown.asset).toBe('lamp');
  });

  it('has the picture made with the settings of the film', async () => {
    await click('[data-a="gen"]');
    expect(picture).toHaveBeenCalledWith(1, expect.objectContaining({ model: 'qwen', seed: 21, faces: true, control: 1 }));
  });

  it('draws a new seed for every picture while the dice is on, and keeps it in the film', async () => {
    await click('[aria-label="Random seed"]');
    expect(store.get().project.film).toMatchObject({ seed: 21, random: true });
    await click('[data-a="gen"]');
    const { seed } = store.get().project.film;
    expect(picture).toHaveBeenLastCalledWith(1, expect.objectContaining({ seed }));
  });

  it('gives the 3D view its slot and changes the lens', async () => {
    await click('[role="tab"][data-t="cam"]');
    expect(slot.frame).toBe(1);
    const commands = { back: vi.fn(), put: vi.fn(), reset: vi.fn(), undo: vi.fn(), readPicture: vi.fn(), regeneratePlace: vi.fn(), measurePlace: vi.fn(), pose: vi.fn(), place: vi.fn(), lookAt: vi.fn() };
    await act(async () => {
      slot.provide(commands);
      slot.report({ looking: true, staged: true, ownPlace: true, canUndo: true });
    });
    await click('[data-a="readPicture"]');
    expect(commands.readPicture).toHaveBeenCalled();
    await act(async () => slot.report({ looking: true, staged: false, ownPlace: false, canUndo: false }));
    await click('[data-a="readPicture"]');
    expect(commands.readPicture).toHaveBeenCalledTimes(2);
    await click('[data-a="lookSet"]');
    expect(commands.put).toHaveBeenCalled();
    await click('[data-l="85"]');
    expect(frame().cam!.lens).toBe(85);
    expect(frame().old).toBe(true);
  });

  it('writes a note of a role and offers the preview', async () => {
    await click('[role="tab"][data-role="photo"]');
    const light = q<HTMLTextAreaElement>('[data-n="light"]');
    expect(light.placeholder).toBe('From the scene: Low sun');
    await type(light, 'Lamp only');
    expect(frame().d!.photo!.light).toBe('Lamp only');
    await click('[data-a="preview"]');
    expect(preview).toHaveBeenCalledWith(1);
  });

  it('saves a transition to the next frame', async () => {
    await click('[role="tab"][data-a="clipT"]');
    await click('[data-a="trans"]');
    await click('[data-pre="Whip pan"]');
    await click('[data-a="settrans"]');
    expect((store.get().project.trans as Record<number, unknown>)[1]).toEqual({ text: 'Whip pan', len: 1 });
  });

  it('draws on the picture and removes a drawing with undo', async () => {
    await click('[data-a="drawOnF"]');
    expect(frame().dws).toHaveLength(1);
    const pic = q('[data-pic]');
    pic.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100 }) as DOMRect;
    const point = (name: string, x: number) =>
      act(async () => void pic.dispatchEvent(new MouseEvent(name, { bubbles: true, clientX: x, clientY: 50, button: 0 })));
    await point('pointerdown', 10);
    await point('pointermove', 60);
    await point('pointerup', 60);
    expect(frame().dws![0]!.marks[0]!.s[0]).toEqual([[0.1, 0.5], [0.6, 0.5]]);
    await click('[data-a="drawDone"]');
    expect(drawnWords(frame())).toBe('Movement to the right.');
    expect(document.querySelector('[data-warning]')).toBeNull();
    await act(async () => void film.addPicture(1, { file: 'frames/other.png' }));
    expect(q('[data-warning]').getAttribute('aria-label')).toMatch('Drawn on an earlier picture');
    expect(drawnWords(frame())).toBe('');
    await click('[data-a="drawDel"]');
    expect(frame().dws).toHaveLength(0);
  });

  it('shows what each version of the picture was made from', async () => {
    const lamp = store.get().project.assets.find((a) => a.id === 'lamp')!.states[0]!.views[0]!.i;
    await act(async () => {
      film.addPicture(1, { file: 'frames/a.png', used: [{ i: lamp, n: 'Lamp' }, { i: 'gone.png', n: 'Mara, face' }] });
      film.addPicture(1, { file: 'frames/b.png', used: [] });
    });
    await click('[data-a="zoomF"]');
    expect(q('[data-made-from]').textContent).toContain('None.');
    await click('[aria-label="Previous version"]');
    expect([...document.querySelectorAll('[data-made-from] button')].map((b) => b.textContent)).toEqual(['Lamp', 'Mara, faceNo longer in the film']);
    await click('[aria-label="Previous version"]');
    expect(q('[data-made-from]')).toBeNull();
  });
});
