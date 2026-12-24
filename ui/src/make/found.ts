/** Assets and camera from a frame's picture: reading it, and taking over what was ticked. extract and useFound of engine.js. */
import { addAsset, link, resolve, unlink, type AssetType, type Frame, type Project } from '../model';
import type { ReadScene } from '../state';
import type { MoreDeps } from './more';

export const FOLDER: Record<string, string> = { Character: 'Characters', Background: 'Backgrounds', Prop: 'Props' };
const WHAT: Record<string, string> = { Character: 'person', Background: 'place', Prop: 'object' };
/** A place without its people, so they are not copied into every new picture. */
const NOBODY = 'Remove every person from <image1>, and their shadows. Keep the same place, camera, light, objects and art style. Nobody is in the picture.';

export const folderOf = (type: AssetType, name: string) => {
  const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'untitled';
  return `${slug(FOLDER[type] ?? type)}/${slug(name)}`;
};

interface Item {
  t: AssetType;
  n: string;
  keep?: boolean;
  look?: string;
  b: [number, number, number, number];
}
type Found = Omit<ReadScene, 'items'> & { img: string; busy?: string; items: Item[] };
type Pictured = Frame & { img?: string; found?: Found };

export function createFound(deps: MoreDeps) {
  const { film, store, jobs, api, media, stage } = deps;
  const open = () => ({ id: store.get().id!, project: store.get().project });
  const frameAt = (p: Project, id: number) => p.frames.find((f) => f.id === id) as Pictured | undefined;
  const found = (frame: number, edit: (f: Found | undefined) => Found | undefined) =>
    film.result((p) => ({ ...p, frames: p.frames.map((f) => (f.id === frame ? { ...f, found: edit((f as Pictured).found) } : f)) }));

  async function extract(frame: number) {
    const { id, project } = open();
    const img = frameAt(project, frame)?.img;
    if (!img || jobs.list().some((j) => j.kind === 'look' && j.f === frame)) return;
    found(frame, () => undefined);
    const mine = new Set(resolve(project, { level: 'frame', id: frame }).map((r) => r.asset.id));
    const known = project.assets
      .filter((a) => a.states[0]?.views[0]?.i && WHAT[a.t])
      .sort((a, b) => Number(mine.has(b.id)) - Number(mine.has(a.id)))
      .slice(0, 6)
      .map((a) => ({ name: a.n, type: WHAT[a.t], image: a.states[0]!.views[0]!.i }));
    await jobs.start({ kind: 'look', f: frame, img }, () => api.extractGraph(id, { image: img, known, seed: 0 }));
  }

  /** The picture of a new asset: cut out of the frame's, or the frame's place without its people. */
  async function pictureOf(x: Item, F: Found, frameImg: string): Promise<string> {
    const { id, project } = open();
    const dir = folderOf(x.t, x.n);
    if (x.t !== 'Background') return api.upload(id, dir, await media.crop(api.fileUrl(id, F.img), x.b), `${x.n}.png`);
    if (!F.items.some((y) => y.t === 'Character')) return frameImg;
    const [w, h] = await media.size(api.fileUrl(id, frameImg));
    const step = (v: number) => Math.round(v / 32) * 32;
    const body = {
      prompt: NOBODY,
      images: [frameImg],
      width: step(Math.sqrt(1024 * 1024 * (w / h))),
      height: step(Math.sqrt(1024 * 1024 / (w / h))),
      model: (project.film.pm as string | undefined) ?? 'qwen',
      seed: Math.floor(Math.random() * 2 ** 48),
    };
    const file = await jobs.start({ kind: 'sheet', dir, file: x.n }, () => api.pictureGraph(id, body));
    if (typeof file !== 'string') throw new Error('Stopped before everything was saved.');
    return file;
  }

  async function useFound(frame: number) {
    const { id, project } = open();
    const f = frameAt(project, frame);
    const F = f?.found;
    if (!f?.img || !F || F.busy) return;
    const kept = F.items.filter((x) => x.keep);
    if (kept.some((x) => !x.n.trim())) throw new Error('Needs a name');
    const twin =
      kept.find((x, i) => kept.findIndex((y) => y.n === x.n) < i) ?? kept.find((x) => project.assets.some((a) => a.n === x.n && a.t !== x.t));
    if (twin) throw new Error(`${twin.n} is used twice. Give each its own name.`);
    found(frame, (now) => now && { ...now, busy: 'Saving what you ticked' });
    try {
      const made: { x: Item; file: string }[] = [];
      for (const x of kept) {
        if (project.assets.some((a) => a.n === x.n)) continue;
        made.push({ x, file: await pictureOf(x, F, f.img) });
        if (store.get().id !== id) return;
      }
      film.change('Use what was found', (p) => {
        const at = { level: 'frame', id: frame } as const;
        let out = p;
        for (const { x, file } of made) {
          if (out.assets.some((a) => a.n === x.n)) continue;
          const view = { n: '', i: file, ...(x.t === 'Character' ? { multi: '' as const } : {}) };
          out = addAsset(out, { t: x.t, n: x.n, look: x.look }, [view]).project;
        }
        const ids = (type: AssetType) => kept.filter((x) => x.t === type).map((x) => out.assets.find((a) => a.n === x.n)!.id);
        const who = ids('Character');
        for (const r of resolve(out, at))
          if (r.from === 'frame' && r.asset.t === 'Character' && !who.includes(r.asset.id)) out = unlink(out, at, r.asset.id);
        for (const asset of [...who, ...ids('Prop'), ...ids('Background').slice(0, 1)])
          if (!resolve(out, at).some((r) => r.asset.id === asset)) out = link(out, at, asset);
        const people = { ...F, items: kept.filter((x) => x.t === 'Character') };
        if (frameAt(out, frame)?.img === F.img) out = stage.applyScene(out, frame, people as unknown as ReadScene);
        return { ...out, frames: out.frames.map((g) => (g.id === frame ? { ...g, found: undefined } : g)) };
      });
    } finally {
      if (frameAt(store.get().project, frame)?.found?.busy) found(frame, (now) => now && { ...now, busy: undefined });
    }
  }

  return { extract, useFound };
}
