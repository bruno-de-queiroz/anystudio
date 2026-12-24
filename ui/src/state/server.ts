/** The real Backend: our routes and ComfyUI's, through api/. */
import * as api from '../api';
import type { Id, Project } from '../model';
import type { Backend, HistoryEntry, ProgressEvent } from './backend';

const CLIENT_KEY = 'storyboard.client';

/** ComfyUI sends the progress of a job to the client that queued it, so a reload keeps the name. */
export function clientId(storage: Pick<Storage, 'getItem' | 'setItem'> = sessionStorage): string {
  let id = storage.getItem(CLIENT_KEY);
  if (!id) storage.setItem(CLIENT_KEY, (id = crypto.randomUUID()));
  return id;
}

/** An old or new film may lack what the app and the clip texts count on; the same as apply() in engine.js. */
export function withDefaults(p: Project): Project {
  const film = { format: '16:9', q: 'Draft', takes: {}, renders: {}, moved: {}, ...p.film };
  const scenes = p.scenes.length ? p.scenes : [{ id: 1, links: [], d: {} }];
  const cam = { yaw: 0, pitch: 8, dist: 5.2, lens: 35 };
  const frames = p.frames.map((f) => (f.cam && f.dur ? f : { ...f, dur: f.dur ?? 3, cam: f.cam ?? cam }));
  return { ...p, film, scenes, frames };
}

export function serverBackend(client: string = clientId()): Backend {
  const listeners = new Set<(e: ProgressEvent) => void>();
  let close: (() => void) | undefined;
  const heard = ({ type, data }: api.SocketMessage) => {
    const { prompt_id: id, value, max, node } = data;
    listeners.forEach((l) => l({ type, id, value, max, node: node ?? undefined }));
  };

  return {
    async load(film: Id) {
      const { project, rev } = await api.loadFilm(film);
      return { ...withDefaults(project), rev };
    },
    async save(film: Id, data: object) {
      const { rev, ...project } = data as Project & { rev: number };
      return { rev: await api.saveFilm(film, project as Project, rev) };
    },
    send: (graph: unknown) => api.queuePrompt(graph as object, client),
    history: async (prompt: string) => ((await api.history(prompt)) ?? undefined) as HistoryEntry | undefined,
    queue: api.queuedIds,
    async cancel(prompts: string[]) {
      await api.removeQueued(prompts);
      for (const id of prompts) await api.interrupt(id);
    },
    onProgress(listener) {
      listeners.add(listener);
      close ??= api.listen(client, heard);
      return () => {
        listeners.delete(listener);
        if (listeners.size) return;
        close?.();
        close = undefined;
      };
    },
  };
}
