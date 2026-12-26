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

const AROUND = {
  room: {
    is: 'one closed room',
    has: 'It has {made} The wall to the left, the wall to the right and the wall behind the camera are the same as the walls in the middle, of the same material and built in the same way, closed from corner to corner and bare; the same floor and the same ceiling, as flat and as plain as in the middle, go on to the edges.',
  },
  open: { is: 'one place', has: 'All around the camera it has {around}' },
};

/** The photo of a place lies on green, in its place on the way around, and the depth picture says how far everything is. The green alone stays green on some seeds, the photo alone is painted twice: both are asked at every step. */
export function panoramaRequest(files: { place: string; spots: string; depth?: string }, photo: string, round: boolean, size: [number, number], seed: number): PictureRequest {
  const { is, has } = AROUND[round ? 'open' : 'room'];
  const prompt = `Fill the green areas to complete a seamless 360° equirectangular panorama: the rest of ${is}, whose middle is there, without any green. ${has} The same light and the same art style. The middle stays as it is, and what is in it is not repeated.`;
  const late_words = `A complete, seamless 360° equirectangular panorama of ${is}, the one in <image1>. ${has} One light and one art style. What is in the middle is there only once.`;
  return { ...pictureRequest({ model: 'qwen', prompt, images: [photo], size, seed }), ...files, late_words, soft: true };
}

/** A picture of a room without some of its things. Only the spots are painted, from nothing, so that the walls stay where they are. */
export function clearedRequest(files: { place: string; spots: string }, names: string[], size: [number, number], seed: number): PictureRequest {
  const count = new Map<string, number>();
  for (const n of names) count.set(n, (count.get(n) ?? 0) + 1);
  const all = [...count].map(([n, k]) => (k > 1 ? `the ${k} ${n}s` : `the ${n}`)).join(', ');
  const prompt = `Remove ${all} from <image1>, and what stands on, in and under them: every plant, tool, box, basket, book, toy and other loose thing. Their shadows are gone too. The room is empty there: only the bare walls, the skirting boards and the floor go on. Everything else stays exactly the same.`;
  return { ...pictureRequest({ model: 'qwen', prompt, images: [], size, seed }), ...files, control: 0 };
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

/** A view of a closed room. Without it the usual words of the node are said, and they know a sky. */
export const ROOM_VIEW =
  '<image1> is a picture of a closed room. Some parts are missing, shown in flat grey, and other parts are blurred. Behind every grey part the same solid wall, floor or ceiling goes on, without any opening: ' +
  'paint it there, and make the things that are cut off whole. Paint the blurred parts again, sharp and in the same place. <image2> shows the same room from another camera: take the look of everything from it. ' +
  'Keep everything else in <image1> exactly as it is. No grey is left.';

export function emptyPlaceRequest(view: string, place: string, size: [number, number], seed: number, prompt = ''): PictureRequest {
  return { ...pictureRequest({ model: 'qwen', prompt, images: [], size, seed }), view, spots: '@holes', place };
}
