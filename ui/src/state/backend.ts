/** The server as the state needs it. The real one is wired later, fake.ts is for tests. */
import type { Id } from '../model';

export interface HistoryEntry {
  status: { status_str: string; messages: [string, { exception_message?: unknown }][] };
  outputs: Record<string, unknown>;
}

/** A message of the ComfyUI websocket about one prompt. */
export interface ProgressEvent {
  type: 'execution_start' | 'progress';
  id: string;
  value?: number;
  max?: number;
  node?: string;
}

export interface Backend {
  /** The film file as it is, with its `rev`. */
  load(film: Id): Promise<unknown>;
  /** Fails with an error that has `status: 409` when `data.rev` is not the newest. */
  save(film: Id, data: object): Promise<{ rev: number }>;
  /** Queues a graph and gives the prompt id. */
  send(graph: unknown): Promise<string>;
  history(prompt: string): Promise<HistoryEntry | undefined>;
  /** The prompt ids that run or wait. */
  queue(): Promise<string[]>;
  /** Takes prompts out of the queue and interrupts them. */
  cancel(prompts: string[]): Promise<void>;
  onProgress(listener: (e: ProgressEvent) => void): () => void;
}
