/**
 * What happens with the result of each kind of job, as watchJob in engine.js. A screen starts a job with
 * `jobs.start(spec, graph)`; the specs below say what a kind needs to finish. `start` resolves to what is noted here.
 */
import type { collect, MadeFilm, upload } from '../api';
import type { Frame, Id, Project } from '../model';
import type { HistoryEntry } from './backend';
import type { FilmActions } from './film';
import type { Job } from './job';
import type { Finish, FinishContext } from './JobsProvider';
import { patch } from './edits';
import { resolvedAt } from './selectors';

/** A picture for a frame. Resolves to its file. */
export type PictureJob = {
  kind: 'pic';
  f: number;
  /** The signature of what it was made from, the format and the seed. */
  sig?: string;
  fmt?: string;
  seed?: number;
  gk?: string;
  /** It was painted over the figures, so the 3D scene already fits. */
  keep?: boolean;
};
/** A picture of an asset: a sheet or a view. Resolves to the file; the screen that asked adds it. */
export type SheetJob = { kind: 'sheet'; dir: string; file?: string };
/** The 3D scene of an empty place, kept on the state when `img` is still its main view. Resolves to the scene. */
export type PlaceJob = { kind: 'place'; f?: number | 'place'; img: string; asset?: Id; state?: Id };
/** A place finished from the camera of a frame. Resolves to the file. */
export type RoomJob = { kind: 'room'; f: number; key: string; r?: number };
/** A preview (`pv`) or a clip. Resolves to the file. */
export type ClipJob = { kind: 'clip'; f: number; key: string; pv?: boolean; n?: number };
/** The end picture of a clip painted again. Resolves to the file. */
export type LastJob = { kind: 'last'; f: number; raw: string; pm?: string };
/** A scene read from a frame's picture. `auto`: it updates the 3D scene instead of asking what to keep. */
export type LookJob = { kind: 'look'; f: number; img: string; auto?: boolean };
/** Where everybody stands (resolves to the answer's text) and a pose from words (resolves to its joints). */
export type AskJob = { kind: 'where' | 'pose'; f: number; says: string };

export type JobSpec = PictureJob | SheetJob | PlaceJob | RoomJob | ClipJob | LastJob | LookJob | AskJob;

export interface FoundItem {
  t: string;
  n: string;
  keep?: boolean;
  [key: string]: unknown;
}
export interface ReadScene {
  cam?: { lens?: number; yaw?: number | null; [key: string]: unknown };
  items: FoundItem[];
  geo?: { w: number; h: number; p: unknown; box?: unknown };
  shape?: string;
  [key: string]: unknown;
}

/** What needs the 3D stage, which is written apart. */
export interface StageTools {
  /** The project with the frame's camera and figures taken from the scene, as applyScene in engine.js. */
  applyScene(project: Project, frame: number, scene: ReadScene): Project;
  /** Starts a 'look' job with `auto`, when the frame's picture was not read yet, as readScene. */
  readScene(frame: number, context: FinishContext): void;
}
export const todoStageTools: StageTools = { applyScene: (project) => project, readScene: () => {} };

export interface FinishDeps {
  collect: typeof collect;
  upload: typeof upload;
  stage: StageTools;
  /** Shows a frame, for the button of a message. */
  look: (frame: number) => void;
}

const frameOf = (p: Project, id: unknown): Frame | undefined => p.frames.find((f) => f.id === id);

/** The same project when the frame is not there or nothing differs. */
function editFrame(p: Project, id: unknown, edit: (f: Frame) => Partial<Frame>): Project {
  const frames = p.frames.map((f) => (f.id === id ? patch(f, edit(f)) : f));
  return frames.every((f, i) => f === p.frames[i]) ? p : { ...p, frames };
}

/** The first answer of a node of ours. */
const said = (entry: HistoryEntry, node: 'found' | 'said'): string | undefined =>
  (entry.outputs[node] as { storyboard?: string[] } | undefined)?.storyboard?.[0];

