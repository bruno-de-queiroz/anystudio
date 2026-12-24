// @vitest-environment jsdom
import { act, Profiler, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { MadeUp, madeUp } from '../../../../dev/made-up';
import { WALL, type FloorRoom, type RoomPlan } from '../../../lib/rooms';
import { draftsOf } from '../../../lib/prompts/asset-form';
import { createAssetShot } from '../../../stage/asset-shot';
import { fakeApi, fakeCanvas } from '../../../stage/sample';
import type { Project } from '../../../model';
import { useFilm, useFilmActions, useFilmStore } from '../../../state';
import { fakeBackend } from '../../../state/fake';
import { prepare, save, type Input } from './actions';
import { AssetEditor } from './AssetEditor';
import { keptRoom } from './draft';
import { PlanRoom } from './PlanRoom';

const flat = (): RoomPlan => {
  const [width, height] = [200, 100];
  const labels = new Uint8Array(width * height);
  labels.forEach((_, i) => {
    const [x, y] = [i % width, Math.floor(i / width)];
    if (x < 4 || x >= width - 4 || y < 4 || y >= height - 4) labels[i] = WALL;
  });
  return { width, height, labels, grey: new Uint8Array(width * height), metresPerPixel: 20, left: 0, right: width - 1, wallsFound: true };
};

vi.mock('../../../stage/plan', async (real) => ({
  ...(await real<typeof import('../../../stage/plan')>()),
  loadPlan: vi.fn(async () => ({ plan: flat(), picture: document.createElement('canvas') })),
}));

const room: FloorRoom = { x: 50, y: 50, a: 0, mm: 20, m: 0, boxes: [{ n: 'table', h: 0.75, r: [120, 60, 160, 90] }], rub: [] };

const withPlan = (): Project => {
  const p = madeUp();
  const view = p.assets.find((a) => a.id === 'flat')!.states[0]!.views[0]!;
  view.made = { pics: [{ i: 'plan.png', use: '', as: 'plan' }, { i: 'tile.png', use: '', as: 'look' }], room };
  return p;
};

let root: Root;
beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.requestAnimationFrame = (run) => (run(0), 1);
});
beforeEach(fakeCanvas);
afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

const $ = <T extends Element = HTMLElement>(q: string) => document.querySelector<T>(q)!;
const render = async (node: ReactNode) => {
  root = createRoot(document.body.appendChild(document.createElement('div')));
  await act(async () => root.render(node));
};
const event = (el: Element, e: Event) => act(async () => void el.dispatchEvent(e));
const pointer = (type: string, x: number, y: number) => new MouseEvent(type, { clientX: x, clientY: y, bubbles: true });
const key = (name: string, shiftKey = false) => new KeyboardEvent('keydown', { key: name, shiftKey, bubbles: true });

describe('the camera on a floor plan', () => {
  async function mount(start?: FloorRoom) {
    let now = start;
    const kept = { get: () => now, set: (next: FloorRoom | undefined) => void (now = next) };
    let draws = 0;
    await render(
      <Profiler id="room" onRender={() => draws++}>
        <PlanRoom src="plan.png" kept={kept} format="16:9" busy={false} />
      </Profiler>,
    );
    const map = $<HTMLCanvasElement>('#rmp');
    map.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 100 }) as DOMRect;
    map.setPointerCapture = () => {};
    return { map, now: () => now!, draws: () => draws };
  }

  it('starts with a camera and moves it by the keys', async () => {
    const { map, now } = await mount();
    const first = now();
    expect(first).toMatchObject({ mm: 20, m: 0, boxes: [], rub: [] });
    await event(map, key('ArrowRight'));
    await event(map, key('ArrowRight', true));
    expect(now().x).toBe(first.x + 8);
    expect(now().a).toBe((first.a + 5) % 360);
  });

  it('draws while the pointer moves without drawing React, then keeps the look', async () => {
    const { map, now, draws } = await mount(room);
    await event(map, pointer('pointerdown', 30, 80));
    const before = draws();
    await event(map, pointer('pointermove', 30, 60));
    await event(map, pointer('pointermove', 30, 40));
    expect(draws()).toBe(before);
    await event(map, pointer('pointerup', 30, 40));
    expect(now()).toMatchObject({ x: 30, y: 80, a: 270 });
  });

  it('adds, names and removes furniture, and undoes a rub out', async () => {
    const { map, now } = await mount(room);
    const drag = async (a: [number, number], b: [number, number]) => {
      await event(map, pointer('pointerdown', ...a));
      await event(map, pointer('pointermove', ...b));
      await event(map, pointer('pointerup', ...b));
    };
    await act(async () => $('[data-t=box]').click());
    await drag([10, 10], [40, 30]);
    expect(now().boxes[1]).toEqual({ n: '', h: 0.9, r: [10, 10, 40, 30] });
    expect(document.activeElement).toBe($('[data-rb="1"]'));
    await act(async () => $('[data-a=roomOut][data-n="1"]').click());
    expect(now().boxes).toHaveLength(1);
    await act(async () => $('[data-t=rub]').click());
    await drag([0, 20], [10, 60]);
    expect(now().rub).toEqual([[0, 20, 10, 60]]);
    await act(async () => $('[data-a=roomBack]').click());
    expect(now().rub).toEqual([]);
  });
});

