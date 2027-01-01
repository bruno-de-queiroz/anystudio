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
  type FrameInput,
  type MakeInput,
  type ModelInfo,
  type PictureRequest,
  type PersonFacts,
  type SceneFacts,
  type AssetShot,
} from '.';
import type { RoomSeen } from './types';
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
    people: s.people.map(({ id, turnDeg, looks, liftsClothes }) => ({ id: idOf(p, id), turnDeg, looks, liftsClothes, child: false, at: [0, 0, 64, 64], cut: '', pose: 'The person stands.' })),
    things: s.things.map((q) => ({ ...q, id: idOf(p, q.id) })),
  };
}

const filmOf = ({ film }: OldFilm): FilmFacts => ({ format: film.format, seed: film.seed, megapixels: film.fmp });

describe('frames in a real place', () => {
  const projects = old.place.films.map((f) => migrate(f));
  const cases = old.place.cases.map((c, k) => [k, c] as const);

  it('has every way of painting', () => {
    expect([...new Set(cases.map(([, c]) => frameWay({ model: 'qwen' }, { facts: c.facts, models: c.models })))].sort()).toEqual(['cast', 'empty']);
    expect(new Set(cases.map(([, c]) => c.facts.people.length)).size).toBe(7);
  });

  it.each(cases)('case %i sends the size and seed the old app sent, and everybody on their own', (_k, c) => {
    const p = projects[c.film]!;
    const f = frameInput(p, c.frame);
    const facts = factsOf(p, c.facts);
    const stage = { facts, models: c.models };
    const send = () => frameRequest(f, filmOf(old.place.films[c.film]!), stage);
    if (frameWay(f, stage) === 'cast' && !c.models.some((m) => m.id === 'qwen')) return expect(send).toThrow('Qwen Image 2.1');
    const { prompt, images, people, ...rest } = send();
    expect(rest).toMatchObject({ width: c.body.width, height: c.body.height, seed: c.body.seed });
    for (const n of prompt.matchAll(/<image(\d+)>/g)) expect(Number(n[1])).toBeLessThanOrEqual(images.length + (rest.place ? 1 : 0));
    if (frameWay(f, stage) === 'empty') {
      if (!prompt) expect({ images, place: rest.place }).toEqual({ images: [], place: '@stage' });
      expect(rest.place).toBe(prompt && f.model !== 'qwen' ? undefined : '@stage');
      return expect(frameAsk(f, stage)).toContain(prompt || 'The place from this camera');
    }
    expect(rest).toMatchObject({ model: 'qwen', faces: [], place: facts.things.length ? '@cast' : '@stage' });
    expect(rest.spots).toBe(facts.things.length && !prompt.includes('Nobody is added') ? '@spots' : undefined);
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
    const held = sent({ front: true, held: { by: facts.people[0]!.id, hand: 'hands' } });
    expect(held.prompt).not.toContain('really be there');
    expect(held).toMatchObject({ place: '@stage', front: '@front', front_spots: '@frontSpots' });
    expect(held).not.toHaveProperty('spots');
    expect(held.front_words).toMatch(/^Make the .* really be there: .*The person holds the .*Keep everything else/);
    expect(held.ask).toContain(held.front_words);
    expect(sent({ front: true }).front_words).not.toContain('holds');
  });

  describe('what is said of a frame', () => {
    const [, c] = cases.find(([, x]) => x.facts.people.length === 1 && !x.facts.things.length && x.models.some((m) => m.id === 'qwen'))!;
    const p = projects[c.film]!;
    const facts = factsOf(p, c.facts);
    const place = p.assets.find((a) => a.t === 'Background')!;
    const bare: FrameInput = { ...frameInput(p, c.frame), art: {}, photo: {}, likes: [], standing: [], assets: frameInput(p, c.frame).assets.filter((a) => ['Character', 'Background'].includes(a.t)).map((a) => ({ ...a, how: '' })), model: 'qwen' };
    const send = (more: Partial<typeof bare>, people = facts.people, things: SceneFacts['things'] = []) =>
      frameRequest({ ...bare, ...more }, filmOf(old.place.films[c.film]!), { facts: { ...facts, people, things }, models: c.models });
    const like = { id: 9, number: 5, img: 'frames/five.png', how: 'the frames on the wall' };

    it('leaves the place as it is when nothing is said', () => {
      expect(send({})).toMatchObject({ prompt: '', images: [], place: '@stage' });
    });

    it.each([['with people', facts.people], ['without people', []]])('reaches the place %s', (_n, people) => {
      expect(send({ photo: { light: 'Moonlight' } }, people)).toMatchObject({ prompt: expect.stringContaining('Relight <image1>: Moonlight.'), images: [], place: '@stage' });
      const { prompt, images } = send({ likes: [like], art: { palette: 'Warm greys', dressing: 'Plates', feature: 'A letter' } }, people);
      expect(images).toEqual(['frames/five.png']);
      for (const said of ['<image2> is another frame', 'the frames on the wall', 'Warm greys.', 'Plates.', 'A letter.']) expect(prompt).toContain(said);
    });

    it('shows the place of another frame without its people', () => {
      const { prompt, images } = send({ likes: [{ ...like, place: 'camera/room-5.png', light: 'Moonlight' }] });
      expect(images).toEqual(['camera/room-5.png']);
      expect(prompt).toMatch(/<image2> is the same place .*The light there: Moonlight\. .*note says otherwise: the frames on the wall\./);
      const other: Project['frames'][number] = { ...p.frames.find((x) => x.id === c.frame)!, id: 99, img: 'five.png' };
      const film = (stage: object, links = other.links): Project => ({ ...p, frames: [...p.frames.map((x) => (x.id === c.frame ? { ...x, like: [99] } : x)), { ...other, links, stage: { ...(other.stage as object), ...stage } }] });
      const placeOf = (q: Project) => frameInput(q, c.frame).likes[0]!.place;
      expect(placeOf(film({ plate: { i: 'camera/room-5.png' } }))).toBe('camera/room-5.png');
      expect(placeOf(film({ plate: undefined }))).toBe(place.states[0]!.views[0]!.i);
      expect(placeOf(film({}, other.links.filter((l) => l.a === place.id)))).toBeUndefined();
    });

    it('takes the notes on the place and on what stands in it', () => {
      const assets = bare.assets.map((a) => (a.t === 'Background' ? { ...a, how: 'the door is open' } : a));
      const { prompt } = send({ assets, standing: [{ id: 'chair', n: 'chair', how: 'on its side' }, { id: 'rug', n: 'rug', how: '' }] });
      expect(prompt).toContain('The place: the door is open. The chair: on its side.');
      expect(prompt).not.toContain('rug');
    });

    it('lets a light change more than the things that are painted in', () => {
      const a = { ...bare.assets[0]!, id: 'cup', t: 'Prop', n: 'cup', i: 'cup.png' };
      const cup = { id: 'cup', tiny: false };
      const assets = [...bare.assets, a];
      expect(send({ assets }, facts.people, [cup])).toMatchObject({ place: '@cast', spots: '@spots' });
      expect(send({ assets, photo: { light: 'Moonlight' } }, facts.people, [cup])).not.toHaveProperty('spots');
    });

    it('says the wardrobe with each person', () => {
      const { prompt, people } = send({ art: { wardrobe: 'Wet coats' } });
      expect(prompt).toBe('');
      expect(people![0]!.words).toContain('Wet coats.');
    });

    it('knows that a note on a prop of the scenario makes the picture old', () => {
      const chair = { ...place, id: 'chair', t: 'Prop' as const, n: 'chair', how: undefined };
      const film = (how?: Record<string, string>): Project => ({
        ...p,
        assets: [...p.assets, chair],
        frames: p.frames.map((x) => (x.id === c.frame ? { ...x, how, stage: { ...(x.stage as object), who: { chair: { x: 0, z: 0, pin: 1 } } } } : x)),
      });
      const noted = film({ chair: 'on its side' });
      expect(frameInput(noted, c.frame).standing).toEqual([{ id: 'chair', n: 'chair', how: 'on its side' }]);
      expect(pictureSignature(noted, c.frame)).not.toBe(pictureSignature(film(), c.frame));
    });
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
      const offered = frameModels(c.models, { inPlace, figures, around: false }).filter((m) => !m.off).map((m) => m.id);
      const only = inPlace && figures && c.models.some((x) => x.id === 'qwen');
      expect(offered).toEqual(only ? ['qwen'] : (posed ?? c.models.map((m) => m.id)));
    }
  });

  it('offers MiniMax H3 Image too where a panorama shows the place', () => {
    const on = (around: boolean) => frameModels([{ id: 'qwen' }, { id: 'klein' }, { id: 'h3image' }], { inPlace: true, figures: true, around }).filter((m) => !m.off).map((m) => m.id);
    expect(on(true)).toEqual(['qwen', 'h3image']);
    expect(on(false)).toEqual(['qwen']);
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

  it('is painted at once in a closed room, from its depth, the good pictures of it and what its sides are made of', () => {
    const room = { depth: 'depth.png', look: 'there.png', wall: 'wall.png', floor: 'floor.png', images: ['side.png'] };
    const ask = (say: string, more: Partial<RoomSeen> = {}) => {
      const seen: RoomSeen = { ...room, ...more };
      const { first, request } = assetRequest({ ...form, say, view: { ...view!, look: 'Stone hall', wear: 'Night, rain, warm lamp' } }, { ...film, style: 'Ink' }, { seed: 1, moved: { place: 'hall.png', room: seen, more: !!say, made: true } });
      expect(first).toBeUndefined();
      return request as { prompt: string; late_words: string; images: string[] };
    };
    const added = ask('a bunk bed');
    expect(added).toMatchObject({ depth: 'depth.png', room: 'there.png', images: ['side.png', 'wall.png', 'floor.png'] });
    for (const words of [added.prompt, added.late_words]) {
      expect(words).toContain('a bunk bed.');
      expect(words).toContain('The picture shows: {inside} ');
      expect(words).toContain('The art style: Ink.');
      expect(words).not.toMatch(/window|door|draft|there\.png/);
    }
    expect(added.prompt).not.toContain('<image');
    expect(added.late_words).toContain('<image1> shows the same room from another camera: each thing looks');
    expect(added.late_words).toContain('<image2> shows what its walls are made of');
    expect(added.late_words).toContain('<image3> shows what its floor is made of');
    const up = ask('', { floor: undefined });
    expect(up.images).toEqual(['side.png', 'wall.png']);
    expect(up.late_words).not.toContain('floor');
    const sheets = ask('', { props: [{ i: 'shelf.png', n: 'shelf', look: 'tall, of oak', at: 0.8 }] });
    expect(sheets.images).toEqual(['side.png', 'wall.png', 'floor.png', 'shelf.png']);
    expect(sheets.late_words).toContain('<image4> is a sheet that shows the shelf on the right from all its sides');
    expect(sheets.prompt).toContain('In it are the shelf on the right (tall, of oak).');
    const cut = ask('', { props: [{ i: 'rug.png', n: 'rug', at: 0.5, cut: 'lower' }], small: [{ n: 'stool', at: 0.9, cut: 'right' }] });
    expect(cut.prompt).toContain('In it are the rug at the lower edge of the picture, which cuts it off. Also there: the stool at the right edge of the picture, which cuts it off.');
    expect(cut.late_words).toContain('there it is once, exactly this one');
    expect(ask('', { windows: ['left'] }).prompt).toContain('There is a wide window in the wall, which goes on beyond the left edge of the picture. Through it');
    const lit = ask('', { windows: [], small: [{ n: 'radio', look: 'red, with an antenna', at: 0.5 }] });
    for (const words of [lit.prompt, lit.late_words]) expect(words).toContain('There is a window in the wall. Through it the outside is seen, clear and in full colour: {outside} Also there, small and whole: the radio in the middle (red, with an antenna). Nothing else is in it.');
    expect(ask('a window').prompt).toContain('Seen through a window it is: Night, rain.');
  });

  it('turns the camera around in a round place when no picture shows that side', () => {
    const behind = assetRequest({ ...form, say: '' }, film, { seed: 1, moved: { place: 'pier.png', more: false, made: true, room: { depth: 'depth.png', look: 'there.png', round: true, images: [], photo: 'pier.png' } } }).request as { prompt: string; late_words: string; images: string[] };
    expect(behind.images).toEqual(['pier.png']);
    expect(behind.late_words).toContain('Turn the camera all the way around');
    expect(behind.prompt).toContain('The picture shows: {there}');
    expect(behind.prompt).not.toContain('Turn the camera');
    const told = assetRequest({ ...form, say: 'a {small} village' }, film, { seed: 1, moved: { place: 'pier.png', more: false, made: true, room: { depth: 'depth.png', look: 'there.png', round: true, images: [], photo: 'pier.png', horizon: 0.438 } } }).request as { prompt: string; late_words: string };
    for (const words of [told.prompt, told.late_words]) {
      expect(words).toContain('The horizon is a straight level line at 44 % of the height');
      expect(words).toContain('{far: a small village} Above it is the sky: {sky}.');
      expect(words).not.toMatch(/\{there\}|Only this is new|Nothing else is in it/);
    }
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
