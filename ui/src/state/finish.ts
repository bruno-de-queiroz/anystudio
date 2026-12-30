import type { collect, MadeFilm, upload } from '../api';
import { frameById, type Frame, type Id, type Project, type State } from '../model';
import type { Cam } from '../stage/scene';
import type { HistoryEntry } from './backend';
import type { FilmActions } from './film';
import type { Job } from './job';
import type { Finish, FinishContext } from './JobsProvider';
import { patch } from './edits';
import { namedState } from './known';
import { resolvedAt } from './selectors';
import { takeView, type NewView } from './views';

export type PictureJob = {
  kind: 'pic';
  f: number;
  sig?: string;
  fmt?: string;
  used?: { i: string; n: string }[];
  seed?: number;
  gk?: string;
  keep?: boolean;
};
export type SheetJob = { kind: 'sheet'; dir: string; file?: string; put?: NewView };
export type PlaceJob = { kind: 'place'; f?: number | 'place'; img: string; asset?: Id; state?: Id };
export type BodyJob = { kind: 'body' | 'solid'; f: string; img: string; asset: Id; state: Id };
export type DepthJob = { kind: 'depth'; f: 'place'; img: string; view: string; cam: object; asset: Id; state: Id };
export type OutlinesJob = { kind: 'outlines'; f: 'place'; asset: Id; state: Id };
export type RoomJob = { kind: 'room'; f: number; key: string; r?: number };
export type PanoJob = { kind: 'pano' | 'sharp'; f: number | 'place'; img: string; asset: Id; state: Id; box?: string; laid?: string[]; without?: Id[]; r?: number; flat?: boolean };
export type ClearedJob = { kind: 'cleared'; f: number | 'place'; img: string; view: string; of: Id[]; asset: Id; state: Id };
export type ClipJob = { kind: 'clip'; f: number; key: string; pv?: boolean; n?: number };
export type LastJob = { kind: 'last'; f: number; raw: string; pm?: string };
export type LookJob = { kind: 'look'; f?: number; asset?: Id; state?: Id; img: string; auto?: boolean };
export type AskJob = { kind: 'pose'; f: number | 'place'; says: string };

export type JobSpec = PictureJob | SheetJob | PlaceJob | BodyJob | DepthJob | OutlinesJob | RoomJob | PanoJob | ClearedJob | ClipJob | LastJob | LookJob | AskJob;

export interface FoundItem {
  t: string;
  n: string;
  keep?: boolean;
  [key: string]: unknown;
}
export interface ReadScene {
  cam?: { lens?: number; yaw?: number | null; [key: string]: unknown };
  items: FoundItem[];
  geo?: { w: number; h: number; p: unknown[]; box?: unknown; sizes?: unknown[] };
  shape?: string;
  eye?: number | null; // how high the camera is, in the measure of the items' own distance z
  room?: { cam: ReadScene['cam'] | null }; // the camera in the real place, null when the picture shows another one
  [key: string]: unknown;
}

export interface StageTools {
  applyScene(project: Project, frame: number, scene: ReadScene): Project;
  readScene(frame: number, context: FinishContext, again?: boolean): void;
  /** The frame got another picture: that one brings its own camera and figures. */
  swapScene(project: Project, frame: number, before: Frame): Project;
  /** A place that was known got a new shape and size: its frames follow. */
  fitPlace(before: Project, after: Project, asset: Id, state: Id): Project;
  /** The things that were found in the picture of a frame go to where they are in it. */
  propsInPicture(project: Project, frame: number): Project;
  /** The props that were made of things in a scenario are taken out of its pictures, and it is painted all around without them. */
  emptyRoom(context: FinishContext, asset: Id, state: Id): Promise<void>;
  /** Whether the new sheet of a prop does not show the same thing in every view. */
  weakSheet(context: FinishContext, asset: Id, state: Id): Promise<boolean>;
  /** The same for the picture of a scenario: they stay in it, for every frame. */
  cameraIn(state: State | undefined, img: string): Cam | undefined;
  propsInScenario(project: Project, asset: Id, state: Id, spots: { img: string; eye?: number | null; at: Record<string, { b: number[]; z?: number }> }): Project;
}
export const todoStageTools: StageTools = { applyScene: (project) => project, readScene: () => {}, swapScene: (project) => project, fitPlace: (_before, after) => after, propsInPicture: (project) => project, propsInScenario: (project) => project, cameraIn: () => undefined, emptyRoom: async () => {}, weakSheet: async () => false };

