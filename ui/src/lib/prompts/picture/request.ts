/* The one function that fills the request of every picture: frames, characters, props, places and
   their views all end here, so nothing is built twice. */
import type { FaceRef, ImageRef, Layout, LoraSetting, Lifelike, Model, PictureRequest } from './types';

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

/** The request that finishes a place seen from a moved camera: `view` is that look at it, with holes. */
export function emptyPlaceRequest(view: string, place: string, size: [number, number], seed: number): PictureRequest {
  return { ...pictureRequest({ model: 'qwen', prompt: '', images: [], size, seed }), view, place };
}
