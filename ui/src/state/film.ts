/** The open film: one store, named actions, undo and saving. */
import * as model from '../model';
import type { AssetFields, Frame, Id, Place, Project, StateFields, View } from '../model';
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
  /** The names of the next step back and forth. */
  undo?: string;
  redo?: string;
}

export interface ChangeOptions {
  /** Changes with the same key in a row are one step: one field being typed into. */
  merge?: string;
}

export interface Changed {
  step?: number;
  outdated: number[];
}

export const emptyProject = (): Project => ({ v: 2, film: { links: [] }, scenes: [], frames: [], assets: [], nextId: 1 });

/** The file without its revision, and with the one scene the old app gives an empty film. */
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

  async function load(id: Id) {
    const mine = ++opening;
    const got = read(await backend.load(id));
    // a later open wins
    if (mine !== opening) return;
    history.clear();
    saver.start(id, got.rev, got.project);
    store.set({ id, project: got.project, undo: undefined, redo: undefined });
  }

  const actions = {
    change,
    /** Ends the run of typing, for example when a field loses focus. */
    endStep: history.end,
    undo,
    redo: () => jump(history.redo(store.get().project)),
    /** For the Undo of a toast: only while that step is still the last one. */
    undoStep: (step: number | undefined) => step !== undefined && history.top() === step && undo(),

    /** A job's result. It is no step, and no undo takes it away. */
    result(edit: (p: Project) => Project) {
      const project = edit(store.get().project);
      history.rewrite((old) => {
        try {
          return markOutdated(project, edit(old)).project;
        } catch {
          // what the result belongs to is not there in that step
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

    link: (at: Place, asset: Id, state?: Id) => change('Add reference', (p) => model.link(p, at, asset, state)),
    unlink: (at: Place, asset: Id) => change('Remove reference', (p) => model.unlink(p, at, asset)),
    setState: (at: Place, asset: Id, state: Id) => change('Change state', (p) => model.setState(p, at, asset, state)),
    setHow: (at: Place, asset: Id, how: string, o?: ChangeOptions) =>
      change('Edit note', (p) => model.setHow(p, at, asset, how), o),

    moveFrame: (id: number, to: number, scene?: number) =>
      change('Move frame', (p) => edits.reorder(p, 'frames', id, to, scene)),
    moveScene: (id: number, to: number) => change('Move scene', (p) => edits.reorder(p, 'scenes', id, to)),
    deleteScene: (id: number) => change('Delete scene', (p) => model.removeScene(p, id)),

    /** Adds a frame before index `at`, or a copy of `from`. Returns its id. */
    addFrame(scene: number, at: number, from?: Frame): number {
      let id = 0;
      change('Add frame', (p) => {
        const made = edits.addFrame(p, scene, at, from);
        id = made.id;
        return made.project;
      });
      return id;
    },
    removeFrame: (id: number) => change('Delete frame', (p) => edits.removeFrame(p, id)),
    addScene(at: number): number {
      let id = 0;
      change('Add scene', (p) => {
        const made = edits.addScene(p, at);
        id = made.id;
        return made.project;
      });
      return id;
    },
    removeScene: (id: number) => change('Delete scene', (p) => edits.removeScene(p, id)),
    /** The curves and frame lengths of a scene; `merge` makes a run of key presses one step. */
    editFlow: (scene: number, curves: { pace?: Curve; speed?: Curve }, lengths?: number[], o?: ChangeOptions) =>
      change('Edit flow', (p) => edits.editFlow(p, scene, curves, lengths), o),

    async open(id: Id) {
      if (!(await saver.settle())) throw new Error('This film is not saved yet. Try again when ComfyUI answers.');
      await load(id);
    },
    /** After a conflict: takes the other window's version and drops what was not saved. */
    async reload() {
      const { id } = store.get();
      if (id !== null) await load(id);
    },
    flush: saver.flush,
    /** Stops saving, so that a film can be deleted. `release` takes it back when that fails. */
    hold: saver.hold,
    release: saver.release,
    /** Forgets the open film: nothing is open. */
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
