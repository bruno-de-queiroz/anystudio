import type { clipGraph, joinFilm, pictureGraph } from '../api';
import type { GenerateValues } from '../components/organisms';
import { newId, type Id, type Project } from '../model';
import { createStore, keepFilm, markOutdated, type FilmActions, type FilmState, type JobActions, type ReadStore, type Toast } from '../state';
import type { Make, ViewDraft } from '.';
import type { Changed, ClipRequest, Prompts, Stage } from './tools';
import { keepBefore, putView } from './views';

export interface MakeDeps {
  film: FilmActions;
  store: ReadStore<FilmState>;
  jobs: JobActions;
  prompts: Prompts;
  stage: Stage;
  api: { pictureGraph: typeof pictureGraph; clipGraph: typeof clipGraph; joinFilm: typeof joinFilm };
  toast: (toast: Omit<Toast, 'id'>) => void;
  fail: (error: unknown) => void;
  watch: () => void;
}

export interface Running {
  says?: string;
}

export function createMake({ film, store, jobs, prompts, stage, api, toast, fail, watch }: MakeDeps) {
  const running = createStore<Running>({});
  let stops = 0;

  const open = () => {
    const { id, project } = store.get();
    return { id: id!, project };
  };
  const working = () => ({ ...open(), work: { project: () => store.get().project, film, jobs } });
  const since = () => {
    const mine = stops;
    const { id } = store.get();
    return () => mine !== stops || store.get().id !== id;
  };
  const busy = (kinds: string[], f: number) => jobs.list().some((j) => j.f === f && kinds.includes(j.kind));

  async function picture(frame: number, knobs: GenerateValues) {
    if (busy(['pic', 'place', 'where', 'pose', 'room'], frame)) return;
    const film = working();
    const off = since();
    const { body, ...noted } = await prompts.picture(film, frame, knobs);
    if (off()) return;
    await jobs.start({ ...noted, kind: 'pic', f: frame }, () => api.pictureGraph(film.id, body));
  }

  async function place(frame: number) {
    if (busy(['pic', 'place', 'where', 'pose', 'room'], frame)) return;
    const film = open();
    const off = since();
    const { body, key, r } = await stage.place(film, frame);
    if (off()) return;
    await jobs.start({ kind: 'room', f: frame, key, r }, () => api.pictureGraph(film.id, body));
  }

  async function view(asset: Id, state: Id, draft: ViewDraft, keep = true) {
    const at = open();
    const off = since();
    const { body, dir, name, made: more } = await prompts.view(at, asset, state, draft);
    if (off()) return;
    const file = await jobs.start({ kind: 'sheet', dir, file: name, asset, state }, () => api.pictureGraph(at.id, body));
    if (typeof file !== 'string' || store.get().id !== at.id) return;
    const n = store.get().project.nextId;
    const [id] = draft.id ? [draft.id] : newId(store.get().project, 'v');
    const { knobs, pics } = draft;
    const prompt = (body as { prompt?: string }).prompt;
    const made = {
      prompt,
      seed: knobs.seed,
      pm: knobs.model,
      mp: knobs.mp,
      pics,
      real: knobs.lifelike,
      faces: knobs.faces,
      loras: knobs.loras,
      control: knobs.control,
      layout: knobs.layout,
      forms: draft.forms,
      camera: draft.camera,
      ...(pics.some((p) => p.as === 'plan') && { room: draft.room }),
      ...more,
    };
    film.result((p: Project) => markOutdated(p, putView(p, asset, state, { id, n: draft.n, say: draft.say, multi: draft.multi, i: file, made }, n, keep)).project);
  }

  async function clip(request: ClipRequest, id: Id, pv: boolean) {
    const { body, frame, key } = request;
    if (jobs.list().some((j) => j.key === key)) return;
    await jobs.start({ kind: 'clip', f: frame, key, pv }, () => api.clipGraph(id, body));
  }
  const again = (frame: number, kind: 'preview' | 'clip') => {
    if (prompts.retake && !jobs.list().some((j) => j.kind === 'clip' && j.f === frame)) film.result((p) => prompts.retake!(p, frame, kind));
  };
  const preview = async (frame: number, knobs?: GenerateValues) => {
    const film = open();
    await clip(await prompts.preview(film, frame, knobs), film.id, true);
  };
  const render = async (frame: number, knobs?: GenerateValues) => {
    const film = open();
    await clip(await prompts.clip(film, frame, knobs), film.id, false);
  };

  async function parts(off: () => boolean, says: (text: string) => void, plan: () => Changed) {
    const each = async (what: string, frames: number[], make: (frame: number) => Promise<void>) => {
      let done = 0;
      const tell = () => says(`${what} ${Math.min(done + 1, frames.length)} of ${frames.length}`);
      if (frames.length) tell();
      const results = await Promise.allSettled(frames.map((f) => make(f).then(() => ((done += 1), tell()))));
      const bad = results.find((r) => r.status === 'rejected');
      if (bad) throw bad.reason;
    };
    const { pictures } = plan();
    for (const [n, p] of pictures.entries()) {
      says(`Making picture ${n + 1} of ${pictures.length}`);
      await picture(p.frame, p.knobs);
      if (off()) return;
    }
    await each('Making preview', plan().previews, preview);
    if (off()) return;
    await each('Rendering clip', plan().clips, render);
  }

  async function all(off: () => boolean, says: (text: string) => void) {
    const plan = () => prompts.plan(store.get().project);
    await parts(off, says, plan);
    if (off() || !plan().join) return;
    says('Joining the film');
    const { id, project } = open();
    const { body, key } = prompts.film(project);
    const joined = await api.joinFilm(id, body);
    if (off()) return;
    const q = String(project.film.q ?? 'Draft');
    keepFilm(film, joined, key, q);
    toast({ text: `${q} film ready, ${Math.round(joined.seconds)} seconds`, action: { label: 'Watch', run: watch } });
  }

  const told = (work: () => Promise<void>) => work().catch(fail);

  async function alone(work: (off: () => boolean, says: (text: string) => void) => Promise<void>) {
    if (running.get().says !== undefined) return;
    const off = since();
    running.set({ says: '' });
    await told(() => work(off, (says) => void (off() || running.set({ says }))));
    if (!off()) running.set({ says: undefined });
  }

  const make: Make = {
    picture: (frame, knobs) => told(() => picture(frame, knobs)),
    place: (frame) => told(() => place(frame)),
    view: (asset, state, draft) => told(() => view(asset, state, draft)),
    views: (asset, state) =>
      told(async () => {
        const off = since();
        const drafts = prompts.views(store.get().project, asset, state);
        if (drafts.length) film.result((p) => keepBefore(p, asset, state));
        for (const draft of drafts) {
          if (off()) return;
          await view(asset, state, draft, false);
        }
      }),
    preview: (frame, knobs) => told(async () => (again(frame, 'preview'), preview(frame, knobs))),
    clip: (frame, knobs) => told(async () => (again(frame, 'clip'), render(frame, knobs))),
    run: () => alone(all),
    changedBy: (before) => prompts.changedBy(before, store.get().project),
    again: (changed) =>
      running.get().says === undefined
        ? alone((off, says) => parts(off, says, () => changed))
        : told(async () => { throw new Error('Something is being made already. Press Run when it is ready.'); }),
    async stop(uid) {
      if (uid !== undefined) return told(() => jobs.stop(uid));
      stops++;
      running.set({ says: undefined });
      await told(() => jobs.stopAll());
    },
    words: (what) => prompts.words(store.get().project, what),
  };
  return { make, running: running as ReadStore<Running> };
}
