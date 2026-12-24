/** The files of the open film. The app's own server calls unless a test or a demo gives others. */
import { createContext, useContext, useMemo } from 'react';
import * as api from '../../api';
import { useFilm } from '../../state';

export interface Files {
  url(film: string, path: string): string;
  upload(film: string, folder: string, data: Blob, name: string): Promise<string>;
  remove(film: string, files: string[]): Promise<void>;
  folder(film: string, folder: string): Promise<void>;
  move(film: string, path: string, folder: string): Promise<string>;
}

const server: Files = {
  url: api.fileUrl,
  upload: api.upload,
  remove: api.deleteFiles,
  folder: api.makeFolder,
  move: api.moveFile,
};

const Context = createContext<Files>(server);
export const FilesProvider = Context.Provider;

export function useFiles() {
  const files = useContext(Context);
  const film = useFilm((s) => s.id ?? '');
  return useMemo(
    () => ({
      src: (path: string | undefined) => (path ? files.url(film, path) : undefined),
      upload: (folder: string, file: File, name = file.name) => files.upload(film, folder, file, name),
      /** Says what went wrong, if anything. */
      remove: async (list: string[]) => {
        if (!list.length) return '';
        try {
          await files.remove(film, list);
          return '';
        } catch (e) {
          return ` The files are still there: ${e instanceof Error ? e.message : String(e)}`;
        }
      },
      makeFolder: (folder: string) => files.folder(film, folder),
      move: (path: string, folder: string) => files.move(film, path, folder),
    }),
    [files, film],
  );
}
