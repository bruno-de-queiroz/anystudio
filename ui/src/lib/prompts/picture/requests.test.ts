import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { migrate } from '../../../model/migrate';
import type { Project } from '../../../model/project';
import {
  assetRequest,
  asksMore,
  emptyPlaceRequest,
  frameAsk,
  frameInput,
  frameModels,
  framePicture,
  frameRequest,
  frameWay,
  pictureSignature,
  remakeForms,
  viewOf,
  type FilmFacts,
  type MakeInput,
  type ModelInfo,
  type PictureRequest,
  type PersonFacts,
  type SceneFacts,
  type AssetShot,
} from '.';
import { sinceThen } from './since';

type Body = Partial<PictureRequest>;
interface OldFilm {
  film: { format: string; seed?: number; fmp?: number; mp?: number; pm?: string; art?: { world?: string; style?: string } };
  assets: { t: string; n: string }[];
}
interface PlaceCase {
  film: number;
  frame: number;
  models: ModelInfo[];
  facts: SceneFacts;
  offered: { posed: string[] | null; inPlace: boolean; figures: boolean };
  text: string;
  names: string[];
  body: Body;
  sig: number;
  who: Record<string, object>;
}
type OldForm = MakeInput & { view?: string; seed: number };
interface Recorded {
  place: { films: OldFilm[]; cases: PlaceCase[] };
  plates: { format: string; place: string; body: Body }[];
  blocked: { films: OldFilm[]; cases: { film: number; frame: number; text: string; names: string[]; body: Body; sig: number }[] };
  assets: { films: OldFilm[]; cases: { film: number; asset: string; c: OldForm; extra: Partial<AssetShot>; bodies: Body[] }[] };
  remakes: { films: OldFilm[]; cases: { film: number; asset: string; bodies: Body[] }[] };
}

const old = JSON.parse(readFileSync(new URL('./old-requests.json', import.meta.url), 'utf8')) as Recorded;

const sent = (body: Body) => ({ model: 'qwen', prompt: '', images: [], faces: [], layout: 'single', lifelike: 'off', control: 1, loras: [], drawn: false, drawn_pose: false, ...body });

const idOf = (p: Project, name: string): string => p.assets.find((a) => a.n === name)?.id ?? name;

const withIds = (p: Project, body: Body): Body =>
  body.images ? { ...body, images: body.images.map((i) => (typeof i === 'string' ? i.replace(/^(@one(?:\d[lr])?:)(.*)$/, (_m, k: string, n: string) => k + idOf(p, n)) : i)) } : body;

function factsOf(p: Project, s: SceneFacts): SceneFacts {
  return {
    ...s,
    people: s.people.map(({ id, turnDeg, looks, liftsClothes }) => ({ id: idOf(p, id), turnDeg, looks, liftsClothes, child: false, at: [0, 0, 64, 64], cut: '' })),
    things: s.things.map((q) => ({ ...q, id: idOf(p, q.id) })),
  };
}

const filmOf = ({ film }: OldFilm): FilmFacts => ({ format: film.format, seed: film.seed, megapixels: film.fmp });

