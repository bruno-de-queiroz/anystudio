/* The request of a new character, prop, place or view: which text, which pictures, which size. */
import { dot, tallOf } from '../shared';
import { makeAsk, viewAsk } from './asset';
import { isDrawn, lively } from './lifelike';
import { MODELS, type ModelInfo } from './models';
import { planAsk, type FurnitureFacts } from './plan-ask';
import { emptyPlaceRequest, pictureRequest, type FilmFacts } from './request';
import { sizeAt } from './size';
import { megapixels } from '../../../model/sizes';
import { formatSize } from '../../../model/formats';
import { studioAsk, turnOf, type StudioFacts } from './studio';
import type { MakeInput, MakePicture, Model, PictureRequest } from './types';

/** The film's settings an asset's picture reads. */
export interface AssetFilm extends Pick<FilmFacts, 'format'> {
  model?: string;
  /** The film's megapixels for places. */
  placeMegapixels?: number;
  world?: string;
  style?: string;
  hasStyleAsset?: boolean;
  /** The models of this computer. Without the list all three are taken to be there. */
  models?: ModelInfo[];
}

/** The camera of a place was moved: the place is painted from there first. */
export interface MovedCamera {
  /** The picture of the place that is looked at. */
  place: string;
  /** The words ask for more than another camera (see asksMore). */
  more: boolean;
  /** A picture was already made from the form. */
  made: boolean;
}

export interface Shot {
  seed: number;
  studio?: StudioFacts;
  moved?: MovedCamera;
  furniture?: FurnitureFacts[];
}

/** `first` is made before `request`, and takes the place of '@plate' in it. */
export interface AssetRequests {
  first?: PictureRequest;
  request: PictureRequest;
}

/** The model an asset is made with: its own choice, else the kind's default, else the film's (as the app did). */
export function assetModel(c: MakeInput, film: Pick<AssetFilm, 'model' | 'models'>): Model {
  const have = film.models?.length ? film.models.map((m) => m.id) : MODELS;
  const kind: Partial<Record<MakeInput['t'], string>> = { Character: 'qwen', Prop: 'pimage' };
  const picked = [c.pm, kind[c.t], film.model].find((m) => m && have.includes(m as Model));
  return (picked as Model | undefined) ?? have[0]!;
}

/** The megapixels of an asset's picture, as the form chose them, else the default of its kind. */
export function assetMegapixels(c: MakeInput, model: Model, film: AssetFilm): number {
  const byKind =
    (model === 'pimage' && c.t === 'Prop') || !!c.multi || (c.t === 'Character' && !c.view)
      ? 2
      : (c.t === 'Background' && Number(film.placeMegapixels)) || 1;
  return Math.min(Number(c.mp) || byKind, megapixels(model).at(-1)!);
}

/** The size of an asset's picture: a fixed sheet, or the film's format for a place. */
export function assetSize(c: MakeInput, model: Model, film: AssetFilm): [number, number] {
  const base: [number, number] = c.t === 'Background' ? formatSize(film.format) : [1344, 768];
  return sizeAt(base, assetMegapixels(c, model, film));
}

/** Whether a picture from a moved camera also needs the words. `stored` is what an edited asset or view has now. */
export function asksMore(c: MakeInput, pictureMade: boolean, stored?: { look: string; wear: string; say?: string }): boolean {
  const t = (x: string | undefined) => (x || '').trim();
  if (stored) return t(c.look) !== t(stored.look) || t(c.wear) !== t(stored.wear) || (!c.view && t(c.say) !== t(stored.say));
  return !!(t(c.look) || t(c.wear) || (!pictureMade && c.pics.length > 1));
}

/** The person stands and faces the camera: what a single new character gets without a studio. */
function standing(c: MakeInput): StudioFacts {
  return { turnDeg: 0, looks: 'right', heightM: Number(c.cm) > 0 ? Number(c.cm) / 100 : tallOf({ t: c.t, look: c.look, wear: c.wear }), sits: false, rows: 1 };
}

/** The studio that poses the figure: always for a single new character. */
function studioFor(c: MakeInput, studio: StudioFacts | undefined): StudioFacts | undefined {
  if (c.t !== 'Character') return undefined;
  return studio ?? (!c.view && !turnOf(c) ? standing(c) : undefined);
}

