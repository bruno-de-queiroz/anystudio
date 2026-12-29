// @vitest-environment jsdom
import { act, Profiler, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { calls, MadeUp, madeUp } from '../../../dev/made-up';
import { addView, keepVersion, updateState, updateView, type Project } from '../../model';
import { editState, useFilm, useFilmActions, useFilmStore, useSelection, type FilmActions } from '../../state';
import { fakeBackend } from '../../state/fake';
import { RoomPlan, SizeFields } from '../../components';
import { LibraryScreen } from '../library';
import { typeOfFile } from '../library/Side';
import { AssetScreen } from '.';
import { save, type Input } from './editor/actions';
import { startFields, startPics, startPose } from './editor/draft';

let root: Root;
let film: FilmActions;
let project: () => Project;
let draws = 0;

/* oxlint-disable react/globals */
function Hands({ children }: { children: ReactNode }) {
  film = useFilmActions();
  const store = useFilmStore();
  project = () => store.get().project;
  const open = useFilm((s) => s.id !== null);
  return open ? <Profiler id="screen" onRender={() => draws++}>{children}</Profiler> : null;
}
/* oxlint-enable react/globals */

async function mount(node: ReactNode) {
  const box = document.body.appendChild(document.createElement('div'));
  root = createRoot(box);
  await act(async () =>
    root.render(
      <MadeUp server={fakeBackend({ one: madeUp() })}>
        <Hands>{node}</Hands>
      </MadeUp>,
    ),
  );
  await act(() => film.open('one'));
}

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
beforeEach(() => void (calls.length = 0));
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = '';
});

const $ = <T extends HTMLElement = HTMLElement>(q: string) => document.querySelector<T>(q)!;
const click = async (q: string) => {
  expect($(q), q).toBeTruthy();
  await act(async () => $(q).click());
};
const button = async (text: string) => {
  const found = [...document.querySelectorAll('button')].find((b) => b.textContent === text)!;
  expect(found, text).toBeTruthy();
  await act(async () => found.click());
};
async function type(q: string, value: string) {
  const el = $<HTMLInputElement>(q);
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, value);
  await act(async () => void el.dispatchEvent(new Event('input', { bubbles: true })));
}
const asset = (id: string) => project().assets.find((a) => a.id === id)!;
const page = () => mount(<AssetScreen asset="mara" onClose={() => calls.push('close')} />);

