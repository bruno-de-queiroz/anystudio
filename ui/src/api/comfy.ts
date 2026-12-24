/** ComfyUI's own routes: start a job, watch it, stop it. */
import { z } from 'zod';
import { call, get } from './http';

const output = z.looseObject({ filename: z.string(), subfolder: z.string().default(''), type: z.string() });
export type Output = z.infer<typeof output>;

const job = z.looseObject({
  outputs: z.record(z.string(), z.unknown()),
  status: z.looseObject({ status_str: z.string(), messages: z.array(z.array(z.unknown())).default([]) }),
});
export type Job = z.infer<typeof job>;

/** An entry of the queue is [number, prompt id, ...]. */
const entry = z.tuple([z.number(), z.string()], z.unknown());
const queue = z.looseObject({ queue_running: z.array(entry), queue_pending: z.array(entry) });

export const viewUrl = (o: Output) => `/view?${new URLSearchParams({ filename: o.filename, subfolder: o.subfolder, type: o.type })}`;

export async function queuePrompt(prompt: object, clientId: string): Promise<string> {
  const answer = await get(z.looseObject({ prompt_id: z.string() }), '/prompt', { body: { prompt, client_id: clientId } });
  return answer.prompt_id;
}

/** null while the job has not finished. */
export async function history(id: string): Promise<Job | null> {
  const all = await get(z.record(z.string(), job), `/history/${encodeURIComponent(id)}`);
  return all[id] ?? null;
}

/** The ids of the jobs that run or wait. */
export async function queuedIds(): Promise<string[]> {
  const q = await get(queue, '/queue');
  return [...q.queue_running, ...q.queue_pending].map((e) => e[1]);
}

export async function removeQueued(ids: string[]): Promise<void> {
  await call('/queue', { body: { delete: ids } });
}

export async function interrupt(id: string): Promise<void> {
  await call('/interrupt', { body: { prompt_id: id } });
}
