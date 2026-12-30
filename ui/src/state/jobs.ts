import type { Id } from '../model';
import type { Backend, HistoryEntry, ProgressEvent } from './backend';
import { failedText, type Job } from './job';
import { createProgress } from './progress';
import { createStore } from './store';

const POLL = 1000;

export type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface JobsOptions {
  backend: Backend;
  storage?: Storage;
  finish(job: Job, entry: HistoryEntry): Promise<unknown> | unknown;
  failed(error: unknown): void;
}

const keyOf = (film: Id) => `storyboard.jobs.${film}`;
/** Only the page that started it knows what comes after it. */
const passing = (j: Job) => (j.kind === 'sheet' && !j.put) || j.f === 'place';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** How long the parts of a graph take, as the server says. A graph with a node of AnyStudio's says it while it runs. */
function secondsOf(graph: unknown): Record<string, number> | undefined {
  const parts = Object.entries(graph as Record<string, { _meta?: { seconds?: number } }>).flatMap(([id, { _meta }]) => (_meta?.seconds ? [[id, _meta.seconds] as const] : []));
  return parts.length ? Object.fromEntries(parts) : undefined;
}

export function createJobs({ backend, storage, finish, failed }: JobsOptions) {
  const store = createStore<{ jobs: Job[] }>({ jobs: [] });
  const progress = createProgress();
  let film: Id | null = null;
  let era = 0;
  let count = 0;
  /** The steps can be told before the page knows the id of its job. */
  let early: ProgressEvent | undefined;
  /** Jobs that wait to be looked at again */
  const over = new Map<string, () => void>();

  const list = () => store.get().jobs;
  const find = (uid: string) => list().find((j) => j.uid === uid);
  const newUid = () => `j${Date.now().toString(36)}-${++count}`;

  const keep = () => {
    if (film !== null) storage?.setItem(keyOf(film), JSON.stringify(list().filter((j) => j.id && !passing(j)).map((j) => ({ ...j, at: progress.get(j.uid) }))));
  };
  const change = (uid: string, fields: Partial<Job>) =>
    store.set({ jobs: list().map((j) => (j.uid === uid ? { ...j, ...fields } : j)) });
  const drop = (uid: string) => {
    if (!find(uid)) return;
    progress.forget(uid);
    store.set({ jobs: list().filter((j) => j.uid !== uid) });
    keep();
  };

  async function follow(uid: string, prompt: string): Promise<unknown> {
    const mine = era;
    const gone = () => mine !== era || !find(uid);
    let lost = 0;
    for (;;) {
      await Promise.race([sleep(POLL), new Promise<void>((r) => over.set(prompt, r))]);
      over.delete(prompt);
      if (gone()) return undefined;
      let entry: HistoryEntry | undefined;
      try {
        entry = await backend.history(prompt);
        if (!entry) lost = (await backend.queue()).includes(prompt) ? 0 : lost + 1;
      } catch {
        continue; // ComfyUI may be busy or restarting
      }
      if (gone()) return undefined;
      if (!entry) {
        if (lost < 4) continue;
        drop(uid);
        throw new Error('ComfyUI no longer has this job. Start it again.');
      }
      const job = find(uid)!;
      if (entry.status.status_str !== 'success') {
        drop(uid);
        const error = entry.status.messages.find((m) => m[0] === 'execution_error')?.[1];
        if (!error) return undefined;
        throw new Error(failedText(job, error.exception_message));
      }
      try {
        return await finish(job, entry);
      } finally {
        if (mine === era) drop(uid);
      }
    }
  }

  /** How much of a job is done, from 0 to 1. Only AnyStudio's own nodes say their steps; of others the sampler counts. */
  function shareOf(job: Job, { type, value = 0, max = 0, node = '', nodes }: ProgressEvent): number {
    if (job.steps) {
      if (!nodes) return 0;
      const all = Object.entries(job.steps);
      const done = ([id, seconds]: [string, number]) => {
        const n = nodes[id];
        return !n ? 0 : n.state === 'finished' ? seconds : (seconds * n.value) / Math.max(1, n.max);
      };
      return all.reduce((sum, x) => sum + done(x), 0) / all.reduce((sum, [, seconds]) => sum + seconds, 0);
    }
    return type === 'progress' && max > 1 && (job.kind === 'look' || /(^|\.)sample/.test(node)) ? value / max : 0;
  }

  function progressed(e: ProgressEvent) {
    if (e.type === 'executing') return e.node ? undefined : over.get(e.id)?.();
    if (e.type === 'anystudio.steps') early = e;
    const job = list().find((j) => j.id === e.id);
    if (!job) return;
    if (!job.on || e.steps) {
      change(job.uid, { on: true, ...(e.steps && { steps: e.steps }) });
      keep();
    }
    const share = shareOf(job, e);
    if (share <= progress.get(job.uid)) return;
    progress.set(job.uid, share);
    if (!job.going) change(job.uid, { going: true });
    if (share > 0.999 && !job.finishing) change(job.uid, { finishing: true });
    keep();
  }

  const cancel = async (jobs: Job[]) => {
    const prompts = jobs.flatMap((j) => (j.id ? [j.id] : []));
    if (prompts.length) await backend.cancel(prompts);
  };

  const storedOf = (id: Id): Job[] => JSON.parse(storage?.getItem(keyOf(id)) || '[]');

  const actions = {
    list: () => store.get().jobs as readonly Job[],
    async start(spec: Partial<Job> & Pick<Job, 'kind'>, graph: () => unknown): Promise<unknown> {
      const uid = newUid();
      const mine = era;
      store.set({ jobs: [...list(), { ...spec, uid, id: undefined }] });
      try {
        const parts = await graph();
        const prompt = await backend.send(parts);
        if (mine !== era || !find(uid)) {
          await backend.cancel([prompt]);
          return undefined;
        }
        change(uid, { id: prompt, steps: early?.id === prompt ? early.steps : secondsOf(parts) });
        keep();
        return await follow(uid, prompt);
      } catch (e) {
        if (mine === era) drop(uid);
        throw e;
      }
    },
    /** Shows a job while the server does something that is not a prompt of ComfyUI. */
    async during<T>(spec: Partial<Job> & Pick<Job, 'kind'>, work: () => Promise<T>): Promise<T> {
      const uid = newUid();
      store.set({ jobs: [...list(), { ...spec, uid, id: undefined, going: true }] });
      try {
        return await work();
      } finally {
        drop(uid);
      }
    },
    async stop(uid: string) {
      const job = find(uid);
      if (!job) return;
      drop(uid);
      await cancel([job]);
    },
    async stopAll() {
      const all = list();
      store.set({ jobs: [] });
      keep();
      await cancel(all);
    },
    async stopFilm(id: Id) {
      if (id === film) return actions.stopAll();
      await cancel(storedOf(id));
      storage?.removeItem(keyOf(id));
    },
  };

  return {
    store,
    progress,
    actions,
    openFilm(id: Id | null) {
      if (id === film) return;
      film = id;
      era++;
      const stored = id === null ? [] : storedOf(id);
      store.set({ jobs: stored.filter((j) => j.id).map((j) => ({ ...j, uid: j.uid ?? newUid() })) });
      for (const j of list()) {
        progress.set(j.uid, Number(j.at ?? 0));
        follow(j.uid, j.id!).catch(failed);
      }
    },
    listen: () => backend.onProgress(progressed),
    close() {
      film = null;
      era++;
      store.set({ jobs: [] });
    },
  };
}

export type JobActions = ReturnType<typeof createJobs>['actions'];
