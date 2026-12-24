import { Input, type DataProps } from '../atoms';
import { AssetTile, type TileInfo } from './AssetTile';
import { StateSelect, type StateChoice } from './StateSelect';

export interface Reference extends TileInfo {
  states?: StateChoice[];
  stateId?: string;
  /** How to use it here; hint is what counts when this is empty. */
  how?: string;
  hint?: string;
  /** An inherited background can't be taken out. */
  fixed?: boolean;
}

export interface ReferenceItemProps extends DataProps {
  item: Reference;
  onOpen: () => void;
  onRemove: () => void;
  onState?: (stateId: string) => void;
  onHow?: (how: string) => void;
}

/** One asset in a frame, with its state and its note. */
export function ReferenceItem({ item: r, onOpen, onRemove, onState, onHow, ...rest }: ReferenceItemProps) {
  return (
    <AssetTile
      asset={r}
      title="Look closer"
      onPick={onOpen}
      corner={r.fixed ? undefined : { icon: 'x', label: `Take ${r.name} out of this frame`, tip: 'Take out', onClick: onRemove }}
      {...rest}
    >
      {onState && r.states && r.states.length > 1 && (
        <StateSelect name={r.name} states={r.states} value={r.stateId!} onChange={onState} small className="tw:mt-6" />
      )}
      {onHow && (
        <Input
          small
          className="tw:mt-6 tw:block"
          data-how={r.id}
          value={r.how ?? ''}
          maxLength={200}
          placeholder={r.hint || 'How to use it'}
          title={`Tell the models how to use ${r.name} in this frame`}
          aria-label={`How to use ${r.name} in this frame`}
          onChange={(e) => onHow(e.target.value)}
        />
      )}
    </AssetTile>
  );
}
