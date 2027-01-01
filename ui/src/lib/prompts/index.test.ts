import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { GenerateValues } from '../../components/organisms';
import { migrate } from '../../model/migrate';
import { oldFilm } from '../../model/sample';
import type { Project } from '../../model';
import { formOf } from './asset-form';
import { createPrompts, pictureSettings, type Drawn, type Wanted } from '.';
import { pictureSignature } from './picture';
import { sinceThen } from './picture/since';

function film(): Project {
  const p = migrate(oldFilm());
  return {
    ...p,
    trans: {},
    frames: p.frames.map((f) => ({ ...f, dur: 3, ask: 'Mara waits.', cam: { lens: 35, dist: 4, yaw: 0, pitch: 5 }, stage: undefined, figs: undefined })),
  };
}

type Request = Parameters<Drawn['fill']>[0];

const drawing = (extra: Partial<Drawn> = {}) => {
  const asked: string[] = [];
  const wanted: Wanted[] = [];
  const file = (name: string) => {
    if (!name.startsWith('@')) return name;
    asked.push(name);
    return `drawn/${name.slice(1)}.png`;
  };
  const fill = async (r: Request): Promise<Request> => ({
    ...r,
    images: r.images.map((i) => (typeof i === 'string' ? file(i) : i)),
    ...(typeof r.poses === 'string' && { poses: file(r.poses) }),
    ...(r.place && { place: file(r.place) }),
  });
  const made = createPrompts({
    drawn: async (_film, w) => {
      wanted.push(w);
      return { ...extra, fill };
    },
  });
  return { made, asked, wanted };
};

const prompts = drawing().made;

const knobs: GenerateValues = { model: 'klein', mp: 1, seed: 7, random: false, layout: 'single', lifelike: false, faces: true, control: 0.5, loras: { klein: [{ name: 'a.safetensors', on: true, strength: 1 }] } };
const open = (project: Project) => ({ id: 'film', project });
const assetOf = (id: string, t: string) => ({ id, t, n: id, look: '', states: [{ id: 's', n: 'Default', views: [] }] }) as unknown as Project['assets'][number];
const assetNamed = (p: Project, n: string) => p.assets.find((a) => a.n === n)!;
describe('picture', () => {
  it('leaves what stands on a prop out of its sheet', () => {
    const p = film();
    const [stove, pot, chair, place] = [assetOf('stove', 'Prop'), assetOf('pot', 'Prop'), assetOf('chair', 'Prop'), assetOf('hut', 'Background')];
    place.states[0]!.room = { taken: { stove: { 'hut.png': [0.2, 0.5, 0.2, 0.2] }, pot: { 'hut.png': [0.25, 0.45, 0.05, 0.08] }, chair: { 'hut.png': [0.3, 0.5, 0.1, 0.2] } } } as never;
    const sheet = (id: string) => formOf({ ...p, assets: [stove, pot, chair, place] }, id, 's', { id: '', n: '', pics: [], knobs } as never).without;
    expect([sheet('stove'), sheet('pot'), sheet('chair')]).toEqual([['pot'], [], []]);
  });

  it('takes LoRAs, strength, seed, faces and size from the knobs', async () => {
    const p = film();
    const { made } = drawing();
    const got = await made.picture(open(p), p.frames[0]!.id, knobs);
    const body = got.body as Record<string, unknown>;
    expect(body).toMatchObject({ model: 'klein', seed: 7, control: 0.5, loras: knobs.loras.klein, width: 1344, height: 768 });
    expect((body.faces as unknown[]).length).toBeGreaterThan(0);
    expect(body.images).not.toContain('@one');
    expect(got).toMatchObject({ seed: 7, fmt: '16:9', keep: false });
    expect(got.sig).toBe(String(pictureSignature(p, p.frames[0]!.id, 'klein')));
    const files = p.assets.flatMap((a) => a.states.flatMap((s) => s.views.map((v) => v.i)));
    expect(got.used!.map((x) => x.i).filter((i) => !files.includes(i))).toEqual([]);
    expect(got.used![0]).toEqual({ i: 'mara/red.png', n: expect.stringContaining('Mara') });
    const bare = await made.picture(open(p), p.frames[0]!.id, { ...knobs, faces: false, mp: 2 });
    expect(bare.body).toMatchObject({ faces: [], width: 1856 });
  });

  it('paints with the model that the drawing settled on', async () => {
    const p = film();
    const got = await drawing({ model: 'qwen' }).made.picture(open(p), p.frames[0]!.id, { ...knobs, model: 'pimage' });
    expect(got.body).toMatchObject({ model: 'qwen', loras: [] });
  });

  it('asks the stage for the scene of a real place and for what has to be drawn', async () => {
    const base = film();
    const flat = assetNamed(base, 'Flat');
    const mara = assetNamed(base, 'Mara');
    const p = { ...base, frames: base.frames.map((f, i) => (i ? f : { ...f, stage: { n: flat.id, who: {} } })) };
    const person = {
      id: mara.id,
      turnDeg: 0,
      looks: 'left' as const,
      at: [100, 100, 300, 500] as [number, number, number, number],
      cut: '' as const,
      child: false,
      liftsClothes: false,
      pose: 'The person stands.',
    };
    const scene = { place: 'flat/main.png', people: [person], things: [] };
    const { made, asked } = drawing({ scene, models: [{ id: 'qwen', posed: true }] });
    const got = await made.picture(open(p), p.frames[0]!.id, knobs);
    expect(got.keep).toBe(true);
    expect(got.body).toMatchObject({ model: 'qwen', loras: [], prompt: expect.stringContaining('There is Lamp'), images: ['lamp/main.png'], place: 'drawn/stage.png', people: [{ look: 'mara/red.png', lines: `@lines:${mara.id}`, at: person.at }] });
    expect(asked).toEqual(['@stage']);
    expect(got.used!.map((x) => x.i)).toEqual(expect.arrayContaining(['mara/red.png', 'flat/main.png']));
    expect(got.used!.filter((x) => x.i.startsWith('@'))).toEqual([]);
    const noFaces = await made.picture(open(p), p.frames[0]!.id, { ...knobs, faces: false });
    expect(noFaces.used!.map((x) => x.i)).toContain('mara/red.png');
    await expect(drawing().made.picture(open(p), p.frames[0]!.id, knobs)).rejects.toThrow('could not be measured');
  });

});