describe('frames in a real place', () => {
  const projects = old.place.films.map((f) => migrate(f));
  const cases = old.place.cases.map((c, k) => [k, c] as const);

  it('has every way of painting', () => {
    expect([...new Set(cases.map(([, c]) => frameWay({ facts: c.facts, models: c.models })))].sort()).toEqual(['cast', 'empty']);
    expect(new Set(cases.map(([, c]) => c.facts.people.length)).size).toBe(7);
  });

  it.each(cases)('case %i sends the size and seed the old app sent, and everybody on their own', (_k, c) => {
    const p = projects[c.film]!;
    const f = frameInput(p, c.frame);
    const facts = factsOf(p, c.facts);
    const stage = { facts, models: c.models };
    const send = () => frameRequest(f, filmOf(old.place.films[c.film]!), stage);
    if (frameWay(stage) === 'cast' && !c.models.some((m) => m.id === 'qwen')) return expect(send).toThrow('Qwen Image 2.1');
    const { prompt, images, people, ...rest } = send();
    expect(rest).toMatchObject({ width: c.body.width, height: c.body.height, seed: c.body.seed });
    for (const n of prompt.matchAll(/<image(\d+)>/g)) expect(Number(n[1])).toBeLessThanOrEqual(images.length + (rest.place ? 1 : 0));
    if (frameWay(stage) === 'empty') return expect(rest.place).toBeUndefined();
    expect(rest).toMatchObject({ model: 'qwen', faces: [], place: facts.things.length ? '@cast' : '@stage' });
    expect(rest.spots).toBe(facts.things.length ? '@spots' : undefined);
    expect(people?.map((x) => x.lines) ?? []).toEqual(facts.people.map((q) => `@lines:${q.id}`));
    for (const [k, q] of facts.people.entries()) {
      const { words, look, body } = people![k]!;
      expect(words).toContain(q.turnDeg < 115 ? 'The same face, hair, clothes and shoes' : 'The same hair, clothes and shoes.');
      expect(words.includes('{pose}')).toBe(!!body);
      expect(look).toBeTruthy();
    }
    return undefined;
  });

  it('paints a thing in front of a person after the people', () => {
    const [, c] = cases.find(([, x]) => x.facts.people.length && x.facts.things.length === 1 && x.models.some((m) => m.id === 'qwen'))!;
    const p = projects[c.film]!;
    const facts = factsOf(p, c.facts);
    const input = frameInput(p, c.frame);
    const sent = (more: object) => {
      const stage = { facts: { ...facts, things: facts.things.map((x) => ({ ...x, ...more })) }, models: c.models };
      return { ...frameRequest(input, filmOf(old.place.films[c.film]!), stage), ask: frameAsk(input, stage) };
    };
    expect(sent({})).not.toHaveProperty('front');
    const held = sent({ front: true, held: true });
    expect(held).toMatchObject({ prompt: '', place: '@stage', front: '@front', front_spots: '@frontSpots' });
    expect(held).not.toHaveProperty('spots');
    expect(held.front_words).toMatch(/^Make the .* really be there: .*The person holds the .*Keep everything else/);
    expect(held.ask).toContain(held.front_words);
    expect(sent({ front: true }).front_words).not.toContain('holds');
  });

  it('says what is cut off by the lower edge', () => {
    const [, c] = cases.find(([, x]) => x.facts.people.length === 1 && x.models.some((m) => m.id === 'qwen'))!;
    const p = projects[c.film]!;
    const facts = factsOf(p, c.facts);
    const wordsOf = (cut: PersonFacts['cut']) =>
      frameRequest(frameInput(p, c.frame), filmOf(old.place.films[c.film]!), { facts: { ...facts, people: [{ ...facts.people[0]!, cut }] }, models: c.models }).people![0]!;
    expect(wordsOf('').words).toMatch(/legs and feet.*soft shadow/);
    expect(wordsOf('legs').words).toMatch(/both arms and hands where.*cuts the person off at the legs\.$/);
    expect(wordsOf('legs').words).not.toContain('shadow');
    expect(wordsOf('chest')).not.toHaveProperty('body');
    expect(wordsOf('chest').words).toContain('cuts the body off at the chest');
  });

  it('says nothing that the pictures show', () => {
    for (const [, c] of cases) {
      const p = projects[c.film]!;
      const f = frameInput(p, c.frame);
      const facts = factsOf(p, c.facts);
      const text = frameAsk(f, { facts, models: c.models });
      const own = [...f.assets.map((a) => a.how), ...Object.values(f.art), ...Object.values(f.photo), ...f.likes.map((g) => g.how)].reduce<string>((t, w) => (w ? t.replaceAll(w.trim().replace(/[.\s]*$/, ''), '') : t), text);
      expect(own).not.toMatch(/\d cm\b|\d mm\b|Camera:|on the (left|right)|far (left|right)|in the middle|% from|stands|sits|kneels|facing the|wearing|What happens/);
      expect(text).not.toMatch(/undefined|\s\./);
      if (f.ask) expect(text).not.toContain(f.ask);
    }
  });

  it('says the look on a face with the person it belongs to', () => {
    const [, c] = cases.find(([, x]) => x.facts.people.length === 2)!;
    const p = projects[c.film]!;
    const facts = factsOf(p, c.facts);
    const id = facts.people[0]!.id;
    const moods = { ...p, frames: p.frames.map((x) => (x.id === c.frame ? { ...x, moods: { [id]: 'a worried smile' } } : x)) };
    const text = frameAsk(frameInput(moods, c.frame), { facts, models: c.models });
    expect(text).toContain('clothes and shoes. The look on the face: a worried smile.');
    expect(pictureSignature(moods, c.frame)).not.toBe(pictureSignature(p, c.frame));

    const strong = { ...moods, frames: moods.frames.map((x) => (x.id === c.frame ? { ...x, strong: { [id]: 4 } } : x)) };
    expect(pictureSignature(strong, c.frame)).not.toBe(pictureSignature(moods, c.frame));
    const sent = (film: Project) => frameRequest(frameInput(film, c.frame), filmOf(old.place.films[c.film]!), { facts, models: c.models }).people!.find((x) => x.lines.endsWith(id))!;
    const plain = sent(p);
    expect(plain).not.toHaveProperty('strength');
    expect(sent(moods)).toMatchObject({ without: plain.words, strength: 3 });
    expect(sent(strong)).toMatchObject({ without: plain.words, strength: 4 });
  });

  it('gives the old signature, so that old pictures stay up to date', () => {
    for (const [, c] of cases) {
      const p = projects[c.film]!;
      const who = Object.fromEntries(Object.entries(c.who).map(([n, at]) => [idOf(p, n), at]));
      const placed = { ...p, frames: p.frames.map((f) => (f.id === c.frame ? { ...f, stage: { ...(f.stage as object), who } } : f)) };
      expect(pictureSignature(placed, c.frame)).toBe(c.sig);
    }
  });

  it('offers only Qwen for people in a place', () => {
    for (const [, c] of cases) {
      const { posed, inPlace, figures } = c.offered;
      const offered = frameModels(c.models, { inPlace, figures }).filter((m) => !m.off).map((m) => m.id);
      const only = inPlace && figures && c.models.some((x) => x.id === 'qwen');
      expect(offered).toEqual(only ? ['qwen'] : (posed ?? c.models.map((m) => m.id)));
    }
  });

  it('finishes the empty place from a moved camera', () => {
    for (const c of old.plates) {
      const { width, height, seed } = c.body as PictureRequest;
      expect(emptyPlaceRequest('@view', c.place, [width, height], seed)).toEqual({ ...sent(c.body), spots: '@holes' });
    }
  });
});

