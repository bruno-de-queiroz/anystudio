/** The data of a film, format 2, as types. The fields and what they mean are in schema.ts. */
import type { z } from 'zod';
import type * as s from './schema';

export type Id = z.infer<typeof s.idSchema>;
export type AssetType = z.infer<typeof s.assetTypeSchema>;
export type Level = z.infer<typeof s.levelSchema>;

/** How a picture was made: enough to make it again. */
export type Recipe = z.infer<typeof s.recipeSchema>;

/** Sizes in metres and kilograms. */
export type Size = Pick<State, 'tall' | 'wide' | 'kg'>;

/** One picture of a state. */
export type View = z.infer<typeof s.viewSchema>;

/** A former set of views and words of a state. */
export type Version = z.infer<typeof s.versionSchema>;

/** How an asset is at one time. look and size only when they differ from the asset. */
export type State = z.infer<typeof s.stateSchema>;

export type Asset = z.infer<typeof s.assetSchema>;

/** The film, a scene or a frame uses a state of an asset. */
export type Link = z.infer<typeof s.linkSchema>;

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
