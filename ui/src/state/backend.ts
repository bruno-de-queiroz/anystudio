import type { Id } from '../model';

export interface HistoryEntry {
  status: { status_str: string; messages: [string, { exception_message?: unknown }][] };
  outputs: Record<string, unknown>;
}

export interface ProgressEvent {
  type: 'execution_start' | 'progress';
  id: string;
  value?: number;
  max?: number;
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
}
