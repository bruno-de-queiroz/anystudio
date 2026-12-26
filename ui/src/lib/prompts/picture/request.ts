import { dot } from '../shared';
import { roomFromViewAsk } from './asset';
import type { FaceRef, ImageRef, Layout, LoraSetting, Lifelike, Model, PictureRequest } from './types';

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

export interface FilmFacts {
  format: string;
  seed?: number;
  megapixels?: number;
}

/** The photo of a room lies on green, in its place on the way around. It goes in only there: as a second picture it made its things appear twice. What is said of it settles the weather in the windows. */
export function panoramaRequest(green: { place: string; spots: string }, { look, wear }: { look: string; wear: string }, size: [number, number], seed: number): PictureRequest {
  const prompt = [
    '<image1> is a 360° equirectangular panorama of a room of which only the middle is there.',
    'Outpaint it: replace all of the green with the rest of this room, so that the panorama is complete and seamless.',
    dot(look),
    dot(wear),
    'Everything new is only the bare inside of this room: the wall to the left, the wall to the right and the wall behind are closed from corner to corner, each one plain surface of the same material as the walls in the middle, and the same floor and ceiling go on, in the same light and the same art style.',
    'The middle stays as it is, and what is in it is not repeated.',
  ];
  return { ...pictureRequest({ model: 'qwen', prompt: prompt.filter(Boolean).join(' '), images: [], size, seed }), ...green, soft: true };
}

/** The panorama of a room in which the views that were made of it were laid. */
export function viewsInPanoramaRequest(laid: { place: string; spots: string }, { look, wear }: { look: string; wear: string }, size: [number, number], seed: number): PictureRequest {
  const prompt = [
    '<image1> is a 360° equirectangular panorama of one closed room that was put together from several pictures, and their light does not match.',
    'Correct the lighting: the only light sources are the lamps and windows that are already in it.',
    'Relight every part from them, brightest close to them and evenly darker with the distance, with shadows that fall away from them. Invent no new light.',
    dot(look),
    dot(wear),
    'The walls, the floor and the ceiling go on from part to part without any border, each in one material and in the same art style.',
    'Every thing stays where it is and as large as it is, and nothing is added or repeated.',
  ];
  return { ...pictureRequest({ model: 'qwen', prompt: prompt.filter(Boolean).join(' '), images: [], size, seed }), ...laid, soft: true };
}

/** The place of a frame that looks at what a view of the room shows. */
export const roomFromViewRequest = (draft: string, style: string, wear: string, size: [number, number], seed: number): PictureRequest =>
  pictureRequest({ model: 'qwen', prompt: roomFromViewAsk(style, wear), images: [draft], size, seed });

/** A view of a closed room. Without it the usual words of the node are said, and they know a sky. */
export const ROOM_VIEW =
  '<image1> is a picture of a closed room. Some parts are missing, shown in flat grey, and other parts are blurred. Behind every grey part the same solid wall, floor or ceiling goes on, without any opening: ' +
  'paint it there, and make the things that are cut off whole. Paint the blurred parts again, sharp and in the same place. <image2> shows the same room from another camera: take the look of everything from it. ' +
  'Keep everything else in <image1> exactly as it is. No grey is left.';

export function emptyPlaceRequest(view: string, place: string, size: [number, number], seed: number, prompt = ''): PictureRequest {
  return { ...pictureRequest({ model: 'qwen', prompt, images: [], size, seed }), view, spots: '@holes', place };
}
