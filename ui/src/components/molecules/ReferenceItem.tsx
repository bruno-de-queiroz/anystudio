import type { DataProps } from '../atoms';
import { AssetTile, type TileInfo } from './AssetTile';
import { StateSelect, type StateChoice } from './StateSelect';

export interface Reference extends TileInfo {
  states?: StateChoice[];
  stateId?: string;
  how?: string;
  hint?: string;
  bare?: boolean; // it has no note
}

export interface ReferenceItemProps extends DataProps {
  item: Reference;
  place?: string; // where it can be taken out of
  onOpen: () => void;
  onRemove?: () => void;
  onState?: (stateId: string) => void;
  onHow?: (how: string) => void;
}

export function ReferenceItem({ item: r, place = 'frame', onOpen, onRemove, onState, onHow, ...rest }: ReferenceItemProps) {
  return (
    <AssetTile
      asset={r}
      title="Look closer"
      onPick={onOpen}
      corner={onRemove && { icon: 'x', label: `Take ${r.name} out of this ${place}`, tip: 'Take out', onClick: onRemove }}
      note={onHow && !r.bare ? { label: `How to use ${r.name} in this frame`, value: r.how ?? '', onChange: onHow, inherited: r.hint, props: { 'data-how': r.id } } : undefined}
      {...rest}
    >
      {onState && r.states && r.states.length > 1 && (
        <StateSelect name={r.name} states={r.states} value={r.stateId!} onChange={onState} small className="tw:mt-6" />
      )}
    </AssetTile>
  );
}
