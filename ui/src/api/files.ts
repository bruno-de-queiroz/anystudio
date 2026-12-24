/** The files of a film. */
import { z } from 'zod';
import { call, get } from './http';

const file = z.looseObject({ file: z.string() });
const at = (route: string, film: string) => `/anystudio/${route}/${encodeURIComponent(film)}`;

/** Where the browser gets a file of the film. */
export const fileUrl = (film: string, path: string) => `${at('file', film)}/${path.split('/').map(encodeURIComponent).join('/')}`;

/** The file is stored under a free name; once: the same camera view only one time. */
export async function upload(film: string, folder: string, data: Blob, name: string, once = false): Promise<string> {
  const query = new URLSearchParams({ folder, name, once: once ? '1' : '' });
  return (await get(file, `${at('upload', film)}?${query}`, { body: data, method: 'POST' })).file;
}

export async function moveFile(film: string, path: string, folder: string): Promise<string> {
  return (await get(file, at('move', film), { body: { file: path, folder } })).file;
}

export async function makeFolder(film: string, folder: string): Promise<void> {
  await call(at('folder', film), { body: { folder } });
}

export async function deleteFiles(film: string, files: string[]): Promise<void> {
  await call(`${at('files', film)}/delete`, { body: { files } });
}

/** What an <img> can show: a picture that is still in the browser as it is, else the film's file. */
export const fileSrc = (film: string, path: string | undefined) =>
  !path ? '' : /^(blob|data):/.test(path) ? path : fileUrl(film, path);
