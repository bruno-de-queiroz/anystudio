/* A page for development: the timeline on a made-up film of three scenes. Not built into app/. */
import '../src/styles.css';
import { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { createMemoryHistory } from '@tanstack/react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { createAppRouter, type AppRouter } from '../src/routes';
import { Toaster } from '../src/components';
import { TimelineScreen } from '../src/screens/timeline';
import { Providers, useFilmActions, useSelectionActions } from '../src/state';
import { fakeBackend } from '../src/state/fake';
import type { Project } from '../src/model';

const film: Project & { rev: number } = {
  v: 2,
  rev: 1,
  name: 'Lamp',
  film: { links: [{ a: 'flat', s: 'day' }] },
  scenes: [
    { id: 1, links: [{ a: 'mara', s: 'home' }], out: { k: 'dissolve', len: 1 }, pace: [{ x: 0, y: -0.6, b: [0.3, 0] }, { x: 1, y: 0.8, a: [-0.3, 0] }] },
    { id: 2, links: [{ a: 'lamp', s: 'on' }] },
    { id: 3, links: [{ a: 'mara', s: 'street' }] },
  ],
  frames: [
    { id: 1, sc: 1, dur: 3, ask: 'Mara wakes and looks at the lamp', cam: { yaw: 0, pitch: 0, dist: 3, lens: 35 }, links: [] },
    { id: 2, sc: 1, dur: 2.5, ask: 'The lamp flickers', cam: { yaw: 0, pitch: 0, dist: 3, lens: 35 }, links: [], old: true },
    { id: 3, sc: 1, dur: 4, ask: 'She stands up', cam: { yaw: 0, pitch: 0, dist: 3, lens: 35 }, links: [{ a: 'lamp', s: 'off' }] },
    { id: 4, sc: 2, dur: 2, ask: 'Close on the switch', cam: { yaw: 0, pitch: 0, dist: 3, lens: 35 }, links: [] },
    { id: 5, sc: 2, dur: 3, ask: 'The room in the lamp light', cam: { yaw: 0, pitch: 0, dist: 3, lens: 35 }, links: [] },
    { id: 6, sc: 3, dur: 3.5, ask: 'Mara leaves the flat', cam: { yaw: 0, pitch: 0, dist: 3, lens: 35 }, links: [] },
    { id: 7, sc: 3, dur: 2, ask: 'The street at night', cam: { yaw: 0, pitch: 0, dist: 3, lens: 35 }, links: [] },
  ],
  assets: [
    { id: 'mara', t: 'Character', n: 'Mara', states: [{ id: 'home', n: 'At home', views: [{ id: 'v1', n: '', i: 'mara/home.png' }] }, { id: 'street', n: 'Out', views: [{ id: 'v2', n: '', i: 'mara/out.png' }] }] },
    { id: 'lamp', t: 'Prop', n: 'Lamp', states: [{ id: 'on', n: 'On', views: [{ id: 'v3', n: '', i: 'lamp/on.png' }] }, { id: 'off', n: 'Off', views: [{ id: 'v4', n: '', i: 'lamp/off.png' }] }] },
    { id: 'flat', t: 'Background', n: 'Flat', states: [{ id: 'day', n: 'Day', views: [{ id: 'v5', n: '', i: 'flat/day.png' }] }] },
  ],
  trans: { 4: { text: 'Match cut on the switch', len: 1 } },
  nextId: 100,
} as Project & { rev: number };

/** Opens the film and keeps the selection in step with the route, as the shell does. */
function Hands({ router }: { router: AppRouter }) {
  const actions = useFilmActions();
  const selection = useSelectionActions();
  useEffect(() => {
    void actions.open('lamp');
    return router.subscribe('onResolved', ({ toLocation }) => {
      const frame = /^\/frame\/(\d+)/.exec(toLocation.pathname);
      selection.show({ film: 'lamp', ...(frame && { frame: Number(frame[1]) }) });
    });
  }, [actions, router, selection]);
  return null;
}

const router = createAppRouter(() => <TimelineScreen />, createMemoryHistory({ initialEntries: ['/'] }));
const backend = fakeBackend({ lamp: film });

createRoot(document.getElementById('root')!).render(
  <Providers backend={backend} finish={() => undefined}>
    <Hands router={router} />
    <div className="tw:mx-auto tw:max-w-[1500px] tw:p-16 tw:text-ink">
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
        <Toaster />
      </QueryClientProvider>
    </div>
  </Providers>,
);