describe('asset page', () => {
  it('shows states, the fields of asset and state apart, and the frames under their state', async () => {
    await page();
    expect([...document.querySelectorAll('[data-state-tab]')].map((e) => e.textContent)).toEqual(['At home (default)', 'Rain']);
    expect($<HTMLInputElement>('[data-fields=asset] [data-as=n]').value).toBe('Mara');
    expect($<HTMLTextAreaElement>('[data-fields=state] [data-ss=wear]').value).toBe('Grey sweater, jeans');
    expect($('[data-used-state=home]').querySelectorAll('[data-used]')).toHaveLength(2);
    expect($('[data-used-state=rain]').querySelectorAll('[data-used]')).toHaveLength(1);
    expect(document.querySelector('[data-fields=state] [data-as=cm]')).toBeNull();
    await click('[data-own] summary');
    await act(async () => void (await new Promise((r) => setTimeout(r, 5))));
    expect($<HTMLInputElement>('[data-fields=state] [data-as=cm]').placeholder).toBe('170');
  });

  it('typing draws nothing but the form', async () => {
    await page();
    draws = 0;
    let commits = 0;
    const list = $('[data-usedin]').innerHTML;
    await type('[data-fields=asset] [data-as=look]', 'Long hair');
    commits = draws;
    await type('[data-fields=asset] [data-as=look]', 'Long hair, tall');
    expect(draws - commits).toBeLessThanOrEqual(1);
    expect(asset('mara').look).toBe('Short dark hair, round face');
    expect($('[data-usedin]').innerHTML).toBe(list);
  });

  it('saves the look, makes the inheriting states again, and undoes it', async () => {
    await page();
    await type('[data-fields=asset] [data-as=look]', 'Long hair');
    await button('Save and regenerate assets');
    expect(asset('mara').look).toBe('Long hair');
    expect(calls).toEqual(['views mara home', 'views mara rain']);
    expect(project().frames[0]!.old).toBe(true);
    await act(async () => void film.change('Add view', (p) => addView(p, 'mara', 'home', { n: 'Late', i: 'mara/late.png' }).project));
    await button('Undo the last change');
    expect(asset('mara').look).toBe('Short dark hair, round face');
    expect(asset('mara').states[0]!.views.at(-1)!.i).toBe('mara/late.png');
  });

  it('a new name alone regenerates nothing, and a taken one is refused', async () => {
    await page();
    await type('[data-fields=asset] [data-as=n]', 'Flat');
    await click('[data-a=keepS]');
    expect($('[role=alert]').textContent).toBe('That name is already used. Choose another.');
    await type('[data-fields=asset] [data-as=n]', 'Mia');
    await click('[data-a=keepS]');
    expect(asset('mara').n).toBe('Mia');
    expect(calls).toEqual([]);
  });

  it('every save of a state makes its views again, and only its own', async () => {
    await page();
    await type('[data-fields=state] [data-ss=note]', 'Sunday morning');
    expect($('[data-a=keepS]').textContent).toBe('Save and regenerate assets');
    await click('[data-a=keepS]');
    expect(calls).toEqual(['views mara home']);
  });

  it('adds a copy of a state, moves it to be the default and deletes with a replacement', async () => {
    await page();
    await click('[data-a=addState]');
    await click('[data-a=addCopy]');
    expect(asset('mara').states.map((s) => s.n)).toEqual(['At home', 'At home 2', 'Rain']);
    await click('[data-a=stateLeft]');
    expect(asset('mara').states[0]!.n).toBe('At home 2');
    await click('[data-state-tab=rain]');
    await click('[data-a=delState]');
    expect($('[data-dialog=delete-state]').textContent).toContain('1 frame uses it.');
    await click('[data-dialog=delete-state] [data-answer=yes]');
    expect(asset('mara').states.map((s) => s.n)).toEqual(['At home 2', 'At home']);
    expect(project().frames[2]!.links[0]!.s).toBe(asset('mara').states[0]!.id);
  });

  it('shows the versions of the view that is picked', async () => {
    await page();
    await act(async () => void film.change('Remake', (p) => {
      const kept = keepVersion(p, 'mara', 'home');
      return updateView(kept, 'mara', 'home', 'v2', { i: 'mara/face-2.png' });
    }));
    const shown = () => [...document.querySelectorAll<HTMLImageElement>('[data-versions] img')].map((i) => i.src.replace(/.*mara/, 'mara').replace('%2F', '/'));
    expect(shown()).toHaveLength(2);
    await click('[data-strip] [aria-label="Show view 2"]');
    expect(shown().map((x) => x.match(/face(-2)?/)?.[0])).toEqual(['face', 'face-2']);
    await click('[data-versions] [aria-label="Use version 2"]');
    expect(asset('mara').states[0]!.views[1]!.i).toBe('mara/face.png');
    expect($('[data-strip] [aria-label="Show view 2"]').getAttribute('aria-pressed')).toBe('true');
    await click('[data-versions] [aria-label="Delete version 2"]');
    await click('[data-dialog=delete-version] [data-answer=yes]');
    await act(async () => void (await new Promise((r) => setTimeout(r, 0))));
    expect($('[data-versions]')).toBeNull();
    expect(calls.join()).toContain('remove mara/face.png');
    await click('[data-strip] [aria-label="Show view 1"]');
    expect(shown()).toHaveLength(2);
  });

  it('shows the panorama of a closed room in the corner of its camera view', async () => {
    await mount(<AssetScreen asset="flat" onClose={() => {}} />);
    const shown = () => decodeURIComponent($<HTMLImageElement>('[data-panorama] img')?.src ?? '').match(/[\w-]+\.png/)?.[0];
    const measure = (open: boolean, pano?: string) =>
      act(async () => void film.change('Measure', (p) => updateState(p, 'flat', 'day', { room: { i: 'flat/day.png', shape: 'shape.png', cam: { yaw: 0, pitch: 8, dist: 5, lens: 35 }, geo: { w: 1, h: 1, p: [], box: { open, x: [-300, 300], z: [-300, 300], h: 250 } }, pano, flat: true } })));
    await measure(true);
    await act(async () => [...document.querySelectorAll<HTMLElement>('[role=tab]')].find((x) => x.textContent === 'Panorama')!.click());
    expect($('canvas[aria-label="Camera view"]')).toBeTruthy();
    expect($('[data-panorama]')).toBeNull();
    await measure(false);
    expect(shown()).toBeUndefined();
    expect($('[data-a=paintRoom]').textContent).toBe('Paint panorama');
    await measure(false, 'camera/panorama.png');
    expect(shown()).toBe('panorama.png');
    expect($('[data-a=paintRoom]').textContent).toBe('Paint again');
  });

  it('shows on the panorama where its views look, and turns the camera with one click', async () => {
    await mount(<AssetScreen asset="flat" onClose={() => {}} />);
    const cam = { yaw: 0, pitch: 8, dist: 5, lens: 35 };
    const room = { i: 'flat/day.png', shape: 'shape.png', cam, geo: { w: 1, h: 1, p: [], box: { x: [-300, 300], z: [-300, 300], h: 250, ball: { x: 0, z: 470, r: 1500 } } }, pano: 'camera/panorama.png' };
    await act(async () => void film.change('Measure', (p) => addView(updateState(p, 'flat', 'day', { room }), 'flat', 'day', { n: 'Side', i: 'side.png', made: { camera: { cam: { ...cam, yaw: 270 }, i: 'flat/day.png' } } }).project));
    await act(async () => [...document.querySelectorAll<HTMLElement>('[role=tab]')].find((x) => x.textContent === 'Panorama')!.click());
    const left = (q: string) => Math.round(parseFloat($(q).style.left));
    expect([...document.querySelectorAll<HTMLElement>('[data-mark]')].map((m) => m.title)).toEqual(['The picture', 'Side']);
    expect(left('[data-mark]')).toBe(50);
    expect(left('[data-marks] > :first-child')).toBe(50);
    await click('[data-turn="90"]');
    expect(left('[data-marks] > :first-child')).toBe(25);
    await click('[data-a=lookBack]');
    expect(left('[data-marks] > :first-child')).toBe(50);
  });

  it('begins a new view of a scenario where no picture shows it yet', async () => {
    await mount(<AssetScreen asset="flat" onClose={() => {}} />);
    const cam = { yaw: 0, pitch: 8, dist: 5, lens: 35 };
    const measure = (ball?: object) =>
      act(async () => void film.change('Measure', (p) => updateState(p, 'flat', 'day', { room: { i: 'flat/day.png', shape: 'shape.png', cam, geo: { w: 1, h: 1, p: [], box: { open: !ball, x: [-300, 300], z: [-300, 300], h: 250, ball } } } })));
    const target = { asset: 'flat', state: 'day' };
    await measure();
    expect(startPose(project(), target)).toBeUndefined();
    await measure({ x: 0, z: 0, r: 1500 });
    expect(startPose(project(), target)).toMatchObject({ i: 'flat/day.png', cam: { yaw: 180, pitch: 8, lens: 35 } });
    expect(startPose(project(), { ...target, view: project().assets.find((a) => a.id === 'flat')!.states[0]!.views[0]!.id })).toBeUndefined();
  });

  it('lists the props of a scenario, for each of its states', async () => {
    await mount(<AssetScreen asset="flat" onClose={() => {}} />);
    const props = () => project().assets.find((a) => a.id === 'flat')!.states[0]!.props ?? {};
    await click('[aria-label="Add to Props in this scenario"]');
    const [prop] = project().assets.filter((a) => a.t === 'Prop');
    await click(`[data-scenario-props] [title="Add ${prop!.n}"]`);
    expect(Object.keys(props())).toEqual([prop!.id]);
    expect(project().assets.find((a) => a.id === 'flat')!.states[1]?.props).toBeUndefined();
    await click(`[aria-label="Take ${prop!.n} out of this scenario"]`);
    expect(props()).toEqual({});
    act(() => void film.undo());
    expect(Object.keys(props())).toEqual([prop!.id]);
  });

  it('shows the references of the version in use in the editor', async () => {
    await page();
    const pics = (i: string) => ({ pics: [{ i, use: 'The face' }] });
    await act(async () => void film.change('Remake', (p) => {
      const first = updateView(p, 'mara', 'home', 'v2', { made: pics('mara/photo-1.png') });
      return updateView(keepVersion(first, 'mara', 'home'), 'mara', 'home', 'v2', { i: 'mara/face-2.png', made: pics('mara/photo-2.png') });
    }));
    await click('[data-strip] [aria-label="Show view 2"]');
    const shown = (q: string) => [...document.querySelectorAll<HTMLElement>(`${q} img, ${q} [data-thumb][style]`)].map((e) => decodeURIComponent(e.outerHTML).match(/photo-\d/)?.[0]);
    await click('[data-versions] [aria-label="Use version 2"]');
    await click('[data-a=editA]');
    expect(shown('[data-refs]')).toEqual(['photo-1']);
    await click('[data-place=editor] [data-versions] [aria-label="Use version 3"]');
    expect(shown('[data-refs]')).toEqual(['photo-2']);
  });

  it('uses a version and deletes one for good', async () => {
    await page();
    await click('[data-versions] [aria-label="Use version 1"]');
    expect(asset('mara').states[0]!.views[0]!.i).toBe('mara/old.png');
    await click('[data-versions] [aria-label="Use version 2"]');
    await click('[data-versions] [aria-label="Delete version 1"]');
    await click('[data-dialog=delete-version] [data-answer=yes]');
    await act(async () => void (await new Promise((r) => setTimeout(r, 0))));
    expect(calls.join()).toContain('remove mara/old.png');
  });

  it('deletes the picture in use and leaves the other views, with the file that one of them is made from', async () => {
    await page();
    await click('[data-versions] [aria-label="Delete version 2"]');
    await click('[data-dialog=delete-version] [data-answer=yes]');
    await act(async () => void (await new Promise((r) => setTimeout(r, 0))));
    expect(asset('mara').states[0]!.views.map((v) => v.i)).toEqual(['mara/old.png', 'mara/face.png']);
    expect(calls.join()).not.toContain('remove');
  });

  it('asks before it deletes the asset, then takes it out of the frames and its files away', async () => {
    await page();
    await click('[data-a=delA]');
    expect($('[data-dialog=delete-asset]').textContent).toContain('frames 1, 2 and 3');
    await click('[data-dialog=delete-asset] [data-answer=yes]');
    expect(asset('mara')).toBeUndefined();
    expect(project().frames.flatMap((f) => f.links.filter((l) => l.a === 'mara'))).toEqual([]);
    expect(calls).toContain('close');
    expect(calls.find((c) => c.startsWith('remove'))).toContain('mara/rain.png');
  });
});

