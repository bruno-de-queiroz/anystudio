import { z } from 'zod';

export const RECONNECT_DELAY = 2000;

const saved = z.looseObject({ type: z.literal('anystudio.saved'), data: z.looseObject({ film: z.string(), rev: z.number() }) });

const progress = z.looseObject({
  type: z.enum(['execution_start', 'executing', 'progress', 'progress_state', 'anystudio.steps']),
  data: z.looseObject({
    prompt_id: z.string(),
    value: z.number().optional(),
    max: z.number().optional(),
    node: z.string().nullish(),
    nodes: z.record(z.string(), z.looseObject({ value: z.number(), max: z.number(), state: z.string() })).optional(),
    steps: z.record(z.string(), z.number()).optional(),
  }),
});
const message = z.union([saved, progress]);
export type SocketMessage = z.infer<typeof message>;

const url = (clientId: string) =>
  `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?clientId=${encodeURIComponent(clientId)}`;

export function listen(clientId: string, on: (m: SocketMessage) => void): () => void {
  let socket: WebSocket;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let closed = false;
  const open = () => {
    socket = new WebSocket(url(clientId));
    socket.onmessage = (e: MessageEvent) => {
      if (typeof e.data !== 'string') return;
      let data: unknown;
      try {
        data = JSON.parse(e.data);
      } catch {
        return;
      }
      const read = message.safeParse(data);
      if (read.success) on(read.data);
    };
    socket.onclose = () => {
      if (!closed) timer = setTimeout(open, RECONNECT_DELAY);
    };
  };
  open();
  return () => {
    closed = true;
    clearTimeout(timer);
    socket.close();
  };
}
