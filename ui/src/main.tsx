/** The app: app/index.html loads the build of this as ui.js. */
import './styles.css';
import { createRoot } from 'react-dom/client';
import { collect, upload } from './api';
import { clipPrompts } from './make/clips';
import { todoPrompts } from './make/tools';
import { createAppRouter } from './routes';
import { App, createQueryClient } from './shell/App';
import { Layout } from './shell/Layout';
import { stage } from './stage';
import { createFinish, serverBackend } from './state';

const router = createAppRouter(Layout);
const finish = createFinish({
  collect,
  upload,
  stage,
  look: (frame) => void router.navigate({ to: '/frame/$frame', params: { frame } }),
});

createRoot(document.getElementById('app')!).render(
  <App router={router} backend={serverBackend()} finish={finish} queries={createQueryClient()} prompts={{ ...todoPrompts, ...clipPrompts }} stage={stage} />,
);
