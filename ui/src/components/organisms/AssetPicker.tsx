import type { ReactNode } from 'react';
import type { DataProps } from '../atoms';
import { AddTile, AssetTile, type TileInfo } from '../molecules';
import { AssetGrid } from './AssetGrid';

export interface AssetPickerProps extends DataProps {
  assets: TileInfo[];
  onPick: (id: string) => void;
  /** "New character", "Library or file". */
  actions?: { label: string; onClick: () => void }[];
  children?: ReactNode;
}

/** What opens under a header to choose an asset. */
export function AssetPicker({ assets, onPick, actions, children, ...rest }: AssetPickerProps) {
  return (
    <div className="tw:mt-2 tw:mb-6 tw:rounded-md tw:bg-field tw:p-10 tw:[--thumb:var(--tw-color-panel)]" data-slot="picker" {...rest}>
      <AssetGrid className="tw:mt-0!">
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
