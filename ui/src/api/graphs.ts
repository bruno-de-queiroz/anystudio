import { z } from 'zod';
import { call, get } from './http';

const at = (route: string, film: string) => `/anystudio/${route}/${encodeURIComponent(film)}`;
const graph = z.record(z.string(), z.unknown());
export type Graph = z.infer<typeof graph>;

const build = (route: string) => (film: string, body: object) => get(graph, at(route, film), { body });
export const pictureGraph = build('picture');
export const sharpGraph = build('sharp');
export const clipGraph = build('clip');
export const extractGraph = build('extract');
export const poseGraph = build('pose');
export const bodyGraph = build('body');
export const solidGraph = build('solid');
export const depthGraph = build('depth');
export const outlinesGraph = build('outlines');
export const roomGraph = build('room');

const seats = z.record(z.string(), z.object({ x: z.number(), y: z.number(), z: z.number(), t: z.number(), h: z.number(), form: z.tuple([z.number(), z.number()]) }));

/** Where the props of a room stand, from its photo and their shapes. */
export const seatProps = (film: string, body: object) => get(seats, at('seat', film), { body });

/** The panorama of a room with plain surfaces. sides: where each of them lies on it, from 0 to 1. */
export async function planOf(film: string, body: { panorama: string; sides: Record<string, number[]> }): Promise<string> {
  return (await get(z.looseObject({ file: z.string() }), at('plan', film), { body })).file;
}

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