it('goes from a scenario to its prop and back, in the state that was open', async () => {
  function Open() {
    const { asset = 'flat', state = 'night' } = useSelection((s) => s);
    return <AssetScreen asset={asset} state={state} onClose={() => {}} />;
  }
  await mount(<Open />);
  await act(async () => void film.change('Pin', (p) => editState(p, 'flat', 'night', { props: { lamp: { x: 0, z: 0, h: 30 } } })));
  expect($('[data-a=backA]')).toBeNull();
  await click('[data-scenario-props] [title="Look closer"]');
  expect($('[data-place=asset]').dataset.asset).toBe('lamp');
  await click('[data-a=backA]');
  expect($('[data-place=asset]').dataset).toMatchObject({ asset: 'flat', state: 'night' });
  expect($('[data-a=backA]')).toBeNull();
});

describe('editor', () => {
  it('fills in the earlier recipe and makes the view again, keeping a version', async () => {
    await page();
    await click('[data-a=editA]');
    expect($<HTMLInputElement>('[data-seed] input, input[data-seed], [aria-label=Seed]').value).toBe('421337');
    await button('Generate');
    expect(calls).toEqual(['view mara home v1 body qwen']);
    expect(asset('mara').states[0]!.views[0]!.i).toBe('made/1.png');
    expect(asset('mara').states[0]!.vers!.map((v) => v.views[0]!.i)).toContain('mara/sheet.png');
  });

  it('a new view needs words; a chip gives them and the layout', async () => {
    await page();
    await click('[data-a=vNew]');
    await button('Generate');
    expect($('[data-place=editor] [role=alert]').textContent).toBe('Describe what the view shows.');
    await button('All angles');
    await button('Generate');
    expect(calls).toEqual(['view mara home new body qwen']);
    expect(asset('mara').states[0]!.views.map((v) => v.n)).toEqual(['', 'Face close-ups', 'All angles']);
  });
});

