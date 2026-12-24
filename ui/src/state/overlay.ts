/** Dialogs, and one toast at a time with an Undo, as the old note. */
import { createStore } from './store';

export const TOAST_TIME = 10000;

export interface Dialog {
  id: number;
  kind: string;
  props?: unknown;
}

export interface Toast {
  id: number;
  text: string;
  bad?: boolean;
  undo?: () => void;
  /** Another button, when there is no undo. */
  action?: { label: string; run: () => void };
}

export function createOverlay() {
  const store = createStore<{ dialogs: Dialog[]; toast: Toast | null }>({ dialogs: [], toast: null });
  let count = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const dismiss = () => {
    clearTimeout(timer);
    store.set({ toast: null });
  };
  const toast = (t: Omit<Toast, 'id'>) => {
    clearTimeout(timer);
    store.set({ toast: { ...t, id: ++count } });
    timer = setTimeout(dismiss, TOAST_TIME);
  };
  const actions = {
    toast,
    dismiss,
    fail: (e: unknown) => toast({ text: e instanceof Error ? e.message : String(e), bad: true }),
    undoToast() {
      const now = store.get().toast;
      dismiss();
      now?.undo?.();
    },
    open(kind: string, props?: unknown): number {
      const id = ++count;
      store.set((s) => ({ dialogs: [...s.dialogs, { id, kind, props }] }));
      return id;
    },
    closeAll: () => store.set({ dialogs: [] }),
    /** Without an id: the top one. */
    close(id?: number) {
      store.set((s) => ({ dialogs: id === undefined ? s.dialogs.slice(0, -1) : s.dialogs.filter((d) => d.id !== id) }));
    },
  };
  return { store, actions };
}
