import '../src/styles.css';
import mono from '../../app/fonts/commit-mono-latin-300-normal.woff2';
import bold from '../../app/fonts/commit-mono-latin-700-normal.woff2';
import inter from '../../app/fonts/inter-latin-wght-normal.woff2';
import { createRoot } from 'react-dom/client';
import { collect, upload } from '../src/api';
import { todoPrompts, todoStage } from '../src/make/tools';
import { createAppRouter } from '../src/routes';
import { DEMO_FILM } from '../src/screens/film/sample';
import { App, createQueryClient } from '../src/shell/App';
import { Layout } from '../src/shell/Layout';
import { createFinish } from '../src/state';
import { fakeBackend } from '../src/state/fake';

for (const [family, url, weight] of [
  ['Commit Mono', mono, '400'],
  ['Commit Mono', bold, '700'],
  ['Inter', inter, '100 900'],
] as const)
  document.fonts.add(new FontFace(family, `url(${url})`, { weight }));

const real = window.fetch;
window.fetch = async (input, init) =>
  String(input).endsWith('/anystudio/projects') ? Response.json([{ id: 'night-shift', name: 'Night shift', changed: 0 }]) : real(input, init);

createRoot(document.getElementById('app')!).render(
  <App
    router={createAppRouter(Layout)}
    backend={fakeBackend({ 'night-shift': DEMO_FILM() })}
    finish={createFinish({ collect, upload, stage: todoStage, look: () => {} })}
    queries={createQueryClient()}
    prompts={todoPrompts}
    stage={todoStage}
  />,
);
