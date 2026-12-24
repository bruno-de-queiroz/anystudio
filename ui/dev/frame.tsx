/* A page for development: the screen of a frame with made-up data. Not built into app/. */
import '../../app/app.css';
import '../src/styles.css';
import { QueryClientProvider } from '@tanstack/react-query';
import { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { createQueryClient } from '../src/shell/App';
import { MakeProvider, type Make } from '../src/make';
import FrameScreen, { FrameMoreProvider, type FrameMore } from '../src/screens/frame';
import { sampleFilm } from '../src/screens/frame/sample';
import { AssetMoreProvider, useFilmActions } from '../src/state';
import { fakeBackend } from '../src/state/fake';
import { Providers } from '../src/state/Providers';

const done = async () => {};
const make: Make = {
  picture: done, place: done, view: done, views: done, preview: done, clip: done, run: done, stop: done,
  words: () => 'Mara sits by the window.\n\n<image1>  Mara\n<image2>  Flat',
};
const more: FrameMore = { extract: done, continueClip: done, clipInfo: () => ({ words: 'Mara waits.', images: 3, sounds: 0 }) };
const backend = fakeBackend({ one: sampleFilm() });
const queries = createQueryClient();
queries.setQueryData(['models'], [{ id: 'qwen', name: 'Qwen Image 2.1', posed: true }, { id: 'pimage', name: 'P-Image', posed: false }]);
queries.setQueryData(['loras'], { files: ['speed.safetensors'], models: { qwen: [{ name: 'speed.safetensors', role: 'speed', strength: 1, there: true }] } });

const tab = new URLSearchParams(location.search).get('tab') ?? undefined;

function Page() {
  const { open } = useFilmActions();
  useEffect(() => void open('one'), [open]);
  return <FrameScreen id={1} tab={tab} stage={<canvas width={960} height={540} style={{ background: '#55565a' }} />} />;
}

document.body.style.cssText = 'display:block;height:100vh;margin:0';
const root = document.getElementById('frame')!;
root.style.height = '100vh';
createRoot(root).render(
  <QueryClientProvider client={queries}>
    <Providers backend={backend} finish={() => {}}>
      <MakeProvider value={make}>
        <FrameMoreProvider value={more}>
          <AssetMoreProvider value={{ newAsset: () => {}, library: () => {} }}>
            <Page />
          </AssetMoreProvider>
        </FrameMoreProvider>
      </MakeProvider>
    </Providers>
  </QueryClientProvider>,
);
