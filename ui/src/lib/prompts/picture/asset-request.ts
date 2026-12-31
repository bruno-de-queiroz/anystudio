import { dot, tallOf } from '../shared';
import { makeAsk, placedAsk, roomAsk, viewAsk } from './asset';
import { isDrawn, lively } from './lifelike';
import { MODELS, type ModelInfo } from './models';
import { emptyPlaceRequest, pictureRequest, type FilmFacts } from './request';
import { sizeAt } from './size';
import { FRAMES_ONLY } from '../../../model/knobs';
import { megapixels } from '../../../model/sizes';
import { ASSET_FORMAT, formatSize } from '../../../model/formats';
import { studioAsk, turnOf, type StudioFacts } from './studio';
import type { MakeInput, MakePicture, Model, PictureRequest, RoomMore, RoomSeen } from './types';

export interface AssetFilm extends Pick<FilmFacts, 'format'> {
  model?: string;
  placeMegapixels?: number;
  world?: string;
  style?: string;
  hasStyleAsset?: boolean;
  models?: ModelInfo[];
}

export interface MovedCamera {
  place: string;
  room?: RoomSeen;
  more: boolean;
  made: boolean;
}

export interface AssetShot {
  seed: number;
  studio?: StudioFacts;
  moved?: MovedCamera;
}

export interface AssetRequests {
  first?: PictureRequest;
  request: PictureRequest;
}

export function assetModel(c: MakeInput, film: Pick<AssetFilm, 'model' | 'models'>): Model {
  const have = film.models?.length ? film.models.map((m) => m.id).filter((m) => m !== FRAMES_ONLY) : MODELS;
  const kind: Partial<Record<MakeInput['t'], string>> = { Character: 'qwen', Prop: 'pimage' };
  const picked = [c.pm, kind[c.t], film.model].find((m) => m && have.includes(m as Model));
  return (picked as Model | undefined) ?? have[0]!;
}

export function assetMegapixels(c: MakeInput, model: Model, film: AssetFilm): number {
  const byKind =
    (model === 'pimage' && c.t === 'Prop') || !!c.multi || (c.t === 'Character' && !c.view)
      ? 2
      : (c.t === 'Background' && Number(film.placeMegapixels)) || 1;
  return Math.min(Number(c.mp) || byKind, megapixels(model).at(-1)!);
}

export function assetSize(c: MakeInput, model: Model, film: AssetFilm): [number, number] {
  return sizeAt(formatSize(ASSET_FORMAT), assetMegapixels(c, model, film));
}

export function asksMore(c: MakeInput, pictureMade: boolean, stored?: { look: string; wear: string; say?: string }): boolean {
  const t = (x: string | undefined) => (x || '').trim();
  if (stored) return t(c.look) !== t(stored.look) || t(c.wear) !== t(stored.wear) || (!c.view && t(c.say) !== t(stored.say));
  return !!(t(c.look) || t(c.wear) || (!pictureMade && c.pics.length > 1));
}

function standing(c: MakeInput): StudioFacts {
  return { turnDeg: 0, looks: 'right', heightM: Number(c.cm) > 0 ? Number(c.cm) / 100 : tallOf({ t: c.t, look: c.look, wear: c.wear }), sits: false, rows: 1 };
}

function studioFor(c: MakeInput, studio: StudioFacts | undefined): StudioFacts | undefined {
  if (c.t !== 'Character') return undefined;
  return studio ?? (!c.view && !turnOf(c) ? standing(c) : undefined);
}

interface Body {
  ask: string;
  images: string[];
  poseFirst?: boolean;
  posed?: boolean;
}

const lookAt = (p: MakePicture) => (p.as === 'look' ? '@paint:' + p.i : p.i);

function posedBody(c: MakeInput, pictures: MakePicture[], studio: StudioFacts, model: Model): Body {
  const v = c.view;
  const single = !!v && !turnOf(c) && v.t === 'Character' && !v.one;
  const images = pictures.map((p) => (single && p.i === v.main ? `@one0r:${v.id}` : p.i));
  const poseFirst = !turnOf(c) && model === 'qwen';
  return { ask: studioAsk(c, pictures, studio), images: poseFirst ? ['@pose', ...images] : [...images, '@pose'], poseFirst, posed: true };
}

function bodyOf(c: MakeInput, pictures: MakePicture[], shot: AssetShot, model: Model): Body {
  const studio = studioFor(c, shot.studio);
  if (studio) return posedBody(c, pictures, studio, model);
  const ask = c.view && !shot.moved ? viewAsk(c) : makeAsk({ ...c, pics: pictures, ...(c.view && { view: undefined, t: 'Background' as const }) });
  return { ask, images: pictures.map((p) => (c.t === 'Background' ? lookAt(p) : p.i)) };
}

function artOf(c: MakeInput, pictures: number, film: AssetFilm): string {
  if (pictures) return `${c.t === 'Background' ? '' : 'Keep the art style of <image1>.'} ${dot(film.style)}`;
  return [c.t === 'Character' ? '' : dot(film.world), dot(film.style)].filter(Boolean).join(' ');
}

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
  return prompt.replace(/<image(\d+)>/g, (_m, n: string) => `<image${Number(n) >= body.images.length ? 1 : Number(n) + 1}>`).trim();
}

/** A known place from another camera, in one go. */
export function roomRequest(seen: RoomSeen, style: string, size: [number, number], seed: number, more: RoomMore = {}): PictureRequest {
  const { photo, horizon, wall, floor, round, windows, props = [], small } = seen;
  const own = photo ? [photo] : seen.images;
  const images = [...own, ...(wall ? [wall] : []), ...(floor ? [floor] : []), ...(more.pics ?? []).map((p) => p.i), ...props.map((p) => p.i)];
  const { prompt, late_words } = roomAsk(own.length, style, { ...more, round, horizon, windows, props, small, wall: !!wall, floor: !!floor, behind: !!photo });
  return { ...pictureRequest({ model: 'qwen', prompt, images, size, seed }), depth: seen.depth, room: seen.look, late_words };
}

export function assetRequest(c: MakeInput, film: AssetFilm, shot: AssetShot): AssetRequests {
  const model = assetModel(c, film);
  const size = assetSize(c, model, film);
  const { moved, seed } = shot;
  const style = dot(film.style);
  if (moved?.room && (c.view || !moved.more)) return { request: roomRequest(moved.room, style, size, seed, { said: c.view && c.say, pics: moved.made ? [] : c.pics.slice(1), wear: c.view?.wear }) };
  const first = moved && (moved.room ? roomRequest(moved.room, style, size, seed) : emptyPlaceRequest('@view', moved.place, size, seed));
  if (moved && !moved.more && !style) return { request: first! };
  const pictures: MakePicture[] = moved ? [{ i: '@plate', use: '' }, ...(moved.made ? [] : c.pics.slice(1))] : c.pics;
  const body = bodyOf(c, pictures, shot, model);
  const drawn = isDrawn(film.style, film.hasStyleAsset);
  const life = lively(c, model, film.models, drawn);
  const request = pictureRequest({
    model,
    prompt: moved && (c.view || !moved.more) ? placedAsk(c.view ? c.say : '', pictures, style, c.view?.wear || c.wear) : promptOf(c, body, pictures.length, film, life.words),
    images: body.images,
    size,
    seed,
    lifelike: life.after,
    drawn: life.after !== 'off' && drawn,
    drawn_pose: body.posed,
  });
  return { ...(first && { first }), request };
}
