import { Input, type DataProps } from '../atoms';
import { AssetTile, type TileInfo } from './AssetTile';
import { StateSelect, type StateChoice } from './StateSelect';

export interface Reference extends TileInfo {
  states?: StateChoice[];
  stateId?: string;
  /** How to use it here; hint is what counts when this is empty. */
  how?: string;
  hint?: string;
  fixed?: boolean;
  wide?: boolean;
}

export interface ReferenceItemProps extends DataProps {
  item: Reference;
  onOpen: () => void;
  onRemove: () => void;
  onState?: (stateId: string) => void;
  onHow?: (how: string) => void;
  plain?: boolean;
}

/** One asset in a frame, with its state and its note. */
export function ReferenceItem({ item: r, onOpen, onRemove, onState, onHow, plain, ...rest }: ReferenceItemProps) {
  return (
    <AssetTile
      asset={r}
      title="Look closer"
      onPick={onOpen}
      corner={r.fixed ? undefined : { icon: 'x', label: plain ? `Remove ${r.name}` : `Take ${r.name} out of this frame`, tip: plain ? 'Remove' : 'Take out', onClick: onRemove }}
      className={r.wide ? 'tw:col-span-2 tw:[&_[data-thumb]]:aspect-[16/8.4]' : undefined}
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
