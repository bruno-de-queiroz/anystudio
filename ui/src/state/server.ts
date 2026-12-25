import * as api from '../api';
import type { Id, Project } from '../model';
import type { Backend, HistoryEntry, ProgressEvent } from './backend';

const CLIENT_KEY = 'storyboard.client';

export function clientId(storage: Pick<Storage, 'getItem' | 'setItem'> = sessionStorage): string {
  let id = storage.getItem(CLIENT_KEY);
  if (!id) storage.setItem(CLIENT_KEY, (id = crypto.randomUUID()));
  return id;
}

export function withDefaults(p: Project): Project {
  const film = { format: '16:9', q: 'Draft', takes: {}, renders: {}, moved: {}, ...p.film };
  const scenes = p.scenes.length ? p.scenes : [{ id: 1, links: [], d: {} }];
  const cam = { yaw: 0, pitch: 8, dist: 5.2, lens: 35 };
  const frames = p.frames.map((f) => (f.cam && f.dur ? f : { ...f, dur: f.dur ?? 3, cam: f.cam ?? cam }));
  return { ...p, film, scenes, frames };
}

export function serverBackend(client: string = clientId()): Backend {
  const listeners = new Set<(e: ProgressEvent) => void>();
  const savers = new Set<(film: Id, rev: number) => void>();
  let close: (() => void) | undefined;
  const heard = (m: api.SocketMessage) => {
    if (m.type === 'anystudio.saved') return savers.forEach((l) => l(m.data.film, m.data.rev));
    const { type, data } = m;
    const { prompt_id: id, value, max, node, nodes, steps } = data;
    listeners.forEach((l) => l({ type, id, value, max, node: node ?? undefined, nodes, steps }));
  };
  const join = <T,>(all: Set<T>, listener: T) => {
    all.add(listener);
    close ??= api.listen(client, heard);
    return () => {
      all.delete(listener);
      if (listeners.size || savers.size) return;
      close?.();
      close = undefined;
    };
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
    onProgress: (listener) => join(listeners, listener),
    onSaved: (listener) => join(savers, listener),
  };
}
