/* What the prompts need from whoever can draw: the measurements of a 3D scene, and the files of the
   pictures that are drawn before the picture model runs. */
import type { GenerateValues } from '../../components/organisms';
import type { Film } from '../../make/tools';
import type { Id } from '../../model';
import type { ViewDraft } from '../../make';
import type { FurnitureFacts, ModelInfo, MovedCamera, PictureRequest, SceneFacts, StudioFacts } from './picture';

/** A frame's picture, or one view of an asset. */
export type Wanted = { frame: number; knobs: GenerateValues } | { asset: Id; state: Id; draft: ViewDraft };

export interface Drawn {
  /** For a frame in a real place: what its camera measures. */
  scene?: SceneFacts;
  /** The models of this computer. */
  models?: ModelInfo[];
  /** For an asset: the posed figure, the moved camera, the furniture of a floor plan. */
  studio?: StudioFacts;
  moved?: MovedCamera;
  furniture?: FurnitureFacts[];
  /**
   * Draws and uploads what a placeholder names ('@view', '@poses', '@map', '@spots', '@pose', '@plan',
   * '@one0r:<asset>', '@paint:<file>', '@plate') and gives its file. For '@plate' the request that
   * finishes the place from the moved camera comes along.
   */
  file(name: string, first?: PictureRequest): Promise<string>;
}

export type Draw = (film: Film, wanted: Wanted) => Promise<Drawn>;

/** The request with every placeholder replaced by its file, asked for once each, in order. */
export async function filled(request: PictureRequest, file: Drawn['file'], first?: PictureRequest): Promise<PictureRequest> {
  const done = new Map<string, string>();
  const one = async (name: string): Promise<string> => {
    if (!name.startsWith('@')) return name;
    if (!done.has(name)) done.set(name, await file(name, name === '@plate' ? first : undefined));
    return done.get(name)!;
  };
  const out: PictureRequest = { ...request, images: [] };
  for (const image of request.images) out.images.push(typeof image === 'string' ? await one(image) : image);
  if (typeof out.poses === 'string') out.poses = await one(out.poses);
  if (out.spots) out.spots = await one(out.spots);
  if (out.view) out.view = await one(out.view);
  if (out.place) out.place = await one(out.place);
  return out;
}
