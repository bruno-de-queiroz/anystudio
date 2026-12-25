import * as model from '../model';
import type { AssetFields, Frame, FramePlace, Id, Project, StateFields, View } from '../model';
import type { Curve } from '../lib/flow';
import type { Backend } from './backend';
import * as edits from './edits';
import { createHistory } from './history';
import { markOutdated } from './outdated';
import { createSaver, type SaveStatus } from './saver';
import { createStore, type Store } from './store';

export interface FilmState {
  id: Id | null;
  project: Project;
  status: SaveStatus;
  undo?: string;
  redo?: string;
}

export interface ChangeOptions {
  merge?: string;
}

export interface Changed {
  step?: number;
  outdated: number[];
}

export const emptyProject = (): Project => ({ v: 2, film: { links: [] }, scenes: [], frames: [], assets: [], nextId: 1 });

function read(raw: unknown): { project: Project; rev: number } {
  const { rev, ...data } = raw as { rev?: number };
  let project = model.migrate(data);
  if (!project.scenes?.length) project = { ...project, scenes: [{ id: 1, links: [] }] };
  return { project, rev: rev ?? 0 };
}

export function createFilm(backend: Backend) {
  const store: Store<FilmState> = createStore<FilmState>({ id: null, project: emptyProject(), status: 'saved' });
  const history = createHistory();
  const saver = createSaver(backend, () => store.get().project, (status) => store.set({ status }));
  let opening = 0;

  const put = (project: Project) => {
    store.set({ project, ...history.names() });
    saver.touched();
  };

  function change(name: string, edit: (p: Project) => Project, options: ChangeOptions = {}): Changed {
    const before = store.get().project;
    const next = edit(before);
    if (next === before) return { outdated: [] };
    const { project, outdated } = markOutdated(before, next);
    const step = history.push(name, before, options.merge);
    put(project);
    return { step, outdated };
  }

  const jump = (to: Project | undefined) => {
    if (to) put(to);
    return !!to;
  };
  const undo = () => jump(history.undo(store.get().project));

  async function load(id: Id, only = () => true) {
    const mine = ++opening;
    const got = read(await backend.load(id));
    if (mine !== opening || !only()) return;
    history.clear();
    saver.start(id, got.rev, got.project);
    store.set({ id, project: got.project, undo: undefined, redo: undefined });
  }

  const actions = {
    change,
    endStep: history.end,
    undo,
    redo: () => jump(history.redo(store.get().project)),
    undoStep: (step: number | undefined) => step !== undefined && history.top() === step && undo(),

    result(edit: (p: Project) => Project) {
      const project = edit(store.get().project);
      history.rewrite((old) => {
        try {
          return markOutdated(project, edit(old)).project;
        } catch {
          return old;
        }
      });
      put(project);
    },
    addPicture: (frame: number, pic: edits.Picture) => actions.result((p) => edits.addPicture(p, frame, pic)),

    editFilm: (fields: Record<string, unknown>, o?: ChangeOptions) =>
      change('Edit film', (p) => edits.editHolder(p, { level: 'film' }, fields), o),
    editScene: (id: number, fields: Record<string, unknown>, o?: ChangeOptions) =>
      change('Edit scene', (p) => edits.editHolder(p, { level: 'scene', id }, fields), o),
    editFrame: (id: number, fields: Record<string, unknown>, o?: ChangeOptions) =>
      change('Edit frame', (p) => edits.editHolder(p, { level: 'frame', id }, fields), o),
    editAsset: (asset: Id, fields: AssetFields, o?: ChangeOptions) =>
      change('Edit asset', (p) => edits.editAsset(p, asset, fields), o),
    editState: (asset: Id, state: Id, fields: StateFields, o?: ChangeOptions) =>
      change('Edit state', (p) => edits.editState(p, asset, state, fields), o),
    editView: (asset: Id, state: Id, view: Id, fields: Partial<Omit<View, 'id'>>, o?: ChangeOptions) =>
      change('Edit view', (p) => edits.editView(p, asset, state, view, fields), o),

    link: (at: FramePlace, asset: Id, state?: Id) => change('Add reference', (p) => model.link(p, at, asset, state)),
    unlink: (at: FramePlace, asset: Id) => change('Remove reference', (p) => model.unlink(p, at, asset)),
    setState: (at: FramePlace, asset: Id, state: Id) => change('Change state', (p) => model.setState(p, at, asset, state)),
    setHow: (at: FramePlace, asset: Id, how: string, o?: ChangeOptions) =>
      change('Edit note', (p) => model.setHow(p, at, asset, how), o),

    moveFrame: (id: number, to: number, scene?: number) =>
      change('Move frame', (p) => edits.reorder(p, 'frames', id, to, scene)),
    moveScene: (id: number, to: number) => change('Move scene', (p) => edits.reorder(p, 'scenes', id, to)),

    addFrame(scene: number, at: number, from?: Frame): number {
      let id = 0;
      change('Add frame', (p) => {
        const made = edits.addFrame(p, scene, at, from);
        id = made.id;
        return made.project;
      });
      return id;
    },
    removeFrame: (id: number) => change('Delete frame', (p) => model.removeFrame(p, id)),
    addScene(at: number): number {
      let id = 0;
      change('Add scene', (p) => {
        const made = edits.addScene(p, at);
        id = made.id;
        return made.project;
      });
      return id;
    },
    removeScene: (id: number) => change('Delete scene', (p) => model.removeScene(p, id)),
    editFlow: (scene: number, curves: { pace?: Curve; speed?: Curve }, lengths?: number[], o?: ChangeOptions) =>
      change('Edit flow', (p) => edits.editFlow(p, scene, curves, lengths), o),

    async open(id: Id) {
      if (!(await saver.settle())) throw new Error('This film is not saved yet. Try again when ComfyUI answers.');
      await load(id);
    },
    async reload() {
      const { id } = store.get();
      if (id !== null) await load(id);
    },
    /** Another window saved the film: this one goes on from there. */
    follow: () =>
      backend.onSaved((id, rev) => {
        if (id === store.get().id && saver.behind(rev)) void load(id, () => saver.behind(rev));
      }),
    keepMine: saver.overwrite,
    flush: saver.flush,
    async saved(): Promise<boolean> {
      await saver.settle();
      return store.get().status === 'saved';
    },
    /** Stops saving, so that a film can be deleted. `release` takes it back when that fails. */
    hold: saver.hold,
    release: saver.release,
    close() {
      opening++;
      history.clear();
      saver.start(null, 0, emptyProject());
      store.set({ id: null, project: emptyProject(), undo: undefined, redo: undefined });
    },
  };
  return { store, actions };
}

export type FilmActions = ReturnType<typeof createFilm>['actions'];
