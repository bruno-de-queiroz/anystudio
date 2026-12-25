import type { Backend, HistoryEntry, ProgressEvent } from './backend';

export interface FakeBackend extends Backend {
  films: Record<string, any>;
  saves: any[];
  queued: string[];
  cancelled: string[];
  done: Record<string, HistoryEntry>;
  offline: boolean;
  emit(e: ProgressEvent): void;
  saveElsewhere(id: string, data: object): void;
  finish(id: string, status?: string, error?: string): void;
}

export function fakeBackend(films: Record<string, object> = {}): FakeBackend {
  const listeners = new Set<(e: ProgressEvent) => void>();
  const savers = new Set<(film: string, rev: number) => void>();
  let next = 0;
  const fake: FakeBackend = {
    films: structuredClone(films) as Record<string, any>,
    saves: [],
    queued: [],
    cancelled: [],
    done: {},
    offline: false,
    emit: (e: ProgressEvent) => listeners.forEach((l) => l(e)),
    saveElsewhere(id: string, data: object) {
      const rev = (fake.films[id].rev ?? 0) + 1;
      fake.films[id] = { ...structuredClone(data), rev };
      savers.forEach((l) => l(id, rev));
    },
    finish(id: string, status = 'success', error?: string) {
      fake.queued = fake.queued.filter((x) => x !== id);
      const messages: HistoryEntry['status']['messages'] = error
        ? [['execution_error', { exception_message: error }]]
        : [];
      fake.done[id] = { status: { status_str: status, messages }, outputs: {} };
    },
    async load(id: string) {
      return structuredClone(fake.films[id]);
    },
    async save(id: string, data: any) {
      if (fake.offline) throw new Error('ComfyUI is not answering.');
      const now = fake.films[id].rev ?? 0;
      if (data.rev !== now) throw Object.assign(new Error('Changed in another window'), { status: 409 });
      fake.saves.push(structuredClone(data));
      fake.films[id] = { ...structuredClone(data), rev: now + 1 };
      return { rev: now + 1 };
    },
    async send() {
      const id = `p${++next}`;
      fake.queued.push(id);
      return id;
    },
    async history(id: string) {
      return fake.done[id];
    },
    async queue() {
      return [...fake.queued];
    },
    async cancel(ids: string[]) {
      fake.cancelled.push(...ids);
      fake.queued = fake.queued.filter((x) => !ids.includes(x));
    },
    onProgress(listener: (e: ProgressEvent) => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    onSaved(listener) {
      savers.add(listener);
      return () => void savers.delete(listener);
    },
  };
  return fake;
}
