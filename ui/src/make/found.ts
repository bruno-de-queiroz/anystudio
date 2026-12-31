import { addAsset, diskCategory, link, resolve, seedAfter, seedOfFilm, slug, unlink, type AssetType, type Frame, type Id, type Project, usualModel } from '../model';
import { liesFlat } from '../lib/prompts/shared';
import { editState, knownFor } from '../state';
import type { Cam } from '../stage/scene';
import type { MoreDeps } from './more';

const NOBODY = 'Remove every person from <image1>, and their shadows. Keep the same place, camera, light, objects and art style. Nobody is in the picture.';

export const newFolder = (type: AssetType, name: string) => `${diskCategory(type)}/${slug(name)}`;

const TRIES = 3; // of a sheet

interface Item {
  t: AssetType;
  n: string;
  s?: Id;
  keep?: boolean;
  look?: string;
  b: [number, number, number, number];
  z?: number;
}
interface Found {
  img: string;
  busy?: string;
  eye?: number | null;
  items: Item[];
}
type Pictured = Frame & { img?: string; found?: Found };

export function createFound(deps: MoreDeps) {
  const { film, store, jobs, api, media, stage, sheet, toast } = deps;
  const open = () => ({ id: store.get().id!, project: store.get().project });
  const frameAt = (p: Project, id: number) => p.frames.find((f) => f.id === id) as Pictured | undefined;
  const stateAt = (p: Project, asset: Id, state: Id) => p.assets.find((a) => a.id === asset)?.states.find((s) => s.id === state);
  const found = (frame: number, edit: (f: Found | undefined) => Found | undefined) =>
    film.result((p) => ({ ...p, frames: p.frames.map((f) => (f.id === frame ? { ...f, found: edit((f as Pictured).found) } : f)) }));

  const foundIn = (asset: Id, state: Id, edit: (f: Found | undefined) => Found | undefined) =>
    film.result((p) => editState(p, asset, state, { found: edit(stateAt(p, asset, state)?.found) }));

  const read = (frame: number, again?: boolean) => stage.readScene(frame, { id: open().id, project: () => open().project, film, jobs, toast }, again);

  /** change gives the frame another picture; its camera and figures follow. */
  function choosePicture(frame: number, change: () => void) {
    const before = frameAt(open().project, frame);
    change();
    if (!before) return;
    film.result((p) => stage.swapScene(p, frame, before));
    read(frame);
  }

  async function extract(frame: number) {
    const { id, project } = open();
    const img = frameAt(project, frame)?.img;
    if (!img || jobs.list().some((j) => j.kind === 'look' && j.f === frame)) return;
    found(frame, () => undefined);
    await jobs.start({ kind: 'look', f: frame, img }, () => api.extractGraph(id, { image: img, known: knownFor(project, frame), names: true }));
  }

  async function extractProps(asset: Id, state: Id, view: Id) {
    const { id, project } = open();
    const at = stateAt(project, asset, state);
    const place = project.assets.find((a) => a.id === asset)?.t === 'Background';
    const main = at?.views[0]?.i;
    const img = at?.views.find((v) => v.id === view)?.i;
    if (!main || !img || jobs.list().some((j) => (j.kind === 'look' || j.kind === 'place') && j.asset === asset && j.state === state)) return;
    foundIn(asset, state, () => undefined);
    if (place && at.room?.i !== main && !(await jobs.start({ kind: 'place', f: 'place', img: main, asset, state, says: 'Reading the place' }, () => api.extractGraph(id, { image: main, known: [], empty: true })))) return;
    await jobs.start({ kind: 'look', asset, state, img }, () => api.extractGraph(id, { image: img, known: [], names: true, props: place || 'worn' }));
  }

  function ticked(F: Found, project: Project): Item[] {
    const kept = F.items.filter((x) => x.keep);
    if (kept.some((x) => !x.n.trim())) throw new Error('Needs a name');
    const twin =
      kept.find((x, i) => kept.findIndex((y) => y.n === x.n) < i) ?? kept.find((x) => project.assets.some((a) => a.n === x.n && a.t !== x.t));
    if (twin) throw new Error(`${twin.n} is used twice. Give each its own name.`);
    return kept;
  }

  interface Made {
    x: Item;
    file: string;
  }

  /** Undefined when another film was opened meanwhile. */
  async function picturesOf(kept: Item[], F: Found, img: string, cam?: Cam): Promise<Made[] | undefined> {
    const { id, project } = open();
    const made: Made[] = [];
    for (const x of kept) {
      if (project.assets.some((a) => a.n === x.n)) continue;
      made.push({ x, file: await pictureOf(x, F, img, cam) });
      if (store.get().id !== id) return undefined;
    }
    return made;
  }

  function withNew(p: Project, made: Made[]): Project {
    let out = p;
    for (const { x, file } of made) {
      if (out.assets.some((a) => a.n === x.n)) continue;
      const view = { n: '', i: file, ...(x.t === 'Character' ? { multi: '' as const } : {}) };
      out = addAsset(out, { t: x.t, n: x.n, look: x.look }, [view]).project;
    }
    return out;
  }

  const spotsOf = (p: Project, F: Found, kept: Item[]) => ({
    eye: F.eye,
    at: Object.fromEntries(kept.filter((x) => x.t === 'Prop').map(({ n, b, z }) => [p.assets.find((a) => a.n === n)!.id, { b, z }])),
  });

  /** A sheet that does not show the same thing in every view is made again. */
  async function goodSheet(asset: Id, state: Id) {
    const { id } = open();
    const main = () => stateAt(open().project, asset, state)?.views[0]?.i;
    let seed: number | undefined;
    for (let tries = 0; tries < TRIES; tries++) {
      const was = main();
      await (seed === undefined ? sheet(asset, state) : sheet(asset, state, seed));
      if (store.get().id !== id || main() === was) return;
      if (!(await stage.weakSheet({ id, project: () => open().project, film, jobs, toast }, asset, state).catch(() => false))) return;
      seed = seedAfter(open().project.film, seed);
    }
    const name = open().project.assets.find((a) => a.id === asset)?.n;
    toast({ text: `The sheet of ${name} still shows it differently from its two corners, after ${TRIES} tries. Look at it before you use it.`, bad: true });
  }

  const sheetsFor = (made: Made[]) =>
    Promise.all(
      made.map(async ({ x }) => {
        const asset = x.t === 'Prop' && store.get().project.assets.find((a) => a.n === x.n);
        if (asset) await goodSheet(asset.id, asset.states[0]!.id);
      }),
    );

  /** Waits for the sheets of every prop in the scenario, so that its room is painted once. */
  async function emptyRoom(id: Id, asset: Id, state: Id) {
    if (store.get().id !== id) return;
    const pins = stateAt(open().project, asset, state)?.props ?? {};
    const making = jobs.list().some((j) => (j.kind === 'sheet' && pins[(j.put as { asset?: Id } | undefined)?.asset ?? '']) || (j.kind === 'solid' && pins[String(j.asset)]));
    if (!making) await stage.emptyRoom({ id, project: () => open().project, film, jobs, toast }, asset, state);
  }

  async function useProps(asset: Id, state: Id) {
    const { id, project } = open();
    const F = stateAt(project, asset, state)?.found;
    if (!F || F.busy) return;
    const kept = ticked(F, project);
    let sheets: Promise<unknown>;
    foundIn(asset, state, (now) => now && { ...now, busy: 'Saving what you ticked' });
    try {
      const made = await picturesOf(kept, F, F.img, stage.cameraIn(stateAt(project, asset, state), F.img));
      if (!made) return;
      film.change('Use what was found', (p) => {
        const out = withNew(p, made);
        const now = editState(out, asset, state, { found: undefined });
        if (now.assets.find((a) => a.id === asset)?.t !== 'Background') return now;
        return stage.propsInScenario(now, asset, state, { img: F.img, ...spotsOf(out, F, kept) });
      });
      sheets = sheetsFor(made);
    } finally {
      if (stateAt(store.get().project, asset, state)?.found?.busy) foundIn(asset, state, (now) => now && { ...now, busy: undefined });
    }
    await sheets;
    await emptyRoom(id, asset, state);
  }

  async function pictureOf(x: Item, F: Found, frameImg: string, cam?: Cam): Promise<string> {
    const { id, project } = open();
    const dir = newFolder(x.t, x.n);
    const url = api.fileUrl(id, F.img);
    if (x.t !== 'Background') return api.upload(id, dir, await (cam && liesFlat(x.n) ? media.above(url, x.b, cam) : media.crop(url, x.b)), `${x.n}.png`);
    if (!F.items.some((y) => y.t === 'Character')) return frameImg;
    const [w, h] = await media.size(api.fileUrl(id, frameImg));
    const step = (v: number) => Math.round(v / 32) * 32;
    const body = {
      prompt: NOBODY,
      images: [frameImg],
      width: step(Math.sqrt(1024 * 1024 * (w / h))),
      height: step(Math.sqrt(1024 * 1024 / (w / h))),
      model: usualModel(project.film.pm as string | undefined),
      seed: seedOfFilm(project.film),
    };
    const file = await jobs.start({ kind: 'sheet', dir, file: x.n }, () => api.pictureGraph(id, body));
    if (typeof file !== 'string') throw new Error('Stopped before everything was saved.');
    return file;
  }

  async function useFound(frame: number) {
    const { project } = open();
    const f = frameAt(project, frame);
    const F = f?.found;
    if (!f?.img || !F || F.busy) return;
    const kept = ticked(F, project);
    found(frame, (now) => now && { ...now, busy: 'Saving what you ticked' });
    try {
      const made = await picturesOf(kept, F, f.img);
      if (!made) return;
      const cast = () => JSON.stringify(resolve(store.get().project, { level: 'frame', id: frame }).filter((r) => r.asset.t !== 'Prop').map((r) => r.asset.id).sort());
      const before = cast();
      film.change('Use what was found', (p) => {
        const at = { level: 'frame', id: frame } as const;
        let out = withNew(p, made);
        const all = (type: AssetType) => kept.filter((x) => x.t === type).map((x) => ({ asset: out.assets.find((a) => a.n === x.n)!, state: x.s }));
        const who = all('Character');
        for (const r of resolve(out, at))
          if (r.asset.t === 'Character' && !who.some((x) => x.asset.id === r.asset.id)) out = unlink(out, at, r.asset.id);
        for (const { asset, state } of [...who, ...all('Prop'), ...all('Background').slice(0, 1)]) {
          const now = resolve(out, at).find((r) => r.asset.id === asset.id);
          const known = asset.states.some((s) => s.id === state) ? state : undefined;
          if (!now || (known && now.state.id !== known)) out = link(out, at, asset.id, known);
        }
        const spots = { img: F.img, ...spotsOf(out, F, kept) };
        return stage.propsInPicture({ ...out, frames: out.frames.map((g) => (g.id === frame ? { ...g, found: undefined, spots } : g)) }, frame);
      });
      if (cast() !== before) read(frame, true);
      void sheetsFor(made);
    } finally {
      if (frameAt(store.get().project, frame)?.found?.busy) found(frame, (now) => now && { ...now, busy: undefined });
    }
  }

  return { choosePicture, extract, useFound, extractProps, useProps };
}
