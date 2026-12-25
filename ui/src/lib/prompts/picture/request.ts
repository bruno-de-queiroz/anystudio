import { dot } from '../shared';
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

const SEAM =
  '<image1> is a 360° equirectangular panorama of a closed room. A band around its middle is missing, shown in flat grey. Paint it, so that the panorama is seamless: ' +
  'the stones, planks and beams on both sides of the band run on across it and meet, and the light changes softly. It is only wall, floor and ceiling, with nothing new on it. ' +
  '<image2> shows the same room: take the look from it. Keep everything else in <image1> exactly as it is. No grey is left.';

/** The photo of a room lies on green, in its place on the way around. What is said of it settles the weather in the windows. */
export function panoramaRequest(green: { view: string; spots: string }, photo: string, { look, wear }: { look: string; wear: string }, size: [number, number], seed: number): PictureRequest {
  const prompt = [
    '<image1> is a 360° equirectangular panorama of a room of which only the middle is there, the photo <image2>.',
    'Outpaint it: replace all of the green with the rest of this room, so that the panorama is complete and seamless.',
    dot(look),
    dot(wear),
    'The same walls, floor and ceiling go on to both sides, below, above and behind: unbroken bare walls of the same material, in the same light and the same art style.',
    'The middle stays as it is, and what is in it is not repeated.',
  ];
  return { ...pictureRequest({ model: 'qwen', prompt: prompt.filter(Boolean).join(' '), images: [], size, seed }), ...green, place: photo, seam: SEAM };
}

/** A view of a closed room. Without it the usual words of the node are said, and they know a sky. */
export const ROOM_VIEW =
  '<image1> is a picture of a closed room. Some parts are missing, shown in flat grey, and other parts are blurred. Behind every grey part the same solid wall, floor or ceiling goes on, without any opening: ' +
  'paint it there, and make the things that are cut off whole. Paint the blurred parts again, sharp and in the same place. <image2> shows the same room from another camera: take the look of everything from it. ' +
  'Keep everything else in <image1> exactly as it is. No grey is left.';

export function emptyPlaceRequest(view: string, place: string, size: [number, number], seed: number, prompt = ''): PictureRequest {
  return { ...pictureRequest({ model: 'qwen', prompt, images: [], size, seed }), view, spots: '@holes', place };
}
