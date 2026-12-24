import { chain, type Holder, type Place, type Project } from './project';
import type { RoleId } from './roles';
import type { Level } from './types';

export type Notes = Partial<Record<RoleId, Record<string, string>>>;

/** The film keeps its notes on itself, a scene and a frame keep them under `d`. */
const isFilm = (h: Holder) => !('id' in h);

const notesOf = (h: Holder | undefined): Notes => (h && (isFilm(h) ? h : h.d) as Notes | undefined) ?? {};

export function noteOf(h: Holder | undefined, role: RoleId, key: string): string {
  return notesOf(h)[role]?.[key] ?? '';
}

export function holderOf(p: Project, at: Place): Holder | undefined {
  if (at.level === 'film') return p.film;
  return (at.level === 'scene' ? p.scenes : p.frames).find((h) => h.id === at.id);
}

/** The fields of the holder that change with this note. */
export function noteChange(h: Holder, role: RoleId, key: string, text: string): Record<string, unknown> {
  const notes = notesOf(h);
  const fields: Record<string, string> = { ...notes[role] };
  if (text) fields[key] = text;
  else delete fields[key];
  const next = Object.keys(fields).length ? fields : undefined;
  if (isFilm(h)) return { [role]: next };
  const d: Notes = { ...notes, [role]: next };
  if (!next) delete d[role];
  return { d: Object.keys(d).length ? d : undefined };
}

export function inheritedNote(p: Project, at: Place, role: RoleId, key: string): { from: Level; text: string } | undefined {
  if (!holderOf(p, at)) return undefined;
  for (const [from, holder] of chain(p, at).slice(1)) {
    const text = noteOf(holder, role, key);
    if (text) return { from, text };
  }
  return undefined;
}
