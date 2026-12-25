import { backUndo, keepUndo, logFor, snapshotOf, type BackResult, type StageFigures, type UndoLog } from '../lib/poses';
import type { FilmState, ReadStore } from '../state';
import { placeRoom, stageFrame, stageResolved } from './scene';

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
  /* a place that was measured again is another one: the old steps would put people where they no longer fit */
  const place = () => {
    const n = stage()?.n ?? '';
    const p = store.get().project;
    return JSON.stringify([n, placeRoom(p, stageResolved(p, frame), n)?.cam]);
  };

  function note() {
    if (!stage()) return;
    const now = figures();
    const log = logFor(kept.log, place(), now);
    const shot = snapshotOf(now);
    if (log.now === shot) kept.log = log;
    else if (kept.quiet) kept.log = { ...log, now: shot };
    else if (log.steps.at(-1) === shot) kept.log = { ...log, steps: log.steps.slice(0, -1), now: shot };
    else kept.log = keepUndo(log, place(), now);
  }

  return {
    watch() {
      note();
      return store.subscribe(note);
    },
    quietly<T>(run: () => T): T {
      kept.quiet = true;
      try {
        return run();
      } finally {
        kept.quiet = false;
      }
    },
    canUndo: () => !!kept.log?.steps.length && kept.log.place === place(),
    back(isAsset: (id: string) => boolean): BackResult {
      const got = backUndo(kept.log, place(), figures(), { isMe: false, isAsset });
      kept.log = got.log;
      return got;
    },
  };
}
