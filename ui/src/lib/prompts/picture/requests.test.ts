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
    people: s.people.map((q) => ({ ...q, id: idOf(p, q.id) })),
    things: s.things.map((q) => ({ ...q, id: idOf(p, q.id), ...(q.heldBy && { heldBy: idOf(p, q.heldBy) }) })),
    ...(s.around && { around: Object.fromEntries(Object.entries(s.around).map(([n, words]) => [idOf(p, n), words])) }),
  };
}

const filmOf = ({ film }: OldFilm): FilmFacts => ({ format: film.format, seed: film.seed, megapixels: film.fmp });

describe('frames in a real place', () => {
  const projects = old.place.films.map((f) => migrate(f));
  const cases = old.place.cases.map((c, k) => [k, c] as const);

  it('has every way of painting', () => {
    const ways = new Set(cases.map(([, c]) => frameWay(frameInput(projects[c.film]!, c.frame), { facts: c.facts, models: c.models })));
    expect([...ways].sort()).toEqual(['empty', 'h3', 'qwen', 'reference']);
    expect(new Set(cases.map(([, c]) => c.facts.people.length)).size).toBe(7);
  });

  it.each(cases)('case %i sends what the old app sent', (_k, c) => {
    const p = projects[c.film]!;
    const f = frameInput(p, c.frame);
    const stage = { facts: factsOf(p, c.facts), models: c.models };
    const shown = c.text + (c.names.length ? '\n\n' + c.names.map((n, i) => `<image${i + 1}>  ${n}`).join('\n') : '');
    expect(frameAsk(f, stage)).toBe(shown);
    expect(frameRequest(f, filmOf(old.place.films[c.film]!), stage)).toEqual(sent(withIds(p, c.body)));
  });

  it('asks for the people and the place also without a description', () => {
    for (const [, c] of cases) {
      const f = { ...frameInput(projects[c.film]!, c.frame), ask: '' };
      const text = frameAsk(f, { facts: factsOf(projects[c.film]!, c.facts), models: c.models });
      for (const person of c.facts.people) expect(text).toContain(person.id);
      expect(text).toMatch(/place/);
      expect(text).not.toMatch(/undefined|What happens:|\s\./);
    }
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
      expect(offered.filter((m) => !m.off).map((m) => m.id)).toEqual(posed ?? c.models.map((m) => m.id));
      expect(h3Fits(characters)).toBe(h3);
    }
  });

  it('keeps the clothes with the person when they are said in words', () => {
    let checked = 0;
    for (const [, c] of cases) {
      const p = projects[c.film]!;
      const f = frameInput(p, c.frame, 'words');
      const stage = { facts: factsOf(p, c.facts), models: c.models };
      const sentences = frameAsk(f, stage).split(/\n|(?<=[.:])\s+/);
      for (const person of stage.facts.people) {
        const a = f.assets.find((x) => x.id === person.id);
        if (!a?.wear) continue;
        const own = sentences.find((s) => s.includes(a.n) && /<image\d+>/.test(s) && s.includes('wearing '));
        expect(own, `${a.n} in ${frameWay(f, stage)}`).toContain(`wearing ${a.wear.replace(/\.$/, '')}`);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(50);
  });

  it('finishes the empty place from a moved camera', () => {
    for (const c of old.plates) {
      const { width, height, seed } = c.body as PictureRequest;
      expect(emptyPlaceRequest('@view', c.place, [width, height], seed)).toEqual(sent(c.body));
    }
  });
});

describe('frames over a blocked room', () => {
  const projects = old.blocked.films.map((f) => migrate(f));

  it.each(old.blocked.cases.map((c, k) => [k, c] as const))('case %i sends what the old app sent', (_k, c) => {
    const p = projects[c.film]!;
    const f = frameInput(p, c.frame);
    const q = framePicture(f);
    expect(q.text).toBe(c.text);
    expect(q.images.map((x) => x.n)).toEqual(c.names);
    expect(frameRequest(f, filmOf(old.blocked.films[c.film]!))).toEqual(sent(withIds(p, { ...c.body, prompt: c.text })));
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
    expect(got).toEqual(c.bodies.map((b) => sent(withIds(p, b))));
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
