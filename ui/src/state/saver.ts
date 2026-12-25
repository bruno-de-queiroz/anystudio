import type { Id, Project } from '../model';
import type { Backend } from './backend';

export const SAVE_DELAY = 500;
export const RETRY_DELAY = 3000;

export type SaveStatus = 'saved' | 'unsaved' | 'saving' | 'retrying' | 'conflict';

export function createSaver(backend: Backend, current: () => Project, status: (s: SaveStatus) => void) {
  let film: Id | null = null;
  let rev = 0;
  let saved: Project | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let flying: Promise<void> | null = null;
  let blocked = false;
  let failing = false;

  const dirty = () => film !== null && current() !== saved;

  const later = (ms: number) => {
    clearTimeout(timer);
    timer = setTimeout(() => void flush(), ms);
  };

  function flush(): Promise<void> {
    if (flying) return flying;
    clearTimeout(timer);
    if (blocked) return Promise.resolve();
    if (!dirty()) {
      if (film !== null) status('saved');
      return Promise.resolve();
    }
    const project = current();
    const id = film!;
    status('saving');
    flying = backend
      .save(id, { ...project, rev })
      .then((r) => {
        rev = r.rev;
        saved = project;
        failing = false;
        status('saved');
      })
      .catch((e: { status?: number }) => {
        failing = true;
        // never overwrite what another window wrote
        if (e.status === 409) blocked = true;
        else later(RETRY_DELAY);
        status(blocked ? 'conflict' : 'retrying');
      })
      .finally(() => {
        flying = null;
        if (!failing && dirty()) {
          status('unsaved');
          later(SAVE_DELAY);
        }
      });
    return flying;
  }

  return {
    flush,
    /** Another window saved this film, and nothing here would be lost by taking that. */
    behind: (now: number) => now > rev && !flying && !blocked && !dirty(),
    touched() {
      if (blocked || film === null) return;
      status('unsaved');
      later(SAVE_DELAY);
    },
    async settle(): Promise<boolean> {
      await flying;
      do await flush();
      while (!blocked && !failing && dirty());
      return blocked || !dirty();
    },
    async hold() {
      blocked = true;
      clearTimeout(timer);
      await flying;
      // a failed save must not try again
      clearTimeout(timer);
    },
    release() {
      blocked = false;
      if (dirty()) this.touched();
    },
    /** Saves over what another window wrote. */
    async overwrite() {
      rev = ((await backend.load(film!)) as { rev?: number }).rev ?? 0;
      blocked = false;
      failing = false;
      await flush();
      if (failing) throw new Error('The film could not be saved. Try again.');
    },
    start(id: Id | null, revision: number, project: Project) {
      clearTimeout(timer);
      film = id;
      rev = revision;
      saved = project;
      blocked = false;
      failing = false;
      status('saved');
    },
  };
}
