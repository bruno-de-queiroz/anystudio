/** The films: the list, one film with its revision, and saving it. */
import { z } from 'zod';
import { migrate } from '../model/migrate';
import type { Project } from '../model/project';
import { projectSchema } from '../model/schema';
import { call, checked, get } from './http';

const filmInfo = z.looseObject({ id: z.string(), name: z.string(), changed: z.number() });
export type FilmInfo = z.infer<typeof filmInfo>;

const contents = z.looseObject({ assets: z.number(), clips: z.number(), films: z.number(), size: z.number() });
export type FilmContents = z.infer<typeof contents>;

export const listFilms = () => get(z.array(filmInfo), '/anystudio/projects');

export const createFilm = (name: string, data?: object) =>
  get(z.looseObject({ id: z.string() }), '/anystudio/projects', { body: { name, data } });

/** A film as it was loaded: rev goes back with the next save. */
export interface Loaded {
  project: Project;
  rev: number;
}

export async function loadFilm(id: string): Promise<Loaded> {
  const data = await get(z.looseObject({ rev: z.number().default(0) }), `/anystudio/project/${encodeURIComponent(id)}`);
  const { rev, ...film } = data;
  // a film of the old format is moved to the new one on the way in
  return { project: checked(projectSchema, migrate(film)), rev };
}

/** Gives the new revision. An ApiError with status 409 says that another window saved first. */
export async function saveFilm(id: string, project: Project, rev: number): Promise<number> {
  const answer = await get(z.looseObject({ rev: z.number() }), `/anystudio/project/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: { ...project, rev },
  });
  return answer.rev;
}

/** What deleting the film would take away. */
export const filmContents = (id: string) => get(contents, `/anystudio/project/${encodeURIComponent(id)}/contents`);

export async function deleteFilm(id: string): Promise<void> {
  await call(`/anystudio/project/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