const base64 = (data: string) => new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: 'image/png' });

/** A short name from the content, so the same shape is stored once. */
function nameOf(text: string) {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (Math.imul(h, 31) + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/** Takes a joined film in, so that Watch film and the download have it. */
export function keepFilm(film: FilmActions, made: MadeFilm, key: string, q: string) {
  film.result((p) => ({ ...p, film: { ...p.film, last: { ...made, key, q } } }));
}

/** The folder and name a finished file goes to. */
function target(job: Job): [string, string] {
  switch (job.kind) {
    case 'room':
      return ['camera', 'room'];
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
    if (!geo || cam?.yaw == null) return undefined;
    const shape = scene.shape ? await upload(id, 'camera', base64(scene.shape), `shape-${nameOf(scene.shape)}.png`, true) : '';
    const { w, h, p, box } = geo;
    const room = { i: job.img as string, cam, geo: { w, h, p, box }, shape };
    if (state && state.views[0]?.i === job.img)
      film.result((now) => ({
        ...now,
        assets: now.assets.map((a) =>
          a.id !== job.asset ? a : { ...a, states: a.states.map((s) => (s.id === job.state ? { ...s, room } : s)) },
        ),
      }));
    return room;
  }

  function scene(job: Job, entry: HistoryEntry, context: FinishContext) {
    const answer = said(entry, 'found');
    const frame = frameOf(context.project(), job.f);
    if (!frame || !answer) return undefined;
    const read = JSON.parse(answer) as ReadScene;
    if (job.auto) {
      if (frame.img === job.img) context.film.result((p) => stage.applyScene(p, frame.id, read));
      else stage.readScene(frame.id, context);
      return undefined;
    }
    const { shape: _shape, ...found } = read;
    const items: FoundItem[] = found.items.map((x) => ({ ...x, keep: true }));
    if (!items.some((x) => x.t === 'Background')) {
      const set = resolvedAt(context.project(), { level: 'frame', id: frame.id }).find((r) => r.asset.t === 'Background');
      items.push({ t: 'Background', n: set?.asset.n ?? '', look: '', b: [0, 0, 1, 1], keep: !!set });
    }
    context.film.result((p) => editFrame(p, frame.id, () => ({ found: { img: job.img, ...found, items } })));
    return undefined;
  }

  /** The result of a job that made a file. */
  function took(job: Job, file: string, context: FinishContext) {
    const { film, project, toast } = context;
    const id = job.f as number;
    if (job.kind === 'pic') {
      const { sig, seed, fmt, gk } = job as Job & PictureJob;
      film.addPicture(id, { file, sig, seed, fmt, gk });
      if (!frameOf(project(), id)) return;
      if (job.keep) film.result((p) => editFrame(p, id, (f) => ({ seen: file, at: { img: file, cam: f.cam && { ...(f.cam as object) } } })));
      else stage.readScene(id, context);
    } else if (job.kind === 'room') {
      film.result((p) =>
        editFrame(p, id, (f) =>
          f.stage ? { stage: { ...(f.stage as object), plate: { k: job.key, i: file, ...(job.r ? { r: job.r } : {}) } } } : {},
        ),
      );
    } else if (job.kind === 'clip') {
      film.result((p) => ({
        ...p,
        film: { ...p.film, renders: { ...(p.film.renders as object | undefined), [job.key!]: file } },
      }));
    } else if (job.kind === 'last') {
      const next = (p: Project) => frameOf(p, id)?.next as { raw: string; L?: object[] } | undefined;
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
      case 'where':
        return said(entry, 'said') ?? '';
      case 'place':
        return place(job, entry, context);
      case 'look':
        return scene(job, entry, context);
      default: {
        const [folder, name] = target(job);
        const file = await collect(context.id, { prompt: job.id!, folder, name });
        took(job, file, context);
        return file;
      }
    }
  };
}
