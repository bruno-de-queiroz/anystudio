/** The launcher in ComfyUI (web/anystudio.js) shows the page in a frame, and they tell each other what is open. */
import { useEffect, useState } from 'react';
import { useFilm, useOverlayActions } from '../state';
import { useShellActions } from './ShellProvider';

const framed = () => window.parent !== window;
export const tellHost = (message: object) => framed() && window.parent.postMessage(message, location.origin);

/** The button for the host: undefined outside of it. */
export function useHost(): 'large' | 'close' | undefined {
  const id = useFilm((s) => s.id);
  const { open } = useShellActions();
  const { fail } = useOverlayActions();
  const [docked, setDocked] = useState(false);
  useEffect(() => void (id !== null && tellHost({ storyboard: 'project', id })), [id]);
  useEffect(() => {
    const heard = (e: MessageEvent) => {
      if (e.origin !== location.origin) return;
      const { storyboard, on, id: film } = (e.data ?? {}) as { storyboard?: string; on?: boolean; id?: string };
      if (storyboard === 'docked') setDocked(!!on);
      if (storyboard === 'which' && id !== null) tellHost({ storyboard: 'project', id });
      if (storyboard === 'open' && film && film !== id) void open(film).catch(fail);
    };
    addEventListener('message', heard);
    return () => removeEventListener('message', heard);
  }, [id, open, fail]);
  return framed() ? (docked ? 'large' : 'close') : undefined;
}
