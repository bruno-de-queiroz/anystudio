/** Our routes that build a graph for a job, take its result, and join the film. */
import { z } from 'zod';
import { call, get } from './http';

const at = (route: string, film: string) => `/anystudio/${route}/${encodeURIComponent(film)}`;
/** A graph is only passed on to ComfyUI. */
const graph = z.record(z.string(), z.unknown());
export type Graph = z.infer<typeof graph>;

const build = (route: string) => (film: string, body: object) => get(graph, at(route, film), { body });
/** What each body takes is in __init__.py, and for pictures in docs/PICTURE.md. */
export const pictureGraph = build('picture');
export const clipGraph = build('clip');
export const extractGraph = build('extract');
export const whereGraph = build('where');
export const spotsGraph = build('spots');
export const poseGraph = build('pose');

/** Takes the result of a finished job into the film and gives the file. */
export async function collect(film: string, body: { prompt: string; folder: string; name: string }): Promise<string> {
  return (await get(z.looseObject({ file: z.string() }), at('collect', film), { body })).file;
}

const madeFilm = z.looseObject({ filename: z.string(), subfolder: z.string(), type: z.string(), seconds: z.number() });
export type MadeFilm = z.infer<typeof madeFilm>;

export const joinFilm = (film: string, body: { clips: object[]; width: number; height: number }) =>
  get(madeFilm, at('film', film), { body });

export const listClips = (film: string) => get(z.array(z.looseObject({ file: z.string(), size: z.number() })), at('clips', film));

export async function deleteClips(film: string, files: string[]): Promise<void> {
  await call(`${at('clips', film)}/delete`, { body: { files } });
}
