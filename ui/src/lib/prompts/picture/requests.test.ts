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
  h3Fits,
  pictureSignature,
  remakeForms,
  viewOf,
  type FilmFacts,
  type MakeInput,
  type ModelInfo,
  type PictureRequest,
  type SceneFacts,
  type AssetShot,
} from '.';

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
  offered: { posed: string[] | null; h3: boolean; inPlace: boolean; characters: number; figures: boolean };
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
    people: s.people.map((q) => ({ ...q, id: idOf(p, q.id), child: false, face: q.turnDeg < 115 })),
    things: s.things.map((q) => ({ ...q, id: idOf(p, q.id) })),
  };
}

const filmOf = ({ film }: OldFilm): FilmFacts => ({ format: film.format, seed: film.seed, megapixels: film.fmp });

describe('frames in a real place', () => {
  const projects = old.place.films.map((f) => migrate(f));
  const cases = old.place.cases.map((c, k) => [k, c] as const);

  it('has every way of painting', () => {
    const ways = new Set(cases.map(([, c]) => frameWay(frameInput(projects[c.film]!, c.frame), { facts: c.facts, models: c.models })));
    expect([...ways].sort()).toEqual(['edit', 'empty', 'h3']);
    expect(new Set(cases.map(([, c]) => c.facts.people.length)).size).toBe(7);
  });

  it.each(cases)('case %i sends the size, seed and place the old app sent, and the picture with everybody in it', (_k, c) => {
    const p = projects[c.film]!;
    const f = frameInput(p, c.frame);
    const facts = factsOf(p, c.facts);
    const stage = { facts, models: c.models };
    const { prompt, images, ...rest } = frameRequest(f, filmOf(old.place.films[c.film]!), stage);
    const { prompt: _prompt, images: _images, ...was } = sent(withIds(p, c.body)) as PictureRequest;
    const way = frameWay(f, stage);
    const { place: _place, poses: _poses, spots: _spots, ...edit } = was as typeof was & { spots?: string };
    const qwen = c.models.some((m) => m.id === 'qwen');
    expect(rest).toEqual(way === 'edit' ? { ...edit, faces: [], ...(qwen ? { model: 'qwen', drawn_pose: false, place: '@cast', spots: '@spots' } : { model: f.model, drawn_pose: true }) } : was);
    expect(images.indexOf('@cast')).toBe(way === 'h3' ? facts.people.length : way === 'edit' && !qwen ? 0 : -1);
    for (const n of prompt.matchAll(/<image(\d+)>/g)) expect(Number(n[1])).toBeLessThanOrEqual(images.length + (rest.place ? 1 : 0));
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
    expect(text).toMatch(/a worried smile\./);
    expect(pictureSignature(moods, c.frame)).not.toBe(pictureSignature(p, c.frame));
  });

  it('gives the old signature, so that old pictures stay up to date', () => {
    for (const [, c] of cases) {
      const p = projects[c.film]!;
      const who = Object.fromEntries(Object.entries(c.who).map(([n, at]) => [idOf(p, n), at]));
      const placed = { ...p, frames: p.frames.map((f) => (f.id === c.frame ? { ...f, stage: { ...(f.stage as object), who } } : f)) };
      expect(pictureSignature(placed, c.frame)).toBe(c.sig);
    }
  });

  it('offers the models the old app offered', () => {
    for (const [, c] of cases) {
      const { posed, h3, inPlace, characters, figures } = c.offered;
      const offered = frameModels(c.models, { inPlace, characters, figures });
      expect(offered.filter((m) => !m.off).map((m) => m.id)).toEqual(posed ?? c.models.filter((m) => !inPlace || !figures || !c.models.some((x) => x.id === 'qwen') || m.id === 'qwen' || (m.posed && h3)).map((m) => m.id));
      expect(h3Fits(characters)).toBe(h3);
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
    const { first, request } = assetRequest(form, assetFilm(old.assets.films[c.film]!), { seed, ...c.extra });
    const got = [...(first ? [first] : []), ...(first === request ? [] : [request])];
    const wide = rest.t === 'Background' && { width: got[0]!.width, height: got[0]!.height };
    if (wide) expect(wide.width / wide.height).toBeCloseTo(1.75, 1);
    expect(got).toEqual(c.bodies.map((b) => sent(withIds(p, { ...b, ...wide, ...('view' in b && { spots: '@holes' }) }))));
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

describe('make all views again', () => {
  it.each(old.remakes.cases.map((c, k) => [k, c] as const))('case %i sends what the old app sent', (_k, c) => {
    const film = old.remakes.films[c.film]!;
    const p = migrate(film);
    const asset = p.assets.find((a) => a.n === c.asset)!;
    const { main, views } = remakeForms(p, asset.id);
    const all = asset.states[0]!.views;
    const seedOfView = (id: string | undefined) => (all.find((v) => v.id === id) ?? all[0]!).made?.seed ?? 5;
    const got = [{ id: undefined, form: main }, ...views].map((v) => assetRequest(v.form, assetFilm(film), { seed: seedOfView(v.id) }).request);
    expect(got).toEqual(c.bodies.map((b) => sent(withIds(p, b))));
  });
});