describe('props that were moved in a view', () => {
  const at = { x: 1, z: 1, t: 0 };
  const there = { x: 2, z: 1, t: 90 };
  const day = () => asset('flat').states[0]!;
  const input = (props: object | undefined, view?: string): Input => {
    const target = { asset: 'flat', state: 'day', view };
    return { film, project, type: 'Background', target, fresh: false, fields: startFields(project(), target, false), pics: startPics(project(), target), camera: { cam: { yaw: 90 }, i: 'flat/day.png', ...(props && { props }) } as never };
  };
  const made = (props?: object) =>
    act(async () => void film.change('Make', (p) => {
      const out = addView(updateState(p, 'flat', 'day', { props: { lamp: at, stove: at } as never }), 'flat', 'day', { n: 'Side', i: 'side.png', made: { pics: [{ i: 'flat/day.png', use: '' }], camera: { cam: { yaw: 90 }, i: 'flat/day.png', ...(props && { props }) } } });
      return out.project;
    }));
  const side = () => day().views[1]!;

  it('stay as they are in the scenario until the view is saved, which shows them there', async () => {
    await mount(<AssetScreen asset="flat" onClose={() => {}} />);
    await made({ lamp: there, stove: null });
    expect(day().props).toEqual({ lamp: at, stove: at });
    await act(async () => expect(save(input({ lamp: there, stove: null }, side().id))).toEqual({ asset: 'flat' }));
    expect(day().props).toEqual({ lamp: there });
    expect(side()).toMatchObject({ i: 'side.png', made: { camera: { cam: { yaw: 90 }, i: 'flat/day.png' } } });
    expect(side().made!.camera).not.toHaveProperty('props');
    act(() => void film.undo());
    expect(day().props).toEqual({ lamp: at, stove: at });
  });

  it('need a new picture first', async () => {
    await mount(<AssetScreen asset="flat" onClose={() => {}} />);
    await made();
    for (const view of [side().id, undefined]) expect(save(input({ lamp: there }, view))).toMatch(/^Generate the view again/);
    await act(async () => expect(save(input(undefined, side().id))).toEqual({ asset: 'flat' }));
    expect(day().props).toEqual({ lamp: at, stove: at });
  });
});