describe('frames over a blocked room', () => {
  const projects = old.blocked.films.map((f) => migrate(f));

  it.each(old.blocked.cases.map((c, k) => [k, c] as const))('case %i is painted over its blocks, with the pictures the old app sent', (_k, c) => {
    const p = projects[c.film]!;
    const f = frameInput(p, c.frame);
    const q = framePicture(f);
    expect(q.text).not.toMatch(/Camera: \d|undefined/);
    const request = frameRequest(f, filmOf(old.blocked.films[c.film]!));
    expect(request.images[0]).toBe('@view');
    if (!p.frames.find((x) => x.id === c.frame)!.free) expect(request).toEqual(sent(withIds(p, { ...c.body, prompt: q.text })));
    expect(pictureSignature(p, c.frame)).toBe(c.sig);
  });
});

const ALL: ModelInfo[] = [{ id: 'qwen' }, { id: 'klein' }, { id: 'pimage' }];

function assetFilm(o: OldFilm) {
  const { film, assets } = o;
  return { format: film.format, model: film.pm, placeMegapixels: film.mp, world: film.art?.world, style: film.art?.style, hasStyleAsset: assets.some((a) => a.t === 'Style'), models: ALL };
}

describe('new assets, views and face sheets', () => {
  const projects = old.assets.films.map((f) => migrate(f));

  it.each(old.assets.cases.map((c, k) => [k, c] as const))('case %i sends what the old app sent', (_k, c) => {
    const p = projects[c.film]!;
    const { view, seed, ...rest } = c.c;
    const form: MakeInput = { ...rest, cm: Number(c.c.cm) || 0, w: Number(c.c.w) || 0, kg: Number(c.c.kg) || 0, ...(view && { view: viewOf(p, idOf(p, view)) }) };
    const { style } = assetFilm(old.assets.films[c.film]!);
    const { first, request } = assetRequest(form, assetFilm(old.assets.films[c.film]!), { seed, ...c.extra });
    const repainted = c.extra.moved && !c.extra.moved.more && style; // since then a place from another camera is painted again in the style of the film
    const got = [...(first ? [first] : []), ...(first === request || repainted ? [] : [request])];
    const wide = rest.t === 'Background' && { width: got[0]!.width, height: got[0]!.height };
    if (wide) expect(wide.width / wide.height).toBeCloseTo(1.75, 1);
    expect(got).toEqual(c.bodies.map((b) => sent(withIds(p, { ...b, ...(b.prompt && { prompt: sinceThen(b.prompt, rest.t, style) }), ...wide, ...('view' in b && { spots: '@holes' }) }))));
  });

  it('asks for words when the old app did', () => {
    for (const c of old.assets.cases.filter((x) => x.extra.moved)) {
      const asset = projects[c.film]!.assets.find((a) => a.n === c.asset)!;
      const view = c.c.view ? viewOf(projects[c.film]!, asset.id) : undefined;
      const stored = view && { look: view.look, wear: view.wear, say: asset.states[0]!.views[0]?.say };
      expect(asksMore({ ...c.c, view }, c.extra.moved!.made, stored)).toBe(c.extra.moved!.more);
    }
  });
});

