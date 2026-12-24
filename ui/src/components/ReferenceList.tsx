import type { ReactNode } from 'react';
import { AssetGrid } from './AssetGrid';
import { AssetTile, type TileInfo } from './AssetTile';
import { IconButton } from './IconButton';
import { SectionHeader } from './SectionHeader';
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

export interface ReferenceListProps {
  /** "Characters", "Props". */
  title: string;
  items: Reference[];
  adding: boolean;
  onToggleAdd: () => void;
  /** An AssetPicker, shown while adding. */
  picker?: ReactNode;
  onOpen: (id: string) => void;
  onRemove: (id: string) => void;
  onState?: (id: string, stateId: string) => void;
  onHow?: (id: string, how: string) => void;
}

/** One type of reference of a frame: what is in it, each with its state and note. */
export function ReferenceList(p: ReferenceListProps) {
  return (
    <div className="sec cl">
      <SectionHeader title={p.title}>
        <IconButton
          icon={p.adding ? 'x' : 'plus'}
          label={p.adding ? 'Close' : `Add to ${p.title}`}
          aria-expanded={p.adding}
          onClick={p.onToggleAdd}
        />
      </SectionHeader>
      {p.adding && p.picker}
      {p.items.length > 0 && (
        <AssetGrid>
          {p.items.map((r) => (
            <AssetTile
              key={r.id}
              asset={r}
              title="Look closer"
              onPick={() => p.onOpen(r.id)}
              corner={
                r.fixed
                  ? undefined
                  : {
                      icon: 'x',
                      label: `Take ${r.name} out of this frame`,
                      title: 'Take out',
                      onClick: () => p.onRemove(r.id),
                    }
              }
            >
              {p.onState && r.states && r.states.length > 1 && (
                <StateSelect name={r.name} states={r.states} value={r.stateId!} onChange={(s) => p.onState!(r.id, s)} />
              )}
              {p.onHow && (
                <input
                  className="how"
                  data-how={r.id}
                  value={r.how ?? ''}
                  maxLength={200}
                  placeholder={r.hint || 'How to use it'}
                  title={`Tell the models how to use ${r.name} in this frame`}
                  aria-label={`How to use ${r.name} in this frame`}
                  onChange={(e) => p.onHow!(r.id, e.target.value)}
                />
              )}
            </AssetTile>
          ))}
        </AssetGrid>
      )}
    </div>
  );
}
