/* What the stage jobs work with: the open film, the jobs and the server. Tests give a fake one */
import { extractGraph, fileSrc, pictureGraph, poseGraph, spotsGraph, upload, whereGraph } from '../api';
import { retainResources, type Resources } from '../lib/stage';
import type { Id, Project } from '../model';
import type { FilmActions, JobActions } from '../state';

export const serverApi = { extractGraph, whereGraph, spotsGraph, poseGraph, pictureGraph, upload, fileSrc };
export type StageApi = typeof serverApi;

export interface StageContext {
  id: Id;
  project: () => Project;
  film: FilmActions;
  jobs: JobActions;
  api: StageApi;
  resources: Resources;
}

/** All stage jobs of a page share the pictures that were read. */
let shared: Resources | null = null;
export const stageResources = (): Resources => (shared ??= retainResources());

export const srcIn = (api: StageApi, film: Id) => (file: string) => api.fileSrc(film, file);

export const busyWith = (jobs: JobActions, frame: number, kinds: string[]) =>
  jobs.list().some((j) => j.f === frame && kinds.includes(j.kind));

export const png = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((done, failed) => canvas.toBlob((b) => (b ? done(b) : failed(new Error('The picture could not be drawn.'))), 'image/png'));
