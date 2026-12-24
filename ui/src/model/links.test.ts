import { describe, expect, test } from 'vitest';
import { framesUsing, link, resolve, setHow, setState, unlink } from './links';
import { migrate } from './migrate';
import type { Place, Project } from './project';
import { addState } from './states';
import { oldFilm } from './sample';

const base = () => migrate(oldFilm());
const id = (p: Project, n: string) => p.assets.find((a) => a.n === n)!.id;
const show = (p: Project, at: Place) => resolve(p, at).map((r) => `${r.asset.n}:${r.from}`);
const f1: Place = { level: 'frame', id: 1 };
const f2: Place = { level: 'frame', id: 2 };
const s1: Place = { level: 'scene', id: 1 };

describe('links', () => {
  test('own first, then the scene, then the film; skip hides what comes from above', () => {
    const p = base();
    expect(show(p, { level: 'film' })).toEqual(['Ink:film']);
    expect(show(p, s1)).toEqual(['Flat:scene', 'Lamp:scene', 'Ink:film']);
    expect(show(p, f1)).toEqual(['Mara:frame', 'Flat:scene', 'Lamp:scene']);
    expect(show(p, f2)).toEqual(['Mara:frame', 'Yard:frame', 'Ink:film']);
  });

  test('a frame has one background, the nearest one', () => {
    const p = base();
    const out = link(p, f1, id(p, 'Yard'));
    expect(show(out, f1)).toContain('Yard:frame');
    expect(show(out, f1)).not.toContain('Flat:scene');
    const again = link(out, f1, id(p, 'Flat'));
    expect(show(again, f1).filter((x) => /Yard|Flat/.test(x))).toEqual(['Flat:frame']);
  });

  test('unlink takes out an own link, and skips an inherited one', () => {
    const p = base();
    const mara = id(p, 'Mara');
    expect(show(unlink(p, f1, mara), f1)).not.toContain('Mara:frame');
    const lamp = id(p, 'Lamp');
    const out = unlink(p, f1, lamp);
    expect(out.frames[0]!.skip).toContain(lamp);
    expect(show(out, f1)).not.toContain('Lamp:scene');
    expect(show(out, s1)).toContain('Lamp:scene');
    expect(show(link(out, f1, lamp), f1)).toContain('Lamp:frame');
    expect(unlink(p, f2, lamp)).toBe(p);
    const scene = unlink(p, s1, id(p, 'Ink'));
    expect(show(scene, s1)).not.toContain('Ink:film');
  });

  test('a note stays when an asset is taken out and put back', () => {
    const p = base();
    const mara = id(p, 'Mara');
    const back = link(unlink(p, f1, mara), f1, mara);
    expect(resolve(back, f1)[0]!.how).toBe('only the face');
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

  test('a state set on an inherited asset wins here only', () => {
    let p = base();
    const lamp = id(p, 'Lamp');
    const added = addState(p, lamp, { n: 'Broken', look: 'Bent brass', wide: 0.5 });
    p = setState(added.project, f1, lamp, added.id);
    const r = resolve(p, f1).find((x) => x.asset.id === lamp)!;
    expect([r.state.n, r.look, r.wide, r.from]).toEqual(['Broken', 'Bent brass', 0.5, 'frame']);
    expect(resolve(p, s1).find((x) => x.asset.id === lamp)!.look).toBe('Brass');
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
