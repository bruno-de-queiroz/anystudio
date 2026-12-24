import type { Figure } from './types';

export interface StageFigures {
  who: Record<string, Figure>;
  out?: Record<string, number>;
  sel: string;
}

export type Snapshot = string;

export interface UndoLog {
  readonly place: string;
  readonly steps: readonly Snapshot[];
  readonly now: Snapshot; // what the figures were when the last key or click went down
}

export const MAX_UNDO_STEPS = 100;

export function snapshotOf(stage: Pick<StageFigures, 'who' | 'out'>): Snapshot {
  return JSON.stringify([stage.who, stage.out || {}]);
}

export function logFor(log: UndoLog | null, place: string, stage: Pick<StageFigures, 'who' | 'out'>): UndoLog {
  if (log && log.place === place) return log;
  return { place, steps: [], now: snapshotOf(stage) };
}

export function beginUndo(log: UndoLog | null, place: string, stage: Pick<StageFigures, 'who' | 'out'>): UndoLog {
  return { ...logFor(log, place, stage), now: snapshotOf(stage) };
}

export function keepUndo(log: UndoLog | null, place: string, stage: Pick<StageFigures, 'who' | 'out'>): UndoLog {
  const current = logFor(log, place, stage);
  return pushStep(current, current.now, stage);
}

function pushStep(log: UndoLog, was: Snapshot, stage: Pick<StageFigures, 'who' | 'out'>): UndoLog {
  const last = log.steps[log.steps.length - 1];
  let steps = log.steps;
  if (was !== snapshotOf(stage) && was !== last) {
    steps = [...steps, was];
    if (steps.length > MAX_UNDO_STEPS) steps = steps.slice(1);
  }
  return { place: log.place, steps, now: snapshotOf(stage) };
}

export interface BackOptions {
  isMe: boolean; // the figure of the person who is making the picture: it is never taken out
  isAsset(name: string): boolean; // an asset that still exists; one that is gone is taken out
}

export type TallChange = [string, number];

export interface BackResult {
  log: UndoLog;
  stage: StageFigures | null; // null when there is no step to go back to
  tall: TallChange[]; // heights of the assets to set again, from the step that is restored
}

export function backUndo(
  log: UndoLog | null,
  place: string,
  stage: StageFigures,
  opts: BackOptions,
): BackResult {
  const current = logFor(log, place, stage);
  const was = current.steps[current.steps.length - 1];
  if (!was) return { log: current, stage: null, tall: [] };
  const steps = current.steps.slice(0, -1);
  const [who, out] = JSON.parse(was) as [Record<string, Figure>, Record<string, number>];
  const tall: TallChange[] = [];
  for (const name of Object.keys(who)) {
    if (!opts.isMe && !opts.isAsset(name)) delete who[name];
    else if (stage.who[name] && stage.who[name].h !== who[name].h && !opts.isMe) tall.push([name, who[name].h]);
  }
  const restored: StageFigures = { who, out, sel: who[stage.sel] ? stage.sel : '' };
  return { log: { place: current.place, steps, now: snapshotOf(restored) }, stage: restored, tall };
}
