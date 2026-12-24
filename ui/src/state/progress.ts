/** How far each job is. Kept apart from the job list, so that a tick draws nothing. */
export function createProgress() {
  const values = new Map<string, number>();
  const listeners = new Map<string, Set<(p: number) => void>>();
  return {
    get: (uid: string) => values.get(uid) ?? 0,
    /** Never goes back. */
    set(uid: string, p: number) {
      if (p <= (values.get(uid) ?? 0)) return;
      values.set(uid, p);
      listeners.get(uid)?.forEach((l) => l(p));
    },
    subscribe(uid: string, listener: (p: number) => void) {
      let set = listeners.get(uid);
      if (!set) listeners.set(uid, (set = new Set()));
      set.add(listener);
      return () => {
        set.delete(listener);
        if (!set.size && listeners.get(uid) === set) listeners.delete(uid);
      };
    },
    forget: (uid: string) => void values.delete(uid),
  };
}

/** Writes a value on a progress bar: the CSS variable, the aria value and the idle look. */
export function paintProgress(el: HTMLElement, p: number) {
  el.style.setProperty('--p', String(p));
  el.classList.toggle('idle', !p);
  const bar = el.matches('[role=progressbar]') ? el : (el.querySelector('[role=progressbar]') ?? el);
  if (p) bar.setAttribute('aria-valuenow', String(Math.round(p * 100)));
  else bar.removeAttribute('aria-valuenow');
}