describe('view', () => {
  it('paints a new view of an asset into its folder', async () => {
    const p = film();
    const lamp = assetNamed(p, 'Lamp');
    const state = lamp.states[0]!;
    const { made } = drawing();
    const draft = { n: 'From the back', say: 'Seen from behind', pics: [{ i: state.views[0]!.i, use: '' }], knobs };
    const got = await made.view(open(p), lamp.id, state.id, draft);
    expect(got).toMatchObject({ dir: 'props/lamp', name: 'lamp-from-the-back' });
    expect(got.body).toMatchObject({ seed: 7, model: 'klein', loras: knobs.loras.klein });
    expect((got.body as { prompt: string }).prompt).toContain('Seen from behind');
  });

  it('gives every view the visual style of the film, but not one that has its own', async () => {
    const base = film();
    const p = { ...base, film: { ...base.film, art: { style: 'Oil painting' } } } as Project;
    for (const name of ['Lamp', 'Mara', 'Flat']) {
      const { id, states } = assetNamed(p, name);
      const draft = { n: 'New', say: 'Seen from behind', pics: [{ i: states[0]!.views[0]!.i, use: '' }], knobs };
      const said = async (q: Project) => ((await drawing().made.view(open(q), id, states[0]!.id, draft)).body as { prompt: string }).prompt;
      expect(await said(p)).toContain('Oil painting.');
      expect(await said({ ...p, assets: p.assets.map((a) => (a.id === id ? { ...a, ownStyle: true } : a)) })).not.toContain('Oil painting');
    }
  });

  it('makes the views again as the old app did', async () => {
    const old = JSON.parse(readFileSync(new URL('./picture/old-requests.json', import.meta.url), 'utf8')) as {
      remakes: { films: unknown[]; cases: { film: number; asset: string; bodies: { prompt: string; images: string[]; seed: number; model: string; width: number; lifelike?: string }[] }[] };
    };
    for (const c of old.remakes.cases) {
      const p = migrate(old.remakes.films[c.film]);
      const asset = assetNamed(p, c.asset);
      const state = asset.states[0]!;
      const { made } = drawing({ models: [{ id: 'qwen' }, { id: 'klein' }, { id: 'pimage' }] });
      const drafts = made.views(p, asset.id, state.id);
      expect(drafts.length).toBe(c.bodies.length);
      for (const [k, draft] of drafts.entries()) {
        const { body } = await made.view(open(p), asset.id, state.id, draft);
        const was = c.bodies[k]!;
        expect(body).toMatchObject({ prompt: sinceThen(was.prompt, asset.t, (p.film.art as { style?: string } | undefined)?.style), seed: was.seed === 5 ? expect.any(Number) : was.seed, model: was.model, width: was.width, lifelike: was.lifelike ?? 'off' });
        expect((body as { images: string[] }).images).toEqual(was.images.map((i) => (i === '@main' ? state.views[0]!.i : i.startsWith('@one') ? expect.any(String) : i)));
      }
    }
  });
});

