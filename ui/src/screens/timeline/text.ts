import { dot } from '../../lib/prompts/clip';
import { ROLES, type Level, type RoleId } from '../../model';

type Notes = Record<string, unknown>;
export interface Noted {
  d?: Partial<Record<RoleId, Notes>>;
  director?: Notes;
}

const say = (v: unknown) => (typeof v === 'string' ? v : '');

export function brief(holder: Noted | undefined, level: Exclude<Level, 'frame'>): string {
  const notes = level === 'film' ? holder?.director : holder?.d?.director;
  const fields = ROLES.director[level].slice(level === 'scene' ? 1 : 0);
  return fields.map(([key]) => dot(say(notes?.[key]))).filter(Boolean).join(' ') || 'No notes yet';
}
