/**
 * What the Run button does: the pictures that are out of date, then previews, clips and the film, as doRun in app.js.
 * The order and the plan need the prompts and the clips, which are written apart.
 */
import { createContext } from 'react';
import type { Id, Project } from '../model';
import type { FilmActions, JobActions } from '../state';

export interface RunPlan {
  /** The words of the button: "Run 3 clips", "Join film". */
  label: string;
  ready: boolean;
  /** What there is to do: "Add a frame to begin". */
  says: string;
}

export interface RunContext {
  id: Id;
  film: FilmActions;
  project: () => Project;
  jobs: JobActions;
  /** True after Stop: nothing more is to be started. */
  stopped: () => boolean;
  /** "Making picture 2 of 5". */
  says: (text: string) => void;
}

export interface Runner {
  /** Asked after every change, so it must be quick. */
  plan(project: Project): RunPlan;
  run(context: RunContext): Promise<void>;
}

export const todoRunner: Runner = {
  plan: (project) => ({ label: 'Run', ready: false, says: project.frames.length ? '' : 'Add a frame to begin' }),
  run: async () => {},
};

export const RunnerContext = createContext<Runner>(todoRunner);