describe('a new view of a scenario', () => {
  const view = { id: 'v2', t: 'Background', main: 'hall.png', look: '', wear: '', one: false } as unknown as MakeInput['view'];
  const form = { t: 'Background', n: 'Hall', look: '', wear: '', say: 'a bunk bed and a locker', pics: [{ i: 'hall.png', use: '' }], view } as unknown as MakeInput;
  const film = { format: '16:9' } as Parameters<typeof assetRequest>[1];

  it('is painted from its camera first, then the text is added to it', () => {
    const { first, request } = assetRequest(form, film, { seed: 1, moved: { place: 'a hall', more: true, made: false } });
    expect(first!.view).toBe('@view');
    expect(request.images).toEqual(['@plate']);
    expect(request.prompt).toContain('in exactly the number that is said, and nothing of it is there again: a bunk bed and a locker.');
    const night = assetRequest({ ...form, view: { ...view!, wear: 'Night, rain, warm lamp' } }, film, { seed: 1, moved: { place: 'a hall', more: true, made: false } });
    expect(night.request.prompt).toContain('Seen through a window it is: Night, rain. Nobody');
  });

  it('is painted at once in a closed room, from its depth, its blocks and the good pictures of it', () => {
    const room = { depth: 'depth.png', draft: 'blocks.png', images: ['side.png'] };
    const ask = (say: string, seen = room) => {
      const { first, request } = assetRequest({ ...form, say, view: { ...view!, look: 'Stone hall', wear: 'Night, rain, warm lamp' } }, { ...film, style: 'Ink' }, { seed: 1, moved: { place: 'hall.png', room: seen, more: !!say, made: true } });
      expect(first).toBeUndefined();
      return request;
    };
    const added = ask('a bunk bed');
    expect(added).toMatchObject({ depth: 'depth.png', images: ['blocks.png', 'side.png'] });
    expect(added.prompt).toContain('a bunk bed.');
    expect(added.prompt).toContain('The art style is that of <image2>: Ink.');
    expect(added.late_words).toContain('The art style is that of <image1>: Ink.');
    expect(added.first_words).toContain('The art style: Ink.');
    expect(added.first_words).not.toContain('<image2>');
    expect(added.prompt).toContain('What its walls, floor and ceiling are made of: {made} ');
    expect(added.prompt).not.toMatch(/window|door|draft/);
    expect(added.late_words).toContain('<image1> shows the same room from another camera: each thing looks');
    expect(added.late_words).toContain('a bunk bed.');
    expect(added.late_words).not.toMatch(/<image2>|pixel|window|door/);
    const sheets = ask('', { ...room, props: [{ i: 'shelf.png', n: 'shelf', at: 0.8, large: 0.1 }] } as typeof room);
    expect(sheets.images).toEqual(['blocks.png', 'side.png', 'shelf.png']);
    expect(sheets.late_words).toContain('<image2> is a sheet that shows the shelf on the right from all its sides');
    expect(sheets.prompt + sheets.first_words).not.toMatch(/sheet|<image3>/);
    const lit = ask('', { ...room, windows: true, small: [{ n: 'radio', look: 'red, with an antenna', at: 0.5 }] } as typeof room);
    for (const words of [lit.prompt, lit.first_words, lit.late_words]) expect(words).toContain('There is a window in the wall. Through it the outside is seen, clear and in full colour: {outside} Also there, small and whole: the radio in the middle (red, with an antenna). Nothing is added.');
    expect(lit.images).toEqual(['blocks.png', 'side.png']);
    expect(ask('a window').prompt).toContain('Seen through a window it is: Night, rain.');
    const alone = ask('', { ...room, images: [], photo: 'hall.png' } as typeof room);
    expect(alone).toMatchObject({ images: ['blocks.png'], room: 'hall.png' });
    expect(alone.prompt).toContain('Nothing is added. What its walls, floor and ceiling are made of: {made} ');
    expect(alone.prompt).toContain('The art style: Ink.');
  });

  it('is only what the camera sees when there is no text', () => {
    const { first, request } = assetRequest({ ...form, say: '' }, film, { seed: 1, moved: { place: 'a hall', more: false, made: false } });
    expect(first).toBeUndefined();
    expect(request.view).toBe('@view');
  });

  it('is painted again in the visual style of the film, also without a text', () => {
    const { first, request } = assetRequest({ ...form, say: '' }, { ...film, style: 'Oil painting' }, { seed: 1, moved: { place: 'a hall', more: false, made: false } });
    expect(first!.view).toBe('@view');
    expect(request.prompt).toMatch(/^Oil painting\. Repaint <image1> in this art style/);
  });
});

describe('make all views again', () => {
  it.each(old.remakes.cases.map((c, k) => [k, c] as const))('case %i sends what the old app sent', (_k, c) => {
    const film = old.remakes.films[c.film]!;
    const p = migrate(film);
    const asset = p.assets.find((a) => a.n === c.asset)!;
    const { main, views } = remakeForms(p, asset.id);
    const all = asset.states[0]!.views;
    const seedOfView = (id: string | undefined) => (all.find((v) => v.id === id) ?? all[0]!).made?.seed ?? 5;
    const got = [{ id: undefined, form: main }, ...views].map((v) => assetRequest(v.form, assetFilm(film), { seed: seedOfView(v.id) }).request);
    expect(got).toEqual(c.bodies.map((b) => sent(withIds(p, { ...b, prompt: sinceThen(b.prompt ?? '', asset.t, assetFilm(film).style) }))));
  });
});
