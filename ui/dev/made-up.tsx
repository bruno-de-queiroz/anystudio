/** A made-up film, synthetic pictures and a Make and Files that need no server, for the tests and the dev pages. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useMemo, type ReactNode } from 'react';
import { MakeProvider, type Make } from '../src/make';
import { putView } from '../src/state/views';
import type { Project } from '../src/model';
import { FilesProvider, type Files } from '../src/screens/library/files';
import { Providers, useFilmActions } from '../src/state';
import { fakeBackend } from '../src/state/fake';

const view = (id: string, n: string, i: string, more = {}) => ({ id, n, i, ...more });

export const madeUp = (): Project & { rev: number } => ({
  v: 2,
  rev: 1,
  film: { links: [] },
  scenes: [{ id: 1, links: [] }],
  frames: [
    { id: 1, sc: 1, action: 'Mara switches on the lamp', img: 'f1.png', links: [{ a: 'mara', s: 'home' }, { a: 'flat', s: 'day' }, { a: 'lamp', s: 'new' }] },
    { id: 2, sc: 1, action: 'She looks out of the window', img: 'f2.png', links: [{ a: 'mara', s: 'home' }, { a: 'flat', s: 'night' }] },
    { id: 3, sc: 1, action: 'Out in the rain', img: 'f3.png', links: [{ a: 'mara', s: 'rain' }] },
  ],
  assets: [
    {
      id: 'mara',
      t: 'Character',
      n: 'Mara',
      look: 'Short dark hair, round face',
      tall: 1.7,
      kg: 62,
      states: [
        {
          id: 'home',
          n: 'At home',
          wear: 'Grey sweater, jeans',
          views: [
            view('v1', '', 'mara/sheet.png', { multi: 'body', made: { pm: 'qwen', mp: 2, seed: 421337, pics: [] } }),
            view('v2', 'Face close-ups', 'mara/face.png', { multi: 'face', made: { seed: 7, pics: [{ i: 'mara/sheet.png', use: '' }] } }),
          ],
          vers: [{ views: [view('v9', '', 'mara/old.png')] }, { views: [view('v1', '', 'mara/sheet.png')] }],
        },
        { id: 'rain', n: 'Rain', wear: 'Yellow raincoat', views: [view('v3', '', 'mara/rain.png', { multi: 'body' })] },
      ],
    },
    {
      id: 'flat',
      t: 'Background',
      n: 'Flat',
      look: 'A small flat with one large window',
      states: [
        { id: 'day', n: 'Day', views: [view('v4', '', 'flat/day.png')] },
        { id: 'night', n: 'Night', wear: 'Night, one lamp', views: [view('v5', '', 'flat/night.png')] },
      ],
    },
    { id: 'lamp', t: 'Prop', n: 'Lamp', look: 'Brass desk lamp', states: [{ id: 'new', n: 'New', views: [view('v6', '', 'lamp/sheet.png', { made: { sheet: 1 } })] }] },
    { id: 'rainsound', t: 'Sound', n: 'Rain on glass', states: [{ id: 'd', n: 'Default', views: [view('v7', '', 'sounds/rain.wav')] }] },
  ],
  nextId: 100,
});

const hue = (s: string) => [...s].reduce((sum, c) => sum * 31 + c.charCodeAt(0), 7) % 360;

/** A flat picture with its file name on it. */
export const picture = (path: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1344" height="768"><rect width="1344" height="768" fill="hsl(${hue(path)} 30% 32%)"/>${[0, 1, 2, 3, 4]
      .map((k) => `<circle cx="${200 + k * 240}" cy="300" r="70" fill="hsl(${hue(path)} 40% 62%)"/><rect x="${130 + k * 240}" y="390" width="140" height="280" rx="50" fill="hsl(${hue(path)} 35% 52%)"/>`)
      .join('')}<text x="40" y="70" font-family="sans-serif" font-size="44" fill="#fff">${path}</text></svg>`,
  )}`;

export const calls: string[] = [];
let count = 0;

export const fakeFiles: Files = {
  url: (_film, path) => picture(path),
  upload: async (_film, folder, _data, name) => (calls.push(`upload ${folder}/${name}`), `${folder}/${name}`),
  remove: async (_film, files) => void calls.push(`remove ${files.join(',')}`),
  folder: async (_film, folder) => void calls.push(`folder ${folder}`),
  move: async (_film, path, folder) => (calls.push(`move ${path} ${folder}`), `${folder}/${path.split('/').at(-1)}`),
};

function FakeMake({ children, wait }: { children: ReactNode; wait?: () => Promise<void> }) {
  const film = useFilmActions();
  const make = useMemo(() => {
    const no = async () => {};
    const made: Make = {
      picture: no,
      place: no,
      preview: no,
      clip: no,
      changedBy: () => ({ pictures: [], previews: [], clips: [] }),
  again: async () => {},
  run: no,
      stop: no,
      received: async () => '',
      views: async (asset, state) => {
        calls.push(`views ${asset} ${state}`);
        await wait?.();
      },
      view: async (asset, state, draft) => {
        calls.push(`view ${asset} ${state} ${draft.id ?? 'new'} ${draft.multi} ${draft.knobs.model}`);
        await wait?.();
        const i = `made/${++count}.png`;
        const fields = { n: draft.n, i, multi: draft.multi, say: draft.say, made: { seed: draft.knobs.seed, pics: draft.pics } };
        // as the app does it, so that versions behave the same
        film.result((p) => putView(p, asset, state, { id: draft.id ?? `v${p.nextId}`, ...fields }, p.nextId));
      },
    };
    return made;
  }, [film, wait]);
  return <MakeProvider value={make}>{children}</MakeProvider>;
}

export function MadeUp({ children, server = fakeBackend({ one: madeUp() }), wait }: { children: ReactNode; server?: ReturnType<typeof fakeBackend>; wait?: () => Promise<void> }) {
  const queries = useMemo(() => {
    const q = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
    q.setQueryData(['models'], [{ id: 'qwen', name: 'Qwen Image 2.1', posed: true }, { id: 'pimage', name: 'P-Image', posed: false }]);
    q.setQueryData(['loras'], { files: ['speed.safetensors'], models: { qwen: [{ name: 'speed.safetensors', role: 'speed', strength: 1, there: true }] } });
    return q;
  }, []);
  return (
    <QueryClientProvider client={queries}>
      <Providers backend={server} finish={() => {}} storage={{ getItem: () => null, setItem: () => {}, removeItem: () => {} }}>
        <FilesProvider value={fakeFiles}>
          <FakeMake wait={wait}>{children}</FakeMake>
        </FilesProvider>
      </Providers>
    </QueryClientProvider>
  );
}
