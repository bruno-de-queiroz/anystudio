/** Starting, following and stopping jobs, as send, follow, watchJob and stopRun in engine.js. */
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
  /** Takes the result into the film. What it gives back is what `start` resolves to. */
  finish(job: Job, entry: HistoryEntry): Promise<unknown> | unknown;
  /** For jobs nobody waits for, after a reload. */
  failed(error: unknown): void;
}

const keyOf = (film: Id) => `storyboard.jobs.${film}`;
/** These have no place to put a result after a reload. */
const passing = (j: Job) => j.kind === 'sheet' || j.f === 'place';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function createJobs({ backend, storage, finish, failed }: JobsOptions) {
  const store = createStore<{ jobs: Job[] }>({ jobs: [] });
  const progress = createProgress();
  let film: Id | null = null;
  /** Counts film changes, so that old followers end. */
  let era = 0;
  let count = 0;

  const list = () => store.get().jobs;
  const find = (uid: string) => list().find((j) => j.uid === uid);
  const newUid = () => `j${Date.now().toString(36)}-${++count}`;

  const keep = () => {
    if (film !== null) storage?.setItem(keyOf(film), JSON.stringify(list().filter((j) => j.id && !passing(j))));
  };
  const change = (uid: string, fields: Partial<Job>) =>
    store.set({ jobs: list().map((j) => (j.uid === uid ? { ...j, ...fields } : j)) });
  const drop = (uid: string) => {
    if (!find(uid)) return;
    progress.forget(uid);
    store.set({ jobs: list().filter((j) => j.uid !== uid) });
    keep();
  };

  /** Resolves to undefined when the job was stopped or the film closed. */
  async function follow(uid: string, prompt: string): Promise<unknown> {
    const mine = era;
    const gone = () => mine !== era || !find(uid);
    let lost = 0;
    for (;;) {
      await sleep(POLL);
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
        // no error: somebody interrupted it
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

  function progressed(e: ProgressEvent) {
    const job = list().find((j) => j.id === e.id);
    if (!job) return;
    if (!job.on) change(job.uid, { on: true });
    const { value = 0, max = 0, node = '' } = e;
    if (e.type !== 'progress' || max <= 1 || (job.kind !== 'look' && !/^sample/.test(node))) return;
    const n = job.kind === 'look' ? 1 : job.n || 1;
    const part = n > 1 ? Number(/_(\d+)$/.exec(node)?.[1] ?? 0) : 0;
    progress.set(job.uid, (part + value / max) / n);
    if (progress.get(job.uid) >= 1 && !job.finishing) change(job.uid, { finishing: true });
  }

  const cancel = async (jobs: Job[]) => {
    const prompts = jobs.flatMap((j) => (j.id ? [j.id] : []));
    if (prompts.length) await backend.cancel(prompts);
  };

  const storedOf = (id: Id): Job[] => JSON.parse(storage?.getItem(keyOf(id)) || '[]');

  const actions = {
    /** The jobs as they are now; screens read them with useJobs. */
    list: () => store.get().jobs as readonly Job[],
    /** `graph` builds what is queued; the job shows as waiting meanwhile. */
    async start(spec: Partial<Job> & Pick<Job, 'kind'>, graph: () => unknown): Promise<unknown> {
      const uid = newUid();
      const mine = era;
      store.set({ jobs: [...list(), { ...spec, uid, id: undefined }] });
      try {
        const prompt = await backend.send(await graph());
        // stopped or closed while it was being built
        if (mine !== era || !find(uid)) {
          await backend.cancel([prompt]);
          return undefined;
        }
        change(uid, { id: prompt });
        keep();
        return await follow(uid, prompt);
      } catch (e) {
        if (mine === era) drop(uid);
        throw e;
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
    /** Stops what a film still has in the queue, whether it is open or not. */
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
    /** Takes up the jobs that the film still had. Its queue entries go on when it is closed. */
    openFilm(id: Id | null) {
      if (id === film) return;
      film = id;
      era++;
      const stored = id === null ? [] : storedOf(id);
      store.set({ jobs: stored.filter((j) => j.id).map((j) => ({ ...j, uid: j.uid ?? newUid() })) });
      for (const j of list()) follow(j.uid, j.id!).catch(failed);
    },
    listen: () => backend.onProgress(progressed),
    /** Ends every follower without touching the queue. */
    close() {
      film = null;
      era++;
      store.set({ jobs: [] });
    },
  };
}

export type JobActions = ReturnType<typeof createJobs>['actions'];
