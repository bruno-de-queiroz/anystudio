import { bodyGraph, depthGraph, extractGraph, fileSrc, outlinesGraph, pictureGraph, planOf, poseGraph, roomGraph, seatProps, sharpGraph, solidGraph, upload } from '../api';
import { retainResources, type Resources } from '../lib/stage';
import type { Id, Project } from '../model';
import type { FilmActions, JobActions } from '../state';

export const serverApi = { bodyGraph, depthGraph, extractGraph, outlinesGraph, planOf, poseGraph, pictureGraph, roomGraph, seatProps, sharpGraph, solidGraph, upload, fileSrc };
export type StageApi = typeof serverApi;

export interface StageContext {
  id: Id;
  project: () => Project;
  film: FilmActions;
  jobs: JobActions;
  api: StageApi;
  resources: Resources;
}

let shared: Resources | null = null;
export const stageResources = (): Resources => (shared ??= retainResources());

export const srcIn = (api: StageApi, film: Id) => (file: string) => api.fileSrc(film, file);

export const roll = () => 1 + Math.floor(Math.random() * (2 ** 31 - 1));

export const busyWith = (jobs: JobActions, frame: number | string, kinds: string[]) =>
  jobs.list().some((j) => j.f === frame && kinds.includes(j.kind));

export const png = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((done, failed) => canvas.toBlob((b) => (b ? done(b) : failed(new Error('The picture could not be drawn.'))), 'image/png'));
