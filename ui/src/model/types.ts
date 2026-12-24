import type { z } from 'zod';
import type * as s from './schema';

export type Id = z.infer<typeof s.idSchema>;
export type AssetType = z.infer<typeof s.assetTypeSchema>;
export type Level = z.infer<typeof s.levelSchema>;

export type Recipe = z.infer<typeof s.recipeSchema>;

export type Size = Pick<State, 'tall' | 'wide' | 'kg'>;

export type View = z.infer<typeof s.viewSchema>;

export type Version = z.infer<typeof s.versionSchema>;

export type State = z.infer<typeof s.stateSchema>;

export type Asset = z.infer<typeof s.assetSchema>;

export type Link = z.infer<typeof s.linkSchema>;

export interface Resolved extends Size {
  asset: Asset;
  state: State;
  look: string;
  wear: string;
  how: string;
  views: View[];
  from: Level;
}
