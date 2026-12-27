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

/** A picture of a room without some of its things. Only the spots are painted, from nothing, so that the walls stay where they are. */
export function clearedRequest(files: { place: string; spots: string }, names: string[], size: [number, number], seed: number): PictureRequest {
  const count = new Map<string, number>();
  for (const n of names) count.set(n, (count.get(n) ?? 0) + 1);
  const all = [...count].map(([n, k]) => (k > 1 ? `the ${k} ${n}s` : `the ${n}`)).join(', ');
  const prompt = `Remove ${all} from <image1>, and what stands on, in and under them: every plant, tool, box, basket, book, toy and other loose thing. Their shadows are gone too. The room is empty there: only the bare walls, the skirting boards and the floor go on. Everything else stays exactly the same.`;
  return { ...pictureRequest({ model: 'qwen', prompt, images: [], size, seed }), ...files, control: 0 };
}

export function emptyPlaceRequest(view: string, place: string, size: [number, number], seed: number): PictureRequest {
  return { ...pictureRequest({ model: 'qwen', prompt: '', images: [], size, seed }), view, spots: '@holes', place };
}