describe('library', () => {
  const library = () => mount(<LibraryScreen onClose={() => calls.push('close')} />);

  it('browses types and folders, and makes a folder', async () => {
    await library();
    expect($('[data-folder=Mara]')).toBeTruthy();
    await click('[data-c=Prop]');
    await type('[data-fnm]', 'Kitchen things');
    await click('[data-a=newdir]');
    expect(calls).toEqual(['folder props/kitchen-things']);
    expect($('[data-folderview]').textContent).toContain('This folder is empty.');
    await click('[data-a=deldir]');
    await click('[data-answer=yes]');
    expect(document.querySelector('[data-folder="Kitchen things"]')).toBeNull();
  });

  it('makes a new character with its sheet', async () => {
    await library();
    await click('[data-a=newR]');
    await button('Generate');
    expect($('[data-place=editor] [role=alert]').textContent).toBe('Give the character a name.');
    await type('[data-ck=n]', 'Tom');
    await type('[data-ck=look]', 'Old man');
    await button('Generate');
    const tom = project().assets.find((a) => a.n === 'Tom')!;
    expect(tom.states[0]!.views).toHaveLength(1);
    expect(calls[0]).toContain('body qwen');
    expect($<HTMLInputElement>('[data-ck=n]').value).toBe('Tom');
    expect($<HTMLTextAreaElement>('[data-ck=look]').value).toBe('Old man');
    await type('[data-ck=look]', 'Old man with a beard');
    await button('Generate');
    expect(project().assets.find((a) => a.n === 'Tom')).toMatchObject({ look: 'Old man with a beard', states: [{ views: [{}] }] });
  });

  it('sends the shape of a place with the sizes that were typed, also after a field was empty', async () => {
    const sent: unknown[] = [];
    const size = { shape: 'box' as const, wide: 6, deep: 5, high: 2.5, radius: 15 };
    await mount(<SizeFields size={size} onSize={(x) => sent.push(x)} />);
    await type('[data-sz=wide]', '');
    await type('[data-sz=wide]', '7.6');
    await type('[data-sz=deep]', '');
    await button('Any walls');
    expect(sent).toEqual([{ ...size, shape: 'loop', wide: 7.6 }]);
  });

  it('shows the corners of a room on a plan, and gives the ones that were set there', async () => {
    const sent: unknown[] = [];
    const corners: [number, number][] = [[0, 0], [600, 0], [600, 400], [0, 400]];
    await mount(<RoomPlan corners={corners} cameras={[{ x: 300, z: 300, way: 20 }]} byHand onCorners={(x) => sent.push(x)} />);
    expect($('[data-plan]').textContent).toContain('4.00');
    await click('[data-a=planFind]');
    const point = async (el: Element, type: string, x = 0, y = 0) => act(async () => void el.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: x, clientY: y })));
    const svg = $('[data-plan] svg');
    svg.setPointerCapture = () => {};
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 680, height: 480 }) as DOMRect;
    await point($('[data-wall="1"]'), 'pointerdown', 640, 300);
    await point(svg, 'pointermove', 590, 310);
    await point(svg, 'pointerup');
    await type('[data-long]', '3.5');
    await click('[data-a=planStep]');
    await click('[data-a=planUse]');
    expect(sent).toEqual([[], [[0, 0], [550, 0], [550, 175], [500, 175], [500, 350], [0, 350]]]);
    await point($('[data-corner="0"]'), 'pointerdown', 40, 40);
    await point(svg, 'pointermove', 840, 540);
    await point(svg, 'pointerup');
    expect($<HTMLButtonElement>('[data-a=planUse]').disabled).toBe(true);
    await click('[data-a=planBack]');
    expect(document.querySelector('[data-a=planUse]')).toBeNull();
  });

  it('knows what a folder takes', () => {
    expect(typeOfFile('Prop', true)).toContain('Put sounds');
    expect(typeOfFile('Sound', false)).toContain('sound files');
    expect(typeOfFile('Character', false)).toBe('Other');
  });
});
