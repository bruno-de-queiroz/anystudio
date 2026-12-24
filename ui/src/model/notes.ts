/** The notes of the film, a scene and a frame, by department: which fields each one has, and how they are read and written. */
import type { Holder, Place, Project } from './project';
import { chain } from './project';
import type { Level } from './types';

export type Dept = 'director' | 'art' | 'photo' | 'sound';
export type NoteLevel = 'film' | 'scene';

export interface NoteSpec {
  key: string;
  label: string;
}

export interface Department {
  id: Dept;
  name: string;
  film: readonly NoteSpec[];
  scene: readonly NoteSpec[];
}

/** The fields per department. A field the set or a state now holds (the set itself) is not a note. */
export const DEPARTMENTS: readonly Department[] = [
  {
    id: 'director',
    name: 'Director',
    film: [
      { key: 'story', label: 'Story in one line' },
      { key: 'tone', label: 'Tone' },
    ],
    scene: [
      { key: 'head', label: 'Scene heading' },
      { key: 'purpose', label: 'What changes in this scene' },
      { key: 'mood', label: 'Mood' },
    ],
  },
  {
    id: 'art',
    name: 'Art',
    film: [
      { key: 'style', label: 'Visual style' },
      { key: 'palette', label: 'Colour palette' },
      { key: 'world', label: 'World and period' },
    ],
    scene: [
      { key: 'dressing', label: 'Set dressing and props' },
      { key: 'wardrobe', label: 'Wardrobe' },
      { key: 'palette', label: 'Colour palette' },
    ],
  },
  {
    id: 'photo',
    name: 'Photography',
    film: [
      { key: 'lens', label: 'Lenses' },
      { key: 'texture', label: 'Contrast and texture' },
    ],
    scene: [
      { key: 'light', label: 'Light' },
      { key: 'temp', label: 'Colour of the light' },
      { key: 'camera', label: 'Camera style' },
      { key: 'lens', label: 'Lenses' },
    ],
  },
  {
    id: 'sound',
    name: 'Sound',
    film: [
      { key: 'world', label: 'Sound world' },
      { key: 'music', label: 'Music' },
      { key: 'voice', label: 'Voices' },
    ],
    scene: [
      { key: 'ambience', label: 'Background sound' },
      { key: 'room', label: 'Acoustics' },
      { key: 'music', label: 'Music' },
    ],
  },
];

/** The most characters of one note, by level. */
export const NOTE_LIMIT: Record<NoteLevel, number> = { film: 100, scene: 160 };

export const departmentOf = (id: Dept): Department => DEPARTMENTS.find((d) => d.id === id)!;

export type Notes = Partial<Record<Dept, Record<string, string>>>;

export const notesOf = (h: Holder | undefined): Notes => ((h?.d as Notes | undefined) ?? {});

export function noteOf(h: Holder | undefined, dept: Dept, key: string): string {
  return notesOf(h)[dept]?.[key] ?? '';
}

/** The holder with one note set. An empty text takes it away, and an empty department with it. */
export function withNote(h: Holder, dept: Dept, key: string, text: string): Holder {
  const notes = notesOf(h);
  const fields: Record<string, string> = { ...notes[dept] };
  if (text) fields[key] = text;
  else delete fields[key];
  const d: Notes = { ...notes, [dept]: fields };
  if (!Object.keys(fields).length) delete d[dept];
  const out = { ...h, d };
  if (!Object.keys(d).length) delete (out as { d?: unknown }).d;
  return out;
}

/** The nearest note above a place: the note of the holder it inherits from, if that one has text. */
export function inheritedNote(p: Project, at: Place, dept: Dept, key: string): { from: Level; text: string } | undefined {
  for (const [from, holder] of chain(p, at).slice(1)) {
    const text = noteOf(holder, dept, key);
    if (text) return { from, text };
  }
  return undefined;
}
