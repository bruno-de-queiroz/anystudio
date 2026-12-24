import { describe, expect, test } from 'vitest';
import { framesUsing, link, resolve, setHow, setState, unlink } from './links';
import { migrate } from './migrate';
import type { FramePlace, Place, Project } from './project';
import { addState } from './states';
import { oldFilm } from './sample';

const base = () => migrate(oldFilm());
const id = (p: Project, n: string) => p.assets.find((a) => a.n === n)!.id;
const show = (p: Project, at: Place) => resolve(p, at).map((r) => r.asset.n);
const f1: FramePlace = { level: 'frame', id: 1 };
const f2: FramePlace = { level: 'frame', id: 2 };

describe('links', () => {
  test('a frame shows its own assets, a scene and the film what their frames use, once each', () => {
    const p = base();
    expect(show(p, f1)).toEqual(['Mara', 'Flat', 'Lamp']);
    expect(show(p, f2)).toEqual(['Mara', 'Yard', 'Ink']);
    expect(show(p, { level: 'scene', id: 1 })).toEqual(['Mara', 'Flat', 'Lamp']);
    expect(show(p, { level: 'film' })).toEqual(['Mara', 'Flat', 'Lamp', 'Yard', 'Ink']);
  });

  test('a frame has one background, the last one chosen', () => {
    const p = base();
    const out = link(p, f1, id(p, 'Yard'));
    expect(show(out, f1)).toEqual(['Mara', 'Lamp', 'Yard']);
  });

  test('what is taken out of the only frame that uses it leaves the scene and the film', () => {
    const p = base();
    const lamp = id(p, 'Lamp');
    const out = unlink(p, f1, lamp);
    expect(show(out, f1)).toEqual(['Mara', 'Flat']);
    expect(show(out, { level: 'film' })).not.toContain('Lamp');
    expect(show(link(out, f1, lamp), f1)).toContain('Lamp');
    expect(unlink(p, f2, lamp)).toBe(p);
  });

  test('a note stays when an asset is taken out and put back', () => {
    const p = base();
    const mara = id(p, 'Mara');
    const back = link(unlink(p, f1, mara), f1, mara);
    expect(resolve(back, f1).find((r) => r.asset.id === mara)!.how).toBe('only the face');
  });

  test('how: the frame, else the link, else the asset', () => {
    const p = base();
    const mara = id(p, 'Mara');
    const how = (q: Project, at: Place, n: string) => resolve(q, at).find((r) => r.asset.n === n)!.how;
    expect(how(p, f1, 'Mara')).toBe('only the face');
    expect(how(p, f1, 'Lamp')).toBe('switched on');
    expect(how(p, f2, 'Mara')).toBe('as she is');
    expect(how(setHow(p, f2, mara, 'seen from far'), f2, 'Mara')).toBe('seen from far');
    expect(how(setHow(p, f1, mara, ''), f1, 'Mara')).toBe('as she is');
  });

  test('a state is set for one frame only', () => {
    let p = base();
    const lamp = id(p, 'Lamp');
    const added = addState(p, lamp, { n: 'Broken', look: 'Bent brass', wide: 0.5 });
    p = setState(added.project, f1, lamp, added.id);
    const r = resolve(p, f1).find((x) => x.asset.id === lamp)!;
    expect([r.state.n, r.look, r.wide]).toEqual(['Broken', 'Bent brass', 0.5]);
    expect(resolve(link(p, f2, lamp), f2).find((x) => x.asset.id === lamp)!.look).toBe('Brass');
    expect(framesUsing(p, lamp).map((f) => f.id)).toEqual([1]);
    expect(framesUsing(p, lamp, added.id).map((f) => f.id)).toEqual([1]);
    expect(framesUsing(p, id(p, 'Mara')).map((f) => f.id)).toEqual([1, 2]);
  });

  test('wrong ids are refused', () => {
    const p = base();
    expect(() => link(p, f1, 'a999')).toThrow();
    expect(() => setState(p, f1, id(p, 'Lamp'), 's999')).toThrow();
    expect(() => resolve(p, { level: 'frame', id: 9 })).toThrow();
    expect(() => resolve(p, { level: 'scene', id: 9 })).toThrow();
  });
});
