/* The data the picture texts read, and the request they make. Format 2 values come in through from-model.ts. */
import type { SkeletonFigure } from '../../poses/skeleton';

export type Model = 'qwen' | 'klein' | 'pimage';
export type Layout = 'single' | 'grid' | 'turntable';
export type Lifelike = 'off' | 'people' | 'object' | 'place';
/** Who says the clothes of a person: the picture alone (the default), or the words too, in the same sentence as the picture. */
export type Wardrobe = 'picture' | 'words';
/** A reference of the request: a file of the film, a numbered grid of files, or a placeholder for a picture made first. */
export type ImageRef = string | { grid: string[] };

/** The body of POST /anystudio/picture/{id}. Optional keys are left out unless a step needs them. */
export interface PictureRequest {
  model: Model;
  prompt: string;
  images: ImageRef[];
  width: number;
  height: number;
  seed: number;
  faces: FaceRef[];
  layout: Layout;
  lifelike: Lifelike;
  control: number;
  loras: LoraSetting[];
  drawn: boolean;
  drawn_pose: boolean;
  /** Set by the caller when a pose, place, spots or view is sent: the file keys of the picture. */
  poses?: string | SkeletonFigure[];
  place?: string;
  spots?: string;
  view?: string;
}

export interface FaceRef {
  name: string;
  what: string;
  image: string;
}

export interface LoraSetting {
  name: string;
  on: boolean;
  strength: number;
}

/** Camera of a frame, as the old app kept it. lens in mm, dist and ty in metres, angles in degrees. */
export interface Camera {
  lens: number;
  dist?: number;
  yaw: number;
  pitch: number;
  ty?: number;
}

/** The words of the film, a scene or a frame for the look: the same keys in every level. */
export interface LookWords {
  feature?: string;
  dressing?: string;
  wardrobe?: string;
  style?: string;
  palette?: string;
  world?: string;
}

export interface LightWords {
  light?: string;
  temp?: string;
}

/** A view of an asset as a picture: the file, its name and how it was made. */
export interface SourceView {
  i: string;
  n: string;
  multi?: 'body' | 'face' | '';
}

/**
 * One asset as a picture text sees it: the state a frame uses, with its main picture (i, vn) and
 * the other views (vs). Only the fields that the old prompts read.
 */
export interface PictureSource {
  /** The asset's id in the project, for the 3D turn and the notes. */
  id: string;
  t: string;
  n: string;
  i: string;
  /** Name of the main picture. Empty for a plain first picture. */
  vn: string;
  /** A character whose main picture is a single person, not a sheet. */
  one: boolean;
  /** A prop whose main picture is a sheet of several sides. */
  sheet: boolean;
  look: string;
  wear: string;
  how: string;
  tall?: number;
  wide?: number;
  kg?: number;
  vs: SourceView[];
}

/** A link of the frame to another frame, which its picture should match. */
export interface LikeSource {
  id: number;
  /** 1-based position in the film, for the words "Frame 3". */
  number: number;
  img: string;
  /** The note the user wrote about it for this frame, if any. */
  how?: string;
}

/** A plain room built of grey blocks and figures, which the picture is painted over. The 3D code fills it. */
export interface BlockedFacts {
  /** The names of the grey figures, in their order, already paired with the people. Empty when no figures were read. */
  figures: string[];
  /** Whether other blocks stand in the room (a window, furniture). */
  otherBlocks: boolean;
}

/** Everything a frame's picture needs. frame.ts reads it; from-model.ts fills it from the project. */
export interface FrameInput {
  id: number;

  number: number;
  ask: string;
  free: boolean;
  cam: Camera;
  aspect: number;
  art: LookWords;
  photo: LightWords;
  /** The assets the frame uses, in link order, already resolved from its states. */
  assets: PictureSource[];
  /** Names of the characters that the frame lists itself. */
  ownCharacters: string[];
  likes: LikeSource[];
  /**
   * Which way each person of the 3D set faces, in degrees, by asset id. Only the 3D code knows it;
   * a frame without a 3D set leaves it out.
   */
  turns: Record<string, number>;
  /** Set when the frame is painted over a blocked room. */
  blocked?: BlockedFacts;
  /** The characters of the film, in its order, that the frame uses. Their face pictures are sent. */
  faces: PictureSource[];
  noFaces: boolean;
  model: Model;
  /** How the clothes of people are said (see docs/PICTURE.md). */
  wardrobe: Wardrobe;
}

/** A picture the user gave for an asset being made: its file and how to use it. */
export interface MakePicture {
  i: string;
  use: string;
  /** For a background: only its colours and materials count, or it is a floor plan. */
  as?: 'look' | 'plan' | '';
}

/** The form of an asset being made or changed (a sheet, a prop, a place or one view of them). */
export interface MakeInput {
  t: 'Character' | 'Prop' | 'Background';
  n: string;
  look: string;
  wear: string;
  how: string;
  cm: number;
  w: number;
  kg: number;
  forms?: string;
  say?: string;
  /** The model and the megapixels the form chose. */
  pm?: string;
  mp?: number;
  /** Set for one view: the view kind, and the asset it belongs to. */
  multi?: 'body' | 'face' | '';
  pics: MakePicture[];
  /** The short name of a view. */
  vn?: string;
  /** The Lifelike switch. Unset means on for characters and props, off for places. */
  real?: boolean;
  /** Made again after the description changed: then the words count more than the pictures. */
  remake?: boolean;
  /** Words or picture for the clothes of a person (see docs/PICTURE.md). */
  wardrobe?: Wardrobe;
  view?: ViewOf;
}

/** The asset a view belongs to: its clothes and height as stored. */
export interface ViewOf {
  asset: string;
  t: 'Character' | 'Prop' | 'Background';
  look: string;
  wear: string;
  tall?: number;
  wide?: number;
  kg?: number;
  how?: string;
  /** The asset's id, its main picture, and whether that shows one person only. */
  id?: string;
  main?: string;
  one?: boolean;
}