interface Body {
  ask: string;
  images: string[];
  /** The order of the pictures changed: the pose stands first. */
  poseFirst?: boolean;
  posed?: boolean;
}

const lookAt = (p: MakePicture) => (p.as === 'look' ? '@paint:' + p.i : p.i);

/** Qwen copies the pose of its first picture, so for a single person that is the skeleton. */
function posedBody(c: MakeInput, pictures: MakePicture[], studio: StudioFacts, model: Model): Body {
  const v = c.view;
  /* one person, seen once: a sheet with several views would be painted several times */
  const single = !!v && !turnOf(c) && v.t === 'Character' && !v.one;
  const images = pictures.map((p) => (single && p.i === v.main ? `@one0r:${v.id}` : p.i));
  const poseFirst = !turnOf(c) && model === 'qwen';
  return { ask: studioAsk(c, pictures, studio), images: poseFirst ? ['@pose', ...images] : [...images, '@pose'], poseFirst, posed: true };
}

function bodyOf(c: MakeInput, pictures: MakePicture[], shot: Shot, model: Model, film: AssetFilm): Body {
  const studio = studioFor(c, shot.studio);
  if (c.t === 'Background' && !shot.moved && c.pics.some((p) => p.as === 'plan')) {
    const others = c.pics.filter((p) => p.as !== 'plan');
    const words = others.length ? '' : ' ' + [dot(film.world), dot(film.style)].join(' ');
    return { ask: planAsk(c, others, shot.furniture ?? []) + words, images: ['@plan', ...others.map(lookAt)] };
  }
  if (studio) return posedBody(c, pictures, studio, model);
  /* a view from a moved camera is the picture of that camera, edited as a new background would be */
  const ask = c.view && !shot.moved ? viewAsk(c) : makeAsk({ ...c, pics: pictures, ...(c.view && { view: undefined, t: 'Background' as const }) });
  return { ask, images: pictures.map((p) => (c.t === 'Background' ? lookAt(p) : p.i)) };
}

/** The film's art style, for a picture that has no reference to take it from. */
function artOf(c: MakeInput, pictures: number, film: AssetFilm): string {
  if (pictures) return c.t === 'Background' ? '' : 'Keep the art style of <image1>.';
  return [c.t === 'Character' ? '' : dot(film.world), dot(film.style)].filter(Boolean).join(' ');
}

/** The whole prompt: the ask, what the form adds, the art style and Lifelike. */
function promptOf(c: MakeInput, body: Body, pictures: number, film: AssetFilm, words: string): string {
  const prompt = [
    body.ask,
    !c.view && c.say?.trim() ? `The picture also shows: ${dot(c.say.trim())}` : '',
    c.remake && body.images.length ? 'Where the description and the pictures differ, the description counts.' : '',
    artOf(c, pictures, film),
    words,
  ]
    .join(' ')
    .replace(/ {2,}/g, ' ');
  if (!body.poseFirst) return prompt.trim();
  /* the pose moved to the front: the numbers of the others go up by one */
  return prompt.replace(/<image(\d+)>/g, (_m, n: string) => `<image${Number(n) >= body.images.length ? 1 : Number(n) + 1}>`).trim();
}

/** The request of a new sheet, prop, place or view. '@...' references are drawn by the caller first. */
export function assetRequest(c: MakeInput, film: AssetFilm, shot: Shot): AssetRequests {
  const model = assetModel(c, film);
  const size = assetSize(c, model, film);
  const { moved, seed } = shot;
  const first = moved && emptyPlaceRequest('@view', moved.place, size, seed);
  if (moved && !moved.more) return { request: first! };
  const pictures: MakePicture[] = moved ? [{ i: '@plate', use: '' }, ...(moved.made ? [] : c.pics.slice(1))] : c.pics;
  const body = bodyOf(c, pictures, shot, model, film);
  const drawn = isDrawn(film.style, film.hasStyleAsset);
  const life = lively(c, model, film.models, drawn);
  const request = pictureRequest({
    model,
    prompt: promptOf(c, body, pictures.length, film, life.words),
    images: body.images,
    size,
    seed,
    lifelike: life.after,
    drawn: life.after !== 'off' && drawn,
    drawn_pose: body.posed,
  });
  return { ...(first && { first }), request };
}
