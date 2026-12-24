import type { DataProps } from '../atoms';
import { AssetTile, type TileInfo } from './AssetTile';
import { StateSelect, type StateChoice } from './StateSelect';

export interface Reference extends TileInfo {
  states?: StateChoice[];
  stateId?: string;
  how?: string;
  hint?: string;
  fixed?: boolean;
}

export interface ReferenceItemProps extends DataProps {
  item: Reference;
  onOpen: () => void;
  onRemove: () => void;
  onState?: (stateId: string) => void;
  onHow?: (how: string) => void;
  place?: 'film' | 'scene' | 'frame';
}

export function ReferenceItem({ item: r, onOpen, onRemove, onState, onHow, place = 'frame', ...rest }: ReferenceItemProps) {
  return (
    <AssetTile
      asset={r}
      title="Look closer"
      onPick={onOpen}
      corner={r.fixed ? undefined : { icon: 'x', label: `Take ${r.name} out of this ${place}`, tip: 'Take out', onClick: onRemove }}
      note={onHow && { label: `How to use ${r.name} in this ${place}`, value: r.how ?? '', onChange: onHow, inherited: r.hint, props: { 'data-how': r.id } }}
      {...rest}
    >
      {onState && r.states && r.states.length > 1 && (
        <StateSelect name={r.name} states={r.states} value={r.stateId!} onChange={onState} small className="tw:mt-6" />
      )}
    </AssetTile>
  );
}
