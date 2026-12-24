/* Ctrl+Z for the figures of a frame, apart from the film's own history: the camera is not part of it.
   It watches the film, so the buttons beside the view count too. What the app does by itself does not */
import { backUndo, keepUndo, logFor, snapshotOf, type BackResult, type StageFigures, type UndoLog } from '../lib/poses';
import type { FilmState, ReadStore } from '../state';
import { stageFrame } from './scene';

interface Kept {
  log: UndoLog | null;
  quiet: boolean;
}

const all = new WeakMap<object, Map<number, Kept>>();

export function dollsFor(store: ReadStore<FilmState>, frame: number) {
  let frames = all.get(store);
  if (!frames) all.set(store, (frames = new Map()));
  let kept = frames.get(frame)!;
  if (!kept) frames.set(frame, (kept = { log: null, quiet: false }));

  const stage = () => stageFrame(store.get().project, frame)?.stage;
  const figures = (): StageFigures => ({ who: stage()?.who ?? {}, out: stage()?.out, sel: stage()?.sel ?? '' });
  const place = () => `${stage()?.n ?? ''}`;

  function note() {
    if (!stage()) return;
    const now = figures();
    const log = logFor(kept.log, place(), now);
    const shot = snapshotOf(now);
    if (log.now === shot) kept.log = log;
    else if (kept.quiet) kept.log = { ...log, now: shot };
    // the film's own undo went back to the step before: that one is used up
    else if (log.steps.at(-1) === shot) kept.log = { ...log, steps: log.steps.slice(0, -1), now: shot };
    else kept.log = keepUndo(log, place(), now);
  }

  return {
    /** Notes every change from now on; the history stays when the view is left. */
    watch() {
      note();
      return store.subscribe(note);
    },
    /** Runs a change that is no step. */
    quietly<T>(run: () => T): T {
      kept.quiet = true;
      try {
        return run();
      } finally {
        kept.quiet = false;
      }
    },
    canUndo: () => !!kept.log?.steps.length && kept.log.place === place(),
    /** The figures of one step back. `isAsset` drops those whose asset is gone. */
    back(isAsset: (id: string) => boolean): BackResult {
      const got = backUndo(kept.log, place(), figures(), { isMe: false, isAsset });
      kept.log = got.log;
      return got;
    },
  };
}
