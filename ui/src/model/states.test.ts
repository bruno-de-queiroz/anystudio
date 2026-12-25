import { describe, expect, test } from 'vitest';
import { resolve, setState } from './links';
import { migrate } from './migrate';
import type { Project } from './project';
import type { View } from './types';
import {
  addAsset, addState, addView, deleteVersion, duplicateState, keepVersion, moveState, removeAsset,
  removeState, removeView, renameAsset, restoreVersion, updateState, updateView, versionAt, versionPictures, viewIn,
} from './states';
import { oldFilm } from './sample';

const base = () => migrate(oldFilm());
const asset = (p: Project, n: string) => p.assets.find((a) => a.n === n)!;
const f1 = { level: 'frame', id: 1 } as const;

describe('states', () => {
  test('add, duplicate, rename, reorder; names stay apart', () => {
    let p = base();
    const a = asset(p, 'Mara').id;
    const added = addState(p, a, { n: 'Red dress' });
    expect(asset(added.project, 'Mara').states.at(-1)!.n).toBe('Red dress 2');
    const copy = duplicateState(added.project, a, asset(p, 'Mara').states[0]!.id);
    p = updateState(copy.project, a, copy.id, { n: 'Wet coat' });
    expect(asset(p, 'Mara').states.map((s) => s.n)).toEqual(['Default', 'Wet coat', 'Red dress', 'Red dress 2']);
    const [first, second] = asset(p, 'Mara').states;
    expect(second!.views.map((v) => v.i)).toEqual(first!.views.map((v) => v.i));
    expect(second!.views[0]!.id).not.toBe(first!.views[0]!.id);
    expect(second!.vers).toBeUndefined();
    p = moveState(p, a, copy.id, 0);
    expect(asset(p, 'Mara').states[0]!.n).toBe('Wet coat');
    p = updateState(p, a, copy.id, { wear: undefined, note: 'after rain' });
    expect(asset(p, 'Mara').states[0]).not.toHaveProperty('wear');
  });

  test('removing a state moves its links to the replacement, and the last one stays', () => {
    let p = base();
    const mara = asset(p, 'Mara');
    const [coat, dress] = mara.states;
    p = setState(p, { level: 'frame', id: 2 }, mara.id, dress!.id);
    const out = removeState(p, mara.id, dress!.id, coat!.id);
    expect(resolve(out, f1)[0]!.state.id).toBe(coat!.id);
    expect(out.frames[1]!.links.find((l) => l.a === mara.id)!.s).toBe(coat!.id);
    expect(removeState(p, mara.id, dress!.id)).toEqual(out);
    expect(() => removeState(out, mara.id, coat!.id)).toThrow();
    expect(() => removeState(p, mara.id, dress!.id, dress!.id)).toThrow();
    expect(p.assets).toEqual(base().assets);
  });

  test('views: add, change, remove', () => {
    let p = base();
    const lamp = asset(p, 'Lamp');
    const s = lamp.states[0]!.id;
    const added = addView(p, lamp.id, s, { n: 'From above', i: 'lamp/top.png' });
    p = updateView(added.project, lamp.id, s, added.id, { say: 'from the top' });
    expect(asset(p, 'Lamp').states[0]!.views.at(-1)).toMatchObject({ i: 'lamp/top.png', say: 'from the top' });
    p = removeView(p, lamp.id, s, added.id);
    expect(asset(p, 'Lamp').states[0]!.views.map((v) => v.i)).toEqual(['lamp/main.png', 'lamp/side.png']);
  });

  test('versions: keep, restore, delete', () => {
    let p = base();
    const lamp = asset(p, 'Lamp');
    const s = lamp.states[0]!.id;
    const main = lamp.states[0]!.views[0]!.id;
    const now = () => asset(p, 'Lamp').states[0]!;
    p = keepVersion(p, lamp.id, s);
    p = updateView(p, lamp.id, s, main, { i: 'lamp/new.png' });
    p = updateState(p, lamp.id, s, { look: 'Painted' });
    p = keepVersion(p, lamp.id, s);
    expect(now().vers!.map((v) => v.views[0]!.i)).toEqual(['lamp/main.png', 'lamp/new.png']);
    p = restoreVersion(p, lamp.id, s, 0);
    expect(now().views[0]!.i).toBe('lamp/main.png');
    expect(now()).not.toHaveProperty('look');
    p = deleteVersion(p, lamp.id, s, 0, 0);
    expect(now().views[0]!.i).toBe('lamp/new.png');
    expect(now().look).toBe('Painted');
    expect(now().vers).toHaveLength(1);
    expect(() => deleteVersion(p, lamp.id, s, 0, 0)).toThrow();
  });

  test('versions: a new picture of any view is a version of its own, an added view is not', () => {
    let p = base();
    const lamp = asset(p, 'Lamp');
    const s = lamp.states[0]!.id;
    const now = () => asset(p, 'Lamp').states[0]!;
    p = keepVersion(p, lamp.id, s);
    const count = now().vers!.length;
    const added = addView(p, lamp.id, s, { n: 'Close', i: 'lamp/close-1.png' });
    p = keepVersion(added.project, lamp.id, s);
    expect(now().vers).toHaveLength(count);
    p = updateView(p, lamp.id, s, added.id, { i: 'lamp/close-2.png' });
    expect(versionAt(now())).toBe(-1);
    p = keepVersion(p, lamp.id, s);
    expect(now().vers!.slice(-2).map((v) => viewIn(v, now().views, now().views.length - 1)?.i)).toEqual(['lamp/close-1.png', 'lamp/close-2.png']);
    p = deleteVersion(p, lamp.id, s, now().views.length - 1, count);
    expect(now().vers).toHaveLength(count);
    expect(now().views.at(-1)!.i).toBe('lamp/close-1.png');
  });

  test('versions: a view that was added later stays when an older one is used, and when that is deleted', () => {
    let p = base();
    const lamp = asset(p, 'Lamp');
    const s = lamp.states[0]!.id;
    const [main, side] = lamp.states[0]!.views as [View, View];
    const now = () => asset(p, 'Lamp').states[0]!.views.map((v) => v.i);
    p = updateView(p, lamp.id, s, side.id, { n: 'Side' });
    p = updateView(keepVersion(p, lamp.id, s), lamp.id, s, main.id, { i: 'm2' });
    p = addView(p, lamp.id, s, { n: 'Side', i: 'late' }).project;
    p = restoreVersion(keepVersion(p, lamp.id, s), lamp.id, s, 0);
    expect(now()).toEqual(['lamp/main.png', 'lamp/side.png', 'late']);
    expect(versionPictures(asset(p, 'Lamp').states[0]!, 2).images.filter(Boolean)).toEqual(['late']);
    p = deleteVersion(p, lamp.id, s, 0, versionPictures(asset(p, 'Lamp').states[0]!, 0).images.indexOf('m2'));
    expect(now()).toEqual(['lamp/main.png', 'lamp/side.png', 'late']);
  });

  test('versions: deleting one of a view leaves those of the other views', () => {
    let p = base();
    const lamp = asset(p, 'Lamp');
    const s = lamp.states[0]!.id;
    const [main, side] = lamp.states[0]!.views.map((v) => v.id) as [string, string];
    const of = (view: number) => versionPictures(asset(p, 'Lamp').states[0]!, view).images.filter(Boolean);
    const at = (view: number, i: string) => versionPictures(asset(p, 'Lamp').states[0]!, view).images.indexOf(i);
    for (const [view, i] of [[main, 'm2'], [side, 's2'], [main, 'm3']] as const)
      p = keepVersion(updateView(keepVersion(p, lamp.id, s), lamp.id, s, view, { i }), lamp.id, s);
    expect([of(0), of(1)]).toEqual([['lamp/main.png', 'm2', 'm3'], ['lamp/side.png', 's2']]);
    p = deleteVersion(p, lamp.id, s, 0, at(0, 'lamp/main.png'));
    expect([of(0), of(1)]).toEqual([['m2', 'm3'], ['lamp/side.png', 's2']]);
    p = deleteVersion(p, lamp.id, s, 0, at(0, 'm3'));
    expect([of(0), of(1)]).toEqual([['m2'], ['lamp/side.png', 's2']]);
    expect(asset(p, 'Lamp').states[0]!.views.map((v) => v.i)).toEqual(['m2', 's2']);
    p = deleteVersion(p, lamp.id, s, 1, at(1, 'lamp/side.png'));
    expect([of(0), of(1)]).toEqual([['m2'], ['s2']]);
  });

  test('assets: add, rename, remove', () => {
    let p = base();
    const added = addAsset(p, { t: 'Prop', n: ' Watch ' }, [{ n: '', i: 'watch.png' }]);
    expect(asset(added.project, 'Watch').states[0]!.views[0]!.i).toBe('watch.png');
    expect(() => addAsset(p, { t: 'Prop', n: 'Lamp' })).toThrow();
    expect(() => renameAsset(p, asset(p, 'Lamp').id, '  ')).toThrow();
    const ink = asset(p, 'Ink').id;
    p = renameAsset(p, ink, 'Wash');
    expect((asset(p, 'Wash') as any).dir).toBe('Wash');
    expect(p.frames[1]!.links.map((l) => l.a)).toContain(ink);
    const mara = asset(p, 'Mara').id;
    p = removeAsset(removeAsset(p, mara), asset(p, 'Lamp').id);
    const frame = p.frames[0] as any;
    expect(JSON.stringify([p.film, p.scenes, p.frames])).not.toContain(`"${mara}"`);
    expect(frame.stage.who).toEqual({});
    expect(frame.stage.sel).toBe('');
    expect((removeAsset(p, asset(p, 'Flat').id).frames[0] as any).stage).toBeUndefined();
  });
});
