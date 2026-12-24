/** ComfyUI's websocket: how far the jobs of this page are. It comes back by itself after a break. */
import { z } from 'zod';

export const RECONNECT_DELAY = 2000;

const message = z.looseObject({
  type: z.enum(['execution_start', 'progress']),
  data: z.looseObject({
    prompt_id: z.string(),
    value: z.number().optional(),
    max: z.number().optional(),
    node: z.string().nullish(),
  }),
});
export type SocketMessage = z.infer<typeof message>;

const url = (clientId: string) =>
  `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?clientId=${encodeURIComponent(clientId)}`;

/** Gives the function that closes it for good. */
export function listen(clientId: string, on: (m: SocketMessage) => void): () => void {
  let socket: WebSocket;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let closed = false;
  const open = () => {
    socket = new WebSocket(url(clientId));
    socket.onmessage = (e: MessageEvent) => {
      // previews come as binary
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
