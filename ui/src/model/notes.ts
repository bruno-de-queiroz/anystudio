/** The notes of the film, a scene and a frame: which holder has which note, and what a note follows. The fields are in roles.ts. */
import { chain, type Holder, type Place, type Project } from './project';
import type { RoleId } from './roles';
import type { Level } from './types';

export type Notes = Partial<Record<RoleId, Record<string, string>>>;

export const notesOf = (h: Holder | undefined): Notes => (h?.d as Notes | undefined) ?? {};

export function noteOf(h: Holder | undefined, role: RoleId, key: string): string {
  return notesOf(h)[role]?.[key] ?? '';
}

/** The holder at a place: the film, or the scene or frame with its id, when it is there. */
export function holderOf(p: Project, at: Place): Holder | undefined {
  if (at.level === 'film') return p.film;
  return (at.level === 'scene' ? p.scenes : p.frames).find((h) => h.id === at.id);
}

/** The holder with one note set. An empty text takes it away, and an empty role with it. */
export function withNote(h: Holder, role: RoleId, key: string, text: string): Holder {
  const notes = notesOf(h);
  const fields: Record<string, string> = { ...notes[role] };
  if (text) fields[key] = text;
  else delete fields[key];
  const d: Notes = { ...notes, [role]: fields };
  if (!Object.keys(fields).length) delete d[role];
  const out = { ...h, d };
  if (!Object.keys(d).length) delete (out as { d?: unknown }).d;
  return out;
}

/** The nearest note above a place that has text: where it is from, and the text. */
export function inheritedNote(p: Project, at: Place, role: RoleId, key: string): { from: Level; text: string } | undefined {
  if (!holderOf(p, at)) return undefined;
  for (const [from, holder] of chain(p, at).slice(1)) {
    const text = noteOf(holder, role, key);
    if (text) return { from, text };
  }
  return undefined;
}