export interface FinishDeps {
  collect: typeof collect;
  upload: typeof upload;
  stage: StageTools;
  look: (frame: number) => void;
}

function editFrame(p: Project, id: unknown, edit: (f: Frame) => Partial<Frame>): Project {
  const frames = p.frames.map((f) => (f.id === id ? patch(f, edit(f)) : f));
  return frames.every((f, i) => f === p.frames[i]) ? p : { ...p, frames };
}

const editState = (p: Project, { asset, state }: Job, found: object): Project => ({
  ...p,
  assets: p.assets.map((a) => (a.id !== asset ? a : { ...a, states: a.states.map((s) => (s.id === state ? { ...s, ...found } : s)) })),
});

const said = (entry: HistoryEntry, node: 'found' | 'said'): string | undefined =>
  (entry.outputs[node] as { storyboard?: string[] } | undefined)?.storyboard?.[0];

const base64 = (data: string) => new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: 'image/png' });

function nameOf(text: string) {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (Math.imul(h, 31) + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

export function keepFilm(film: FilmActions, made: MadeFilm, key: string, q: string) {
  film.result((p) => ({ ...p, film: { ...p.film, last: { ...made, key, q } } }));
}

function target(job: Job): [string, string] {
  switch (job.kind) {
    case 'room':
      return ['camera', 'room'];
    case 'pano':
      return ['camera', 'panorama'];
    case 'sharp':
    case 'cleared':
      return ['camera', job.kind];
    case 'clip':
      return ['clips', `${job.pv ? 'preview' : 'clip'}-${job.f}`];
    case 'sheet':
      return [String(job.dir), String(job.file ?? 'sheet')];
    case 'last':
      return ['frames', `frame-${job.f}-end`];
    default:
      return ['frames', `frame-${job.f}`];
  }
}

export function createFinish({ collect, upload, stage, look }: FinishDeps): Finish {
  async function place(job: Job, entry: HistoryEntry, { id, film, project }: FinishContext) {
    const scene = JSON.parse(said(entry, 'found') ?? '{}') as ReadScene;
    const { geo, cam } = scene;
    const asset = project().assets.find((a) => a.id === job.asset);
    const state = asset?.states.find((s) => s.id === job.state);
    if (!geo || cam?.yaw == null || (state?.room && !geo.p.some(Boolean))) return undefined;
    const shape = scene.shape ? await upload(id, 'camera', base64(scene.shape), `shape-${nameOf(scene.shape)}.png`, true) : '';
    const { w, h, p, box, sizes } = geo;
    const things = scene.items.filter((x) => x.t === 'Prop').map((x) => x.b);
    const { taken, cleared } = (state?.room?.i === job.img && state ? state.room! : {}) as { taken?: object; cleared?: object };
    const room = { i: job.img as string, cam, geo: { w, h, p, box, ...(sizes && { sizes }) }, shape, things, ...(taken && { taken, cleared }) };
    if (asset && state?.views[0]?.i === job.img) film.result((now) => stage.fitPlace(now, editState(now, job, { room }), asset.id, state!.id));
    return room;
  }

  async function body(job: Job, entry: HistoryEntry, { id, film, project }: FinishContext) {
    const made = JSON.parse(said(entry, 'found') ?? '{}') as { j?: number[][]; file?: string };
    if (!made.j || !made.file) return undefined;
    const file = await upload(id, 'camera', base64(made.file), `body-${nameOf(made.file)}.png`, true);
    const state = project().assets.find((a) => a.id === job.asset)?.states.find((s) => s.id === job.state);
    const own = { i: job.img as string, file, j: made.j };
    if (state?.views[0]?.i === job.img) film.result((now) => editState(now, job, { body: own }));
    return own;
  }

  async function solid(job: Job, entry: HistoryEntry, { id, film, project }: FinishContext) {
    const made = JSON.parse(said(entry, 'found') ?? '{}') as { shape?: string; look?: string; weak?: boolean };
    if (!made.shape || !made.look) return made;
    const [shape, look] = await Promise.all((['shape', 'look'] as const).map((kind) => upload(id, 'camera', base64(made[kind]!), `solid-${kind}-${nameOf(made[kind]!)}.png`, true)));
    const own = { ...made, i: job.img as string, shape, look };
    const state = project().assets.find((a) => a.id === job.asset)?.states.find((s) => s.id === job.state);
    if (state?.views[0]?.i === job.img) film.result((now) => editState(now, job, { solid: own }));
    return own;
  }

  async function depth(job: Job, entry: HistoryEntry, { id, film, project }: FinishContext) {
    const made = JSON.parse(said(entry, 'found') ?? '{}') as { shape?: string; walls?: (number | null)[] };
    if (!made.shape || !made.walls) return undefined;
    const shape = await upload(id, 'camera', base64(made.shape), `shape-${nameOf(made.shape)}.png`, true);
    const state = project().assets.find((a) => a.id === job.asset)?.states.find((s) => s.id === job.state);
    const room = state?.room as { i: string; depths?: object } | undefined;
    const own = { shape, walls: made.walls, cam: job.cam };
    if (job.view && room && room.i === job.img) film.result((now) => editState(now, job, { room: { ...room, depths: { ...room.depths, [job.view as string]: own } } }));
    return own;
  }

  function scene(job: Job, entry: HistoryEntry, context: FinishContext) {
    const answer = said(entry, 'found');
    if (job.asset && answer) {
      const read = JSON.parse(answer) as ReadScene;
      const seen = new Map<string, number>();
      const items = read.items.filter((x) => x.t === 'Prop').map((x) => {
        const { n } = namedState(context.project(), x.t, x.n);
        const k = (seen.get(n) ?? 0) + 1;
        seen.set(n, k);
        return { ...x, n: k > 1 ? `${n} ${k}` : n, keep: true };
      });
      context.film.result((p) => editState(p, job, { found: { img: job.img, eye: read.eye, items } }));
      return undefined;
    }
    const frame = frameById(context.project(), job.f);
    if (!frame || !answer) return undefined;
    const read = JSON.parse(answer) as ReadScene;
    if (job.auto) {
      if (frame.img !== job.img) stage.readScene(frame.id, context);
      else {
        context.film.result((p) => stage.applyScene(p, frame.id, read));
        const now = frameById(context.project(), job.f);
        if (read.room && (now?.at as { img?: string } | undefined)?.img !== job.img)
          context.toast({ text: 'This picture does not look like the scenario of the frame, so its camera could not be found. The 3D scene stays as it was.', bad: true });
      }
      return undefined;
    }
    const items: FoundItem[] = read.items.map((x) => ({ ...x, ...namedState(context.project(), x.t, x.n), keep: true }));
    if (!items.some((x) => x.t === 'Background')) {
      const set = resolvedAt(context.project(), { level: 'frame', id: frame.id }).find((r) => r.asset.t === 'Background');
      items.push({ t: 'Background', n: set?.asset.n ?? '', look: '', b: [0, 0, 1, 1], keep: !!set });
    }
    context.film.result((p) => editFrame(p, frame.id, () => ({ found: { img: job.img, eye: read.eye, items } })));
    return undefined;
  }

  function took(job: Job, file: string, entry: HistoryEntry, context: FinishContext) {
    const { film, project, toast } = context;
    const id = job.f as number;
    if (job.kind === 'pic') {
      const { sig, seed, fmt, gk, used } = job as Job & PictureJob;
      film.addPicture(id, { file, sig, seed, fmt, gk, used });
      if (!frameById(project(), id)) return;
      if (job.keep) film.result((p) => editFrame(p, id, (f) => ({ seen: file, at: { img: file, cam: f.cam && { ...(f.cam as object) } } })));
      else stage.readScene(id, context);
    } else if (job.kind === 'room') {
      film.result((p) =>
        editFrame(p, id, (f) =>
          f.stage ? { stage: { ...(f.stage as object), plate: { k: job.key, i: file, ...(job.r ? { r: job.r } : {}) } } } : {},
        ),
      );
    } else if (job.kind === 'pano' || job.kind === 'sharp') {
      const state = project().assets.find((a) => a.id === job.asset)?.states.find((s) => s.id === job.state);
      const room = state?.room as { i: string; geo?: { box?: object } } | undefined;
      const same = room?.i === job.img && (!job.box || job.box === JSON.stringify(room?.geo?.box)); // it may have another size by now
      const box = JSON.parse(said(entry, 'found') ?? 'null') as { loop?: unknown[] } | null; // its corners were found while it was painted
      const found = box && { geo: { ...room?.geo, box } };
      const flat = box?.loop ? 'loop' : job.flat || undefined;
      if (same) film.result((p) => editState(p, job, { room: { ...room, ...found, [job.kind]: file, ...(job.kind === 'pano' && { laid: job.laid, without: job.without, flat, r: job.r }) } }));
    } else if (job.kind === 'cleared') {
      const { img, view, of } = job as Job & ClearedJob;
      film.result((p) => {
        const room = p.assets.find((a) => a.id === job.asset)?.states.find((s) => s.id === job.state)?.room as { i: string; cleared?: object; depths?: Record<string, object> } | undefined;
        if (room?.i !== img) return p;
        const { [view]: _old, ...depths } = room.depths ?? {};
        return editState(p, job, { room: { ...room, cleared: { ...room.cleared, [view]: { i: file, of } }, depths, ...(view === img && { pano: undefined, laid: undefined, without: undefined }) } });
      });
    } else if (job.kind === 'clip') {
      film.result((p) => ({
        ...p,
        film: {
          ...p.film,
          renders: { ...(p.film.renders as object | undefined), [job.key!]: file },
          seeds: { ...(p.film.seeds as object | undefined), [job.key!]: job.seed },
        },
      }));
    } else if (job.kind === 'sheet') {
      const { put } = job as Job & SheetJob;
      if (put) film.result((p) => takeView(p, put, file));
    } else if (job.kind === 'last') {
      const next = (p: Project) => frameById(p, id)?.next as { raw: string; L?: object[] } | undefined;
      if (next(project())?.raw !== job.raw) return;
      film.result((p) =>
        editFrame(p, id, () => {
          const had = next(p);
          return had?.raw === job.raw ? { next: { ...had, L: [...(had?.L ?? []), { i: file, pm: job.pm }], i: file } } : {};
        }),
      );
      const n = project().frames.findIndex((f) => f.id === id) + 1;
      toast({ text: `Frame ${n}: the picture for the next frame is ready to check`, action: { label: 'Look', run: () => look(id) } });
    }
  }

  return async (job, entry, context) => {
    switch (job.kind) {
      case 'pose':
        return (JSON.parse(said(entry, 'found') ?? '{}') as { items?: { fig?: unknown }[] }).items?.find((x) => x.fig)?.fig;
      case 'place':
        return place(job, entry, context);
      case 'body':
        return body(job, entry, context);
      case 'solid':
        return solid(job, entry, context);
      case 'depth':
        return depth(job, entry, context);
      case 'outlines':
        return (JSON.parse(said(entry, 'found') ?? '{}') as { outlines?: string }).outlines;
      case 'look':
        return scene(job, entry, context);
      default: {
        const [folder, name] = target(job);
        const file = await collect(context.id, { prompt: job.id!, folder, name });
        took(job, file, entry, context);
        return file;
      }
    }
  };
}
