import type { GenerateValues } from '../components/organisms';
import type { Id, Project, Recipe } from '../model';
import { todoStageTools, type FilmActions, type JobActions, type StageTools } from '../state';
import type { Make, ViewDraft } from '.';

export interface Film {
  id: Id;
  project: Project;
  work?: { project: () => Project; film: FilmActions; jobs: JobActions };
}

export interface PictureRequest {
  body: object;
  sig?: string;
  fmt?: string;
  used?: { i: string; n: string }[];
  seed?: number;
  gk?: string;
  keep?: boolean;
}
export interface ViewRequest {
  body: object;
  dir: string;
  name: string;
  made?: Recipe;
}
export interface ClipRequest {
  body: object;
  frame: number;
  key: string;
}
export interface FilmRequest {
  body: { clips: object[]; width: number; height: number };
  key: string;
}

export interface Changed {
  pictures: { frame: number; knobs: GenerateValues }[];
  previews: number[];
  clips: number[];
}

export interface Plan extends Changed {
  label: string;
  says: string;
  join: boolean;
}

export interface Prompts {
  picture(film: Film, frame: number, knobs: GenerateValues): PictureRequest | Promise<PictureRequest>;
  view(film: Film, asset: Id, state: Id, draft: ViewDraft): ViewRequest | Promise<ViewRequest>;
  views(project: Project, asset: Id, state: Id): ViewDraft[];
  preview(film: Film, frame: number, knobs?: GenerateValues): ClipRequest | Promise<ClipRequest>;
  clip(film: Film, frame: number, knobs?: GenerateValues): ClipRequest | Promise<ClipRequest>;
  film(project: Project): FilmRequest;
  retake?(project: Project, frame: number, kind: 'preview' | 'clip'): Project;
  /** Asked after every change by the header, so it must be quick. */
  plan(project: Project): Plan;
  changedBy(before: Project, after: Project): Changed;
  words(project: Project, what: Parameters<Make['words']>[0]): string;
}

export interface Stage extends StageTools {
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
  changedBy: () => ({ pictures: [], previews: [], clips: [] }),
  words: () => '',
};

export const todoStage: Stage = { ...todoStageTools, place: async () => todo('TODO_stage.place')() };
