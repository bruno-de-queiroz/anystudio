import { createContext, useContext } from 'react';
import type { AssetType, Id } from '../model';

export interface AssetMore {
  newAsset?(type: AssetType, added: (asset: Id, state?: Id) => void): void;
  extractProps?(scenario: Id, state: Id, view: Id): Promise<void>;
  useProps?(scenario: Id, state: Id): Promise<void>;
  library?(type: AssetType, added: (asset: Id, state?: Id) => void): void;
}

const Context = createContext<AssetMore>({});
export const AssetMoreProvider = Context.Provider;
export const useAssetMore = () => useContext(Context);
