import { describe, expect, test } from 'vitest';
import { migrate } from './migrate';
import { resolve } from './links';
import { oldFilm } from './sample';

const run = () => migrate(oldFilm());
const named = (n: string) => {
  const p = run();
  return p.assets.find((a) => a.n === n)!;
};

describe('migrate', () => {
  test('leaves its input alone, gives the same ids again, and runs once', () => {
    const old = oldFilm();
    const p = migrate(old);
    expect(old).toEqual(oldFilm());
    expect(migrate(oldFilm())).toEqual(p);
    expect(migrate(p)).toBe(p);
    expect(p.v).toBe(2);
  });

  test('gives every id once', () => {
    const p = run();
    const ids = p.assets.flatMap((a) => [a.id, ...a.states.flatMap((s) => [s.id, ...[s, ...(s.vers ?? [])].flatMap((x) => x.views.map((v) => v.id))])]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => Number(id.slice(1)) < p.nextId)).toBe(true);
    expect([...p.frames, ...p.scenes].every((x) => x.id < p.nextId)).toBe(true);
  });

  test('other clothes become a state of their own', () => {
    const mara = named('Mara');
    expect(mara.states.map((s) => [s.n, s.wear, s.views.map((v) => v.i)])).toEqual([
      ['Default', 'a grey coat', ['mara/sheet.png', 'mara/faces.png']],
      ['Red dress', 'a red dress', ['mara/red.png', 'mara/red-back.png']],
    ]);
    expect(mara.states[0]!.views[0]!.multi).toBe('body');
    expect(mara.states[1]!.views[0]!.multi).toBe('');
    expect(mara.states[0]!.vers!.map((v) => v.views[0]!.i)).toEqual(['mara/old.png', 'mara/sheet.png']);
    expect(mara.states[1]!.vers).toBeUndefined();
    expect((mara as any).prev).toEqual({ n: 'Mara', look: 'Long hair' });
    expect(named('Tom').states[0]!.views[0]!.multi).toBe('');
  });

  test('a place keeps its 3D scene on the state; an old background keeps both texts', () => {
    expect(named('Flat').states[0]!.room).toEqual({ i: 'flat/main.png', cam: {} });
    const yard = named('Yard') as unknown as { look: string; oldLook: string; states: { wear: string }[] };
    expect([yard.look, yard.states[0]!.wear, yard.oldLook]).toEqual(['A yard', 'night', 'A yard, at night']);
  });

  test('names become ids, and what is not an asset stays', () => {
    const p = run();
    const id = (n: string) => p.assets.find((a) => a.n === n)!.id;
    const [one, two] = p.frames as any[];
    expect([p.film, ...p.scenes].flatMap((h) => h.links)).toEqual([]);
    expect(p.film.refs).toBeUndefined();
    expect(p.frames.map((f) => f.links.map((l) => l.a))).toEqual([[id('Mara'), id('Flat'), id('Lamp')], [id('Mara'), id('Yard'), id('Ink')]]);
    expect(p.scenes[0]!.refs).toEqual(['map:1']);
    expect((p.scenes[0] as any).d.art.set).toBeUndefined();
    expect(one.skip).toBeUndefined();
    expect(one.links[2].how).toBe('switched on');
    expect(one.how).toEqual({ 'frame:2': 'same light' });
    expect(one.links[0]).toMatchObject({ a: id('Mara'), how: 'only the face' });
    expect(one.with['frames/1.png']).toEqual({ [id('Mara')]: 'mara/old.png' });
    expect(one.figs.map((g: any) => g.n)).toEqual([id('Mara'), 'Stranger']);
    expect(one.stage).toMatchObject({ n: id('Flat'), sel: id('Mara'), who: { [id('Mara')]: { x: 0 } }, out: { [id('Lamp')]: 1 } });
    expect(one.stage.spots.w).toEqual({ [id('Mara')]: 'by the door' });
    expect(two.refs).toEqual(['Gone']);
    expect(p).toMatchObject({ name: 'Sample', rev: 3, empty: [['Prop', 'Spare']], trans: { 1: { text: 'Whip pan', len: 1 } } });
  });

  test('a view chosen for a frame links its state; any other choice is dropped', () => {
    const p = run();
    expect((p.frames[0] as any).vw).toBeUndefined();
    const shown = resolve(p, { level: 'frame', id: 1 });
    expect(shown.map((r) => [r.asset.n, r.state.n])).toEqual([
      ['Mara', 'Red dress'],
      ['Flat', 'Default'],
      ['Lamp', 'Default'],
    ]);
  });

  test('a choice for somebody who is not in the frame adds nobody', () => {
    const old = oldFilm();
    (old.frames[1] as any).vw = { Lamp: 'lamp/side.png', Mara: 'mara/red.png' };
    old.frames[1]!.refs = [];
    expect(resolve(migrate(old), { level: 'frame', id: 2 }).map((r) => r.asset.n)).toEqual(['Yard', 'Ink']);
  });

  test('a film of format 2 with assets on the film and a scene moves them into its frames', () => {
    const p = run();
    const id = (n: string) => p.assets.find((a) => a.n === n)!.id;
    const at = (n: string) => ({ a: id(n), s: p.assets.find((a) => a.n === n)!.states[0]!.id });
    const old = {
      ...p,
      film: { ...p.film, links: [{ ...at('Mara'), how: 'as she is' }, at('Ink')] },
      scenes: [{ ...p.scenes[0]!, links: [at('Flat')] }, p.scenes[1]!],
      frames: [{ ...p.frames[0]!, links: [], skip: [id('Ink')] }, { ...p.frames[1]!, links: [at('Yard')] }],
    };
    const out = migrate(old);
    expect(out.frames.map((f) => f.links)).toEqual([[at('Flat'), { ...at('Mara'), how: 'as she is' }], [at('Yard'), { ...at('Mara'), how: 'as she is' }, at('Ink')]]);
    expect([out.film, ...out.scenes].flatMap((h) => h.links)).toEqual([]);
    expect(migrate(out)).toBe(out);
  });

  test('an empty film works', () => {
    expect(migrate({ v: 1, frames: [] })).toMatchObject({ v: 2, frames: [], scenes: [], assets: [], film: { links: [] } });
  });
});