describe('a background on a floor plan', () => {
  it('asks for the drawn view and says what stands in it', async () => {
    const api = fakeApi();
    const project = withPlan();
    const draft = { n: '', pics: [{ i: 'plan.png', use: '', as: 'plan' as const }], knobs: {} as never, room: undefined as FloorRoom | undefined };
    const at = { id: 'one', project: () => project, api, resources: {} as never, film: {} as never, jobs: {} as never };
    const filler = { fill: vi.fn(async (_at, _f, body, _place, files) => ({ ...body, images: [await files['@plan']()] })), studio: vi.fn() };
    const shot = createAssetShot(at, filler as never, { asset: 'flat', state: 'day', draft });
    const got = await shot.shot({ t: 'Background', pics: draft.pics } as never, [2016, 1152]);
    expect(got.furniture).toEqual([]);
    expect(draft.room).toMatchObject({ mm: 20, boxes: [] });
    const out = await shot.fill({ images: ['@plan'] } as never);
    expect(out.images).toEqual([expect.stringMatching(/^camera\/rooms-\d+\.png$/)]);
  });

  it('keeps what a picture is used as, and the room, when it is made again', () => {
    const [main] = draftsOf(withPlan(), 'flat', 'day');
    expect(main!.pics.map((p) => p.as)).toEqual(['plan', 'look']);
    expect(main!.room).toEqual(room);
  });

  it('is not saved without a picture made from it', () => {
    const input = { project: withPlan, type: 'Background', target: {}, fields: { n: 'Shed', label: '', say: '' }, pics: [{ i: 'plan.png', use: '', as: 'plan' }] } as unknown as Input;
    expect(save(input)).toBe('Make the background first.');
  });

  it('gives the room to the maker only with a plan', () => {
    const input = (as: 'plan' | '') =>
      ({ project: withPlan, type: 'Background', target: { asset: 'flat', state: 'day', view: 'v4' }, fields: { label: '', say: '', forms: '' }, pics: [{ i: 'p.png', use: '', as }], room }) as unknown as Input;
    const roomOf = (as: 'plan' | '') => (prepare(input(as), { layout: 'single' } as never) as { draft: { room?: FloorRoom } }).draft.room;
    expect(roomOf('plan')).toEqual(room);
    expect(roomOf('')).toBeFalsy();
    expect(keptRoom(withPlan(), { asset: 'flat', state: 'day', view: 'v4' }).get()).toEqual(room);
  });

  it('shows the room beside the picture, and one plan at most', async () => {
    let load: () => Promise<void>;
    function Page() {
      const film = useFilmActions();
      const store = useFilmStore();
      load = () => film.open('one');
      return useFilm((s) => s.id !== null) && store ? <AssetEditor asset="flat" state="day" view="v4" onBack={() => {}} /> : null;
    }
    await render(
      <MadeUp server={fakeBackend({ one: withPlan() as Project & { rev: number } })}>
        <Page />
      </MadeUp>,
    );
    await act(() => load());
    expect($('[data-planroom]')).toBeTruthy();
    expect(document.querySelectorAll('[data-cas]')).toHaveLength(2);
    expect(document.querySelector('[data-cu="0"]')).toBeNull();
    expect($('[data-cu="1"]')).toBeTruthy();
    expect($<HTMLInputElement>('[data-rb="0"]').value).toBe('table');
    await act(async () => $('[data-cas="1"]').click());
    await act(async () => $('[data-value=plan]').click());
    expect(document.querySelector('[data-cu="0"]')).toBeTruthy();
    expect(document.querySelector('[data-cu="1"]')).toBeNull();
    expect(document.querySelector('[data-rb]')).toBeNull();
  });
});
