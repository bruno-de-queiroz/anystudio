import { createContext, useContext } from 'react';
import type { AssetType, Id } from '../model';

export interface AssetMore {
  newAsset?(type: AssetType, added: (asset: Id, state?: Id) => void): void;
  library?(type: AssetType, added: (asset: Id, state?: Id) => void): void;
}

const Context = createContext<AssetMore>({});
export const AssetMoreProvider = Context.Provider;
export const useAssetMore = () => useContext(Context);
