/* A page for development: the camera tab of a frame in a made-up room. Not built into app/.
   window.harness tells scripts/check-frame-stage.py where to drag and what the film holds. */
import '../src/styles.css';
import { QueryClientProvider } from '@tanstack/react-query';
import { Profiler, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { encodeShape, paintSheet, roomPixels, ROOM_CAM, sampleGeo, sampleShape, SHEETS } from '../scripts/sample-stage.mjs';
import { gripsIn, viewSize } from '../src/lib/stage';
import { MakeProvider, type Make } from '../src/make';
import type { Project } from '../src/model';
import FrameScreen from '../src/screens/frame';
import { createQueryClient } from '../src/shell/App';
import { useUndoKeys } from '../src/shell/useUndoKeys';
import { FrameStage, sceneOfFrame } from '../src/stage';
import { useFilmActions, useFilmStore } from '../src/state';
import { fakeBackend } from '../src/state/fake';
import { Providers } from '../src/state/Providers';

function url(width: number, height: number, draw: (g: CanvasRenderingContext2D) => void) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  draw(canvas.getContext('2d')!);
  return canvas.toDataURL();
}
const pixels = (p: { width: number; height: number; data: Uint8ClampedArray }) =>
  url(p.width, p.height, (g) => g.putImageData(new ImageData(new Uint8ClampedArray(p.data), p.width, p.height), 0, 0));

const room = pixels(roomPixels());
const shape = pixels(encodeShape(sampleShape()));
const person = url(1200, 800, (g) => paintSheet(g, SHEETS['lamp.png']!));

const asset = (id: string, t: string, n: string, i: string, more: object = {}) => ({
  id,
  t,
  n,
  states: [{ id: `${id}s`, n: 'Default', views: [{ id: `${id}v`, n: '', i }], ...more }],
});

const film = {
  v: 2,
  rev: 1,
  film: { links: [], format: '16:9' },
  scenes: [{ id: 1, links: [] }],
  frames: [
    {
      id: 1,
      sc: 1,
      ask: '',
      dur: 3,
      cam: { ...ROOM_CAM },
      links: [{ a: 'room', s: 'rooms' }, { a: 'mara', s: 'maras' }, { a: 'ben', s: 'bens' }],
      stage: {
        n: 'room',
        sel: 'mara',
        who: { mara: { x: -0.5, z: 0.2, y: 0, t: 10, h: 1.7, ps: 'stand' }, ben: { x: 0.8, z: -0.3, y: 0, t: 330, h: 1.7, ps: 'stand' } },
      },
    },
  ],
  assets: [
    asset('room', 'Background', 'Room', room, { room: { i: room, cam: ROOM_CAM, geo: sampleGeo(), shape } }),
    asset('mara', 'Character', 'Mara', person),
    asset('ben', 'Character', 'Ben', person),
  ],
  nextId: 50,
} as unknown as Project;

const done = async () => {};
const make: Make = { picture: done, place: done, view: done, views: done, preview: done, clip: done, run: done, stop: done, words: () => '', changedBy: () => ({ pictures: [], previews: [], clips: [] }), again: done };
const backend = fakeBackend({ one: film });
const queries = createQueryClient();
queries.setQueryData(['models'], [{ id: 'qwen', name: 'Qwen Image 2.1', posed: true }]);
queries.setQueryData(['loras'], { files: [], models: {} });

let drawings = 0;

function Page() {
  const actions = useFilmActions();
  const store = useFilmStore();
  useUndoKeys();
  useEffect(() => void actions.open('one'), [actions]);
  useEffect(() => {
    const frame = () => store.get().project.frames[0] as unknown as { stage: { who: Record<string, unknown> } };
    Object.assign(window, {
      harness: {
        drawings: () => drawings,
        step: () => store.get().undo ?? null,
        figure: () => JSON.stringify(frame().stage.who['mara']),
        /* the only step back: taking it leaves none, and it is put back */
        onlyOneStep() {
          actions.undo();
          const left = store.get().undo;
          actions.redo();
          return left === undefined;
        },
        /* a yellow point of the chosen figure (the right hand), in page coordinates */
        hand() {
          const canvas = document.querySelector('canvas[aria-label="Camera view"]') as HTMLCanvasElement;
          const scene = sceneOfFrame(store.get().project, 1, (file) => file);
          const size = viewSize(scene, canvas.width);
          const grip = gripsIn(scene, 'mara', size.width, size.height).find((q) => q.label === 'Right hand')!;
          const box = canvas.getBoundingClientRect();
          return { x: box.x + (grip.x * box.width) / size.width, y: box.y + (grip.y * box.height) / size.height };
        },
      },
    });
  }, [actions, store]);
  return <FrameScreen id={1} tab="cam" stage={<FrameStage />} />;
}

document.body.style.cssText = 'display:block;height:100vh;margin:0';
const root = document.getElementById('frame')!;
root.style.height = '100vh';
createRoot(root).render(
  <QueryClientProvider client={queries}>
    <Providers backend={backend} finish={() => {}}>
      <MakeProvider value={make}>
        {/* any component that draws again counts, wherever it is */}
        <Profiler id="page" onRender={() => void drawings++}>
          <Page />
        </Profiler>
      </MakeProvider>
    </Providers>
  </QueryClientProvider>,
);
