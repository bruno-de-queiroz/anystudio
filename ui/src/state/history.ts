/** Undo and redo as whole projects, which share all that did not change. */
import type { Project } from '../model';

const LIMIT = 200;

export interface Step {
  id: number;
  name: string;
  /** The project on the other side of this step. */
  project: Project;
}

/** An older project must not hand out an id again. */
const keepIds = (p: Project, now: Project): Project => (p.nextId < now.nextId ? { ...p, nextId: now.nextId } : p);

export function createHistory() {
  let past: Step[] = [];
  let future: Step[] = [];
  let count = 0;
  /** The field that is being typed into. */
  let run: string | undefined;

  const move = (from: Step[], to: Step[], now: Project): Project | undefined => {
    const step = from.pop();
    if (!step) return undefined;
    run = undefined;
    to.push({ ...step, project: now });
    return keepIds(step.project, now);
  };

  return {
    /** Notes the project before a change. Changes with the same `merge` in a row are one step. */
    push(name: string, before: Project, merge?: string): number {
      future = [];
      if (merge !== undefined && merge === run && past.length) return past.at(-1)!.id;
      run = merge;
      past.push({ id: ++count, name, project: before });
      if (past.length > LIMIT) past.shift();
      return count;
    },
    end: () => void (run = undefined),
    undo: (now: Project) => move(past, future, now),
    redo: (now: Project) => move(future, past, now),
    /** Rewrites every kept project, for what no undo should take back. */
    rewrite(change: (p: Project) => Project) {
      past = past.map((s) => ({ ...s, project: change(s.project) }));
      future = future.map((s) => ({ ...s, project: change(s.project) }));
    },
    clear() {
      past = [];
      future = [];
      run = undefined;
    },
    top: () => past.at(-1)?.id,
    names: () => ({ undo: past.at(-1)?.name, redo: future.at(-1)?.name }),
  };
}
