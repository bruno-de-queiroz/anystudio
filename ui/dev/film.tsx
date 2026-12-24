/* A dev page for the film and one scene, with made-up data. Not built into app/. */
import '../../app/app.css';
import '../src/styles.css';
import { useEffect, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { Toaster } from '../src/components';
import { FilmScreen } from '../src/screens/film';
import { SceneScreen } from '../src/screens/scene';
import { fakeBackend } from '../src/state/fake';
import { Providers, useFilm, useFilmActions } from '../src/state';
import { DEMO_FILM } from '../src/screens/film/sample';

const FILM = 'night-shift';

/** Opens the film once; its screens show when it is in. */
function Opened({ children }: { children: ReactNode }) {
  const film = useFilmActions();
  const open = useFilm((s) => s.id === FILM);
  useEffect(() => void film.open(FILM), [film]);
  return open ? children : null;
}

const backend = fakeBackend({ [FILM]: DEMO_FILM() });

createRoot(document.getElementById('root')!).render(
  <Providers backend={backend} finish={() => undefined} start={{ film: FILM, scene: 1 }}>
    <Opened>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, padding: 16, height: '100vh' }}>
        <div style={{ overflowY: 'auto' }}>
          <FilmScreen />
        </div>
        <div style={{ overflowY: 'auto' }}>
          <SceneScreen scene={1} />
        </div>
      </div>
    </Opened>
    <Toaster />
  </Providers>,
);
