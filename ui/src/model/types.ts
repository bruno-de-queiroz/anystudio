/** The data of a film, format 2. See docs/STRUCTURE.md for the rules. */
export type Id = string;
export type AssetType = 'Character' | 'Background' | 'Prop' | 'Style' | 'Light' | 'Sound' | 'Map' | 'Other';
export type Level = 'film' | 'scene' | 'frame';

/** How a picture was made: enough to make it again. */
export interface Recipe {
  prompt?: string;
  seed?: number;
  pm?: string;
  mp?: number;
  pics?: { i: string; use: string }[];
  [key: string]: unknown;
}

/** Sizes in metres and kilograms. */
export interface Size {
  tall?: number;
  wide?: number;
  kg?: number;
}

/** One picture of a state. */
export interface View {
  id: Id;
  /** "All angles", "Face close-ups". Empty for a plain first picture. */
  n: string;
  /** The file, inside the film's folder. */
  i: string;
  /** Six views of the body, eight portraits, or one picture. */
  multi?: 'body' | 'face' | '';
  /** The user's words for what this view shows. */
  say?: string;
  made?: Recipe;
}

/** A former set of views and words of a state. */
export interface Version {
  look?: string;
  wear?: string;
  views: View[];
}

/** How an asset is at one time. look and size only when they differ from the asset. */
export interface State extends Size {
  id: Id;
  n: string;
  /** Clothes of a character, light and weather of a place. */
  wear?: string;
  note?: string;
  look?: string;
  /** The first one is the main view. */
  views: View[];
  vers?: Version[];
  /** The 3D scene read from the main view of a place. */
  room?: { i: string; [key: string]: unknown };
}

export interface Asset extends Size {
  id: Id;
  t: AssetType;
  /** Unique in the film. */
  n: string;
  look?: string;
  /** How to use it, for every frame. */
  how?: string;
  /** Never empty. The first one is the default. */
  states: State[];
}

/** The film, a scene or a frame uses a state of an asset. */
export interface Link {
  a: Id;
  s: Id;
  /** How to use it here. */
  how?: string;
}

/** An asset as one frame sees it: the state's own values, and the asset's where the state has none. */
export interface Resolved extends Size {
  asset: Asset;
  state: State;
  look: string;
  wear: string;
  how: string;
  views: View[];
  /** Where the link comes from. */
  from: Level;
}
