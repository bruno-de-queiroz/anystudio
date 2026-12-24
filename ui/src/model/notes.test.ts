import { describe, expect, it } from 'vitest';
import { inheritedNote, noteChange, noteOf } from './notes';
import type { Project } from './project';

const project = (): Project => ({
  v: 2,
  film: { links: [], art: { style: 'Warm' } },
  scenes: [{ id: 1, links: [] }],
  frames: [],
  assets: [],
  nextId: 1,
});

describe('notes', () => {
  it('a note is set, changed and taken away, and an empty department goes with it', () => {
    const h = { id: 1, links: [] };
    const one = { ...h, ...noteChange(h, 'art', 'style', 'Dark') };
    expect(noteOf(one, 'art', 'style')).toBe('Dark');
    expect(noteChange(one, 'art', 'style', '')).toEqual({ d: undefined });
  });

  it('the film keeps its notes where the prompts read them', () => {
    const film = { links: [], art: { style: 'Warm' } };
    expect(noteChange(film, 'art', 'world', 'The 90s')).toEqual({ art: { style: 'Warm', world: 'The 90s' } });
    expect(noteChange(film, 'art', 'style', '')).toEqual({ art: undefined });
  });

  it('a scene with no note of its own shows the film one above it', () => {
    const p = project();
    expect(inheritedNote(p, { level: 'scene', id: 1 }, 'art', 'style')).toEqual({ from: 'film', text: 'Warm' });
    const own = { ...p, scenes: [{ id: 1, links: [], d: { art: { style: 'Cold' } } }] };
    expect(noteOf(own.scenes[0], 'art', 'style')).toBe('Cold');
  });

  it('the film has nothing above it', () => {
    expect(inheritedNote(project(), { level: 'film' }, 'art', 'style')).toBeUndefined();
  });
});
