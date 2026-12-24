/**
 * What Make needs from the parts that are written apart: the prompts (lib/prompts) and the 3D stage (lib/stage).
 * main.tsx hands them over.
 */
import type { GenerateValues } from '../components/organisms';
import type { Id, Project, Recipe } from '../model';
import { todoStageTools, type FilmActions, type JobActions, type StageTools } from '../state';
import type { Make, ViewDraft } from '.';

/** The open film, for reading it and for uploading what a request names. */
export interface Film {
  id: Id;
  project: Project;
  work?: { project: () => Project; film: FilmActions; jobs: JobActions };
}

/** `body` goes to /anystudio/picture; the rest is noted on the job, see PictureJob in state/finish.ts. */
export interface PictureRequest {
  body: object;
  sig?: string;
  fmt?: string;
  seed?: number;
  gk?: string;
  keep?: boolean;
}
/** The picture is kept in `dir` under `name`. */
export interface ViewRequest {
  body: object;
  dir: string;
  name: string;
  /** What only the prompt knows about how it is made, such as the camera. */
  made?: Recipe;
}
/** `body` goes to /anystudio/clip. `frame` is the first of the clip, `key` names what it was made from. */
export interface ClipRequest {
  body: object;
  frame: number;
  key: string;
}
export interface FilmRequest {
  body: { clips: object[]; width: number; height: number };
  key: string;
}

/** What Run would do, in this order. */
export interface Plan {
  /** The words of the button: "Run 3 clips", "Join film". */
  label: string;
  /** "Add a frame to begin". */
  says: string;
  pictures: { frame: number; knobs: GenerateValues }[];
  previews: number[];
  /** The first frame of each clip to render. */
  clips: number[];
  /** Every clip is there and the film is not joined from them yet. */
  join: boolean;
}

export interface Prompts {
  picture(film: Film, frame: number, knobs: GenerateValues): PictureRequest | Promise<PictureRequest>;
  view(film: Film, asset: Id, state: Id, draft: ViewDraft): ViewRequest | Promise<ViewRequest>;
  /** The views of a state as drafts, to make them all again. */
  views(project: Project, asset: Id, state: Id): ViewDraft[];
  preview(film: Film, frame: number, knobs?: GenerateValues): ClipRequest | Promise<ClipRequest>;
  clip(film: Film, frame: number, knobs?: GenerateValues): ClipRequest | Promise<ClipRequest>;
  film(project: Project): FilmRequest;
  /** The project with a new take where the clip is there already, so that asking again gives another one. */
  retake?(project: Project, frame: number, kind: 'preview' | 'clip'): Project;
  /** Asked after every change by the header, so it must be quick. */
  plan(project: Project): Plan;
  words(project: Project, what: Parameters<Make['words']>[0]): string;
}

export interface Stage extends StageTools {
  /** The request that finishes the empty place from the frame's camera. It uploads the view itself. */
  place(film: Film, frame: number): Promise<{ body: object; key: string; r?: number }>;
}

const todo = (name: string) => (): never => {
  throw new Error(`${name} is not written yet`);
};

export const todoPrompts: Prompts = {
  picture: todo('TODO_prompts.picture'),
  view: todo('TODO_prompts.view'),
  views: () => [],
  preview: todo('TODO_prompts.preview'),
  clip: todo('TODO_prompts.clip'),
  film: todo('TODO_prompts.film'),
  plan: (project) => ({
    label: 'Run',
    says: project.frames.length ? '' : 'Add a frame to begin',
    pictures: [],
    previews: [],
    clips: [],
    join: false,
  }),
  words: () => '',
};

export const todoStage: Stage = { ...todoStageTools, place: async () => todo('TODO_stage.place')() };
