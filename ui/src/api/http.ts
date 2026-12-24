/** One way to talk to the server: every answer is checked, and every failure is one kind of error. */
import type { z } from 'zod';

/** status is 0 when there was no answer, 409 when the film was changed in another window. */
export class ApiError extends Error {
  readonly status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export interface Call {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  /** A Blob goes as it is, anything else as JSON. */
  body?: unknown;
}

const WRONG = 'The answer of the server could not be read';

interface Refusal {
  error?: string | { message?: string };
  /** ComfyUI says here which part of a graph it did not take. */
  node_errors?: Record<string, { errors?: { message?: string; details?: string }[] }>;
}

/** The server's error in plain words. This and ApiError are the one place for them: what is shown is error.message. */
async function reason(response: Response): Promise<string> {
  const body = (await response.json().catch(() => null)) as Refusal | null;
  const part = Object.values(body?.node_errors ?? {})[0]?.errors?.[0];
  if (part) return `ComfyUI refused the job: ${part.message}. ${part.details ?? ''}`.trim();
  const error = body?.error;
  return (typeof error === 'string' ? error : error?.message) || `ComfyUI answered with error ${response.status}`;
}

export async function call(url: string, { body, method = body === undefined ? 'GET' : 'POST' }: Call = {}): Promise<Response> {
  const raw = body === undefined || body instanceof Blob;
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      body: raw ? (body as Blob | undefined) : JSON.stringify(body),
      headers: raw ? {} : { 'Content-Type': 'application/json' },
    });
  } catch {
    throw new ApiError('ComfyUI is not answering. Check that it is running.');
  }
  if (!response.ok) throw new ApiError(await reason(response), response.status);
  return response;
}

export function checked<T>(schema: z.ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  const at = result.error.issues[0]?.path.join('.');
  throw new ApiError(at ? `${WRONG} (${at})` : WRONG, 200);
}

export async function get<T>(schema: z.ZodType<T>, url: string, how?: Call): Promise<T> {
  const response = await call(url, how);
  return checked(schema, await response.json().catch(() => undefined));
}
