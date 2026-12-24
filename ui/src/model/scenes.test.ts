import { describe, expect, it } from 'vitest';
import { removeScene } from './scenes';
import type { Project } from './project';

const plan = { i: 'maps/flat.png', x: 0, y: 0, w: 5, a: 0.5, r: 0 };
const project = (): Project => ({
  v: 2,
  film: { links: [] },
  scenes: [
    { id: 1, links: [{ a: 'flat', s: 'day' }], plan },
    { id: 2, links: [{ a: 'flat', s: 'day' }] },
    { id: 3, links: [] },
  ],
  frames: [
    { id: 10, sc: 1, links: [] },
    { id: 11, sc: 2, links: [] },
  ],
  assets: [{ id: 'flat', t: 'Background', n: 'Flat', states: [{ id: 'day', n: 'Day', views: [] }] }],
  nextId: 20,
});

describe('removeScene', () => {
  it('takes the scene with its frames', () => {
    const out = removeScene(project(), 2);
    expect(out.scenes.map((s) => s.id)).toEqual([1, 3]);
    expect(out.frames.map((f) => f.id)).toEqual([10]);
  });

  it('hands its floor plan to a scene of the same set that has none', () => {
    const out = removeScene(project(), 1);
    expect(out.scenes.find((s) => s.id === 2)?.plan).toEqual(plan);
  });

  it('keeps the last scene', () => {
    const one = { ...project(), scenes: [{ id: 1, links: [] }], frames: [] };
    expect(removeScene(one, 1)).toBe(one);
  });
});