const rendered = (p: Project, keys: string[]): Project => ({ ...p, film: { ...p.film, renders: Object.fromEntries(keys.map((k) => [k, `videos/${k}.mp4`])) } });
const pictured = (p: Project): Project => ({ ...p, frames: p.frames.map((f) => ({ ...f, img: f.img ?? 'frames/x.png', old: false, made: undefined })) });

describe('clips, the film and Run', () => {
  it('names a preview and a clip by what they are made from', async () => {
    const p = film();
    const id = p.frames[0]!.id;
    const preview = await prompts.preview(open(p), id);
    const clip = await prompts.clip(open(p), id, { ...knobs, faces: false, model: 'h3', loras: { h3: [] } });
    expect(preview.key.startsWith('c') || preview.key.startsWith('p')).toBe(true);
    expect(clip).toMatchObject({ frame: id, body: { faces: [], loras: [], seconds: 3 } });
    expect(clip.key.startsWith('c')).toBe(true);
  });

  it('plans pictures, clips and the join, once for each project', async () => {
    expect(prompts.plan({ ...film(), frames: [] })).toMatchObject({ label: 'Run', says: 'Add a frame to begin', join: false });
    const p = film();
    const first = prompts.plan(p);
    expect(first).toBe(prompts.plan(p));
    expect(first).toMatchObject({ label: 'Run 2 clips', clips: p.frames.map((f) => f.id), join: false });
    expect(first.says).toBe(`2 of 2 clips to render, ${first.pictures.length} picture${first.pictures.length > 1 ? 's' : ''} to make first`);
    expect(first.pictures[0]!.knobs).toEqual(pictureSettings(p, first.pictures[0]!.frame));

    const ready = pictured(p);
    const keys = await Promise.all(ready.frames.map(async (f) => (await prompts.clip(open(ready), f.id)).key));
    const done = rendered(ready, keys);
    expect(prompts.plan(done)).toMatchObject({ label: 'Join film', says: 'All clips are ready to join', pictures: [], clips: [], join: true });
    const joined = prompts.film(done);
    expect(joined.body).toMatchObject({ width: 1344, height: 768 });
    expect(joined.body.clips).toEqual(keys.map((k) => ({ file: `videos/${k}.mp4`, seconds: 3 })));
    const after = { ...done, film: { ...done.film, last: { key: joined.key } } };
    expect(prompts.plan(after)).toMatchObject({ label: 'Run', says: 'Everything is rendered', join: false });
  });

  it('knows which pictures and clips a note was used for', () => {
    const base = pictured(film());
    const p = rendered(base, base.frames.map((f) => prompts.clip(open(base), f.id) as { key: string }).map((c) => c.key));
    const noted = (role: string, key: string) => ({ ...p, film: { ...p.film, [role]: { [key]: 'Very different' } } });
    const of = (after: Project) => {
      const got = prompts.changedBy(p, after);
      return [got.pictures.map((x) => x.frame), got.clips];
    };
    const drawn = { ...noted('art', 'style'), frames: p.frames.map((f) => ({ ...f, old: true })) };
    expect(of(drawn)).toEqual([[1, 2], [1, 2]]);
    expect(of(noted('sound', 'music'))).toEqual([[], [1, 2]]);
    expect(of(noted('director', 'unknown'))).toEqual([[], []]);
    expect(prompts.changedBy(base, { ...base, film: noted('sound', 'music').film, }).clips).toEqual([]);
  });

  it('does not run a clip that is too long', () => {
    const p = film();
    const long = { ...p, frames: p.frames.map((f) => ({ ...f, dur: 20 })) };
    expect(prompts.plan(long)).toMatchObject({ clips: [], pictures: [], says: 'A clip is longer than 15 seconds. Use a hard cut inside it.' });
  });

  it('shows the words of a frame with its references', async () => {
    const p = film();
    await expect(prompts.received(open(p), p.frames[0]!.id)).resolves.toContain('<image1>  ');
  });
});

describe('the camera of an asset', () => {
  it('reaches the model as a skeleton picture', async () => {
    const p = film();
    const mara = assetNamed(p, 'Mara');
    const { made } = drawing({ shot: async () => ({ studio: { turnDeg: 90, looks: 'left', heightM: 1.7, sits: false, rows: 1 } }) });
    const draft = { n: 'Side', say: '', multi: '' as const, pics: [{ i: mara.states[0]!.views[0]!.i, use: '' }], knobs: { ...knobs, model: 'qwen' }, camera: {} };
    const { body } = await made.view(open(p), mara.id, mara.states[0]!.id, draft);
    expect((body as Request).images[0]).toBe('drawn/pose.png');
    expect(body).toMatchObject({ drawn_pose: true });
    expect((body as Request).prompt).toContain('the nose points to the left');
  });
});
