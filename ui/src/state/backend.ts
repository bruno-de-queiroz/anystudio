import type { Id } from '../model';

export interface HistoryEntry {
  status: { status_str: string; messages: [string, { exception_message?: unknown }][] };
  outputs: Record<string, unknown>;
}

export interface ProgressEvent {
  type: 'execution_start' | 'executing' | 'progress' | 'progress_state' | 'anystudio.steps';
  id: string;
  /** The seconds that each step takes, about. */
  steps?: Record<string, number>;
  /** Every step that was started. */
  nodes?: Record<string, { value: number; max: number; state: string }>;
  value?: number;
  max?: number;
  /** Executing without a node: the job is over. */
  node?: string;
}

export interface Backend {
  load(film: Id): Promise<unknown>;
  save(film: Id, data: object): Promise<{ rev: number }>;
  send(graph: unknown): Promise<string>;
  history(prompt: string): Promise<HistoryEntry | undefined>;
  queue(): Promise<string[]>;
  cancel(prompts: string[]): Promise<void>;
  onProgress(listener: (e: ProgressEvent) => void): () => void;
  /** A window saved the film, this one or another. */
  onSaved(listener: (film: Id, rev: number) => void): () => void;
}
