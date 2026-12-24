import '../src/styles.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { Toaster } from '../src/components';
import { MakeProvider, type Make } from '../src/make';
import { createAppRouter } from '../src/routes';
import { ClipScreen } from '../src/screens/clip';
import { FlowPanel } from '../src/screens/flow';
import { picture, sampleFilm } from '../src/screens/frame/sample';
import { TimelineScreen } from '../src/screens/timeline';
import { Providers, useFilm, useFilmActions } from '../src/state';
import { fakeBackend } from '../src/state/fake';

const cam = { yaw: 30, pitch: 8, dist: 5.2, lens: 35 };
const frame = (id: number, sc: number, more: object) => ({ id, sc, dur: 3, ask: '', cam, links: [], ...more });
const film = {
  ...sampleFilm(),
  scenes: [
    { id: 1, links: [{ a: 'flat', s: 'day' }], d: { director: { head: 'INT. FLAT - DAY' } } },
    { id: 2, links: [], out: { k: 'dissolve', len: 1 }, d: { director: { head: 'EXT. STREET - NIGHT' } } },
    { id: 3, links: [], d: { director: {} } },
  ],
  frames: [
    frame(1, 1, { img: picture('Frame 1', 0), script: 'Mara listens.', links: [{ a: 'mara', s: 'home' }] }),
    frame(2, 1, { img: picture('Frame 2', 1), dur: 2.5, links: [{ a: 'mara', s: 'home' }, { a: 'lamp', s: 'new' }] }),
    frame(3, 2, { script: 'She walks out.', links: [{ a: 'mara', s: 'home' }] }),
    frame(4, 2, { dur: 4 }),
    frame(5, 3, { img: picture('Frame 5', 2) }),
  ],
  trans: { 1: { text: 'Whip pan', len: 1 } },
};

const done = async () => {};
const make: Make = { picture: done, place: done, view: done, views: done, preview: done, clip: done, run: done, stop: done, words: () => '' };
const show = new URLSearchParams(location.search).get('show');
const panels = {
  flow: <FlowPanel scene={1} />,
  filmflow: <FlowPanel />,
  clip: (
    <div style={{ width: 404 }}>
      <ClipScreen frame={1} />
    </div>
  ),
};

function Page() {
  const { open } = useFilmActions();
  const ready = useFilm((s) => s.id !== null);
  useEffect(() => void open('one'), [open]);
  if (!ready) return null;
  return (
    <div style={{ height: show === 'flow' || show === 'filmflow' ? 590 : '100vh', overflow: 'auto', padding: 16, boxSizing: 'border-box' }} data-column="timeline">
      {panels[show as keyof typeof panels] ?? <TimelineScreen />}
    </div>
  );
}

for (const [name, value] of Object.entries({ '--ar': '1.75', '--cw': '224px', '--ch': '128px' })) {
  document.documentElement.style.setProperty(name, value);
}
const queries = new QueryClient();
queries.setQueryData(['loras'], { files: [], models: {} });
const router = createAppRouter(() => <Page />, createMemoryHistory({ initialEntries: ['/'] }));

createRoot(document.getElementById('root')!).render(
  <Providers backend={fakeBackend({ one: film as ReturnType<typeof sampleFilm> })} finish={() => {}}>
    <MakeProvider value={make}>
      <QueryClientProvider client={queries}>
        <RouterProvider router={router} />
        <Toaster />
      </QueryClientProvider>
    </MakeProvider>
  </Providers>,
);
