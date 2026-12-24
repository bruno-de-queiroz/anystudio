/** The routes of ComfyUI and of the pack in memory, behind fetch and WebSocket, for the tests of what sits on api/. */
import { vi } from 'vitest';

export class FakeSocket {
  onmessage?: (e: { data: unknown }) => void;
  onclose?: () => void;
  closed = false;
  constructor(readonly url: string) {}
  say(data: unknown) {
    this.onmessage?.({ data: typeof data === 'string' || data instanceof ArrayBuffer ? data : JSON.stringify(data) });
  }
  close() {
    this.closed = true;
    this.onclose?.();
  }
}

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-');

export function fakeServer(films: Record<string, object> = {}) {
  const server = {
    films: structuredClone(films) as Record<string, any>,
    /** "METHOD /path" of every request. */
    asked: [] as string[],
    /** The bodies of the last request of each "METHOD /path". */
    sent: {} as Record<string, any>,
    queued: [] as string[],
    history: {} as Record<string, object>,
    /** Set to refuse the next request with this status and body. */
    refuse: undefined as { status: number; body: object } | undefined,
    down: false,
    sockets: [] as FakeSocket[],
  };
  let prompts = 0;

  function route(method: string, path: string, body: any): [number, unknown] {
    const [, a, b, c, d] = path.split('/');
    // the routes that build a graph
    if (b === 'clip' || b === 'picture') return [200, { 1: { class_type: b } }];
    if (a === 'prompt') {
      const id = `job-${++prompts}`;
      server.queued.push(id);
      return [200, { prompt_id: id }];
    }
    if (a === 'history') return [200, server.history[b!] ? { [b!]: server.history[b!] } : {}];
    if (a === 'queue') {
      if (method === 'POST') server.queued = server.queued.filter((x) => !body.delete.includes(x));
      return [200, { queue_running: [], queue_pending: server.queued.map((id) => [0, id]) }];
    }
    if (a === 'interrupt') return [200, {}];
    if (b === 'projects') {
      if (method === 'GET')
        return [200, Object.entries(server.films).map(([id, f]) => ({ id, name: f.name ?? id, changed: 0 }))];
      const id = slug(body.name);
      server.films[id] = { ...body.data, name: body.name, rev: 1 };
      return [200, { id }];
    }
    const film = server.films[c!];
    if (b === 'project') {
      if (!film) return [404, { error: 'This project does not exist' }];
      if (d === 'contents') return [200, { assets: 2, clips: 1, films: 0, size: 2_500_000 }];
      if (method === 'DELETE') {
        delete server.films[c!];
        return [200, {}];
      }
      if (method === 'GET') return [200, film];
      if (body.rev !== film.rev) return [409, { error: 'This film was changed in another window' }];
      server.films[c!] = { ...body, rev: film.rev + 1 };
      return [200, { rev: film.rev + 1 }];
    }
    return [404, { error: 'Not found' }];
  }

  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    if (server.down) throw new TypeError('down');
    const method = init.method ?? 'GET';
    const path = url.split('?')[0]!;
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
    server.asked.push(`${method} ${path}`);
    if (body) server.sent[`${method} ${path}`] = body;
    const refused = server.refuse;
    server.refuse = undefined;
    const [status, answer] = refused ? [refused.status, refused.body] : route(method, path, body);
    return new Response(JSON.stringify(answer), { status });
  });
  vi.stubGlobal(
    'WebSocket',
    class extends FakeSocket {
      constructor(url: string) {
        super(url);
        server.sockets.push(this);
      }
    },
  );
  return server;
}
export type FakeServer = ReturnType<typeof fakeServer>;
