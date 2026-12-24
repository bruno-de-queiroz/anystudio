/* The one function that fills the request of every picture: frames, characters, props, places and
   their views all end here, so nothing is built twice. */
import { FORMATS, frameMegapixels, megapixelChoices, seedOf, sizeAt } from './size';
import { framePicture, faceRefs } from './frame';
import { makeAsk, viewAsk } from './asset';
import type { FaceRef, FrameInput, ImageRef, Layout, LoraSetting, Lifelike, MakeInput, Model, PictureRequest } from './types';

/** What a picture step needs from the caller. Only the text, the references and the size are required. */
export interface RequestParts {
  model: Model;
  prompt: string;
  images: ImageRef[];
  size: [number, number];
  seed: number;
  faces?: FaceRef[];
  layout?: Layout;
  lifelike?: Lifelike;
  control?: number;
  drawn?: boolean;
  drawn_pose?: boolean;
  loras?: LoraSetting[];
}

/** Fills the body of POST /anystudio/picture/{id}. The defaults are those of the route. */
export function pictureRequest(p: RequestParts): PictureRequest {
  return {
    model: p.model,
    prompt: p.prompt,
    images: p.images,
    width: p.size[0],
    height: p.size[1],
    seed: p.seed,
    faces: p.faces ?? [],
    layout: p.layout ?? 'single',
    lifelike: p.lifelike ?? 'off',
    control: p.control ?? 1,
    loras: p.loras ?? [],
    drawn: p.drawn ?? false,
    drawn_pose: p.drawn_pose ?? false,
  };
}

/** The film's settings that a picture reads. */
export interface FilmFacts {
  format: string;
  /** The film's seed, when it has one. */
  seed?: number;
  /** The film's megapixels for frames, when it has them. */
  megapixels?: number;
}

/** The request of a frame's picture. */
export function frameRequest(f: FrameInput, film: FilmFacts): PictureRequest {
  const text = framePicture(f);
  const megapixels = frameMegapixels(f.model, film.megapixels);
  return pictureRequest({
    model: f.model,
    prompt: text.text,
    images: text.images.map((x) => x.i),
    size: sizeAt(FORMATS[film.format]!, megapixels),
    seed: seedOf(film.seed),
    faces: faceRefs(f),
  });
}

/** The model an asset is made with: its own choice, else the kind's default, else the film's (as the app did). */
export function assetModel(c: MakeInput, filmModel: string | undefined): Model {
  const models = ['qwen', 'klein', 'pimage'];
  const kind: Partial<Record<MakeInput['t'], string>> = { Character: 'qwen', Prop: 'pimage' };
  const picked = [c.pm, kind[c.t], filmModel].find((m) => m && models.includes(m));
  return (picked ?? 'qwen') as Model;
}

/** The megapixels of an asset's picture, as the form chose them, else the default of its kind. */
export function assetMegapixels(c: MakeInput, model: Model, film: FilmFacts): number {
  const choices = megapixelChoices(model);
  const byKind =
    (model === 'pimage' && c.t === 'Prop') || !!c.multi || (c.t === 'Character' && !c.view)
      ? 2
      : (c.t === 'Background' && Number(film.megapixels)) || 1;
  return Math.min(Number(c.mp) || byKind, choices.at(-1)!);
}

/** The size of an asset's picture: a fixed sheet, or the film's format for a place. */
export function assetSize(c: MakeInput, model: Model, film: FilmFacts): [number, number] {
  const base: [number, number] = c.t === 'Background' ? FORMATS[film.format]! : [1344, 768];
  return sizeAt(base, assetMegapixels(c, model, film));
}

/** The request of a new sheet, prop, place or view. The references are the pictures the form holds. */
export function assetRequest(c: MakeInput, film: FilmFacts, filmModel: string | undefined, seed: number): PictureRequest {
  const model = assetModel(c, filmModel);
  return pictureRequest({
    model,
    prompt: c.view ? viewAsk(c) : makeAsk(c),
    images: c.pics.map((p) => p.i),
    size: assetSize(c, model, film),
    seed,
  });
}
