import type { ReactNode } from 'react';
import { AddTile, AssetGrid } from './AssetGrid';
import { AssetTile, type TileInfo } from './AssetTile';

export interface AssetPickerProps {
  assets: TileInfo[];
  onPick: (id: string) => void;
  /** "New character", "Library or file". */
  actions?: { label: string; onClick: () => void }[];
  children?: ReactNode;
}

/** What opens under a header to choose an asset. */
export function AssetPicker({ assets, onPick, actions, children }: AssetPickerProps) {
  return (
    <div className="pk">
      <AssetGrid>
        {assets.map((a) => (
          <AssetTile key={a.id} asset={a} title={`Add ${a.name}`} onPick={() => onPick(a.id)} />
        ))}
        {actions?.map((x) => (
          <AddTile key={x.label} label={x.label} onClick={x.onClick}>
            {x.label}
          </AddTile>
        ))}
      </AssetGrid>
      {children}
    </div>
  );
}
